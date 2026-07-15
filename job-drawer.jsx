/* ============ RECON — Job / Repair-order detail drawer ============ */

function EtaCalendar({ value, onPick, onClear }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const sel = value ? value.split('-').map(Number) : null;
  const start = sel ? new Date(sel[0], sel[1] - 1, 1) : new Date(today.getFullYear(), today.getMonth(), 1);
  const [view, setView] = React.useState(start);
  const y = view.getFullYear(), m = view.getMonth();
  const first = new Date(y, m, 1).getDay();
  const nDays = new Date(y, m + 1, 0).getDate();
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const selKey = value || null;
  const cells = [...Array(first).fill(null), ...Array.from({ length: nDays }, (_, i) => i + 1)];
  return (
    <div className="eta-cal" onClick={e => e.stopPropagation()}>
      <div className="eta-cal-head">
        <button className="eta-cal-nav" onClick={() => setView(new Date(y, m - 1, 1))} title="Previous month"><Icon name="chevR" size={13} style={{ transform: 'rotate(180deg)' }} /></button>
        <span className="eta-cal-title">{view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <button className="eta-cal-nav" onClick={() => setView(new Date(y, m + 1, 1))} title="Next month"><Icon name="chevR" size={13} /></button>
      </div>
      <div className="eta-cal-grid">
        {['S','M','T','W','T','F','S'].map((d, i) => <span key={'d' + i} className="eta-cal-dow">{d}</span>)}
        {cells.map((d, i) => d === null
          ? <span key={'e' + i} />
          : <button key={d}
              className={'eta-cal-day' + (key(d) === selKey ? ' sel' : '') + (key(d) === todayKey ? ' today' : '') + (key(d) < todayKey ? ' past' : '')}
              onClick={() => onPick(key(d))}>{d}</button>)}
      </div>
      <div className="eta-cal-foot">
        <button className="eta-cal-link" onClick={() => onPick(todayKey)}>Today</button>
        {onClear && <button className="eta-cal-link danger" onClick={onClear}>Clear ETA</button>}
      </div>
    </div>
  );
}

function JobDrawer({ job, onClose }) {
  const R = window.RECON;
  const [confirmDel, setConfirmDel] = React.useState(false);
  const [editRo, setEditRo] = React.useState(false);
  const [roDraft, setRoDraft] = React.useState('');
  const [editEta, setEditEta] = React.useState(false);
  const etaRef = React.useRef(null);
  React.useEffect(() => { setConfirmDel(false); setEditRo(false); setEditEta(false); setRoDraft(job ? (job.roNum || '') : ''); }, [job]);
  React.useEffect(() => {
    if (!editEta) return;
    const onDoc = (e) => { if (etaRef.current && !etaRef.current.contains(e.target)) setEditEta(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [editEta]);
  const saveEta = (v) => { R.setEta(job.ro, v); setEditEta(false); reconRefresh(); const i = R.etaInfo(v); reconToast(v && i ? 'ETA set · ' + i.label : 'ETA cleared'); };
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!job) return null;

  const stages = R.STAGES;
  const ci = stages.findIndex(s => s.id === job.stage);
  const cur = stages[ci] || {};
  const finding = R.getFindings().find(p => p.ro === job.ro);
  const recoverable = finding ? finding.recoverable : 0;
  const pfLiveCount = finding ? finding.openCount : 0;
  const custRec = R.customerOfRo(job.ro);
  const custObj = custRec || { name: job.cust, veh: job.veh, ro: job.ro };
  const hasCust = !!custRec;
  const stale = R.isStale && R.isStale(job.ro);
  const idle = R.daysIdle ? R.daysIdle(job.ro) : 0;
  const days = R.jobDays ? R.jobDays(job) : (job.days || 0);
  const needsAction = job.priority || stale;
  const statusKind = cur.id === 'ready' ? 'good' : needsAction ? 'loss' : 'teal';

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>

        <div className="dr-head">
          <button className="dr-close" onClick={onClose} title="Close">×</button>
          <div className="dr-id">
            <div className="dr-av" style={{ background:'var(--surface-2)', color:'var(--ink-soft)' }}><Icon name="pipeline" size={20} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="dr-name">{job.veh}</div>
              <div className="dr-veh">{onFile(job.color) ? job.color + ' · ' : ''}{job.cust}</div>
              <div className="dr-tags">
                <Pill kind={statusKind} dot={cur.color}>{cur.name}</Pill>
                {editRo
                  ? <span className="dr-ro-edit">
                      <input className="inp mono" value={roDraft} autoFocus
                        onChange={e => setRoDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { R.setRoNum(job.ro, roDraft.trim()); setEditRo(false); reconRefresh(); reconToast(roDraft.trim() ? 'RO number set · ' + roDraft.trim() : 'RO number cleared'); } if (e.key === 'Escape') setEditRo(false); }}
                        placeholder="RO #" />
                      <button className="dr-ro-save" onClick={() => { R.setRoNum(job.ro, roDraft.trim()); setEditRo(false); reconRefresh(); reconToast(roDraft.trim() ? 'RO number set · ' + roDraft.trim() : 'RO number cleared'); }}>Save</button>
                    </span>
                  : <span className={'dr-ro mono clickable' + (job.roNum ? '' : ' empty')} title="Set repair-order number" onClick={() => { setRoDraft(job.roNum || ''); setEditRo(true); }}>{job.roNum || 'Set RO #'}</span>}
                {(() => {
                  const ei = job.eta ? R.etaInfo(job.eta) : null;
                  return (
                    <span ref={etaRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                      <span className={'dr-eta' + (ei ? (ei.overdue ? ' late' : '') : ' empty')} title={ei ? 'Change promised delivery date' : 'Set promised delivery date'} onClick={() => setEditEta(o => !o)}>
                        <Icon name="clock" size={11} />
                        {ei ? 'ETA ' + ei.label + (ei.overdue ? ' · late' : '') : 'Set ETA'}
                      </span>
                      {editEta && <EtaCalendar value={job.eta} onPick={saveEta} onClear={job.eta ? () => saveEta('') : null} />}
                    </span>
                  );
                })()}
                {!editEta && job.eta && <button className="dr-eta-x" title="Clear ETA" onClick={() => saveEta('')}>×</button>}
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
          <div className="dr-fact"><div className="dr-fact-v">{usd(job.amt)}</div><div className="dr-fact-l">Pre-tax total</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{days}d</div><div className="dr-fact-l">In shop</div></div>
          <div className="dr-fact"><div className="dr-fact-v mono">{ci + 1}/{stages.length}</div><div className="dr-fact-l">Stage</div></div>
          <div className="dr-fact"><div className="dr-fact-v" style={{ fontSize:13 }}>{job.carrier}</div><div className="dr-fact-l">Pay type</div></div>
        </div>

        {job.flag &&
          <div className="dr-flagbar"><Icon name="alert" size={14} /><span>{job.flag}</span></div>}

        {stale &&
          <div className="dr-flagbar"><Icon name="clock" size={14} /><span>No updates in {idle} days — follow up to keep this job moving</span></div>}

        {R.needsResubmit && R.needsResubmit(job.ro) && (() => {
          const firstSubmit = R.hasSubmitted ? !R.hasSubmitted(job.ro) : false;
          return (
          <div className="dr-resubmit">
            <Icon name="invoice" size={15} />
            <span>{firstSubmit
              ? `Estimate ready — submit to ${job.carrier}`
              : `Estimate changed — resubmit to ${job.carrier}`}</span>
            <button onClick={() => { R.markSubmitted(job.ro, job.amt); reconRefresh(); reconToast(`Estimate submitted to ${job.carrier}`); }}>{firstSubmit ? 'Submit to insurer' : 'Mark submitted'}</button>
          </div>
          );
        })()}

        <div className="dr-body">
          <div className="dr-section-label">Repair progress</div>
          <div className="track">
            {stages.map((s, i) => {
              const done = i < ci, current = i === ci;
              return (
                <div key={s.id} className={'track-row clickable' + (current ? ' current' : '') + (done ? ' done' : '')}
                  onClick={() => { if (i === ci) return; moveStage(job.ro, s.id); }}
                  title={i === ci ? 'Current stage' : 'Move to ' + s.name}>
                  <div className="track-marker">
                    <span className={'track-dot' + (current && needsAction ? ' flag' : '')}>{done && <Icon name="check" size={11} sw={2.6} />}</span>
                    {i < stages.length - 1 && <span className="track-line" />}
                  </div>
                  <div className="track-content">
                    <div className="track-stage">{s.name}{current && <Pill kind={needsAction ? 'loss' : 'teal'}>{needsAction ? 'needs action' : 'current'}</Pill>}</div>
                    <div className="track-when">{done ? 'Complete · tap to revert' : current ? `Day ${days} · in progress` : 'Upcoming · tap to move here'}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {finding && finding.recoverable > 0 &&
            <div className="gp-leak" style={{ marginTop: 18 }} onClick={() => { onClose(); reconGo('profit'); }}>
              <div className="atn-ic teal" style={{ width:30, height:30, flex:'0 0 30px' }}><Icon name="trend" size={15} /></div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:12.5, fontWeight:600 }}>+{usd(recoverable)} recoverable on this estimate</div>
                <div style={{ fontSize:11, color:'var(--ink-faint)' }}>{pfLiveCount} profit {pfLiveCount === 1 ? 'flag' : 'flags'} · open in Profit Finder</div>
              </div>
              <Icon name="chevR" size={15} style={{ color:'var(--ink-faint)' }} />
            </div>}

          <div className="dr-btn-row">
            <button className="btn-primary" style={{ flex: 1, minWidth: 130, display:'inline-flex', alignItems:'center', justifyContent:'center', gap:7 }} onClick={() => { onClose(); openEstimate(job); }}>
              <Icon name="estimate" size={14} />Open estimate
            </button>
            <button className="btn-flat" onClick={() => { advanceStage(job.ro); onClose(); }}>
              <Icon name="check" size={14} />{ci < stages.length - 1 ? 'Advance stage' : 'Close RO'}
            </button>
            <button className="btn-flat" onClick={() => openAction({ kind:'log', customer:custObj })}><Icon name="invoice" size={14} />Log update</button>
            {hasCust &&
              <button className="btn-flat" onClick={() => { onClose(); openCustomer(job.ro); }}><Icon name="users" size={14} />Customer record</button>}
          </div>

          {confirmDel
            ? <div className="dr-confirm">
                <div className="dr-confirm-msg"><Icon name="alert" size={14} /><span>Delete <b>{job.roNum || job.veh}</b> ({job.veh})? This removes the repair order and its estimate permanently.</span></div>
                <div className="dr-confirm-row">
                  <button className="btn-flat" onClick={() => setConfirmDel(false)}>Cancel</button>
                  <button className="btn-danger" onClick={() => { const label = job.roNum || job.veh; const ro = job.ro; onClose(); R.deleteJob(ro); reconRefresh(); reconToast(`${label} deleted`); }}><Icon name="trash" size={14} />Delete repair order</button>
                </div>
              </div>
            : <button className="dr-delete" onClick={() => setConfirmDel(true)}><Icon name="trash" size={13} />Delete repair order</button>}
        </div>
      </aside>
    </div>
  );
}

window.JobDrawer = JobDrawer;
