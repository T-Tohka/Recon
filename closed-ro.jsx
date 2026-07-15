/* ============ RECON — Closed RO detail (read-only snapshot) ============ */
/* Opens a fully-detailed view of a repair order that was closed today, pulled
   from the snapshot booked at close time — it does NOT re-open or revert the RO. */

function openClosedRO(rec) { window.dispatchEvent(new CustomEvent('recon:closed-ro', { detail: rec })); }

function ClosedRODrawer({ rec, onClose }) {
  const R = window.RECON;
  const [confirmReopen, setConfirmReopen] = React.useState(false);
  React.useEffect(() => { setConfirmReopen(false); }, [rec]);
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!rec) return null;

  const meta = (typeof CAT_META !== 'undefined') ? CAT_META : {};
  const amt = (l) => Math.round((Number(l.units) || 0) * (Number(l.rate) || 0));
  const lines = Array.isArray(rec.lines) ? rec.lines : [];
  const linesTotal = lines.reduce((a, l) => a + amt(l), 0);
  const hasCust = R.customers.some(c => c.ro === rec.ro);
  const log = Array.isArray(rec.log) ? rec.log : (R.getActivity ? R.getActivity(rec.ro) : []);

  const details = [
    ['Pay type', rec.carrier],
    ['Claim #', rec.claim || '—', true],
    ['Color', rec.color || '—'],
    ['VIN', rec.vin || '—', true],
    ['Days in shop', (rec.days != null ? rec.days + 'd' : '—')],
    ['Closed at', rec.time || '—'],
  ];

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>

        <div className="dr-head">
          <button className="dr-close" onClick={onClose} title="Close">×</button>
          <div className="dr-id">
            <div className="dr-av" style={{ background:'var(--st-ready-wash)', color:'var(--good)' }}><Icon name="check" size={20} sw={2.4} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="dr-name">{rec.veh}</div>
              <div className="dr-veh">{rec.color && rec.color !== '—' ? rec.color + ' · ' : ''}{rec.cust}</div>
              <div className="dr-tags">
                <Pill kind="good" dot="#2E9468">Closed{rec.time ? ' · ' + rec.time : ''}</Pill>
                <span className="dr-ro mono">{rec.roNum || 'No RO #'}</span>
              </div>
            </div>
          </div>
          <div className="dr-actions">
            <button className="btn-ghost btn-teal" onClick={() => openAction({ kind:'call', customer:{ name:rec.cust, veh:rec.veh, ro:rec.ro } })}><Icon name="phone" size={14} />Call</button>
            <button className="btn-ghost" onClick={() => openAction({ kind:'email', customer:{ name:rec.cust, veh:rec.veh, ro:rec.ro } })}><Icon name="mail" size={14} />Email</button>
            {hasCust &&
              <button className="btn-ghost" onClick={() => { onClose(); openCustomer(rec.ro); }}><Icon name="users" size={14} />Customer</button>}
          </div>
        </div>

        <div className="dr-facts">
          <div className="dr-fact"><div className="dr-fact-v">{usd(rec.amt)}</div><div className="dr-fact-l">Sale</div></div>
          <div className="dr-fact"><div className="dr-fact-v" style={{ color:'var(--good)' }}>{usd(rec.gp)}</div><div className="dr-fact-l">Gross profit</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{rec.gpPct != null ? rec.gpPct + '%' : (rec.amt ? Math.round(rec.gp / rec.amt * 100) + '%' : '—')}</div><div className="dr-fact-l">GP margin</div></div>
          <div className="dr-fact"><div className="dr-fact-v mono" style={{ fontSize:13 }}>{rec.roNum ? '#' + rec.roNum.replace(/^RO-?/i, '') : 'No RO #'}</div><div className="dr-fact-l">Order</div></div>
        </div>

        <div className="dr-flagbar" style={{ background:'var(--st-ready-wash)', color:'var(--good)', borderColor:'#BFE0CD' }}>
          <Icon name="shield" size={14} /><span>Booked snapshot — read-only. Closing details are preserved as they were at {rec.time || 'close'}.</span>
        </div>

        <div className="dr-body">
          <div className="dr-section-label">Order details</div>
          <div className="vd-grid">
            {details.map(([k, v, mono], i) => (
              <div key={i} className="vd-row"><span>{k}</span><b className={mono ? 'mono' : ''}>{v}</b></div>
            ))}
          </div>

          {lines.length > 0 &&
            <React.Fragment>
              <div className="dr-section-label" style={{ marginTop: 20 }}>Estimate breakdown</div>
              <div className="cd-lines">
                {lines.map((l, i) => {
                  const m = meta[l.cat] || { name: l.cat, icon: 'estimate', unit: '' };
                  return (
                    <div key={i} className="cd-line">
                      <span className="cd-line-ic"><Icon name={m.icon} size={14} /></span>
                      <div className="cd-line-main">
                        <div className="cd-line-desc">{l.desc}</div>
                        <div className="cd-line-sub">{m.name} · {l.units}{(l.unitLabel || m.unit) ? ' ' + (l.unitLabel || m.unit) : ''} × {l.cat === 'part' || l.cat === 'sublet' ? '$' : ''}{l.rate}</div>
                      </div>
                      <span className="cd-line-amt mono">{usd(amt(l))}</span>
                    </div>
                  );
                })}
                <div className="cd-line cd-line-total">
                  <span className="cd-line-ic" style={{ visibility:'hidden' }} />
                  <div className="cd-line-main"><div className="cd-line-desc">Estimate total</div></div>
                  <span className="cd-line-amt mono">{usd(linesTotal || rec.amt)}</span>
                </div>
              </div>
            </React.Fragment>}

          {log.length > 0 &&
            <React.Fragment>
              <div className="dr-section-label" style={{ marginTop: 20 }}>History</div>
              <div className="dr-activity">
                {log.map((a, i) => (
                  <div key={i} className="act-row">
                    <div className={'act-ic ' + (a.type || '')}><Icon name={a.icon || 'check'} size={13} /></div>
                    <div className="act-body">
                      <div className="act-label">{a.label}</div>
                      <div className="act-when">{relTime(a.ts)}</div>
                    </div>
                    {a.delta != null && <span className={'act-delta mono ' + (a.delta >= 0 ? 'up' : 'down')}>{a.delta >= 0 ? '+' : ''}{usd(a.delta)}</span>}
                  </div>
                ))}
              </div>
            </React.Fragment>}

          {confirmReopen
            ? <div className="dr-confirm reopen">
                <div className="dr-confirm-msg"><Icon name="alert" size={14} /><span>Reopen <b>{rec.roNum || rec.veh}</b>? This backs the <b>{usd(rec.amt)}</b> sale (GP {usd(rec.gp)}) out of today’s numbers and restores the job at <b>Ready</b>.</span></div>
                <div className="dr-confirm-row">
                  <button className="btn-flat" onClick={() => setConfirmReopen(false)}>Cancel</button>
                  <button className="btn-primary" onClick={() => {
                    const label = rec.roNum || rec.veh; const ro = rec.ro;
                    const res = R.reopenRO(ro);
                    onClose(); reconRefresh();
                    if (res) { reconToast(`${label} reopened — sale backed out`); if (res.job) openJob(res.job); }
                    else reconToast(`Couldn’t reopen ${label}`);
                  }}><Icon name="pipeline" size={14} />Reopen RO</button>
                </div>
              </div>
            : <button className="dr-reopen" onClick={() => setConfirmReopen(true)}><Icon name="pipeline" size={13} />Reopen RO</button>}
        </div>
      </aside>
    </div>
  );
}

window.ClosedRODrawer = ClosedRODrawer;
window.openClosedRO = openClosedRO;
