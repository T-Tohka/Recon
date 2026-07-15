/* ============ RECON — Estimate ingestion: Upload + parse validation ============ */

const INGEST_STATUS_META = {
  clean:  { label: 'Clean',         cls: 'ing-clean',  icon: 'shield' },
  review: { label: 'Needs review',  cls: 'ing-review', icon: 'alert'  },
  errors: { label: 'Errors',        cls: 'ing-errors', icon: 'alert'  },
  queued: { label: 'In scan queue', cls: 'ing-queued', icon: 'check'  },
};
const INGEST_FMT = {
  EMS: { label: 'EMS / CIECA',  desc: 'BMS / EMS estimate export', accept: '.ems,.bms,.xml,.txt', icon: 'pipeline' },
  PDF: { label: 'PDF estimate', desc: 'CCC ONE · Mitchell · Audatex', accept: 'application/pdf,.pdf', icon: 'invoice' },
  CSV: { label: 'CSV',          desc: 'Line-item spreadsheet export', accept: '.csv', icon: 'estimate' },
};

function ingNextRo() {
  const R = window.RECON;
  let max = 48230;
  R.jobs.forEach(j => { const n = parseInt(String(j.ro).replace(/\D/g, ''), 10) || 0; if (n > max) max = n; });
  R.getIngests().forEach(g => { const n = parseInt(String((g.fields && g.fields.ro) || '').replace(/\D/g, ''), 10) || 0; if (n > max) max = n; });
  return 'RO-' + (max + 1);
}
function fmtFromName(name, fallback) {
  const n = (name || '').toLowerCase();
  if (/\.csv$/.test(n)) return 'CSV';
  if (/\.pdf$/.test(n)) return 'PDF';
  if (/\.(ems|bms|xml|txt)$/.test(n)) return 'EMS';
  return fallback || 'PDF';
}
/* ============================ real estimate parsing =============================
   User files are parsed from the actual document — PDFs run through the same
   extractor the estimate sheet uses (pdf.js → Claude), CSVs are parsed directly.
   Nothing is invented: fields the document doesn't contain are left blank so the
   validation panel prompts the user rather than filling in someone else's data.
   The canned sampleParse() below is used ONLY by the explicit "Use a sample file"
   button, never for a real upload. ============================================== */
function genVin() {
  const chars = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';   // VIN excludes I, O, Q
  let s = ''; for (let i = 0; i < 17; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function extractJsonObj(raw) {
  if (!raw) return null;
  let s = String(raw).trim().replace(/```json/gi, '').replace(/```/g, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}
const _iCleanStr = (v) => { const s = (v == null ? '' : String(v)).trim(); return s && !/^(null|n\/a|none|—|-)$/i.test(s) ? s : ''; };
const _iCleanNum = (v) => { const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) && n > 0 ? Math.round(n) : null; };

// Ask the model for the estimate header fields — best-effort. Blanks stay blank.
async function parseEstimateHeader(text) {
  if (!window.claude || !window.claude.complete) return {};
  const prompt = [
    'From this vehicle repair estimate, extract the header fields.',
    'Return ONLY a JSON object — no prose, no markdown:',
    '{ "ro": string|null, "vin": string|null, "cust": string|null, "veh": string|null, "carrier": string|null, "rateLabor": number|null, "subtotal": number|null, "tax": number|null, "total": number|null }',
    'ro = repair-order / estimate number. vin = the 17-character VIN. cust = customer / owner name. veh = "YEAR MAKE MODEL". carrier = insurance company name, or "Customer Pay" if self-pay. rateLabor = body-labor rate in dollars per hour. subtotal / tax / total = document dollar amounts.',
    'Use null for any field not clearly present. Never guess or fabricate a value.',
    'Estimate text:', '"""', (text.length > 11000 ? (text.slice(0, 8000) + '\n…\n' + text.slice(-3000)) : text), '"""',
  ].join('\n');
  try {
    const raw = await window.claude.complete({ messages: [{ role: 'user', content: prompt }] });
    return extractJsonObj(raw) || {};
  } catch (e) { return {}; }
}

function deriveLaborRate(lines) {
  const rates = (lines || []).filter(l => (l.cat === 'labor' || l.cat === 'refinish') && +l.rate > 0).map(l => Math.round(+l.rate));
  if (!rates.length) return null;
  const freq = {}; rates.forEach(r => { freq[r] = (freq[r] || 0) + 1; });
  return +Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0];
}

// Build an ingest record from real parsed PDF header + line items.
function buildPdfIngest(fileName, header, lines) {
  const vin = _iCleanStr(header.vin).replace(/\s/g, '').toUpperCase().slice(0, 17);
  const sub = _iCleanNum(header.subtotal), tax = _iCleanNum(header.tax), total = _iCleanNum(header.total);
  return {
    fmt: 'PDF', fmtLabel: INGEST_FMT.PDF.desc, fileName,
    fields: {
      ro: _iCleanStr(header.ro),   // RO numbers are entered manually — never fabricated on import
      vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : '',
      cust: _iCleanStr(header.cust),
      veh: _iCleanStr(header.veh),
      carrier: _iCleanStr(header.carrier),
      rateLabor: _iCleanNum(header.rateLabor) || deriveLaborRate(lines) || 0,
    },
    stated: { subtotal: sub, tax: tax, total: total },
    lines, missingLines: [], accepted: {}, flags: [],
  };
}

// ---- CSV: parse the actual spreadsheet export (quotes + escaped quotes) ----
function csvParseRows(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ''));
}
function catFromText(s) {
  const t = (s || '').toLowerCase();
  if (/refin|paint|blend|clear|refn|blnd/.test(t)) return 'refinish';
  if (/sublet|\bsub\b|tow|glass|tint|calibrat|alignment|storage|rental/.test(t)) return 'sublet';
  if (/part|oem|panel|cover|bracket|assembly|\bkit\b|repl|bumper|fender|liner/.test(t)) return 'part';
  return 'labor';
}
function buildCsvIngest(fileName, text) {
  const rows = csvParseRows(text);
  if (!rows.length) throw new Error('The CSV appears to be empty');
  const head = rows[0].map(h => String(h).trim().toLowerCase());
  const find = (re) => head.findIndex(h => re.test(h));
  const iDesc = find(/desc|item|operation|line|service/);
  const iUnits = find(/qty|units|hour|hrs|quantity/);
  const iRate = find(/rate|price|unit ?price|per|each/);
  const iCat = find(/cat|category|kind|type/);
  const iOp = find(/^op|code|op ?code/);
  const iAmt = find(/amount|total|ext|line ?total/);
  const hasHeader = iDesc >= 0 || iRate >= 0 || iAmt >= 0;
  const data = hasHeader ? rows.slice(1) : rows;
  const lines = [];
  data.forEach((r, idx) => {
    const get = (i) => i >= 0 ? String(r[i] || '').trim() : '';
    const desc = _iCleanStr(get(iDesc)) || _iCleanStr(r[0]);
    if (!desc) return;
    const catCell = get(iCat);
    const cat = catCell ? catFromText(catCell) : catFromText(desc + ' ' + get(iOp));
    let units = parseFloat(get(iUnits).replace(/[^0-9.\-]/g, ''));
    let rate = parseFloat(get(iRate).replace(/[^0-9.\-]/g, ''));
    const amt = parseFloat(get(iAmt).replace(/[^0-9.\-]/g, ''));
    if (!isFinite(units) || units <= 0) units = 1;
    if (!isFinite(rate) || rate <= 0) rate = (isFinite(amt) && amt > 0) ? Math.round(amt / units) : 0;
    const op = _iCleanStr(get(iOp)) || ({ labor: 'Rep', refinish: 'Refn', part: 'Repl', sublet: 'Sub' }[cat]);
    lines.push({ id: 'ic' + idx, cat, op: String(op).slice(0, 6), desc: desc.slice(0, 80), units: Math.round(units * 100) / 100, rate: Math.round(rate), unitLabel: (CAT_META[cat] || {}).unit || '' });
  });
  if (!lines.length) throw new Error('No line items found — the CSV needs a Description column plus a rate or amount');
  return {
    fmt: 'CSV', fmtLabel: INGEST_FMT.CSV.desc, fileName,
    fields: { ro: '', vin: '', cust: '', veh: '', carrier: '', rateLabor: deriveLaborRate(lines) || 0 },
    stated: {}, lines, missingLines: [], accepted: {}, flags: [],
  };
}

// Canned demo estimate — ONLY for the explicit "Use a sample file" button.
function sampleParse(fileName, fmt) {
  const LUm = { labor:'hrs', refinish:'hrs', part:'qty', paint:'hrs', sublet:'' };
  const base = [
    { cat:'labor',    op:'R&I',  desc:'Front bumper cover',        units:1.6, rate:58 },
    { cat:'labor',    op:'OP9',  desc:'LH fender liner',           units:0.4, rate:58 },   // unrecognized op
    { cat:'refinish', op:'Refn', desc:'LH front fender',           units:2.2, rate:58 },
    { cat:'part',     op:'Repl', desc:'Front bumper cover (OEM)',  units:1,   rate:288 },
    { cat:'part',     op:'Repl', desc:'Fender liner',              units:1,   rate:46 },
    { cat:'paint',    op:'Matl', desc:'Paint & materials',         units:1.8, rate:42 },
  ];
  const lines = base.map((o, i) => ({ id:'il'+i, unitLabel: LUm[o.cat], ...o }));
  const sub = lines.reduce((a, l) => a + lineAmt(l), 0);
  const tax = Math.round((288 + 46 + 76) * 0.085);
  return {
    fmt, fmtLabel: INGEST_FMT[fmt].desc, fileName,
    fields: { ro: '', vin: genVin(), cust:'New Customer', veh:'2023 Vehicle', carrier:'State Farm', rateLabor:58, rateRefinish:58, ratePaint:42 },
    stated: { subtotal: sub, tax, total: sub + tax },
    lines, missingLines: [], accepted: {},
    flags: [
      { cat:'labor', conf:'High',   name:'Feather, prime & block — fender', why:'Refinish booked without FPB prep line.', amt:104, rule:'Refinish with no feather/prime/block line', basis:'Standard refinish prep step.' },
      { cat:'parts', conf:'Medium', name:'Clip & fastener kit',             why:'R&I consumes single-use clips not itemized.', amt:38, rule:'R&I → single-use clip kit', basis:'OEM single-use clips.' },
    ],
  };
}

function openImport(id) { window.dispatchEvent(new CustomEvent('recon:import', { detail: id })); }

/* ---- Upload Estimate modal ---- */
function UploadEstimateModal({ onClose, flash }) {
  const R = window.RECON;
  const [fmt, setFmt] = React.useState('PDF');
  const [stage, setStage] = React.useState('choose');   // choose | parsing
  const [dragging, setDragging] = React.useState(false);
  const [pName, setPName] = React.useState('');
  const [pFmt, setPFmt] = React.useState('PDF');
  const [pMsg, setPMsg] = React.useState('');
  const [pErr, setPErr] = React.useState('');
  const fileRef = React.useRef(null);

  const finish = (rec, fileName) => {
    const saved = R.addIngest(rec);
    if (R.logAgent) R.logAgent({ type:'import', label:'Import received · ' + saved.fields.ro, sub: saved.fmtLabel + ' · validating parse' });
    onClose();
    openImport(saved.id);
    reconToast('Parsed ' + fileName + ' · running ingestion checks');
  };

  const readFileText = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result || ''));
    r.onerror = () => rej(new Error('Could not read the file'));
    r.readAsText(file);
  });

  // real PDF parse — same extractor the estimate sheet uses
  const ingestPdf = async (file) => {
    setPMsg('Reading ' + file.name + '…');
    const text = await extractPdfText(file);
    if (!text || text.length < 20) throw new Error('No readable text in this PDF (it may be a scanned image)');
    setPMsg('Extracting line items with the parser…');
    const parsed = await parseEstimatePdf(text, (part, total) => {
      setPMsg(total > 1 ? ('Reading estimate · part ' + part + ' of ' + total + '…') : 'Extracting line items with the parser…');
    });
    const lines = parsed.map(normalizePdfLine).filter(l => l.desc || l.rate);
    if (!lines.length) throw new Error('No repair line items found — this doesn’t look like a CCC ONE / Mitchell / Audatex estimate. It may be a rental agreement, invoice, or a scanned image. Upload the estimate PDF itself.');
    // Prefer the header + stated totals read straight from the document; only call the AI
    // header extractor to fill fields the deterministic pass didn't find.
    const meta = parsed._meta || { rates: {}, stated: {} };
    const st = meta.stated || {};
    const need = !(meta.ro && meta.vin && meta.cust && meta.veh && meta.carrier && st.total != null);
    let ai = {};
    if (need) { setPMsg('Reading header fields…'); ai = await parseEstimateHeader(text); }
    const header = {
      ro: meta.ro || ai.ro, vin: meta.vin || ai.vin, cust: meta.cust || ai.cust,
      veh: meta.veh || ai.veh, carrier: meta.carrier || ai.carrier,
      rateLabor: (meta.rates && meta.rates.body) || ai.rateLabor,
      subtotal: st.subtotal != null ? st.subtotal : ai.subtotal,
      tax: st.tax != null ? st.tax : ai.tax,
      total: st.total != null ? st.total : ai.total,
    };
    const rec = buildPdfIngest(file.name, header, lines);
    if (parsed._truncated) rec.truncation = { pagesRead: parsed._pagesRead, pagesTotal: parsed._pagesTotal };
    return rec;
  };

  const runIngest = async (file, useFmt) => {
    setPName(file.name); setPFmt(useFmt); setPErr(''); setPMsg(''); setStage('parsing');
    try {
      let rec;
      if (useFmt === 'PDF') rec = await ingestPdf(file);
      else if (useFmt === 'CSV') { setPMsg('Reading CSV rows…'); rec = buildCsvIngest(file.name, await readFileText(file)); }
      else throw new Error('EMS / CIECA import is coming soon.');
      finish(rec, file.name);
    } catch (err) {
      setPErr((err && err.message) ? err.message : 'Could not parse this file');
      setPMsg('');
    }
  };

  const onFile = (file) => {
    if (!file) return;
    const useFmt = fmtFromName(file.name, fmt);
    if (useFmt === 'EMS') {
      setPName(file.name); setPFmt('EMS'); setPMsg('');
      setPErr('EMS / CIECA import is coming soon. Export your estimate as a PDF or CSV in the meantime — both are parsed straight from the document.');
      setStage('parsing');
      return;
    }
    runIngest(file, useFmt);
  };
  const onDrop = (e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) onFile(f); };
  const useSample = () => { const name = 'CCC_estimate_' + ingNextRo().replace('RO-', '') + '.pdf'; finish(sampleParse(name, 'PDF'), name); };

  if (stage === 'parsing') {
    const isEms = pFmt === 'EMS';
    return (
      <Modal title={pErr ? (isEms ? 'Not available yet' : 'Import failed') : 'Importing estimate'} sub={pName}
        accent="invoice" width={460} onClose={pErr ? onClose : null}>
        {pErr
          ? <div className="up-err">
              <div className={'up-err-ic' + (isEms ? ' soon' : '')}><Icon name={isEms ? 'pipeline' : 'alert'} size={20} /></div>
              <div className="up-err-msg">{pErr}</div>
              <div className="up-err-foot">
                <button className="btn-flat" onClick={onClose}>Cancel</button>
                <button className="btn-primary" onClick={() => { setPErr(''); setStage('choose'); }}>Choose another file</button>
              </div>
            </div>
          : <div className="up-parsing">
              <span className="est-spinner" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="up-parsing-steps">
                  <div className="up-step done"><Icon name="check" size={13} sw={2.4} />Reading {INGEST_FMT[pFmt].label} file</div>
                  <div className="up-step"><span className="up-dot" />{pMsg || 'Parsing the document…'}</div>
                </div>
                <div className="up-parsing-note">Parsed from the real document — no fields are filled until it’s read.</div>
              </div>
            </div>}
      </Modal>
    );
  }

  const isEms = fmt === 'EMS';
  return (
    <Modal title="Upload estimate" sub="Import an estimate — the agent validates the parse before scanning" accent="invoice" width={540}
      onClose={onClose}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-flat" onClick={useSample}><Icon name="invoice" size={14} />Use a sample file</button></>}>
      <div className="field-label">File format</div>
      <div className="up-fmts">
        {Object.keys(INGEST_FMT).map(k => {
          const m = INGEST_FMT[k];
          return (
            <button key={k} className={'up-fmt' + (fmt === k ? ' on' : '')} onClick={() => setFmt(k)}>
              {k === 'EMS' && <span className="up-fmt-soon">Soon</span>}
              <span className="up-fmt-ic"><Icon name={m.icon} size={16} /></span>
              <span className="up-fmt-l">{m.label}</span>
              <span className="up-fmt-d">{m.desc}</span>
            </button>
          );
        })}
      </div>

      {isEms
        ? <div className="up-soon">
            <div className="up-soon-ic"><Icon name="pipeline" size={22} /></div>
            <div className="up-soon-t">EMS / CIECA import is coming soon</div>
            <div className="up-soon-s">Direct BMS/EMS field mapping is in the works. For now, export your estimate as a <b>PDF</b> or <b>CSV</b> — both are parsed straight from the document you upload.</div>
            <div className="up-soon-cta">
              <button className="flag-btn ghost" onClick={() => setFmt('PDF')}>Use PDF instead</button>
              <button className="flag-btn ghost" onClick={() => setFmt('CSV')}>Use CSV instead</button>
            </div>
          </div>
        : <div className={'up-drop' + (dragging ? ' drag' : '')}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)} onDrop={onDrop}
            onClick={() => fileRef.current && fileRef.current.click()}>
            <div className="up-drop-ic"><Icon name="invoice" size={22} /></div>
            <div className="up-drop-t">Drop your {INGEST_FMT[fmt].label} file here, or click to browse</div>
            <div className="up-drop-s">{fmt === 'PDF' ? 'CCC ONE · Mitchell · Audatex — read with pdf.js + AI' : 'Line-item spreadsheet export'} · up to 20 MB</div>
            <input ref={fileRef} type="file" accept={INGEST_FMT[fmt].accept} style={{ display:'none' }}
              onChange={(e) => { const f = e.target.files && e.target.files[0]; if (e.target) e.target.value = ''; onFile(f); }} />
          </div>}

      <div className="up-note"><Icon name="shield" size={13} />The estimate is parsed from the file you upload — fields the document doesn’t contain are left blank for you to confirm. Nothing is billed until you review it.</div>
    </Modal>
  );
}

/* ---- Inline fix control for one validation issue ---- */
function FixControl({ issue, ing, api }) {
  const R = window.RECON;
  if (issue.fix === 'field') {
    return (
      <div className="ing-fix-field">
        <input className="inp ing-fix-inp" autoFocus value={ing.fields[issue.fieldKey] || ''}
          placeholder={issue.fieldKey === 'vin' ? '17-character VIN (e.g. 1HGCV…)' : 'Enter value…'}
          onFocus={() => api.focusField && api.focusField(issue.fieldKey)}
          onBlur={() => api.blurField && api.blurField()}
          onChange={(e) => api.setField(issue.fieldKey, e.target.value)} />
        {issue.hint && <div className="ing-fix-hint">{issue.hint}</div>}
      </div>
    );
  }
  if (issue.fix === 'rate') {
    return (
      <div className="ing-fix-row">
        <span className="est-prefix">$</span>
        <input className="inp ing-fix-inp sm" type="number" value={ing.fields.rateLabor || ''} placeholder="0"
          onChange={(e) => api.setField('rateLabor', +e.target.value || 0)} />
        <button className="flag-btn ghost" onClick={() => api.setField('rateLabor', R.shopLaborRate())}>Use {('$' + R.shopLaborRate())}/hr</button>
      </div>
    );
  }
  if (issue.fix === 'op') {
    const l = ing.lines.find(x => x.id === issue.lineId) || {};
    return (
      <div className="ing-fix-row">
        <div style={{ minWidth: 110 }}>
          <Select value={R.OP_OPTIONS.includes(l.op) ? l.op : ''} placeholder="Remap op…"
            options={R.OP_OPTIONS} onChange={(v) => api.setLine(issue.lineId, { op: v })} />
        </div>
        <button className="flag-btn ghost" onClick={() => api.accept(issue.key)}>Accept</button>
      </div>
    );
  }
  if (issue.fix === 'qty') {
    const l = ing.lines.find(x => x.id === issue.lineId) || {};
    const useDoc = () => {
      const amt = Math.round((+l.units || 0) * (+l.rate || 0));
      const nr = issue.qtyDoc ? Math.round(amt / issue.qtyDoc) : l.rate;   // preserve line total
      api.setLine(issue.lineId, { units: issue.qtyDoc, rate: nr, _qtyDoc: issue.qtyDoc });
    };
    return (
      <div className="ing-fix-row">
        <button className="flag-btn add" onClick={useDoc}>Use {issue.qtyDoc}</button>
        <button className="flag-btn ghost" onClick={() => api.accept(issue.key)}>Keep {l.units}</button>
      </div>
    );
  }
  if (issue.fix === 'dup') {
    return (
      <div className="ing-fix-row">
        <button className="flag-btn ghost danger" onClick={() => api.removeLine(issue.lineId)}>Remove</button>
        <button className="flag-btn ghost" onClick={() => api.accept(issue.key)}>Keep both</button>
      </div>
    );
  }
  if (issue.fix === 'restore') {
    return <button className="flag-btn add" onClick={() => api.restoreMissing(issue.missIdx)}><Icon name="plus" size={12} />Restore line</button>;
  }
  if (issue.fix === 'ack') {
    return <button className="flag-btn ghost" onClick={() => api.accept(issue.key)}><Icon name="check" size={12} sw={2.4} />Reviewed — accept</button>;
  }
  return <span className="ing-fix-auto">Resolves once corrected above</span>;
}

/* ---- Import Preview sheet (parsed estimate + validation panel) ---- */
function ImportPreviewSheet({ id, onClose }) {
  const R = window.RECON;
  const [ing, setIng] = React.useState(() => R.getIngest(id));
  const [editing, setEditing] = React.useState(null);   // fieldKey being typed into — keep its row mounted
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!ing) return null;

  const save = (next) => { setIng(next); R.updateIngest(next.id, next); };
  const api = {
    setField: (k, v) => save({ ...ing, fields: { ...ing.fields, [k]: v } }),
    setLine:  (lid, patch) => save({ ...ing, lines: ing.lines.map(l => l.id === lid ? { ...l, ...patch } : l) }),
    removeLine: (lid) => save({ ...ing, lines: ing.lines.filter(l => l.id !== lid) }),
    restoreMissing: (idx) => {
      const m = ing.missingLines[idx];
      const nl = [...ing.lines, { id: 'ir' + Date.now(), unitLabel: m.unitLabel || '', ...m }];
      save({ ...ing, lines: nl, missingLines: ing.missingLines.filter((_, i) => i !== idx) });
    },
    accept: (key) => save({ ...ing, accepted: { ...ing.accepted, [key]: true } }),
    focusField: (k) => setEditing(k),
    blurField: () => setEditing(null),
  };

  const issues = R.validateIngest(ing);
  const open = issues.filter(i => !i.resolved);
  // rows to render: all unresolved, plus the resolved field row currently being edited
  // (so typing a value doesn't unmount the input after the first character)
  const shown = issues.filter(i => !i.resolved || i.fieldKey === editing);
  const errs = open.filter(i => i.sev === 'error').length;
  const warns = open.filter(i => i.sev === 'warn').length;
  const status = R.ingestStatus(ing);
  const sm = INGEST_STATUS_META[status];
  const canQueue = status === 'clean';

  const parsedSub = R.ingestParsedSubtotal(ing);
  const st = ing.stated || {};
  const reconciles = st.subtotal == null || Math.abs(parsedSub - st.subtotal) <= 1;
  const lineIssue = {}; issues.forEach(i => { if (i.lineId && !i.resolved) lineIssue[i.lineId] = i; });

  const queue = () => {
    R.updateIngest(id, ing);
    const q = R.queueIngest(id);
    if (q) { if (R.logAgent) R.logAgent({ type:'validated', label:'Ingestion passed · ' + ing.fields.ro, sub: ing.fmtLabel + ' · opened on the pipeline as Estimating' }); reconToast('Ingestion passed · ' + ing.fields.ro + ' added to the pipeline as Estimating'); reconRefresh(); onClose(); }
    else { reconToast('Resolve all ingestion issues first'); }
  };

  const FIELDS = [['ro','RO number'],['vin','VIN'],['cust','Customer'],['veh','Vehicle'],['carrier','Insurer'],['rateLabor','Labor rate']];
  const fieldErr = (k) => open.some(i => i.fieldKey === k);
  const fieldVal = (k) => { const v = ing.fields[k]; if (k === 'rateLabor') return v ? '$' + v + '/hr' : '—'; return v || '—'; };

  return (
    <div className="est-overlay" onClick={onClose}>
      <div className="est-sheet imp-sheet" onClick={(e) => e.stopPropagation()}>
        {/* header */}
        <div className="est-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="eyebrow">Import review · <span className="imp-fmt">{ing.fmtLabel}</span></div>
            <div className="est-veh">{ing.fields.veh || 'Unmapped vehicle'} <span className="leak-ro">{ing.fields.ro || '—'}</span></div>
            <div className="est-meta mono">{ing.fileName}</div>
          </div>
          <div className={'ing-status ' + sm.cls}><Icon name={sm.icon} size={14} sw={2.2} />{sm.label}</div>
          <button className="modal-x" onClick={onClose} style={{ alignSelf: 'flex-start' }}>×</button>
        </div>

        <div className="est-body">
          {ing.truncation &&
            <div className="ing-trunc"><Icon name="alert" size={14} />This estimate is long — only the first {ing.truncation.pagesRead} of {ing.truncation.pagesTotal} pages were read during import, so later line items may be missing. Compare the parsed subtotal against the document total below before adding it to the pipeline.</div>}
          {/* validation panel */}
          <div className={'ing-panel ' + sm.cls}>
            <div className="ing-panel-head">
              <Icon name={sm.icon} size={16} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ing-panel-t">
                  {status === 'clean' ? 'Ingestion checks passed — parse verified' :
                   status === 'errors' ? errs + ' error' + (errs === 1 ? '' : 's') + (warns ? ' · ' + warns + ' to review' : '') + ' must be resolved' :
                   warns + ' item' + (warns === 1 ? '' : 's') + ' to review before scanning'}
                </div>
                <div className="ing-panel-s">The agent compared the parsed data against the source document and standard estimate structure.</div>
              </div>
            </div>

            {shown.length > 0 &&
              <div className="ing-issues">
                {shown.map(iss => (
                  <div key={iss.key} className={'ing-issue ' + (iss.resolved ? 'resolved' : iss.sev)}>
                    <span className="ing-sev"><span className="ing-sev-dot" /></span>
                    <div className="ing-issue-main">
                      <div className="ing-issue-top"><span className="ing-cat">{iss.cat}</span><span className="ing-field">{iss.field}</span></div>
                      <div className="ing-vs">
                        <span className="ing-parsed">Parsed: <b>{iss.parsed}</b></span>
                        <span className="ing-arrow">→</span>
                        <span className="ing-expected">{iss.expected}</span>
                      </div>
                    </div>
                    <div className="ing-fix"><FixControl issue={iss} ing={ing} api={api} /></div>
                  </div>
                ))}
              </div>}

            {open.length === 0 &&
              <div className="ing-allclear"><Icon name="check" size={14} sw={2.4} />Every required field, line item, and total reconciles. Ready for the Profit Finder scan.</div>}
          </div>

          {/* parsed fields */}
          <div className="ing-fields">
            {FIELDS.map(([k, label]) => (
              <div key={k} className={'ing-field-cell' + (fieldErr(k) ? ' bad' : '')}>
                <span className="ing-fc-l">{label}</span>
                <span className={'ing-fc-v' + (k === 'vin' || k === 'ro' ? ' mono' : '')}>{fieldVal(k)}</span>
              </div>
            ))}
          </div>

          {/* parsed line items */}
          <div className="ing-lines">
            <div className="ing-lines-head">
              <span>Parsed line items</span>
              <span className="ing-lines-ct">{ing.lines.length} {ing.lines.length === 1 ? 'line' : 'lines'}{ing.missingLines.length ? ' · ' + ing.missingLines.length + ' dropped' : ''}</span>
            </div>
            <div className="est-row est-row-h ing-row">
              <span className="ec-op">Op</span><span className="ec-desc">Description</span>
              <span className="ec-num">Units</span><span className="ec-num">Rate</span><span className="ec-amt">Amount</span>
            </div>
            {ing.lines.map(l => {
              const iss = lineIssue[l.id];
              const meta = CAT_META[l.cat] || { unit: '' };
              return (
                <div key={l.id} className={'est-row ing-row' + (iss ? ' flagged ' + iss.sev : '')}>
                  <span className="ec-op"><span className={'ing-op' + (iss && iss.fix === 'op' ? ' bad' : '')}>{l.op}</span></span>
                  <span className="ec-desc ing-desc"><Icon name={meta.icon} size={12} style={{ color:'var(--ink-faint)' }} />{l.desc}{iss && <span className="ing-row-tag">{iss.cat}</span>}</span>
                  <span className="ec-num mono">{l.units}<em className="ec-unit">{l.unitLabel}</em></span>
                  <span className="ec-num mono">{l.cat === 'part' || l.cat === 'sublet' ? '$' : ''}{l.rate}</span>
                  <span className="ec-amt mono">{usd(lineAmt(l))}</span>
                </div>
              );
            })}
            {ing.missingLines.map((m, i) => (
              <div key={'m' + i} className="est-row ing-row dropped">
                <span className="ec-op"><span className="ing-op bad">{m.op}</span></span>
                <span className="ec-desc ing-desc"><Icon name="alert" size={12} style={{ color:'var(--loss)' }} />{m.desc}<span className="ing-row-tag err">dropped</span></span>
                <span className="ec-num mono">{m.units}<em className="ec-unit">{m.unitLabel}</em></span>
                <span className="ec-num mono">{'$' + m.rate}</span>
                <span className="ec-amt mono">{usd(lineAmt(m))}</span>
              </div>
            ))}
          </div>

          {/* totals reconcile */}
          <div className="ing-recon">
            <div className="ing-recon-card">
              <div className="ing-recon-row"><span>Parsed subtotal</span><b className="mono">{usd(parsedSub)}</b></div>
              <div className="ing-recon-row"><span>Document subtotal</span><b className="mono">{st.subtotal != null ? usd(st.subtotal) : '—'}</b></div>
              <div className={'ing-recon-row foot ' + (reconciles ? 'ok' : 'bad')}>
                <span>{reconciles ? <><Icon name="check" size={13} sw={2.4} />Line items reconcile</> : <><Icon name="alert" size={13} />Off by {usd(Math.abs(parsedSub - st.subtotal))}</>}</span>
                <b className="mono">Tax {st.tax != null ? usd(st.tax) : '—'} · Total {st.total != null ? usd(st.total) : '—'}</b>
              </div>
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="est-foot">
          <span className="est-foot-note">{canQueue ? 'Passed ingestion — ready to scan' : (errs ? errs + ' error' + (errs === 1 ? '' : 's') + ' to fix' : warns + ' to review')}</span>
          <button className="btn-flat" onClick={onClose}>Close</button>
          <button className="btn-primary" disabled={!canQueue} onClick={queue} title={canQueue ? 'Open this estimate on the pipeline as Estimating & scan it' : 'Resolve all issues first'}>
            <Icon name="pipeline" size={14} />Add to pipeline
          </button>
        </div>
      </div>
    </div>
  );
}

window.UploadEstimateModal = UploadEstimateModal;
window.ImportPreviewSheet = ImportPreviewSheet;
window.openImport = openImport;
window.INGEST_STATUS_META = INGEST_STATUS_META;
window.INGEST_FMT = INGEST_FMT;
