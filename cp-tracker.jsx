/* ============ RECON — Customer Pay RO Tracker ============
   Pulls straight from the pipeline: every open repair order on the board is a
   row (RO# assigned or not); closing a row books the RO through the normal
   close flow. Current-month $ stays MANUALLY entered (like the sheet). The
   only CP-local data is a per-RO overlay (status, manual parts, paying, notes). */

window.RECON_CP = (function () {
  const META = 'recon-cp-meta', CUR = 'recon-cp-current';
  const OPEN_STATUSES = ['Pending Insurance', 'Pending Parts', 'Approved', 'Other'];
  const STATUSES = [...OPEN_STATUSES, 'Closed'];
  const STATUS_DOT = { 'Pending Insurance': '#C77D2B', 'Pending Parts': '#8A63D6', 'Approved': '#2E9468', 'Other': '#8A8880', 'Closed': '#B5B3AB' };
  const R = () => window.RECON;

  // per-RO overlay for tracker-only fields
  let meta = {};
  try { meta = JSON.parse(localStorage.getItem(META) || '{}'); } catch (e) {}
  const persistMeta = () => { try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) {} };
  const metaOf = (ro) => meta[ro] || {};
  function setMeta(ro, patch) { meta[ro] = { ...(meta[ro] || {}), ...patch }; persistMeta(); }

  // one-time migration: old standalone tracker rows → real pipeline jobs
  try {
    if (!localStorage.getItem('recon-cp-migrate-v1')) {
      const old = JSON.parse(localStorage.getItem('recon-cp-rows') || '[]');
      (Array.isArray(old) ? old : []).forEach(r => {
        if (r.status === 'Closed') return;                       // legacy closed rows aren't re-booked
        if (!(r.cust || r.veh || +r.amt > 0)) return;            // skip empty placeholder rows
        const job = R().addJob({ cust: r.cust, veh: r.veh, amt: +r.amt || 0, carrier: 'Customer Pay' });
        if (r.ro && r.ro !== 'TBD') { try { R().setRoNum(job.ro, r.ro); } catch (e) {} }
        setMeta(job.ro, { status: OPEN_STATUSES.includes(r.status) ? r.status : 'Approved', parts: +r.parts || 0, paying: r.paying || '', notes: r.notes || '' });
      });
      localStorage.removeItem('recon-cp-rows');
      localStorage.removeItem('recon-cp-current');
      localStorage.setItem('recon-cp-migrate-v1', '1');
    }
  } catch (e) {}

  function cfg() {
    let s = {}; try { s = R().getSettings(); } catch (e) {}
    const n = (v, d) => (isFinite(+v) && +v > 0 ? +v : d);
    return { grossPct: n(s.cpGrossPct, 65), suppliesPct: n(s.cpSuppliesPct, 10), commPct: n(s.cpCommissionPct, 10), payoutPct: n(s.cpPayoutPct, 70) };
  }
  const labor = (r) => Math.max(0, (+r.amt || 0) - (+r.parts || 0));
  const supplies = (r) => labor(r) * cfg().suppliesPct / 100;

  // parts $ parsed off the RO's working estimate (null when no lines written yet)
  function estParts(ro, lines) {
    let L = lines;
    if (!L) { try { L = JSON.parse(localStorage.getItem('recon-est-' + ro) || 'null'); } catch (e) {} }
    if (!Array.isArray(L) || !L.length) return null;
    try { const b = R().gpBreakdown(L); return b.partsRev + b.subletRev; } catch (e) { return null; }
  }
  const stageStatus = (j) => j.stage === 'parts' ? 'Pending Parts' : j.stage === 'insurance' ? 'Pending Insurance' : 'Approved';
  const stageName = (j) => { const s = R().STAGES.find(x => x.id === j.stage); return s ? s.name : ''; };

  // open rows — every live repair order on the pipeline board
  function openRows() {
    return R().jobs.map(j => {
      const m = metaOf(j.ro), lp = estParts(j.ro);
      return {
        id: j.ro, ro: j.ro, roNum: j.roNum || '',
        cust: j.cust === 'New customer' ? '' : (j.cust || ''),
        veh: j.veh === 'New vehicle' ? '' : (j.veh || ''),
        status: OPEN_STATUSES.includes(m.status) ? m.status : stageStatus(j),
        amt: j.amt || 0, parts: lp != null ? lp : (+m.parts || 0), partsDerived: lp != null,
        paying: m.paying || '', notes: m.notes || '', closedAt: null, open: true, stageName: stageName(j), _job: j,
      };
    });
  }
  // closed rows — booked records (kept on the tracker until removed)
  function closedRows() {
    return R().allClosedRecords().filter(r => !metaOf(r.ro).hidden).map(r => {
      const m = metaOf(r.ro), lp = estParts(r.ro, r.lines);
      return {
        id: r.ro, ro: r.ro, roNum: r.roNum || '', cust: r.cust || '', veh: r.veh || '',
        status: 'Closed', amt: r.amt || 0, parts: lp != null ? lp : (+m.parts || 0), partsDerived: lp != null,
        paying: m.paying || '', notes: m.notes || '', closedAt: r.closedAt || 0, open: false, gp: r.gp || 0,
      };
    }).sort((a, b) => b.closedAt - a.closedAt);
  }
  const rows = () => [...openRows(), ...closedRows()];

  // Current-month $ — MANUAL entry, exactly like the sheet (never auto-filled).
  // Resets to zero when a new month starts.
  const monthKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  let cur = null;
  try { cur = JSON.parse(localStorage.getItem(CUR) || 'null'); } catch (e) {}
  if (!cur || cur.month !== monthKey()) cur = { month: monthKey(), labor: 0, gross: 0 };
  const persistCur = () => { try { localStorage.setItem(CUR, JSON.stringify(cur)); } catch (e) {} };
  persistCur();
  function current() { return { ...cur }; }

  // working days, Sundays off — matches the sheet's NETWORKDAYS.INTL("0000001")
  function workdays(a, b) {
    let n = 0; const d = new Date(a); d.setHours(0, 0, 0, 0);
    const end = new Date(b); end.setHours(0, 0, 0, 0);
    while (d <= end) { if (d.getDay() !== 0) n++; d.setDate(d.getDate() + 1); }
    return n;
  }
  function pace(mtd) {
    const now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), 1), eom = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const el = workdays(start, now);
    return el > 0 ? mtd / el * workdays(start, eom) : 0;
  }

  function summary() {
    const c = cfg();
    const open = openRows();
    const outstanding = open.reduce((a, r) => a + (+r.amt || 0), 0);
    const openParts = open.reduce((a, r) => a + (+r.parts || 0), 0);
    const openLabor = open.reduce((a, r) => a + labor(r), 0);
    const openSupplies = open.reduce((a, r) => a + supplies(r), 0);
    const estLabor = openLabor + cur.labor - openSupplies;
    const estGross = openLabor * c.grossPct / 100 + cur.gross;
    return {
      openCount: open.length, outstanding, openParts, openLabor, openSupplies,
      curLabor: cur.labor, curGross: cur.gross,
      laborPace: pace(cur.labor), grossPace: pace(cur.gross),
      estLabor, estGross,
      estGpPct: estLabor > 0 ? estGross / estLabor : null,
      curGpPct: cur.labor > 0 ? cur.gross / cur.labor : null,
      commission: estGross * c.commPct / 100,
      payout: estGross * c.commPct / 100 * c.payoutPct / 100,
      commissionCur: cur.gross * c.commPct / 100,
      payoutCur: cur.gross * c.commPct / 100 * c.payoutPct / 100,
    };
  }

  // patch fields that live on the job itself (and keep the persisted copy in sync)
  function patchJob(ro, patch) {
    const j = R().jobs.find(x => x.ro === ro); if (!j) return;
    Object.assign(j, patch);
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); const n = nj.find(x => x.ro === ro); if (n) { Object.assign(n, patch); localStorage.setItem('recon-newjobs', JSON.stringify(nj)); } } catch (e) {}
    R().touchJob(ro);
  }

  const notify = () => { try { reconRefresh(); } catch (e) {} };
  return {
    STATUSES, OPEN_STATUSES, STATUS_DOT, cfg, labor, supplies, summary, workdays, pace, rows, current,
    setCurrent(patch) { Object.assign(cur, patch); persistCur(); notify(); },
    openCount: () => R().jobs.length,
    add() { const job = R().addJob({ carrier: 'Customer Pay' }); notify(); return job; },
    update(ro, patch) {
      if (patch.cust != null) {
        const name = String(patch.cust).trim();
        patchJob(ro, { cust: name || 'New customer' });
        if (name && !R().customers.some(c => String(c.name).trim().toLowerCase() === name.toLowerCase())) {
          const j = R().jobs.find(x => x.ro === ro);
          R().addCustomer({ name, veh: j ? j.veh : '' });
        }
      }
      if (patch.veh != null) patchJob(ro, { veh: String(patch.veh).trim() || 'New vehicle' });
      if (patch.amt != null) R().setAmt(ro, +patch.amt || 0);
      if (patch.roNum != null) R().setRoNum(ro, patch.roNum);
      const m = {};
      ['status', 'parts', 'paying', 'notes'].forEach(k => { if (patch[k] != null) m[k] = patch[k]; });
      if (Object.keys(m).length) setMeta(ro, m);
      notify();
    },
    close(ro) { const res = R().closeRO(ro); notify(); return res; },
    reopen(ro) { const res = R().reopenRO(ro); if (res) setMeta(ro, { hidden: false }); notify(); return res; },
    remove(ro, open) {
      if (open) R().deleteJob(ro);
      else setMeta(ro, { hidden: true });   // closed records stay booked; just leave the tracker
      notify();
    },
  };
})();

// ---- shared bits ----
function cpParse(s) { const n = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function cpPct(p) { return p == null ? '—' : (p * 100).toFixed(1) + '%'; }
function cpEnterBlur(e) { if (e.key === 'Enter') e.currentTarget.blur(); }
function CPStatusPill({ status }) {
  const CP = window.RECON_CP;
  return <span className="pill neutral"><span className="pdot" style={{ background: CP.STATUS_DOT[status] || '#8A8880' }} />{status}</span>;
}

// ---- money-entry row for the current-month card ----
function CPMoneyRow({ label, hint, value, onCommit, right }) {
  return (
    <div className="cp-row">
      <div>
        <div className="lbl">{label}</div>
        {hint && <div className="hint2">{hint}</div>}
      </div>
      <div className="cp-money">
        <span className="pre">$</span>
        <input key={label + value} inputMode="decimal" defaultValue={value || ''} onKeyDown={cpEnterBlur} onBlur={(e) => onCommit(cpParse(e.target.value))} />
      </div>
      {right}
    </div>
  );
}

function CPTrackerView() {
  const R = window.RECON, CP = window.RECON_CP;
  const c = CP.cfg(), S = CP.summary();
  const [showClosed, setShowClosed] = React.useState(true);
  const [q, setQ] = React.useState('');
  const qq = q.trim().toLowerCase();
  const all = CP.rows();
  const rows = all.filter(r => (showClosed || r.open) && (!qq || [r.cust, r.roNum, r.veh, r.status, r.paying, r.notes].join(' ').toLowerCase().includes(qq)));
  const open = all.filter(r => r.open);
  const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const custOf = (name) => name ? R.customers.find(x => String(x.name).toLowerCase() === String(name).toLowerCase()) : null;
  const closeRow = (r) => {
    const p = R.closePreview(r.ro);
    if (!p) return;
    if (!confirm('Close this RO and book it?\n\n' + (p.veh || 'Repair order') + ' · ' + usd(p.amt) + ' · GP ' + usd(p.gp))) return;
    CP.close(r.ro);
    reconToast('RO closed — booked to today\u2019s sales and this month\u2019s CP totals');
  };

  return (
    <div className="page">
      <div className="kpi-row cp-kpis">
        <div className="kpi feature">
          <div className="k-label"><span className="eyebrow">Total open ROs</span></div>
          <div className="k-val">{S.openCount}</div>
          <div className="k-sub"><span>open ROs on the pipeline</span></div>
        </div>
        <div className="kpi">
          <div className="k-label"><span className="eyebrow">Outstanding balance</span></div>
          <div className="k-val">{usd(S.outstanding)}</div>
          <div className="k-sub"><span>open RO amounts</span></div>
        </div>
        <div className="kpi">
          <div className="k-label"><span className="eyebrow">Total ~ labor sales</span></div>
          <div className="k-val">{usd(Math.round(S.estLabor))}</div>
          <div className="k-sub"><span>open labor + MTD − supplies</span></div>
        </div>
        <div className="kpi">
          <div className="k-label"><span className="eyebrow">Total ~ gross balance</span></div>
          <div className="k-val">{usd(Math.round(S.estGross))}</div>
          <div className="k-sub"><span>{c.grossPct}% of open labor + MTD gross</span></div>
        </div>
        <div className="kpi">
          <div className="k-label"><span className="eyebrow">CP gross %</span></div>
          <div className="k-val">{cpPct(S.estGpPct)}</div>
          <div className="k-sub"><span>current month {cpPct(S.curGpPct)}</span></div>
        </div>
      </div>

      <div className="cp-grid">
        <div className="card set-card">
          <div className="set-card-h"><Icon name="trend" size={15} /><span>Current $ · {monthLabel}</span><em>entered daily from closed ROs</em></div>
          <CPMoneyRow label="Labor sales · MTD" hint="running month total — entered manually" value={S.curLabor}
            onCommit={(v) => CP.setCurrent({ labor: v })}
            right={<div className="cp-pace"><div className="hint2">on pace</div><div className="val">{usd(Math.round(S.laborPace))}</div></div>} />
          <CPMoneyRow label="Gross · MTD" hint="running month total — entered manually" value={S.curGross}
            onCommit={(v) => CP.setCurrent({ gross: v })}
            right={<div className="cp-pace"><div className="hint2">on pace</div><div className="val">{usd(Math.round(S.grossPace))}</div></div>} />
          <div className="cp-row">
            <div><div className="lbl">Gross %</div><div className="hint2">MTD gross ÷ MTD labor</div></div>
            <div className="val">{cpPct(S.curGpPct)}</div>
          </div>
          <div className="set-note"><Icon name="clock" size={13} /><span>These stay manual — type your running totals in; nothing auto-fills. Pace projects month-end from working days elapsed, Sundays off.</span></div>
        </div>

        <div className="card set-card">
          <div className="set-card-h"><Icon name="target" size={15} /><span>Commission</span><em>{c.commPct}% of gross · ×{c.payoutPct}% payout</em></div>
          <div className="cp-row">
            <div><div className="lbl">Est. pool · open + current</div><div className="hint2">{c.commPct}% of est. gross balance</div></div>
            <div className="val">{usd(Math.round(S.commission))}</div>
          </div>
          <div className="cp-row">
            <div><div className="lbl">Est. payout</div><div className="hint2">×{c.payoutPct}% — rough gross-from-sales</div></div>
            <div className="val strong">{usd(Math.round(S.payout))}</div>
          </div>
          <div className="cp-row">
            <div><div className="lbl">Current month pool</div><div className="hint2">{c.commPct}% of MTD gross</div></div>
            <div className="val">{usd(Math.round(S.commissionCur))}</div>
          </div>
          <div className="cp-row">
            <div><div className="lbl">Current month payout</div><div className="hint2">×{c.payoutPct}%</div></div>
            <div className="val strong">{usd(Math.round(S.payoutCur))}</div>
          </div>
          <div className="set-note"><Icon name="settings" size={13} /><span>Rates live in Settings → Customer pay tracker.</span></div>
        </div>
      </div>

      <div className="sec-head">
        <h2>Customer Pay RO Tracker</h2>
        <span className="hint">{open.length} open on the pipeline · labor = amount − parts · supplies = {c.suppliesPct}% of labor</span>
      </div>
      <FilterBar q={q} setQ={setQ} placeholder="Search customer, RO, vehicle…"
        toggles={[{ key: 'closed', value: showClosed, onChange: setShowClosed, icon: 'check', label: 'Show closed', badge: all.length - open.length }]}
        count={rows.length} total={all.length} />
      <div className="card" style={{ overflow: 'auto' }}>
        <table className="tbl cp-tbl">
          <colgroup>
            <col style={{ width: '15%' }} /><col style={{ width: '8%' }} /><col style={{ width: '11%' }} /><col style={{ width: '13%' }} />
            <col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} />
            <col style={{ width: '9%' }} /><col /><col style={{ width: 70 }} />
          </colgroup>
          <thead><tr>
            <th>Customer</th><th>RO#</th><th>Vehicle</th><th>Status</th>
            <th style={{ textAlign: 'right' }}>$ Amount</th><th style={{ textAlign: 'right' }}>$ Parts</th>
            <th style={{ textAlign: 'right' }}>$ Labor</th><th style={{ textAlign: 'right' }}>$ Supplies</th>
            <th>Paying</th><th>Notes</th><th></th>
          </tr></thead>
          <tbody>
            {rows.map(r => {
              const cust = custOf(r.cust);
              return (
                <tr key={r.id} className={r.open ? '' : 'cp-closed'}>
                  <td>
                    {r.open
                      ? <input className="cp-in" list="cp-cust-list" defaultValue={r.cust} placeholder="Customer" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { cust: e.target.value.trim() })} />
                      : <span>{r.cust || '—'}</span>}
                    {cust && <div className="sub-cell cp-link" onClick={() => openCustomer(cust)}>View customer →</div>}
                  </td>
                  <td>{r.open
                    ? <input className="cp-in num" defaultValue={r.roNum} placeholder="TBD" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { roNum: e.target.value.trim() })} />
                    : <span className="mono">{r.roNum || '—'}</span>}</td>
                  <td>
                    {r.open
                      ? <input className="cp-in" defaultValue={r.veh} placeholder="Vehicle" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { veh: e.target.value.trim() })} />
                      : <span>{r.veh || '—'}</span>}
                    {r.open && r._job && <div className="sub-cell cp-link" onClick={() => openJob(r._job)}>View job →</div>}
                  </td>
                  <td>
                    {r.open
                      ? <Select value={r.status} onChange={(v) => CP.update(r.ro, { status: v })} options={CP.OPEN_STATUSES} />
                      : <CPStatusPill status="Closed" />}
                    {r.open && r.stageName && <div className="sub-cell">Pipeline · {r.stageName}</div>}
                  </td>
                  <td>{r.open
                    ? <input className="cp-in num" inputMode="decimal" defaultValue={r.amt || ''} placeholder="0" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { amt: cpParse(e.target.value) })} />
                    : <span className="mono" style={{ display: 'block', textAlign: 'right' }}>{usd(r.amt)}</span>}</td>
                  <td>{r.open && !r.partsDerived
                    ? <input className="cp-in num" inputMode="decimal" defaultValue={r.parts || ''} placeholder="0" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { parts: cpParse(e.target.value) })} />
                    : <span className="mono" style={{ display: 'block', textAlign: 'right' }} title={r.partsDerived ? 'From the estimate\u2019s parts & sublet lines' : ''}>{usd(Math.round(r.parts))}</span>}</td>
                  <td className="num mono">{usd(Math.round(CP.labor(r)))}</td>
                  <td className="num mono">{usd(Math.round(CP.supplies(r)))}</td>
                  <td><input className="cp-in" defaultValue={r.paying} placeholder="—" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { paying: e.target.value })} /></td>
                  <td><input className="cp-in" defaultValue={r.notes} placeholder="Add a note…" onKeyDown={cpEnterBlur} onBlur={(e) => CP.update(r.ro, { notes: e.target.value })} /></td>
                  <td>
                    <div className="cp-act">
                      {r.open
                        ? <button className="icon-btn" title="Close & book this RO" onClick={() => closeRow(r)}><Icon name="check" size={14} /></button>
                        : <button className="icon-btn" title="Reopen — restore to the pipeline" onClick={() => { CP.reopen(r.ro); reconToast('RO reopened — restored to the pipeline at Ready'); }}><Icon name="sync" size={13} /></button>}
                      <button className="icon-btn" title={r.open ? 'Delete repair order' : 'Remove from tracker (stays booked)'} onClick={() => { if (confirm(r.open ? 'Delete this repair order from the pipeline?' : 'Remove this closed RO from the tracker? It stays booked in reports.')) CP.remove(r.ro, r.open); }}><Icon name="trash" size={14} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={11} style={{ padding: '26px 14px', color: 'var(--ink-faint)', fontSize: 13 }}>No open repair orders on the pipeline — add one below, or create a job from the Pipeline board.</td></tr>}
          </tbody>
          <tfoot><tr>
            <td colSpan={4} className="tf-label">Open totals</td>
            <td className="num mono tf-total">{usd(S.outstanding)}</td>
            <td className="num mono">{usd(Math.round(S.openParts))}</td>
            <td className="num mono">{usd(Math.round(S.openLabor))}</td>
            <td className="num mono">{usd(Math.round(S.openSupplies))}</td>
            <td colSpan={3}></td>
          </tr></tfoot>
        </table>
        <div className="cp-add" onClick={() => CP.add()}><Icon name="plus" size={14} />Add repair order</div>
      </div>
      <datalist id="cp-cust-list">{R.customers.map(cu => <option key={cu._id || cu.name} value={cu.name}></option>)}</datalist>
    </div>
  );
}

// compact dashboard strip
function CPTrackerCard({ go }) {
  const CP = window.RECON_CP; if (!CP) return null;
  const S = CP.summary(), c = CP.cfg();
  return (
    <div className="cp-dash">
      <div className="sec-head">
        <h2>Customer pay</h2>
        <span className="hint">RO tracker · {S.openCount} open</span>
        <span className="more" onClick={() => go('cptracker')}>Open tracker →</span>
      </div>
      <div className="card mb18">
        <div className="cp-strip">
          <div className="cp-cell" onClick={() => go('cptracker')}><div className="cc-l">Open ROs</div><div className="cc-v">{S.openCount}</div><div className="cc-s">on the pipeline</div></div>
          <div className="cp-cell" onClick={() => go('cptracker')}><div className="cc-l">Outstanding</div><div className="cc-v">{usd(S.outstanding)}</div><div className="cc-s">open balances</div></div>
          <div className="cp-cell" onClick={() => go('cptracker')}><div className="cc-l">~ Labor sales</div><div className="cc-v">{usd(Math.round(S.estLabor))}</div><div className="cc-s">open + MTD</div></div>
          <div className="cp-cell" onClick={() => go('cptracker')}><div className="cc-l">~ Gross balance</div><div className="cc-v">{usd(Math.round(S.estGross))}</div><div className="cc-s">{c.grossPct}% of open labor</div></div>
          <div className="cp-cell" onClick={() => go('cptracker')}><div className="cc-l">CP gross %</div><div className="cc-v">{cpPct(S.estGpPct)}</div><div className="cc-s">current {cpPct(S.curGpPct)}</div></div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { CPTrackerView, CPTrackerCard, CPStatusPill });
