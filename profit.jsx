/* ============ RECON — Profit Finder ============ */

function ProfitFinder() {
  const R = window.RECON;
  // Profit Finder only scans estimates up through Insurance Review — once parts are
  // ordered (or beyond), the estimate is locked, so the job drops off.
  const sIdx = (id) => R.STAGES.findIndex(s => s.id === id);
  const cutoff = sIdx('insurance');
  const isScannable = (ro) => { const j = R.jobs.find(x => x.ro === ro); return !j || sIdx(j.stage) <= cutoff; };
  const entries = R.profitFinder.filter(e => isScannable(e.ro));
  const [open, setOpen] = React.useState(entries[0] ? entries[0].ro : null);

  const jobOf = (e) => ({ ro: e.ro, veh: e.veh, cust: e.cust, carrier: e.carrier, amt: e.est });
  const isAdded = (e, fi) => window.flagOnEstimate(jobOf(e), fi);

  const total = entries.reduce((s, e) => s + e.flags.reduce((a, f) => a + f.amt, 0), 0);
  const flagCount = entries.reduce((s, e) => s + e.flags.length, 0);
  const capturedTotal = entries.reduce((s, e) =>
    s + e.flags.reduce((a, f, fi) => a + (isAdded(e, fi) ? f.amt : 0), 0), 0);
  const capturedCount = entries.reduce((s, e) => s + e.flags.filter((f, fi) => isAdded(e, fi)).length, 0);

  const byCat = {};
  entries.forEach(e => e.flags.forEach(f => { byCat[f.cat] = (byCat[f.cat] || 0) + f.amt; }));

  const toggle = (e, fi) => {
    const job = jobOf(e);
    if (window.flagOnEstimate(job, fi)) { window.removeFlagFromEstimate(job, fi); reconToast('Removed from ' + e.ro + ' estimate'); }
    else { window.addFlagToEstimate(job, e.flags[fi], fi); reconToast('Added to ' + e.ro + ' estimate · +' + usd(e.flags[fi].amt)); }
    reconRefresh();
  };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Profit Finder</h2>
        <span className="hint">Scans open estimates for missed labor, parts, refinish steps & supplement opportunities</span>
      </div>

      {/* summary */}
      <div className="pf-summary">
        <div className="card pf-stat" style={{ background:'var(--chrome)', borderColor:'#000' }}>
          <span className="eyebrow" style={{ color:'#7E848E' }}>Recoverable found</span>
          <div className="v" style={{ color:'#23D3C2' }}>{usd(total)}</div>
          <div className="s" style={{ color:'#9AA0AA' }}>across {entries.length} open {entries.length === 1 ? 'estimate' : 'estimates'}</div>
        </div>
        <div className="card pf-stat">
          <span className="eyebrow">Flags raised</span>
          <div className="v">{flagCount}</div>
          <div className="s">avg {usd(flagCount ? total / flagCount : 0)} per flag</div>
        </div>
        <div className="card pf-stat">
          <span className="eyebrow">Captured so far</span>
          <div className="v" style={{ color:'var(--good)' }}>{usd(capturedTotal)}</div>
          <div className="s">{capturedCount} {capturedCount === 1 ? 'line' : 'lines'} added to estimates</div>
        </div>
        <div className="card pf-stat">
          <span className="eyebrow">Biggest leak</span>
          <div className="v">Supplements</div>
          <div className="s">{usd(byCat.supp || 0)} in unbilled ADAS & hidden damage</div>
        </div>
      </div>

      {/* per-estimate cards */}
      {entries.length === 0 &&
        <div className="card"><div className="empty">No open estimates to scan. All flagged jobs have been closed or captured. 🎉</div></div>}
      {entries.map(e => {
        const eTotal = e.flags.reduce((a, f) => a + f.amt, 0);
        const isOpen = open === e.ro;
        return (
          <div key={e.ro} className={'card leak-card' + (isOpen ? ' open' : '')}>
            <div className="leak-head" onClick={() => setOpen(isOpen ? null : e.ro)}>
              <Icon name="chevR" size={16} style={{ color: 'var(--ink-faint)' }} className="chev" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="leak-veh">{e.veh}</div>
                <div className="leak-meta">{e.ro} · {e.cust} · {e.carrier} · current estimate {usd(e.est)}</div>
              </div>
              <div className="row gap6">
                {e.flags.length > 0 && <Pill kind="loss">{e.flags.length} flags</Pill>}
                <button className="leak-open" onClick={(ev) => { ev.stopPropagation(); openEstimate({ ro: e.ro, veh: e.veh, cust: e.cust, carrier: e.carrier, amt: e.est }); }}>Open estimate</button>
              </div>
              <div className="leak-recover">
                <div className="lr-amt">+{usd(eTotal)}</div>
                <div className="lr-lbl">recoverable</div>
              </div>
            </div>
            <div className="leak-flags">
              {e.flags.map((f, fi) => {
                const cat = R.PF_CAT[f.cat];
                const flagAdded = isAdded(e, fi);
                return (
                  <div key={fi} className="flag-row">
                    <div className={'flag-cat ' + cat.cls}><Icon name={cat.icon} size={16} /></div>
                    <div className="flag-main">
                      <div className="flag-name">{f.name} <span style={{ color:'var(--ink-faint)', fontWeight:500, fontSize:11 }}>· {cat.label}</span></div>
                      <div className="flag-why">{f.why}</div>
                    </div>
                    <div className="flag-amt">+{usd(f.amt)}</div>
                    <button className={'flag-add' + (flagAdded ? ' added' : '')} onClick={() => toggle(e, fi)} title={flagAdded ? 'Click to remove from estimate' : 'Add to estimate'}>
                      {flagAdded ? <><Icon name="check" size={13} /> Added</> : 'Add to estimate'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 14, lineHeight: 1.6 }}>
        Recon flags likely-missing items by comparing each estimate against repair logic and your historical line items.
        Always verify against the vehicle and OEM repair procedures before billing.
      </div>
    </div>
  );
}

window.ProfitFinder = ProfitFinder;
