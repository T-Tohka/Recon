/* ============ RECON — Estimate sheet (full breakdown + editable) ============ */

/* Rates, tax & GP target are driven by Shop Settings (RECON.getSettings). */
function estRates() {
  const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null;
  return s ? { labor:+s.rateLabor||58, refinish:+s.rateRefinish||58, frame:+s.rateFrame||65, mech:+s.rateMech||125, paint:+s.ratePaint||42 }
           : { labor:58, refinish:58, frame:65, mech:125, paint:42 };
}
// proxy so existing EST_RATES[cat] reads always reflect current settings
const EST_RATES = new Proxy({}, { get: (_, k) => estRates()[k] });
function taxRatePct() { const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null; return s && s.taxRate != null ? +s.taxRate : 8.5; }
function gpTargetPct() { const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null; return s && s.gpTarget != null ? +s.gpTarget : 38; }
const GP_MARGIN = { labor: 0.62, refinish: 0.60, part: 0.26, paint: 0.55, sublet: 0.12 };

const CAT_ORDER = ['labor', 'refinish', 'part', 'paint', 'sublet'];
const CAT_META = {
  labor:    { name: 'Body labor',        unit: 'hrs', icon: 'wrench' },
  refinish: { name: 'Refinish labor',    unit: 'hrs', icon: 'spray' },
  part:     { name: 'Parts',             unit: 'qty', icon: 'box' },
  paint:    { name: 'Paint & materials', unit: 'hrs', icon: 'spray' },
  sublet:   { name: 'Sublet',            unit: '',    icon: 'trend' },
};
const FLAG_TO_CAT = { labor: 'labor', parts: 'part', refinish: 'paint', supp: 'sublet' };

const round2 = (n) => Math.round(n * 100) / 100;
const lineAmt = (l) => Math.round((Number(l.units) || 0) * (Number(l.rate) || 0));

/* ---- PDF estimate import: extract text → Claude → structured line items ---- */
async function extractPdfText(file) {
  if (!window.pdfjsLib) throw new Error('PDF reader not loaded — check your connection');
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let out = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    out += tc.items.map(it => it.str).join(' ') + '\n';
  }
  return out.trim();
}

function extractJsonArray(raw) {
  if (!raw) return null;
  let s = String(raw).trim().replace(/```json/gi, '').replace(/```/g, '');
  const a = s.indexOf('['), b = s.lastIndexOf(']');
  if (a < 0 || b < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

async function parseEstimatePdf(text) {
  if (!window.claude || !window.claude.complete) throw new Error('AI parser unavailable in this view');
  const prompt = [
    'You parse a collision-repair estimate into structured line items.',
    'Return ONLY a JSON array — no prose, no markdown. Each element:',
    '{ "cat": "labor"|"refinish"|"part"|"paint"|"sublet", "op": short code, "desc": text, "units": number, "rate": number }',
    'Category guide: body / R&I / repair labor = "labor"; refinish & blend = "refinish"; replacement parts = "part"; paint & materials / shop supplies = "paint"; sublet / calibration / alignment / tow = "sublet".',
    'op examples: "R&I","Repl","Refn","Blnd","Add","Matl","Sub".',
    'units: labor/refinish/paint = hours; part = quantity; sublet = 1.',
    'rate: labor/refinish/paint = dollars-per-hour; part & sublet = the line total in dollars.',
    'Keep it compact. Omit tax, subtotals and grand totals — only individual operations.',
    'Estimate text:',
    '"""', text.slice(0, 11000), '"""',
  ].join('\n');
  const raw = await window.claude.complete({ messages: [{ role: 'user', content: prompt }] });
  const arr = extractJsonArray(raw);
  if (!Array.isArray(arr)) throw new Error('Could not read line items from this PDF');
  return arr;
}

function normalizePdfLine(p, i) {
  const cat = ['labor', 'refinish', 'part', 'paint', 'sublet'].includes(p && p.cat) ? p.cat : 'labor';
  const defOp = { labor: 'Rep', refinish: 'Refn', part: 'Repl', paint: 'Matl', sublet: 'Sub' }[cat];
  let op = String((p && p.op) || '').trim();
  if (!op || op.length > 5 || op.toLowerCase() === cat) op = defOp;   // drop category-word / verbose ops
  let units = Number(p && p.units);
  if (!isFinite(units) || units <= 0) units = 1;
  let rate = Number(p && p.rate);
  if (!isFinite(rate) || rate < 0) rate = (cat === 'part' || cat === 'sublet') ? 0 : (EST_RATES[cat] || 0);
  return {
    id: 'P' + Date.now().toString(36) + '_' + i,
    cat,
    op: op.slice(0, 6),
    desc: String((p && p.desc) || '').slice(0, 80),
    units: round2(units),
    rate: round2(rate),
    unitLabel: CAT_META[cat].unit,
  };
}

function genEstimate(job) {
  const r = estRates();
  const t = job.amt || 4000;
  const h = (dollars, rate) => Math.max(0.5, Math.round(dollars / rate * 2) / 2);
  const bodyH = h(t * 0.30, r.labor), refH = h(t * 0.14, r.refinish), paintH = h(t * 0.10, r.paint);
  const subletAmt = t > 8000 ? 380 : t > 4000 ? 89 : 0;
  const nonParts = bodyH * r.labor + refH * r.refinish + paintH * r.paint + subletAmt;
  let partsAmt = Math.max(Math.round(t * 0.18), Math.round(t - nonParts));
  const bH1 = Math.max(0.5, Math.round(bodyH * 0.55 * 2) / 2), bH2 = Math.max(0.5, Math.round((bodyH - bH1) * 2) / 2);
  const rH1 = Math.max(0.5, Math.round(refH * 0.6 * 2) / 2), rH2 = Math.max(0.5, Math.round((refH - rH1) * 2) / 2);
  const p1 = Math.round(partsAmt * 0.5), p2 = Math.round(partsAmt * 0.32), p3 = Math.max(8, partsAmt - p1 - p2);
  const raw = [
    { cat: 'labor', op: 'R&I', desc: 'Front bumper assembly', units: bH2, rate: r.labor },
    { cat: 'labor', op: 'Repl', desc: 'LH front fender', units: bH1, rate: r.labor },
    { cat: 'refinish', op: 'Refn', desc: 'LH front fender', units: rH1, rate: r.refinish },
    { cat: 'refinish', op: 'Blnd', desc: 'Adjacent front door', units: rH2, rate: r.refinish },
    { cat: 'part', op: 'Repl', desc: 'Front bumper cover (OEM)', units: 1, rate: p1 },
    { cat: 'part', op: 'Repl', desc: 'LH fender panel (OEM)', units: 1, rate: p2 },
    { cat: 'part', op: 'Repl', desc: 'Hardware & clip kit', units: 1, rate: p3 },
    { cat: 'paint', op: 'Matl', desc: 'Paint & materials', units: paintH, rate: r.paint },
  ];
  if (subletAmt) raw.push({ cat: 'sublet', op: 'Sub', desc: t > 8000 ? 'ADAS calibration' : 'Wheel alignment', units: 1, rate: subletAmt });
  return raw.map((l, i) => ({ id: 'L' + i, unitLabel: CAT_META[l.cat].unit, ...l }));
}

function loadEstimate(job) {
  try { const s = localStorage.getItem('recon-est-' + job.ro); if (s) return JSON.parse(s); } catch (e) {}
  return genEstimate(job);
}

function EstimateSheet({ job, onClose }) {
  const R = window.RECON;
  const pf = R.profitFinder.find(p => p.ro === job.ro);
  const [lines, setLines] = React.useState(() => loadEstimate(job));
  const [added, setAdded] = React.useState(() => {
    const init = {};
    if (pf) pf.flags.forEach((f, i) => { if (lines.some(l => l.id === 'S' + i)) init[i] = true; });
    return init;
  });
  const [dirty, setDirty] = React.useState(false);
  const fileRef = React.useRef(null);
  const [importing, setImporting] = React.useState(false);
  const [importMsg, setImportMsg] = React.useState('');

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
      const parsed = await parseEstimatePdf(text);
      const newLines = parsed.map(normalizePdfLine).filter(l => l.desc || l.rate);
      if (!newLines.length) throw new Error('No line items found');
      // fill & re-do the current estimate: replace all lines and commit
      setLines(newLines);
      setAdded({});
      persistEstimate(job, newLines);
      if (R.logActivity) R.logActivity(job.ro, { type: 'estimate', icon: 'invoice', label: 'Estimate imported from PDF · ' + newLines.length + ' lines' });
      if (window.reconRefresh) reconRefresh();
      setDirty(false);
      setImporting(false); setImportMsg('');
      reconToast('Estimate rebuilt from PDF · ' + newLines.length + ' lines saved');
    } catch (err) {
      setImporting(false); setImportMsg('');
      reconToast('Import failed · ' + (err && err.message ? err.message : 'could not read PDF'));
    }
  };

  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const update = (id, field, val) => { setDirty(true); setLines(ls => ls.map(l => l.id === id ? { ...l, [field]: val } : l)); };
  const remove = (id) => { setDirty(true); setLines(ls => ls.filter(l => l.id !== id)); };
  const addLine = (cat) => {
    setDirty(true);
    const id = 'N' + Date.now();
    setLines(ls => [...ls, { id, cat, op: cat === 'part' ? 'Repl' : cat === 'sublet' ? 'Sub' : 'Rep', desc: '', units: cat === 'part' || cat === 'sublet' ? 1 : 1, rate: cat === 'part' ? 0 : EST_RATES[cat] || 0, unitLabel: CAT_META[cat].unit }]);
  };
  const addSuggestion = (flag, i) => {
    if (added[i]) return;
    setDirty(true);
    const cat = FLAG_TO_CAT[flag.cat] || 'labor';
    const id = 'S' + i;
    const units = cat === 'labor' || cat === 'refinish' || cat === 'paint' ? round2(flag.amt / EST_RATES[cat]) : 1;
    const rate = units === 1 ? flag.amt : EST_RATES[cat];
    setLines(ls => [...ls, { id, cat, op: cat === 'sublet' ? 'Sub' : cat === 'part' ? 'Repl' : 'Add', desc: flag.name, units, rate, unitLabel: CAT_META[cat].unit }]);
    setAdded(a => ({ ...a, [i]: true }));
  };

  // totals
  const catTotal = (c) => lines.filter(l => l.cat === c).reduce((a, l) => a + lineAmt(l), 0);
  const subtotal = lines.reduce((a, l) => a + lineAmt(l), 0);
  const taxBase = catTotal('part') + catTotal('paint');
  const tax = Math.round(taxBase * (taxRatePct() / 100));
  const total = subtotal + tax;
  const gp = Math.round(CAT_ORDER.reduce((a, c) => a + catTotal(c) * GP_MARGIN[c], 0));
  const gpPctV = subtotal ? gp / subtotal * 100 : 0;

  const save = () => {
    persistEstimate(job, lines);
    if (window.reconRefresh) reconRefresh();
    reconToast('Estimate saved · ' + job.ro + ' · ' + usd(total));
    onClose();
  };

  const unusedFlags = pf ? pf.flags.map((f, i) => ({ f, i })).filter(({ i }) => !added[i]) : [];

  return (
    <div className="est-overlay" onClick={onClose}>
      <div className="est-sheet" onClick={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="est-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="eyebrow">Estimate · {job.ro}</div>
            <div className="est-veh">{job.veh}</div>
            <div className="est-meta">{job.cust} · {job.carrier}{job.color ? ' · ' + job.color : ''}</div>
          </div>
          <div className="est-head-total">
            <div className="eht-v mono">{usd(total)}</div>
            <div className="eht-l">{lines.length} lines · {pct(gpPctV)} GP</div>
          </div>
          <button className="btn-flat est-import" onClick={() => fileRef.current && fileRef.current.click()} disabled={importing} title="Import a PDF estimate and auto-fill these lines">
            <Icon name="invoice" size={14} />Import PDF
          </button>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" style={{ display: 'none' }} onChange={onPdf} />
          <button className="modal-x" onClick={onClose} style={{ alignSelf: 'flex-start' }}>×</button>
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

        <div className="est-body">
          {/* line items */}
          <div className="est-lines">
            <div className="est-row est-row-h">
              <span className="ec-op">Op</span>
              <span className="ec-desc">Description</span>
              <span className="ec-num">Units</span>
              <span className="ec-num">Rate</span>
              <span className="ec-amt">Amount</span>
              <span className="ec-del" />
            </div>
            {CAT_ORDER.map(cat => {
              const rows = lines.filter(l => l.cat === cat);
              if (!rows.length) return null;
              const meta = CAT_META[cat];
              return (
                <div key={cat} className="est-group">
                  <div className="est-group-head">
                    <span className="egh-name"><Icon name={meta.icon} size={13} />{meta.name}</span>
                    <span className="egh-sub mono">{usd(catTotal(cat))}</span>
                  </div>
                  {rows.map(l => (
                    <div key={l.id} className="est-row">
                      <input className="est-inp ec-op" value={l.op} onChange={e => update(l.id, 'op', e.target.value)} />
                      <input className="est-inp ec-desc" value={l.desc} placeholder="Describe operation…" onChange={e => update(l.id, 'desc', e.target.value)} />
                      <span className="ec-num"><input className="est-inp est-n" type="number" step={l.cat === 'part' ? 1 : 0.1} value={l.units} onChange={e => update(l.id, 'units', e.target.value)} />{l.unitLabel && <em className="ec-unit">{l.unitLabel}</em>}</span>
                      <span className="ec-num">{l.cat === 'sublet' || l.cat === 'part' ? <span className="est-prefix">$</span> : null}<input className="est-inp est-n" type="number" value={l.rate} onChange={e => update(l.id, 'rate', e.target.value)} /></span>
                      <span className="ec-amt mono">{usd(lineAmt(l))}</span>
                      <button className="ec-del" title="Remove line" onClick={() => remove(l.id)}>×</button>
                    </div>
                  ))}
                </div>
              );
            })}

            {/* add line */}
            <div className="est-add">
              <span className="est-add-l">Add line</span>
              {CAT_ORDER.map(c => <button key={c} className="est-add-btn" onClick={() => addLine(c)}><Icon name="plus" size={12} />{CAT_META[c].name}</button>)}
            </div>

            {/* suggestions from profit finder */}
            {unusedFlags.length > 0 &&
              <div className="est-sug">
                <div className="est-sug-head"><Icon name="trend" size={14} />Profit Finder · {unusedFlags.length} suggested {unusedFlags.length === 1 ? 'addition' : 'additions'}</div>
                {unusedFlags.map(({ f, i }) => (
                  <div key={i} className="est-sug-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ess-name">{f.name}</div>
                      <div className="ess-why">{f.why}</div>
                    </div>
                    <span className="ess-amt mono">+{usd(f.amt)}</span>
                    <button className="flag-add" onClick={() => addSuggestion(f, i)}>Add</button>
                  </div>
                ))}
              </div>}
          </div>

          {/* totals */}
          <div className="est-totals">
            <div className="et-card">
              {CAT_ORDER.filter(c => catTotal(c) > 0).map(c => (
                <div key={c} className="et-row"><span>{CAT_META[c].name}</span><b className="mono">{usd(catTotal(c))}</b></div>
              ))}
              <div className="et-row"><span>Subtotal</span><b className="mono">{usd(subtotal)}</b></div>
              <div className="et-row muted"><span>Tax · {taxRatePct().toFixed(1)}% on parts & matl</span><b className="mono">{usd(tax)}</b></div>
              <div className="et-row total"><span>Estimate total</span><b className="mono">{usd(total)}</b></div>
            </div>
            <div className="et-card gp">
              <div className="et-row"><span>Est. gross profit</span><b className="mono" style={{ color: 'var(--good)' }}>{usd(gp)}</b></div>
              <div className="et-row"><span>GP margin</span><b className="mono">{pct(gpPctV)}</b></div>
              <div className="et-gp-bar"><span style={{ width: Math.min(100, gpPctV / 45 * 100) + '%', background: gpPctV >= gpTargetPct() ? 'var(--good)' : gpPctV >= gpTargetPct() - 8 ? 'var(--warn)' : 'var(--loss)' }} /></div>
              <div className="et-gp-hint">target {gpTargetPct()}%</div>
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="est-foot">
          <span className="est-foot-note">{dirty ? 'Unsaved changes' : 'Saved'}</span>
          <button className="btn-flat" onClick={onClose}>Close</button>
          <button className="btn-primary" onClick={save}>Save estimate</button>
        </div>
      </div>
    </div>
  );
}

function openEstimate(job) { window.dispatchEvent(new CustomEvent('recon:estimate', { detail: job })); }

/* ---- shared helpers so the Profit Finder view can write to a saved estimate ---- */
function flagLine(flag, fi) {
  const cat = FLAG_TO_CAT[flag.cat] || 'labor';
  const units = (cat === 'labor' || cat === 'refinish' || cat === 'paint') ? round2(flag.amt / EST_RATES[cat]) : 1;
  const rate = units === 1 ? flag.amt : EST_RATES[cat];
  return { id: 'S' + fi, cat, op: cat === 'sublet' ? 'Sub' : cat === 'part' ? 'Repl' : 'Add', desc: flag.name, units, rate, unitLabel: CAT_META[cat].unit };
}
function persistEstimate(job, lines) {
  try { localStorage.setItem('recon-est-' + job.ro, JSON.stringify(lines)); } catch (e) {}
  const subtotal = lines.reduce((a, l) => a + lineAmt(l), 0);
  const R = window.RECON;
  const prev = R && R.jobs ? (R.jobs.find(j => j.ro === job.ro) || {}).amt : null;
  if (R && R.setAmt) R.setAmt(job.ro, subtotal);
  if (R && R.logActivity && prev != null && subtotal !== prev) {
    R.logActivity(job.ro, { type: 'estimate', icon: 'estimate', label: 'Estimate edited · total ' + usd(subtotal), delta: subtotal - prev });
  }
  // insurance job whose estimate total changed → needs resubmission / supplement
  const carrier = job.carrier || (R && R.jobs ? (R.jobs.find(j => j.ro === job.ro) || {}).carrier : null);
  if (R && R.markResubmit && carrier && carrier !== 'Customer Pay' && prev != null && subtotal !== prev) {
    R.markResubmit({ ro: job.ro, veh: job.veh, cust: job.cust, carrier, total: subtotal, delta: subtotal - prev });
  }
}
function addFlagToEstimate(job, flag, fi) {
  const lines = loadEstimate(job);
  if (lines.some(l => l.id === 'S' + fi)) return false;
  lines.push(flagLine(flag, fi));
  persistEstimate(job, lines);
  return true;
}
function removeFlagFromEstimate(job, fi) {
  const lines = loadEstimate(job).filter(l => l.id !== 'S' + fi);
  persistEstimate(job, lines);
  return true;
}
function flagOnEstimate(job, fi) {
  try { const s = localStorage.getItem('recon-est-' + job.ro); return s ? JSON.parse(s).some(l => l.id === 'S' + fi) : false; } catch (e) { return false; }
}

window.EstimateSheet = EstimateSheet;
window.openEstimate = openEstimate;
window.addFlagToEstimate = addFlagToEstimate;
window.removeFlagFromEstimate = removeFlagFromEstimate;
window.flagOnEstimate = flagOnEstimate;
