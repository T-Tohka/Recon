/* ============ RECON — Job / Repair-order detail drawer ============ */

function JobDrawer({ job, onClose }) {
  const R = window.RECON;
  const [confirmDel, setConfirmDel] = React.useState(false);
  React.useEffect(() => { setConfirmDel(false); }, [job]);
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!job) return null;

  const stages = R.STAGES;
  const ci = stages.findIndex(s => s.id === job.stage);
  const cur = stages[ci] || {};
  const pf = R.profitFinder.find(p => p.ro === job.ro);
  const recoverable = pf ? pf.flags.reduce((a, f) => a + f.amt, 0) : 0;
  const custObj = { name: job.cust, veh: job.veh, ro: job.ro };
  const hasCust = R.customers.some(c => c.ro === job.ro);
  const stale = R.isStale && R.isStale(job.ro);
  const idle = R.daysIdle ? R.daysIdle(job.ro) : 0;
  const needsAction = job.priority || stale;
  const statusKind = ci >= 8 ? 'good' : needsAction ? 'loss' : 'teal';

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>

        <div className="dr-head">
          <button className="dr-close" onClick={onClose} title="Close">×</button>
          <div className="dr-id">
            <div className="dr-av" style={{ background:'var(--surface-2)', color:'var(--ink-soft)' }}><Icon name="pipeline" size={20} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="dr-name">{job.veh}</div>
              <div className="dr-veh">{job.color} · {job.cust}</div>
              <div className="dr-tags">
                <Pill kind={statusKind} dot={cur.color}>{cur.name}</Pill>
                <span className="dr-ro mono">{job.ro}</span>
              </div>
            </div>
          </div>
          <div className="dr-actions">
            <button className="btn-ghost btn-teal" onClick={() => openAction({ kind:'call', customer:custObj })}><Icon name="phone" size={14} />Call</button>
            <button className="btn-ghost" onClick={() => openAction({ kind:'text', customer:custObj })}><Icon name="message" size={14} />Text</button>
            <button className="btn-ghost" onClick={() => openAction({ kind:'email', customer:custObj })}><Icon name="mail" size={14} />Email</button>
          </div>
        </div>

        <div className="dr-facts">
          <div className="dr-fact"><div className="dr-fact-v">{usd(job.amt)}</div><div className="dr-fact-l">RO total</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{job.days}d</div><div className="dr-fact-l">In shop</div></div>
          <div className="dr-fact"><div className="dr-fact-v mono">{ci + 1}/{stages.length}</div><div className="dr-fact-l">Stage</div></div>
          <div className="dr-fact"><div className="dr-fact-v" style={{ fontSize:13 }}>{job.carrier}</div><div className="dr-fact-l">Pay type</div></div>
        </div>

        {job.flag &&
          <div className="dr-flagbar"><Icon name="alert" size={14} /><span>{job.flag}</span></div>}

        {stale &&
          <div className="dr-flagbar"><Icon name="clock" size={14} /><span>No updates in {idle} days — follow up to keep this job moving</span></div>}

        {R.needsResubmit && R.needsResubmit(job.ro) &&
          <div className="dr-resubmit">
            <Icon name="invoice" size={15} />
            <span>Estimate changed — resubmit to {job.carrier}</span>
            <button onClick={() => { R.clearResubmit(job.ro); reconRefresh(); reconToast(`Supplement submitted to ${job.carrier}`); }}>Mark submitted</button>
          </div>}

        <div className="dr-body">
          <div className="dr-section-label">Repair progress</div>
          <div className="track">
            {stages.map((s, i) => {
              const done = i < ci, current = i === ci;
              return (
                <div key={s.id} className={'track-row clickable' + (current ? ' current' : '') + (done ? ' done' : '')}
                  onClick={() => { if (i === ci) return; R.setStage(job.ro, s.id); reconRefresh(); reconToast(`${job.ro} moved to ${s.name}`); }}
                  title={i === ci ? 'Current stage' : 'Move to ' + s.name}>
                  <div className="track-marker">
                    <span className={'track-dot' + (current && needsAction ? ' flag' : '')}>{done && <Icon name="check" size={11} sw={2.6} />}</span>
                    {i < stages.length - 1 && <span className="track-line" />}
                  </div>
                  <div className="track-content">
                    <div className="track-stage">{s.name}{current && <Pill kind={needsAction ? 'loss' : 'teal'}>{needsAction ? 'needs action' : 'current'}</Pill>}</div>
                    <div className="track-when">{done ? 'Complete · tap to revert' : current ? `Day ${job.days} · in progress` : 'Upcoming · tap to move here'}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {pf &&
            <div className="gp-leak" style={{ marginTop: 18 }} onClick={() => { onClose(); reconGo('profit'); }}>
              <div className="atn-ic teal" style={{ width:30, height:30, flex:'0 0 30px' }}><Icon name="trend" size={15} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:12.5, fontWeight:600 }}>+{usd(recoverable)} recoverable on this estimate</div>
                <div style={{ fontSize:11, color:'var(--ink-faint)' }}>{pf.flags.length} profit flags · open in Profit Finder</div>
              </div>
              <Icon name="chevR" size={15} style={{ color:'var(--ink-faint)' }} />
            </div>}

          <div className="dr-btn-row">
            <button className="btn-primary" style={{ flex: 1, minWidth: 130, display:'inline-flex', alignItems:'center', justifyContent:'center', gap:7 }} onClick={() => { onClose(); openEstimate(job); }}>
              <Icon name="estimate" size={14} />Open estimate
            </button>
            <button className="btn-flat" onClick={() => { const next = R.advanceJob(job.ro); reconRefresh(); reconToast(next ? `${job.ro} advanced to ${next.name}` : `${job.ro} closed`); onClose(); }}>
              <Icon name="check" size={14} />{ci < stages.length - 1 ? 'Advance stage' : 'Close RO'}
            </button>
            <button className="btn-flat" onClick={() => openAction({ kind:'log', customer:custObj })}><Icon name="invoice" size={14} />Log update</button>
            {hasCust &&
              <button className="btn-flat" onClick={() => { onClose(); openCustomer(job.ro); }}><Icon name="users" size={14} />Customer record</button>}
          </div>

          {confirmDel
            ? <div className="dr-confirm">
                <div className="dr-confirm-msg"><Icon name="alert" size={14} /><span>Delete <b>{job.ro}</b> ({job.veh})? This removes the repair order and its estimate permanently.</span></div>
                <div className="dr-confirm-row">
                  <button className="btn-flat" onClick={() => setConfirmDel(false)}>Cancel</button>
                  <button className="btn-danger" onClick={() => { const ro = job.ro; onClose(); R.deleteJob(ro); reconRefresh(); reconToast(`${ro} deleted`); }}><Icon name="trash" size={14} />Delete repair order</button>
                </div>
              </div>
            : <button className="dr-delete" onClick={() => setConfirmDel(true)}><Icon name="trash" size={13} />Delete repair order</button>}
        </div>
      </aside>
    </div>
  );
}

window.JobDrawer = JobDrawer;
