/* ============ RECON — Estimate builder (tap-select services, MTRX-style) ============ */
/* Pick a service → pick a panel → tap operations. Preset times & prices come from
   estimate-catalog.jsx; rates, tax & GP target come from Shop Settings. */

function estRates() {
  const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null;
  return s ? { labor:+s.rateLabor||58, refinish:+s.rateRefinish||58 }
           : { labor:58, refinish:58 };
}
const EST_RATES = new Proxy({}, { get: (_, k) => estRates()[k] });
function taxRatePct() { const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null; return s && s.taxRate != null ? +s.taxRate : 8.5; }
function gpTargetPct() { const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null; return s && s.gpTarget != null ? +s.gpTarget : 38; }
// Imported estimates list a part's SALE price but never the shop's internal cost. This is
// the assumed cost as a fraction of sale (default 62% → ~38% parts margin), used to keep GP
// realistic on import instead of booking every imported part at a nonsensical 100% margin.
function partsCostRatio() {
  const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null;
  const pct = s && +s.partsCostPct > 0 ? +s.partsCostPct : 62;
  return Math.min(0.95, Math.max(0.05, pct / 100));
}
const CAT_META = {
  labor:    { name: 'Body labor',     unit: 'hrs', icon: 'wrench' },
  refinish: { name: 'Refinish labor', unit: 'hrs', icon: 'spray' },
  part:     { name: 'Parts',          unit: 'qty', icon: 'box' },
  sublet:   { name: 'Sublet',         unit: '',    icon: 'invoice' },
};
const FLAG_TO_CAT = { labor: 'labor', parts: 'part', refinish: 'refinish', supp: 'sublet' };

const round2 = (n) => Math.round(n * 100) / 100;
const lineAmt = (l) => Math.round((Number(l.units) || 0) * (Number(l.rate) || 0));

/* ---- PDF estimate import: extract text → structured line items ---- */
// Reconstruct each page's VISUAL layout from text-item positions: group items into rows by
// their baseline Y, order each row left→right by X, and insert a TAB where a real column gap
// falls. A naive items.join(' ') collapses the columns of a CCC ONE / Mitchell / Audatex
// estimate into one space-mush — losing which hours are Body vs Paint, which drops half the
// refinish work. Preserving the columns is what lets the parse actually match the document.
async function extractPdfText(file) {
  if (!window.pdfjsLib) throw new Error('PDF reader not loaded — check your connection');
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  const out = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const rows = [];
    tc.items.forEach(it => {
      if (!it.str || !it.str.trim()) return;
      const y = it.transform[5], x = it.transform[4];
      let row = rows.find(r => Math.abs(r.y - y) < 3.5);
      if (!row) { row = { y, cells: [] }; rows.push(row); }
      row.cells.push({ x, s: it.str, w: it.width || 0 });
    });
    rows.sort((a, b) => b.y - a.y);
    rows.forEach(r => {
      r.cells.sort((a, b) => a.x - b.x);
      let line = '', prevEnd = null;
      r.cells.forEach(c => {
        if (prevEnd != null) { const gap = c.x - prevEnd; if (gap > 10) line += '\t'; else if (!/\s$/.test(line) && c.s[0] !== ' ') line += ' '; }
        line += c.s; prevEnd = c.x + (c.w || 0);
      });
      line = line.replace(/[ ]{2,}/g, ' ').trim();
      if (line) out.push(line);
    });
    out.push('\f');   // page break — the AI-fallback chunker splits on this; the table parser ignores it
  }
  return out.join('\n').trim();
}

function extractJsonArray(raw) {
  if (!raw) return null;
  let s = String(raw).trim().replace(/```json/gi, '').replace(/```/g, '');
  const a = s.indexOf('['), b = s.lastIndexOf(']');
  if (a < 0 || b < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

// Chunked so a long estimate is never silently truncated: the page-joined text is
// split on page boundaries into request-sized pieces, each parsed and concatenated.
// A hard PDF_MAX_CHARS cap bounds worst-case cost; anything past it is reported back
// as truncated so the caller can warn instead of quietly dropping tail lines.
const PDF_CHUNK_CHARS = 11000;
const PDF_MAX_CHARS = 60000;
const PDF_UNAVAILABLE_MSG = 'Automatic PDF reading isn’t available right now. You can build the estimate by hand, or try the import again in a moment.';

// Pack page-joined estimate text (pages split on "\n") into <=chunkChars pieces without
// cutting a page in half; stop packing once maxChars is reached. Returns the chunks
// plus how many pages were covered vs. the document total.
function chunkEstimateText(text, chunkChars, maxChars) {
  const pages = String(text || '').split('\f').map(s => s.trim()).filter(Boolean);
  const chunks = [];
  let cur = '', used = 0, pagesRead = 0;
  for (const pg of pages) {
    if (used >= maxChars) break;
    let piece = pg;
    if (used + piece.length > maxChars) piece = piece.slice(0, Math.max(0, maxChars - used));
    if (cur && cur.length + piece.length + 1 > chunkChars) { chunks.push(cur); cur = ''; }
    cur = cur ? cur + '\n' + piece : piece;
    used += piece.length + 1;
    pagesRead++;
  }
  if (cur) chunks.push(cur);
  return { chunks, pagesRead, pagesTotal: pages.length };
}

/* ---- deterministic estimate-table parser (CCC ONE / Mitchell / Audatex) ----
   The reconstructed page text keeps the estimate's columns (tab-separated), and these
   layouts are regular enough to parse exactly: every operation, BOTH the body-labor and
   paint-hour columns of a single row, and the real part prices — with no AI round-trip. A
   clean import therefore reconciles against the document's own stated totals. */
const CCC_OP_MAP = [[/remove\s*\/\s*replace|\br&r\b/i, 'R&R'], [/remove\s*\/\s*install|remove\s*&\s*install|\br&i\b/i, 'R&I'], [/overhaul|o\/h/i, 'R&I'], [/blend/i, 'Blnd'], [/refinish/i, 'Refn'], [/repair/i, 'Rep'], [/add for|overlap|deduct/i, 'Add']];
function cccOp(s) { for (const [re, c] of CCC_OP_MAP) if (re.test(s)) return c; return null; }
function cccNum(s) { if (s == null) return NaN; s = String(s).trim(); const neg = /^\(.*\)$/.test(s); s = s.replace(/[(),$]/g, '').replace(/[a-z].*$/i, ''); const n = parseFloat(s); return isFinite(n) ? (neg ? -n : n) : NaN; }
function cccMoney(s) { const n = parseFloat(String(s == null ? '' : s).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : null; }

const CCC_MAKES = { HOND: 'Honda', TOYT: 'Toyota', NISS: 'Nissan', CHEV: 'Chevrolet', FORD: 'Ford', GMC: 'GMC', DODG: 'Dodge', JEEP: 'Jeep', HYUN: 'Hyundai', KIA: 'Kia', SUBA: 'Subaru', MAZD: 'Mazda', VOLK: 'Volkswagen', BMW: 'BMW', MERZ: 'Mercedes-Benz', LEXS: 'Lexus', ACUR: 'Acura', INFI: 'Infiniti', CADI: 'Cadillac', BUIC: 'Buick', CHRY: 'Chrysler', RAM: 'RAM', TESL: 'Tesla', VOLV: 'Volvo', AUDI: 'Audi', PONT: 'Pontiac', LINC: 'Lincoln', MITS: 'Mitsubishi' };
function cccCleanVeh(v) {
  if (!v) return '';
  const parts = String(v).trim().split(/\s+/), out = [];
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];
    if (i >= 3 && /\d\.\dl$|gasoline|diesel|hybrid|electric|injection|cylinder|cyl$|metallic|pearl|mica$|tricoat/i.test(w)) break;
    out.push(w);
    if (out.length >= 6) break;
  }
  if (out[1] && CCC_MAKES[out[1].toUpperCase()]) out[1] = CCC_MAKES[out[1].toUpperCase()];
  return out.join(' ');
}

// Header fields, shop labor rates and stated totals — read straight from the reconstructed text.
function parseCccMeta(text) {
  const t = String(text || ''), meta = { rates: {}, stated: {}, _pages: ((t.match(/\f/g) || []).length) + 1 };
  const grab = (re) => { const m = t.match(re); return m ? m[1].trim() : ''; };
  meta.ro = grab(/RO\s*(?:Number|#)?\s*:?\s*\t?\s*([0-9][0-9A-Za-z-]{2,})/i);
  meta.vin = (t.match(/\b[A-HJ-NPR-Z0-9]{17}\b/) || [''])[0];
  meta.veh = cccCleanVeh(grab(/(?:^|\n)((?:19|20)\d{2}\s+[A-Za-z][A-Za-z0-9].*?)(?:\t|\n|$)/));
  meta.cust = grab(/(?:^|\n)([A-Z][A-Z'’.-]+,\s*[A-Z][A-Za-z0-9'’.\- ]+?)\s*(?:\t|\n)/);
  meta.carrier = grab(/\t\s*([A-Z][A-Za-z .,'&\/-]*?(?:INSURANCE|MUTUAL|STANDARD|STATE FARM|TRAVELERS|GEICO|ALLSTATE|PROGRESSIVE|USAA|NATIONWIDE|FARMERS|LIBERTY|AMERICAN FAMILY)[A-Za-z .,'&\/-]*?)\s*\t/i);
  meta.claim = grab(/Claim\s*#?\s*:?\s*\t?\s*([0-9A-Za-z-]{4,})/i);
  const rate = (label) => { const m = t.match(new RegExp('Labor,?\\s*' + label + '\\s*\\t?\\s*\\$?([0-9]+(?:\\.[0-9]+)?)\\s*\\t', 'i')); return m ? parseFloat(m[1]) : null; };
  meta.rates.body = rate('Body'); meta.rates.refinish = rate('Refinish'); meta.rates.mech = rate('Mechanical'); meta.rates.frame = rate('Frame');
  meta.stated.parts = cccMoney(grab(/\nParts\s*\t[^\n]*?([\d,]+\.\d{2})\s*(?:\n|$)/i));
  meta.stated.materials = cccMoney(grab(/Material,?\s*Paint\s*\t?\s*\$?([\d,]+\.\d{2})/i));
  meta.stated.subtotal = cccMoney(grab(/\n\s*Subtotal\s*\t?\s*\$?([\d,]+\.\d{2})/i));
  meta.stated.tax = cccMoney(grab(/(?:Sales\s*Tax|Tax)\s*\t?\s*\$?([\d,]+\.\d{2})/i));
  meta.stated.total = cccMoney(grab(/Grand\s*Total\s*\t?\s*\$?([\d,]+\.\d{2})/i));
  return meta;
}

// Turn the reconstructed line-item table into structured lines. A single row can yield up to
// three lines: a part (sale price present), body/mechanical labor ("N.N Body"/"N.N Mech") and
// refinish (the trailing "Paint" hours). Section headers and non-operation rows are skipped.
function parseCccTable(text, rates) {
  rates = rates || {};
  const R = window.RECON, S = (R && R.getSettings) ? R.getSettings() : {};
  const bodyRate = rates.body || +S.rateLabor || 58, refRate = rates.refinish || +S.rateRefinish || bodyRate, mechRate = rates.mech || +S.rateMech || 125, frameRate = rates.frame || +S.rateFrame || 65;
  const items = [];
  String(text || '').split('\n').forEach(raw => {
    const t = raw.replace(/\f/g, '').trim(); if (!t) return;
    const m = t.match(/^(\d{1,3})\t([A-Z]\d{2,3})\t(.*)$/);   // <line#> <Ver e.g. E01> <rest>
    if (!m) return;
    const cols = m[3].split('\t').map(c => c.trim()).filter(x => x !== ''); if (!cols.length) return;
    const joined = cols.join(' ');
    const op = cccOp(cols[0]);
    if (cols.length <= 1 && /^[A-Z0-9 /&.-]+$/.test(joined) && !/\d\.\d/.test(joined) && !op) return;   // section header
    const bodyIdx = cols.findIndex(c => /^\(?-?\d+(\.\d+)?\)?\s+(Body|Mech|Frame|Struc|Elec|Diag|Glass)$/i.test(c));
    const priceIdx = cols.findIndex(c => /^\$?\d[\d,]*\.\d{2}[A-Z]?$/.test(c));
    const ptypeIdx = cols.findIndex(c => /^(A\/M|OEM|LKQ|Recy|Recon|Reblt|Reman|New|Used)$/i.test(c));
    const qtyIdx = cols.findIndex((c, i) => /^\d+$/.test(c) && i < (priceIdx < 0 ? 99 : priceIdx));
    const laborTok = bodyIdx >= 0 ? cols[bodyIdx] : null, priceTok = priceIdx >= 0 ? cols[priceIdx] : null, ptype = ptypeIdx >= 0 ? cols[ptypeIdx] : null, qtyTok = qtyIdx >= 0 ? cols[qtyIdx] : null;
    let paintTok = null;
    for (let i = cols.length - 1; i >= 0; i--) { if (i === bodyIdx || i === priceIdx || i === ptypeIdx || i === qtyIdx) continue; if (/^\(?-?\d+(\.\d+)?\)?$/.test(cols[i])) { paintTok = cols[i]; break; } }
    const dp = [];
    cols.forEach((c, i) => { if (i === qtyIdx || i === priceIdx || i === ptypeIdx || i === bodyIdx) return; if (c === paintTok && /^\(?-?\d/.test(c)) return; if (i === 0 && op) return; dp.push(c); });
    const desc = dp.join(' ').replace(/\s+/g, ' ').trim();
    if (priceTok != null) { const sale = cccNum(priceTok), q = qtyTok ? cccNum(qtyTok) : 1, qq = (isFinite(q) && q > 0) ? q : 1; if (isFinite(sale)) items.push({ cat: 'part', op: 'Repl', desc: (desc || 'Part') + (ptype ? ' (' + ptype + ')' : ''), units: qq, rate: sale / qq, cost: 0 }); }
    if (laborTok != null) { const h = cccNum(laborTok); if (isFinite(h) && h !== 0) { const isMech = /mech/i.test(laborTok), isFrame = /frame|struc/i.test(laborTok); items.push({ cat: 'labor', op: op || 'Rep', desc: desc || cols[0], units: h, rate: isMech ? mechRate : isFrame ? frameRate : bodyRate, cost: 0 }); } }
    if (paintTok != null) { const h = cccNum(paintTok); if (isFinite(h) && h !== 0) { const isBlend = /blend/i.test(cols[0]); items.push({ cat: 'refinish', op: isBlend ? 'Blnd' : (op === 'Add' ? 'Add' : 'Refn'), desc: desc || cols[0], units: h, rate: refRate, cost: 0 }); } }
  });
  return items;
}

async function parseEstimatePdf(text, onProgress) {
  const meta = parseCccMeta(text);
  // Deterministic first: a reconstructed CCC ONE / Mitchell / Audatex column table parses
  // exactly (every op, both hour columns, real part prices) with no AI round-trip — so the
  // import reconciles against the document's own totals, and works even when AI is offline.
  const table = parseCccTable(text, meta.rates);
  if (table.length >= 4) { table._meta = meta; table._pagesRead = meta._pages; table._pagesTotal = meta._pages; table._truncated = false; table._deterministic = true; return table; }
  // Fallback: free-form / non-tabular estimate → chunked AI parse.
  if (!window.claude || !window.claude.complete) throw new Error(PDF_UNAVAILABLE_MSG);
  const { chunks, pagesRead, pagesTotal } = chunkEstimateText(text, PDF_CHUNK_CHARS, PDF_MAX_CHARS);
  const out = [];
  for (let ci = 0; ci < chunks.length; ci++) {
    if (onProgress) { try { onProgress(ci + 1, chunks.length); } catch (e) {} }
    const prompt = [
    'You parse a vehicle repair estimate into structured line items.',
    'Output ONE line per operation, pipe-delimited, in this exact column order — NO header row, NO prose, NO markdown, NO blank lines:',
    'cat|op|desc|units|rate|cost|panel',
    'Category guide (cat column): R&I / R&R / body repair labor = "labor"; refinish, paint & blend = "refinish"; mechanical labor (scans, calibrations, alignments) = "labor"; replacement parts = "part"; outside vendor work (tow, tint, glass sublet, PDR) = "sublet". Do NOT emit shop-supplies, paint-materials or misc-supplies lines — materials are auto-calculated from the shop\u2019s Materials setting.',
    'op examples: "R&I","R&R","Refn","Blnd","Rep","Mech","Sub".',
    'units: labor/refinish = hours; part = quantity; sublet = 1.',
    'rate: labor/refinish = dollars-per-hour; part = per-unit sale price; sublet = the line total in dollars.',
    'cost: for part & sublet, the shop\u2019s cost in dollars if shown (else 0); for labor/refinish always 0.',
    'panel: the vehicle area the line belongs to, one of: ' + ESB_PANELS.join(', ') + ' — or leave the column empty for mechanical / non-panel work.',
    'desc must not contain a pipe character. Keep it compact. Omit tax, subtotals and grand totals — only individual operations.',
    'Estimate text:',
    '"""', chunks[ci], '"""',
    ].join('\n');
    const raw = await window.claude.complete({ messages: [{ role: 'user', content: prompt }] });
    parsePipeLines(raw).forEach(l => out.push(l));
  }
  if (!out.length) throw new Error('Could not read line items from this PDF');
  out._meta = meta;
  out._pagesRead = pagesRead;
  out._pagesTotal = pagesTotal;
  out._truncated = pagesRead < pagesTotal;
  return out;
}

// Parse the pipe-delimited operation list the model returns. Tolerant of markdown
// fences, a stray header row, blank lines, and extra pipes inside the description.
function parsePipeLines(raw) {
  if (!raw) return [];
  const out = [];
  String(raw).replace(/```[a-z]*/gi, '').replace(/```/g, '').split(/\r?\n/).forEach(ln => {
    const line = ln.trim();
    if (!line || line.indexOf('|') < 0) return;
    const p = line.split('|').map(s => s.trim());
    if (p.length < 6) return;
    const cat = p[0].toLowerCase();
    if (!['labor', 'refinish', 'part', 'sublet'].includes(cat)) return;   // skips a header row too
    const panel = p.length >= 7 ? p[p.length - 1] : '';
    const cost = p[p.length - 2], rate = p[p.length - 3], units = p[p.length - 4];
    const desc = p.slice(2, p.length - 4).join(' ').replace(/\s+/g, ' ').trim();
    out.push({ cat, op: p[1], desc, units, rate, cost, panel: panel || null });
  });
  return out;
}

function normalizePdfLine(p, i) {
  const ALLOWED = ['labor', 'refinish', 'part', 'sublet'];
  const cat = ALLOWED.includes(p && p.cat) ? p.cat : 'labor';
  const defOp = { labor: 'Rep', refinish: 'Refn', part: 'Repl', sublet: 'Sub' }[cat];
  let op = String((p && p.op) || '').trim();
  if (!op || op.length > 5 || op.toLowerCase() === cat) op = defOp;
  let units = Number(p && p.units);
  if (!isFinite(units) || units === 0) units = 1;   // allow negatives (CCC overlap / deduct lines)
  let rate = Number(p && p.rate);
  if (!isFinite(rate) || rate < 0) rate = (cat === 'part' || cat === 'sublet') ? 0 : (EST_RATES[cat] || 0);
  let cost = Number(p && p.cost);
  if (!isFinite(cost) || cost < 0) cost = 0;
  // A part's SALE price is on the estimate; its cost is not. Assume the shop's standard parts
  // cost so GP is realistic instead of a nonsensical ~100% margin. Editable per line on the ticket.
  let assumedCost = false;
  if (cat === 'part' && cost === 0 && rate > 0) { cost = round2(rate * partsCostRatio()); assumedCost = true; }
  let panel = (p && typeof p.panel === 'string') ? p.panel.trim().slice(0, 24) : null;
  if (panel) { const hit = ESB_PANELS.find(x => x.toLowerCase() === panel.toLowerCase()); panel = hit || panel; }
  return esbUpgradeLine({
    id: 'P' + Date.now().toString(36) + '_' + i,
    cat,
    op: op.slice(0, 6),
    desc: String((p && p.desc) || '').slice(0, 80),
    units: round2(units),
    rate: round2(rate),
    cost: round2(cost),
    _assumedCost: assumedCost,
    unitLabel: CAT_META[cat].unit,
    panel: panel || null,
  });
}

function loadEstimate(job) {
  try {
    const s = localStorage.getItem('recon-est-' + job.ro);
    if (s) return JSON.parse(s).map(esbUpgradeLine);
  } catch (e) {}
  // No stored lines → empty ticket. Never fabricate demo line items on a real job.
  return [];
}

/* ================================ builder UI ================================ */

function EsbServiceRail({ active, totals, onPick }) {
  return (
    <div className="esb-svcs">
      {ESB_SERVICES.map(s => {
        const amt = totals[s.id] || 0;
        return (
          <button key={s.id} type="button"
            className={'esb-svc' + (active === s.id ? ' sel' : '') + (amt > 0 ? ' has' : '')}
            onClick={() => onPick(s.id)}>
            <span className="esb-svc-ic"><Icon name={s.icon} size={21} sw={1.5} /></span>
            <span className="esb-svc-n">{s.name}</span>
            <span className="esb-svc-amt">{amt > 0 ? usd(amt) : '—'}</span>
          </button>
        );
      })}
    </div>
  );
}

function EsbPanelStrip({ active, counts, onPick }) {
  return (
    <div className="esb-panels">
      {ESB_PANELS.map(p => (
        <button key={p} type="button" className={'esb-panel-chip' + (p === active ? ' sel' : '')} onClick={() => onPick(p)}>
          {p}{counts[p] ? <span className="pc-n">{counts[p]}</span> : null}
        </button>
      ))}
    </div>
  );
}

function EsbOpChip({ op, kind, line, onToggle, onBump }) {
  const hourly = op.h != null;
  const m = ESB_KIND[kind];
  const rate = hourly ? (esbRates()[m.rate] || 0) : 0;
  return (
    <div role="button" tabIndex={0}
      className={'esb-op' + (line ? ' on' : '')}
      onClick={() => onToggle(kind, op)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(kind, op); } }}>
      <span className="esb-op-name">{op.name}</span>
      {!line
        ? <span className="esb-op-preset">{hourly ? op.h.toFixed(1) + ' hr · ' + usd(Math.round(op.h * rate)) : usd(op.p) + (op.qty ? ' each' : '')}</span>
        : <span className="esb-op-ctl" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="esb-step" onClick={() => onBump(line, -1)}>−</button>
            <b>{line.flat ? '× ' + line.units : Number(line.units).toFixed(1) + ' hr'}</b>
            <button type="button" className="esb-step" onClick={() => onBump(line, +1)}>+</button>
            <em className="ctl-amt">{usd(lineAmt(line))}</em>
          </span>}
      {line ? <span className="esb-op-check"><Icon name="check" size={12} sw={2.4} /></span> : null}
    </div>
  );
}

function EsbPartsForm({ panel, onAdd }) {
  const [desc, setDesc] = React.useState('');
  const [pn, setPn] = React.useState('');
  const [qty, setQty] = React.useState(1);
  const [sale, setSale] = React.useState('');
  const [cost, setCost] = React.useState('');
  const amt = Math.max(1, Math.round(+qty || 1)) * (+sale || 0);
  const submit = () => {
    if (!desc.trim() || !(+sale > 0)) { reconToast('Part needs a description and a sale price'); return; }
    onAdd({ desc: desc.trim(), pn: pn.trim(), units: Math.max(1, Math.round(+qty || 1)), rate: round2(+sale), cost: round2(+cost || 0) });
    setDesc(''); setPn(''); setQty(1); setSale(''); setCost('');
  };
  const onKey = (e) => { if (e.key === 'Enter') submit(); };
  return (
    <div className="esb-form" onKeyDown={onKey}>
      <div className="esb-f" style={{ gridColumn: 'span 3' }}>
        <label>Description</label>
        <input value={desc} placeholder="Bumper Cover (OEM)" onChange={e => setDesc(e.target.value)} />
      </div>
      <div className="esb-f" style={{ gridColumn: 'span 3' }}>
        <label>Part #</label>
        <input value={pn} placeholder="04715-TK8-A90ZZ" onChange={e => setPn(e.target.value)} />
      </div>
      <div className="esb-f n" style={{ gridColumn: 'span 2' }}>
        <label>Qty</label>
        <input type="number" min="1" step="1" value={qty} onChange={e => setQty(e.target.value)} />
      </div>
      <div className="esb-f n" style={{ gridColumn: 'span 2' }}>
        <label>Sale $ each</label>
        <input type="number" min="0" value={sale} placeholder="0.00" onChange={e => setSale(e.target.value)} />
      </div>
      <div className="esb-f n" style={{ gridColumn: 'span 2' }}>
        <label>Cost $ each</label>
        <input type="number" min="0" value={cost} placeholder="0.00" onChange={e => setCost(e.target.value)} />
      </div>
      <div className="esb-form-foot">
        <button type="button" className="btn-primary" onClick={submit}><Icon name="plus" size={13} /> Add to {panel}</button>
        <span className="esb-form-amt">{amt > 0 ? usd(amt) : ''}</span>
      </div>
    </div>
  );
}

function EsbMiscForm({ onAdd }) {
  const [desc, setDesc] = React.useState('');
  const [amt, setAmt] = React.useState('');
  const submit = () => {
    if (!desc.trim() || !(+amt > 0)) { reconToast('Give the line a description and an amount'); return; }
    onAdd({ desc: desc.trim(), rate: round2(+amt) });
    setDesc(''); setAmt('');
  };
  return (
    <div className="esb-form" onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}>
      <div className="esb-f" style={{ gridColumn: 'span 4' }}>
        <label>Description</label>
        <input value={desc} placeholder="Storage fee, tow-in, key cut…" onChange={e => setDesc(e.target.value)} />
      </div>
      <div className="esb-f n" style={{ gridColumn: 'span 2' }}>
        <label>Amount $</label>
        <input type="number" min="0" value={amt} placeholder="0.00" onChange={e => setAmt(e.target.value)} />
      </div>
      <div className="esb-form-foot">
        <button type="button" className="btn-primary" onClick={submit}><Icon name="plus" size={13} /> Add line</button>
      </div>
    </div>
  );
}

const ESB_TAG_CLASS = { ri: 't-ri', paint: 't-paint', parts: 't-parts', mech: 't-mech', pdr: 't-pdr' };
/* op codes you can cycle through by tapping the tag, per line kind */
const ESB_OP_CYCLE = {
  ri: ['R&R', 'R&I'],
  paint: ['Refn', 'Blnd'],
  body: ['Rep', 'R&R', 'R&I'],
};
function esbNextOp(l) {
  const cyc = ESB_OP_CYCLE[l.kind];
  if (!cyc) return null;
  const i = cyc.indexOf(l.op);
  return cyc[(i + 1) % cyc.length];
}

function esbTicketGroups(lines) {
  const g = [];
  const used = new Set();
  const push = (name, ls) => { if (ls.length) { ls.forEach(l => used.add(l.id)); g.push({ name, ls }); } };
  ESB_PANELS.forEach(p => push(p, lines.filter(l => l.panel === p)));
  const canon = new Set(ESB_PANELS);
  [...new Set(lines.filter(l => l.panel && !canon.has(l.panel)).map(l => l.panel))]
    .forEach(p => push(p, lines.filter(l => l.panel === p)));
  ESB_SERVICES.forEach(s => push(s.name, lines.filter(l => !used.has(l.id) && !l.panel && l.svc === s.id)));
  push('Other', lines.filter(l => !used.has(l.id)));
  return g;
}

function EsbTicketLine({ l, onUpdate, onBump, onRemove }) {
  const hourly = !l.flat;
  const showCost = l.cat === 'part' || l.cat === 'sublet';
  const nextOp = esbNextOp(l);
  return (
    <div className="esb-tl">
      <div className="esb-tl-r1">
        {nextOp
          ? <button type="button" className={'esb-tag esb-tag-btn ' + (ESB_TAG_CLASS[l.svc] || '')}
              title={'Tap to switch to ' + nextOp} onClick={() => onUpdate(l.id, { op: nextOp })}>{l.op}</button>
          : <span className={'esb-tag ' + (ESB_TAG_CLASS[l.svc] || '')}>{l.op}</span>}
        <input className="esb-tl-desc" value={l.desc} placeholder="Describe…" onChange={e => onUpdate(l.id, { desc: e.target.value })} />
        <span className="esb-tl-amt">{usd(lineAmt(l))}</span>
        <button type="button" className="esb-tl-x" title="Remove line" onClick={() => onRemove(l.id)}>×</button>
      </div>
      <div className="esb-tl-r2">
        <button type="button" className="esb-step" onClick={() => onBump(l, -1)}>−</button>
        <span className="esb-tl-units">{hourly ? Number(l.units).toFixed(1) : l.units}</span>
        <button type="button" className="esb-step" onClick={() => onBump(l, +1)}>+</button>
        <span>{hourly ? 'hr @ $' : (l.unitLabel === 'qty' ? '× $' : '@ $')}</span>
        <input className="esb-mini" type="number" value={l.rate} onChange={e => onUpdate(l.id, { rate: e.target.value })} />
        {hourly ? <span>/hr</span> : null}
        {showCost ? <span style={{ marginLeft: 6 }}>cost $</span> : null}
        {showCost ? <input className="esb-mini" type="number" value={l.cost == null ? 0 : l.cost} onChange={e => onUpdate(l.id, { cost: e.target.value })} /> : null}
        {l.pn ? <span style={{ marginLeft: 'auto' }}>#{l.pn}</span> : null}
      </div>
    </div>
  );
}

/* ---------- printable / insurer-facing estimate document ----------
   Turns the working ticket into a clean single-sheet estimate the shop can
   print or save as PDF, and makes "submitted to insurer" a real in-product
   act (snapshots the total via markSubmitted). Reachable from the sheet. */
function EstimatePrintView({ job, lines, onClose }) {
  const R = window.RECON;
  const s = (R && R.getSettings) ? R.getSettings() : {};
  const shopName = (s.shopName || 'RECON').trim() || 'RECON';
  const estimator = (s.estimator || 'Estimator').trim() || 'Estimator';
  const carrier = job.carrier || 'Customer Pay';
  const isInsurance = carrier && carrier !== 'Customer Pay';

  const [sub, setSub] = React.useState(() => (R && R.submittedInfo) ? R.submittedInfo(job.ro) : null);

  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const groups = esbTicketGroups(lines);
  const svcTotals = {};
  ESB_SERVICES.forEach(sv => { svcTotals[sv.id] = lines.filter(l => l.svc === sv.id).reduce((a, l) => a + lineAmt(l), 0); });
  const bd = R.gpBreakdown(lines);
  const materials = bd.materials;
  const subtotal = bd.revenue;
  const partsTotal = lines.filter(l => l.cat === 'part').reduce((a, l) => a + lineAmt(l), 0);
  const taxPct = taxRatePct();
  const tax = Math.round((partsTotal + materials) * (taxPct / 100));
  const total = subtotal + tax;
  const deductible = loadDeductible(job.ro);

  const fmtDate = (ts) => new Date(ts).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const today = fmtDate(Date.now());

  const vehBits = [];
  if (job.color && job.color !== '—') vehBits.push(job.color);
  if (job.vin && job.vin !== '—') vehBits.push('VIN ' + job.vin);

  const qtyCell = (l) => {
    if (l.cat === 'labor' || l.cat === 'refinish') return Number(l.units).toFixed(1) + ' hr';
    if (l.cat === 'part') return String(Number(l.units) || 1);
    return '—';
  };
  const rateCell = (l) => {
    if (l.cat === 'labor' || l.cat === 'refinish') return usd(l.rate) + '/hr';
    if (l.cat === 'part') return usd(l.rate);
    return '—';
  };

  const submit = () => {
    R.markSubmitted(job.ro, total);
    if (window.reconRefresh) reconRefresh();
    setSub(R.submittedInfo ? R.submittedInfo(job.ro) : { total, at: Date.now() });
    reconToast('Estimate submitted to ' + carrier + ' · ' + usd(total));
  };

  const changedSinceSub = sub != null && sub.total !== total;

  return (
    <div className="est-print-overlay" onClick={onClose}>
      <div className="est-print-shell" onClick={(e) => e.stopPropagation()}>
        <div className="epv-bar no-print">
          <div className="epv-bar-l">
            <span className="eyebrow">Estimate preview</span>
            <span className="epv-bar-sub">{sub ? (changedSinceSub ? 'Changed since last submission' : 'Submitted ' + fmtDate(sub.at)) : (isInsurance ? 'Not yet submitted' : 'Customer pay')}</span>
          </div>
          <div className="epv-bar-actions">
            <button className="btn-flat" onClick={onClose}>Close</button>
            {isInsurance &&
              <button className="btn-flat" onClick={submit} title={'Record this estimate as sent to ' + carrier}>
                <Icon name="mail" size={14} />{sub ? 'Re-mark submitted' : 'Mark submitted to ' + carrier}
              </button>}
            <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" size={14} />Print / Save PDF</button>
          </div>
        </div>

        <div className="est-print">
          <header className="epv-head">
            <div className="epv-shop">
              <div className="epv-shop-name">{shopName}</div>
              <div className="epv-shop-tag">Collision Repair Estimate</div>
            </div>
            <div className="epv-doc-meta">
              <div><span>Date</span><b>{today}</b></div>
              <div><span>Estimator</span><b>{estimator}</b></div>
              {job.roNum ? <div><span>RO&nbsp;#</span><b className="mono">{job.roNum}</b></div> : null}
            </div>
          </header>

          <div className="epv-parties">
            <div className="epv-party">
              <div className="epv-party-l">Customer</div>
              <div className="epv-party-v">{job.cust}</div>
            </div>
            <div className="epv-party">
              <div className="epv-party-l">Vehicle</div>
              <div className="epv-party-v">{job.veh}</div>
              {vehBits.length ? <div className="epv-party-x">{vehBits.join(' · ')}</div> : null}
            </div>
            <div className="epv-party">
              <div className="epv-party-l">{isInsurance ? 'Insurer' : 'Pay type'}</div>
              <div className="epv-party-v">{carrier}</div>
              {isInsurance && job.claim && job.claim !== '—' ? <div className="epv-party-x">Claim {job.claim}</div> : null}
            </div>
          </div>

          {lines.length ? (
            <table className="epv-table">
              <thead>
                <tr>
                  <th className="epv-c-op">Op</th>
                  <th>Description</th>
                  <th className="epv-c-num">Qty</th>
                  <th className="epv-c-num">Rate</th>
                  <th className="epv-c-num">Amount</th>
                </tr>
              </thead>
              {groups.map(g => (
                <tbody key={g.name}>
                  <tr className="epv-grp"><td colSpan={5}>{g.name}</td></tr>
                  {g.ls.map(l => (
                    <tr key={l.id}>
                      <td className="epv-c-op mono">{l.op}</td>
                      <td>{l.desc || '—'}{l.panel ? <span className="epv-panel"> · {l.panel}</span> : null}</td>
                      <td className="epv-c-num mono">{qtyCell(l)}</td>
                      <td className="epv-c-num mono">{rateCell(l)}</td>
                      <td className="epv-c-num mono">{usd(lineAmt(l))}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          ) : <div className="epv-empty">No line items on this estimate yet.</div>}

          <div className="epv-totals">
            {ESB_SERVICES.filter(sv => svcTotals[sv.id] > 0).map(sv => (
              <div key={sv.id} className="epv-trow"><span>{sv.name}</span><b className="mono">{usd(svcTotals[sv.id])}</b></div>
            ))}
            {materials > 0 ? <div className="epv-trow"><span>Shop supplies</span><b className="mono">{usd(materials)}</b></div> : null}
            <div className="epv-trow epv-sub"><span>Subtotal</span><b className="mono">{usd(subtotal)}</b></div>
            <div className="epv-trow epv-muted"><span>Tax · {taxPct.toFixed(1)}% (parts &amp; materials)</span><b className="mono">{usd(tax)}</b></div>
            <div className="epv-trow epv-grand"><span>Estimate total</span><b className="mono">{usd(total)}</b></div>
            {deductible > 0 ? <div className="epv-trow epv-muted"><span>Less deductible (customer pays)</span><b className="mono">−{usd(deductible)}</b></div> : null}
            {deductible > 0 ? <div className="epv-trow epv-grand"><span>{isInsurance ? 'Insurer pays' : 'Balance due'}</span><b className="mono">{usd(Math.max(0, total - deductible))}</b></div> : null}
          </div>

          <footer className="epv-foot">
            <div className="epv-status">
              {sub
                ? (changedSinceSub
                    ? 'Submitted to ' + carrier + ' on ' + fmtDate(sub.at) + ' at ' + usd(sub.total) + ' — now ' + usd(total) + '; resubmit as a supplement.'
                    : 'Submitted to ' + carrier + ' on ' + fmtDate(sub.at) + ' at ' + usd(sub.total) + '.')
                : (isInsurance ? 'Not yet submitted to ' + carrier + '.' : 'Customer-pay estimate.')}
            </div>
            <div className="epv-fine">Estimate only. Additional damage found during teardown may require a supplement. Prices valid 30 days from the date above.</div>
          </footer>
        </div>
      </div>
    </div>
  );
}

function EstimateSheet({ job, onClose }) {
  const R = window.RECON;
  // Profit Finder suggestions for this estimate come from the shared selector.
  const finding = R.getFindings().find(p => p.ro === job.ro);
  const [lines, setLines] = React.useState(() => loadEstimate(job));
  const [svc, setSvc] = React.useState('ri');
  const [panel, setPanel] = React.useState('Front Bumper');
  const [dirty, setDirty] = React.useState(false);
  const fileRef = React.useRef(null);
  const [importing, setImporting] = React.useState(false);
  const [importMsg, setImportMsg] = React.useState('');
  const [pendingImport, setPendingImport] = React.useState(null); // { lines, file } — awaiting Replace/Append/Cancel
  const [showPrint, setShowPrint] = React.useState(false);
  const [confirmClose, setConfirmClose] = React.useState(false);
  const [estMeta, setEstMeta] = React.useState(() => loadEstMeta(job.ro));
  const [deductible, setDeductible] = React.useState(() => { const d = loadDeductible(job.ro); return d ? String(d) : ''; });

  // Dirty-close guard: Esc / backdrop / Close never drop unsaved edits silently.
  const uiRef = React.useRef({});
  uiRef.current = { dirty, showPrint, pendingImport: !!pendingImport, confirmClose };
  const requestClose = () => { if (dirty) setConfirmClose(true); else onClose(); };
  React.useEffect(() => {
    const k = (e) => {
      if (e.key !== 'Escape') return;
      const st = uiRef.current;
      if (st.showPrint || st.pendingImport || st.confirmClose) return;
      if (st.dirty) setConfirmClose(true); else onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const svcDef = ESB_SERVICES.find(s => s.id === svc) || ESB_SERVICES[0];
  const svcTotals = {};
  ESB_SERVICES.forEach(s => { svcTotals[s.id] = lines.filter(l => l.svc === s.id).reduce((a, l) => a + lineAmt(l), 0); });
  const panelCounts = {};
  lines.forEach(l => { if (l.panel && l.svc === svc) panelCounts[l.panel] = (panelCounts[l.panel] || 0) + 1; });

  /* ---- mutations ---- */
  const mutate = (fn) => { setDirty(true); setLines(fn); };
  const updateLine = (id, patch) => mutate(ls => ls.map(l => l.id === id ? { ...l, ...patch } : l));
  const removeLine = (id) => mutate(ls => ls.filter(l => l.id !== id));
  const bumpLine = (l, dir) => {
    const step = l.flat ? 1 : 0.1;
    const min = l.flat ? 1 : 0.1;
    const next = round2(Math.max(min, (Number(l.units) || 0) + dir * step));
    updateLine(l.id, { units: next });
  };
  const findOpLine = (kind, okey, pnl) =>
    lines.find(l => l.kind === kind && l.okey === okey && okey != null && (l.panel || null) === (pnl || null));
  const toggleOp = (kind, opDef) => {
    const pnl = svcDef.mode === 'panel' ? panel : null;
    const ex = findOpLine(kind, opDef.k, pnl);
    if (ex) { removeLine(ex.id); return; }
    mutate(ls => [...ls, esbMakeLine(kind, pnl, opDef)]);
  };
  const addCustom = (kind) => {
    const pnl = svcDef.mode === 'panel' ? panel : null;
    mutate(ls => [...ls, esbMakeLine(kind, pnl, { k: null, name: '', h: 1.0 })]);
    reconToast('Custom line added — name it in the ticket');
  };
  const addPart = (p) => {
    mutate(ls => [...ls, {
      id: esbId(), svc: 'parts', kind: 'part', okey: null, panel,
      cat: 'part', op: 'Repl', desc: p.desc, pn: p.pn || '',
      units: p.units, rate: p.rate, cost: p.cost, unitLabel: 'qty', flat: true,
    }]);
    reconToast(p.desc + ' added to ' + panel);
  };
  const addMisc = (m) => {
    mutate(ls => [...ls, {
      id: esbId(), svc: 'misc', kind: 'misc', okey: null, panel: null,
      cat: 'sublet', op: 'Misc', desc: m.desc, units: 1, rate: m.rate, cost: 0, unitLabel: '', flat: true,
    }]);
  };
  const addSuggestion = (flag) => {
    const id = R.pfLineId(flag.key || flag.rule);
    if (lines.some(l => l.id === id)) return;
    mutate(ls => [...ls, flagLine(flag)]);
  };

  /* ---- PDF import ---- */
  const onPdf = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { reconToast('Please choose a PDF file'); return; }
    try {
      setImporting(true); setImportMsg('Reading ' + file.name + '…');
      const text = await extractPdfText(file);
      if (!text || text.length < 20) throw new Error('No readable text in this PDF (it may be a scanned image)');
      setImportMsg('Extracting line items…');
      const parsed = await parseEstimatePdf(text, (part, total) => {
        setImportMsg(total > 1 ? ('Reading estimate · part ' + part + ' of ' + total + '…') : 'Extracting line items…');
      });
      const newLines = parsed.map(normalizePdfLine).filter(l => l.desc || l.rate);
      if (!newLines.length) throw new Error('No line items found');
      setImporting(false); setImportMsg('');
      const pm = parsed._meta || {};
      const recon = (pm.stated && pm.stated.total != null) ? { stated: pm.stated, rates: pm.rates || null, source: file.name, at: Date.now() } : null;
      const warn = parsed._truncated
        ? ('This estimate is long — only the first ' + parsed._pagesRead + ' of ' + parsed._pagesTotal + ' pages were read, so later lines may be missing.')
        : '';
      // If the ticket already has lines, never clobber silently — ask first.
      if (lines.length) {
        setPendingImport({ lines: newLines, file: file.name, warn, meta: recon });
      } else {
        if (warn) reconToast(warn);
        applyImport(newLines, 'replace', recon);
      }
    } catch (err) {
      setImporting(false); setImportMsg('');
      const msg = (err && err.message) ? err.message : 'could not read PDF';
      reconToast(msg === PDF_UNAVAILABLE_MSG ? msg : ('Import failed · ' + msg));
    }
  };

  // Commit an import — 'replace' rebuilds the ticket, 'append' adds to existing lines. Persists only here.
  const applyImport = (newLines, mode, meta) => {
    const next = mode === 'append' ? [...lines, ...newLines] : newLines;
    setLines(next);
    persistEstimate(job, next);
    const m = (meta !== undefined) ? meta : (pendingImport ? pendingImport.meta : null);
    saveEstMeta(job.ro, m); setEstMeta(m || null);
    if (R.logActivity) R.logActivity(job.ro, { type: 'estimate', icon: 'invoice', label: (mode === 'append' ? 'Estimate appended from PDF · +' : 'Estimate rebuilt from PDF · ') + newLines.length + ' lines' });
    if (window.reconRefresh) reconRefresh();
    setDirty(false);
    setPendingImport(null);
    reconToast(mode === 'append'
      ? ('Appended ' + newLines.length + ' lines from PDF · ' + next.length + ' total')
      : ('Estimate rebuilt from PDF · ' + newLines.length + ' lines saved'));
  };

  /* ---- totals (shared cost-based GP engine) ---- */
  const catTotal = (c) => lines.filter(l => l.cat === c).reduce((a, l) => a + lineAmt(l), 0);
  const bd = R.gpBreakdown(lines);
  const materials = bd.materials;
  const subtotal = bd.revenue;
  const taxBase = catTotal('part') + materials;
  const tax = Math.round(taxBase * (taxRatePct() / 100));
  const total = subtotal + tax;
  const gp = bd.gp;
  const gpPctV = subtotal ? gp / subtotal * 100 : 0;
  // Deductible = the customer's out-of-pocket portion on an insurance job; the insurer
  // pays the rest. Purely a who-pays-what split — it doesn't change revenue or GP.
  const isInsurance = job.carrier && job.carrier !== 'Customer Pay';
  const deductNum = Math.max(0, +deductible || 0);
  const updateDeductible = (v) => { setDeductible(v); saveDeductible(job.ro, +v || 0); };

  // Print/PDF persists first, so the printed sheet — and any "Mark submitted"
  // snapshot taken from it — reflect exactly what's saved on the ticket.
  const openPrint = () => {
    persistEstimate(job, lines);
    if (window.reconRefresh) reconRefresh();
    setDirty(false);
    setShowPrint(true);
  };

  const save = () => {
    persistEstimate(job, lines);
    if (window.reconRefresh) reconRefresh();
    reconToast('Estimate saved · ' + (job.roNum || job.veh) + ' · ' + usd(total));
    onClose();
  };

  // Suggested = flags not dismissed and not already on the CURRENT ticket (checking
  // live `lines` reflects unsaved adds/removes immediately). Keyed by the stable rule
  // key, so a suggestion stays matched to its flag across estimate edits.
  const unusedFlags = finding ? finding.flags.filter(f => !f.dismissed && !lines.some(l => l.id === R.pfLineId(f.key))) : [];
  const groups = esbTicketGroups(lines);
  const rates = esbRates();

  /* ---- picker column per service mode ---- */
  const kindSecLabel = (kind) =>
    kind === 'paint' ? 'Refinish · $' + rates.refinish + '/hr'
    : kind === 'body' ? 'Bodywork · $' + rates.labor + '/hr'
    : kind === 'ri' ? 'Operations · $' + rates.labor + '/hr'
    : kind === 'mech' ? 'Operations · $' + rates.mech + '/hr'
    : kind === 'frame' ? 'Operations · $' + rates.frame + '/hr'
    : kind === 'pdr' ? 'Severity · flat per panel'
    : 'Services · flat priced';

  const opsGrid = (kind, pnl) => (
    <div className="esb-ops">
      {esbOpsFor(kind, pnl).map(op => (
        <EsbOpChip key={op.k} op={op} kind={kind}
          line={findOpLine(kind, op.k, pnl)}
          onToggle={toggleOp} onBump={bumpLine} />
      ))}
      {(kind === 'ri' || kind === 'body' || kind === 'paint' || kind === 'mech' || kind === 'frame') ?
        <div role="button" tabIndex={0} className="esb-op esb-op-custom" onClick={() => addCustom(kind)}
          onKeyDown={(e) => { if (e.key === 'Enter') addCustom(kind); }}>
          <Icon name="plus" size={13} />Custom line
        </div> : null}
    </div>
  );

  return (
    <>
    <div className="est-overlay" onClick={requestClose}>
      <div className="est-sheet esb-sheet" onClick={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="est-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="eyebrow">Estimate{job.roNum ? ' · ' + job.roNum : ''}</div>
            <div className="est-veh">{job.veh}</div>
            <div className="est-meta">{job.cust} · {job.carrier}{onFile(job.color) ? ' · ' + job.color : ''}</div>
          </div>
          <div className="est-head-total esb-grand">
            <div className="eht-v mono">{usd(total)}</div>
            <div className="eht-l">grand total · {lines.length} lines · {pct(gpPctV)} GP</div>
          </div>
          <button className="btn-flat est-import" onClick={() => fileRef.current && fileRef.current.click()} disabled={importing} title="Import a PDF estimate and auto-fill the ticket">
            <Icon name="invoice" size={14} />Import PDF
          </button>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" style={{ display: 'none' }} onChange={onPdf} />
          <button className="modal-x" onClick={requestClose} style={{ alignSelf: 'flex-start' }}>×</button>
        </div>

        {importing &&
          <div className="est-importing">
            <div className="est-importing-box">
              <span className="est-spinner" />
              <div>
                <div className="est-importing-t">Importing estimate</div>
                <div className="est-importing-s">{importMsg}</div>
              </div>
            </div>
          </div>}

        {pendingImport &&
          <div className="est-importing" onClick={() => setPendingImport(null)}>
            <div className="est-confirm" onClick={(e) => e.stopPropagation()}>
              <div className="est-confirm-t">Import into an existing ticket?</div>
              <div className="est-confirm-s">
                This ticket has <strong>{lines.length} line{lines.length === 1 ? '' : 's'}</strong>.
                The PDF has <strong>{pendingImport.lines.length} line{pendingImport.lines.length === 1 ? '' : 's'}</strong>.
                Replacing discards your current lines.
              </div>
              {pendingImport.warn &&
                <div className="est-confirm-warn"><Icon name="alert" size={13} />{pendingImport.warn}</div>}
              <div className="est-confirm-actions">
                <button className="btn-flat" onClick={() => setPendingImport(null)}>Cancel</button>
                <button className="btn-flat" onClick={() => applyImport(pendingImport.lines, 'append')}>Append lines</button>
                <button className="btn-danger" onClick={() => applyImport(pendingImport.lines, 'replace')}>Replace ticket</button>
              </div>
            </div>
          </div>}

        {confirmClose &&
          <div className="est-importing" onClick={() => setConfirmClose(false)}>
            <div className="est-confirm" onClick={(e) => e.stopPropagation()}>
              <div className="est-confirm-t">Discard unsaved changes?</div>
              <div className="est-confirm-s">This estimate has unsaved edits. Save them before closing, or discard to lose them.</div>
              <div className="est-confirm-actions">
                <button className="btn-flat" onClick={() => setConfirmClose(false)}>Keep editing</button>
                <button className="btn-danger" onClick={() => { setConfirmClose(false); onClose(); }}>Discard</button>
                <button className="btn-primary" onClick={() => { setConfirmClose(false); save(); }}>Save &amp; close</button>
              </div>
            </div>
          </div>}

        <div className="esb-body">
          {/* 1 · services */}
          <EsbServiceRail active={svc} totals={svcTotals} onPick={setSvc} />

          {/* 2 · picker */}
          <div className="esb-picker">
            <div className="esb-picker-head">
              <span className="esb-picker-t">{svcDef.name}</span>
              {svcTotals[svc] > 0 && <span className="esb-picker-sum">{usd(svcTotals[svc])}</span>}
            </div>
            <div className="esb-hint">{svcDef.hint}</div>

            {svcDef.mode === 'panel' && <>
              <div className="esb-sec">Panel</div>
              <EsbPanelStrip active={panel} counts={panelCounts} onPick={setPanel} />
              {svcDef.kinds.map(kind => (
                <React.Fragment key={kind}>
                  <div className="esb-sec">{kindSecLabel(kind)}</div>
                  {opsGrid(kind, panel)}
                </React.Fragment>
              ))}
            </>}

            {svcDef.mode === 'list' && <>
              {svcDef.kinds.map(kind => (
                <React.Fragment key={kind}>
                  <div className="esb-sec">{kindSecLabel(kind)}</div>
                  {opsGrid(kind, null)}
                </React.Fragment>
              ))}
            </>}

            {svcDef.mode === 'parts' && <>
              <div className="esb-sec">Panel</div>
              <EsbPanelStrip active={panel} counts={panelCounts} onPick={setPanel} />
              <div className="esb-sec">Add part · sale &amp; cost drive parts GP</div>
              <EsbPartsForm panel={panel} onAdd={addPart} />
            </>}

            {svcDef.mode === 'misc' && <>
              <div className="esb-sec">Custom flat-priced line</div>
              <EsbMiscForm onAdd={addMisc} />
              <div className="esb-hint" style={{ marginTop: 12 }}>
                Shop supplies are added automatically at {bd.materialsBasis} — no need to add them here.
              </div>
            </>}
          </div>

          {/* 3 · ticket */}
          <div className="esb-ticket">
            <div className="esb-ticket-head">
              <span className="eyebrow">Ticket</span>
              <span className="esb-tg-sum">{lines.length ? lines.length + (lines.length === 1 ? ' line' : ' lines') : ''}</span>
            </div>
            <div className="esb-ticket-body">
              {estMeta && estMeta.stated &&
                <div className="est-recon">
                  <div className="est-recon-h"><Icon name="invoice" size={13} />Imported from {estMeta.source || 'PDF'}</div>
                  <div className="est-recon-grid">
                    <span className="err-hd" /><span className="err-hd">As written</span><span className="err-hd">This ticket</span>
                    <span className="err-l">Subtotal</span><b className="mono">{estMeta.stated.subtotal != null ? usd(estMeta.stated.subtotal) : '—'}</b><b className="mono">{usd(subtotal)}</b>
                    <span className="err-l">Tax</span><b className="mono">{estMeta.stated.tax != null ? usd(estMeta.stated.tax) : '—'}</b><b className="mono">{usd(tax)}</b>
                    <span className="err-l">Total</span><b className="mono err-tot">{estMeta.stated.total != null ? usd(estMeta.stated.total) : '—'}</b><b className="mono err-tot">{usd(total)}</b>
                  </div>
                  <div className="est-recon-note">Every line item imported. Materials &amp; tax are recomputed at your shop&rsquo;s rates and the source&rsquo;s parts price markup isn&rsquo;t itemized, so totals differ slightly from the written document.</div>
                </div>}
              {!lines.length &&
                <div className="esb-ticket-empty">
                  <Icon name="estimate" size={22} />
                  <div className="ete-t">Nothing on the ticket yet</div>
                  <div className="ete-s">Pick a service on the left, then tap operations to add them — or use <b>Import PDF</b>.</div>
                </div>}
              {groups.map(g => (
                <div key={g.name}>
                  <div className="esb-tg-head">
                    <span className="esb-tg-name">{g.name}</span>
                    <span className="esb-tg-sum mono">{usd(g.ls.reduce((a, l) => a + lineAmt(l), 0))}</span>
                  </div>
                  {g.ls.map(l => (
                    <EsbTicketLine key={l.id} l={l} onUpdate={updateLine} onBump={bumpLine} onRemove={removeLine} />
                  ))}
                </div>
              ))}

              {unusedFlags.length > 0 &&
                <div className="est-sug">
                  <div className="est-sug-head"><Icon name="trend" size={14} />Profit Finder · {unusedFlags.length} suggested</div>
                  {unusedFlags.map((f) => (
                    <div key={f.key} className="est-sug-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="ess-name">{f.name}</div>
                        <div className="ess-why">{f.why}</div>
                      </div>
                      <span className="ess-amt mono">+{usd(f.amt)}</span>
                      <button className="flag-add" onClick={() => addSuggestion(f)}>Add</button>
                    </div>
                  ))}
                </div>}
            </div>

            <div className="esb-totals">
              <div className="et-card">
                {ESB_SERVICES.filter(s => svcTotals[s.id] > 0).map(s => (
                  <div key={s.id} className="et-row"><span>{s.name}</span><b className="mono">{usd(svcTotals[s.id])}</b></div>
                ))}
                {materials > 0 &&
                  <div className="et-row"><span>Shop supplies <em className="et-auto">{bd.materialsBasis}</em></span><b className="mono">{usd(materials)}</b></div>}
                <div className="et-row"><span>Subtotal</span><b className="mono">{usd(subtotal)}</b></div>
                <div className="et-row muted"><span>Tax · {taxRatePct().toFixed(1)}% parts &amp; materials</span><b className="mono">{usd(tax)}</b></div>
                <div className="et-row total"><span>Estimate total</span><b className="mono">{usd(total)}</b></div>
                <div className="et-row et-deduct">
                  <span>Deductible due <em className="et-auto">customer pays</em></span>
                  <span className="et-deduct-field"><span className="cur">$</span><input className="et-deduct-inp" type="number" min="0" step="50" value={deductible} placeholder="0" onChange={e => updateDeductible(e.target.value)} onFocus={e => e.target.select()} /></span>
                </div>
                {isInsurance && deductNum > 0 &&
                  <div className="et-row muted"><span>Insurer pays</span><b className="mono">{usd(Math.max(0, total - deductNum))}</b></div>}
              </div>
              <div className="et-card gp">
                <div className="et-row"><span>Est. gross profit</span><b className="mono" style={{ color: 'var(--good)' }}>{usd(gp)}</b></div>
                <div className="et-gp-break">
                  <div className="et-gpb-row"><span>Labor <em>rate − ${bd.laborCost}/hr</em></span><b className="mono">{usd(bd.labor)}</b></div>
                  <div className="et-gpb-row"><span>Parts <em>sale − cost</em></span><b className="mono">{usd(bd.parts)}</b></div>
                  <div className="et-gpb-row"><span>Supplies <em>{bd.materialsBasis}</em></span><b className="mono">{usd(bd.materials)}</b></div>
                  <div className="et-gpb-row"><span>Flat / sublet <em>sale − cost</em></span><b className="mono">{usd(bd.sublet)}</b></div>
                </div>
                <div className="et-row"><span>GP margin</span><b className="mono">{pct(gpPctV)}</b></div>
                <div className="et-gp-bar"><span style={{ width: Math.min(100, gpPctV / 45 * 100) + '%', background: gpPctV >= gpTargetPct() ? 'var(--good)' : gpPctV >= gpTargetPct() - 8 ? 'var(--warn)' : 'var(--loss)' }} /></div>
                <div className="et-gp-hint">target {gpTargetPct()}%</div>
              </div>
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="est-foot">
          <span className="est-foot-note">{dirty ? 'Unsaved changes' : 'Saved'}</span>
          <button className="btn-flat" onClick={openPrint} disabled={!lines.length} title={lines.length ? 'Save & open a printable estimate' : 'Add lines to the ticket first'}><Icon name="printer" size={14} />Print / PDF</button>
          <button className="btn-flat" onClick={requestClose}>Close</button>
          <button className="btn-primary" onClick={save}>Save estimate</button>
        </div>
      </div>
    </div>
    {showPrint && <EstimatePrintView job={job} lines={lines} onClose={() => setShowPrint(false)} />}
    </>
  );
}

function openEstimate(job) { window.dispatchEvent(new CustomEvent('recon:estimate', { detail: job })); }

/* ---- imported-estimate reconciliation meta (document's stated totals) ---- */
function estMetaKey(ro) { return 'recon-estmeta-' + ro; }
function loadEstMeta(ro) { try { const s = localStorage.getItem(estMetaKey(ro)); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function saveEstMeta(ro, m) { try { if (m && m.stated) localStorage.setItem(estMetaKey(ro), JSON.stringify(m)); else localStorage.removeItem(estMetaKey(ro)); } catch (e) {} }

/* ---- deductible due (customer's out-of-pocket portion on an insurance job), tracked per RO ---- */
function deductibleKey(ro) { return 'recon-deductible-' + ro; }
function loadDeductible(ro) { try { const s = localStorage.getItem(deductibleKey(ro)); return s != null ? Math.max(0, +s || 0) : 0; } catch (e) { return 0; } }
function saveDeductible(ro, amt) { try { const n = Math.max(0, +amt || 0); if (n > 0) localStorage.setItem(deductibleKey(ro), String(n)); else localStorage.removeItem(deductibleKey(ro)); } catch (e) {} }

/* ---- shared helpers so the Profit Finder view can write to a saved estimate ---- */
// stable supplement-line id for a captured flag — same convention as data.jsx pfLineId
function flagLineId(flag) {
  const R = window.RECON;
  const key = flag.key || flag.rule || '';
  return (R && R.pfLineId) ? R.pfLineId(key) : ('S:' + key);
}
function flagLine(flag) {
  const cat = FLAG_TO_CAT[flag.cat] || 'labor';
  const units = (cat === 'labor' || cat === 'refinish') ? round2(flag.amt / EST_RATES[cat]) : 1;
  const rate = units === 1 ? flag.amt : EST_RATES[cat];
  return esbUpgradeLine({ id: flagLineId(flag), cat, op: cat === 'sublet' ? 'Sub' : cat === 'part' ? 'Repl' : 'Add', desc: flag.name, units, rate, cost: 0, unitLabel: CAT_META[cat].unit });
}
function persistEstimate(job, lines) {
  try { localStorage.setItem('recon-est-' + job.ro, JSON.stringify(lines)); } catch (e) {}
  const R = window.RECON;
  const subtotal = (R && R.gpBreakdown) ? R.gpBreakdown(lines).revenue : lines.reduce((a, l) => a + lineAmt(l), 0);
  const prev = R && R.jobs ? (R.jobs.find(j => j.ro === job.ro) || {}).amt : null;
  if (R && R.setAmt) R.setAmt(job.ro, subtotal);
  if (R && R.logActivity && prev != null && subtotal !== prev) {
    R.logActivity(job.ro, { type: 'estimate', icon: 'estimate', label: 'Estimate edited · total ' + usd(subtotal), delta: subtotal - prev });
  }
  const carrier = job.carrier || (R && R.jobs ? (R.jobs.find(j => j.ro === job.ro) || {}).carrier : null);
  if (R && R.markResubmit && carrier && carrier !== 'Customer Pay') {
    // Compare against what the insurer LAST received, not the previous saved total.
    // A missing snapshot means it was never submitted → nudge to submit (not resubmit).
    const lastSubmitted = R.submittedTotal ? R.submittedTotal(job.ro) : null;
    if (lastSubmitted == null) {
      R.markResubmit({ ro: job.ro, veh: job.veh, cust: job.cust, carrier, total: subtotal, delta: 0 });
    } else if (subtotal !== lastSubmitted) {
      R.markResubmit({ ro: job.ro, veh: job.veh, cust: job.cust, carrier, total: subtotal, delta: subtotal - lastSubmitted });
    } else if (R.clearResubmit) {
      R.clearResubmit(job.ro);
    }
  }
}
function addFlagToEstimate(job, flag) {
  const lines = loadEstimate(job);
  const id = flagLineId(flag);
  if (lines.some(l => l.id === id)) return false;
  lines.push(flagLine(flag));
  persistEstimate(job, lines);
  return true;
}
function removeFlagFromEstimate(job, flag) {
  const id = flagLineId(flag);
  const lines = loadEstimate(job).filter(l => l.id !== id);
  persistEstimate(job, lines);
  return true;
}
function flagOnEstimate(job, flag) {
  try { const s = localStorage.getItem('recon-est-' + job.ro); const id = flagLineId(flag); return s ? JSON.parse(s).some(l => l.id === id) : false; } catch (e) { return false; }
}

window.EstimateSheet = EstimateSheet;
window.openEstimate = openEstimate;
window.addFlagToEstimate = addFlagToEstimate;
window.removeFlagFromEstimate = removeFlagFromEstimate;
window.flagOnEstimate = flagOnEstimate;
