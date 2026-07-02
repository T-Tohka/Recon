/* ============ RECON — Pipeline board ============ */

function PipelineView() {
  const R = window.RECON;
  const [drag, setDrag] = React.useState(null);     // ro being dragged
  const [overCol, setOverCol] = React.useState(null); // stage id hovered

  const drop = (stageId) => {
    if (drag) {
      const j = R.jobs.find(x => x.ro === drag);
      if (j && j.stage !== stageId) { R.setStage(drag, stageId); reconRefresh(); reconToast(`${drag} moved to ${R.STAGES.find(s => s.id === stageId).name}`); }
    }
    setDrag(null); setOverCol(null);
  };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Pipeline board</h2>
        <span className="hint">{R.jobs.length} active repair orders · {usd(R.jobs.reduce((a,j)=>a+j.amt,0))} in process · drag a card to move stage</span>
      </div>
      <div className="board-grid">
        {R.STAGES.map(s => {
          const js = R.jobs.filter(j => j.stage === s.id);
          return (
            <div key={s.id} className={'col' + (overCol === s.id ? ' drop-target' : '')}
              onDragOver={(e) => { if (drag) { e.preventDefault(); setOverCol(s.id); } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverCol(c => c === s.id ? null : c); }}
              onDrop={(e) => { e.preventDefault(); drop(s.id); }}>
              <div className="col-head">
                <div className="ch-top">
                  <span className="pc-dot" style={{ background: s.color, width: 8, height: 8 }} />
                  <span className="ch-name">{s.name}</span>
                </div>
                <span className="ch-count tnum">{js.length} {js.length === 1 ? 'job' : 'jobs'} · {js.length ? usd(js.reduce((a,j)=>a+j.amt,0)) : '—'}</span>
              </div>
              <div className="col-body">
                {js.map(j => {
                  const resub = R.needsResubmit && R.needsResubmit(j.ro);
                  const stale = R.isStale && R.isStale(j.ro);
                  const idle = R.daysIdle ? R.daysIdle(j.ro) : 0;
                  return (
                  <div key={j.ro} className={'job-card' + (drag === j.ro ? ' dragging' : '')} draggable
                    onClick={() => openJob(j)}
                    onDragStart={(e) => { setDrag(j.ro); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', j.ro); } catch (err) {} }}
                    onDragEnd={() => { setDrag(null); setOverCol(null); }}>
                    <div className="jc-top">
                      <span className="jc-ro">{j.ro}</span>
                      {(j.priority || resub || stale) && <Pill kind="loss" dot="#C24A36">action</Pill>}
                    </div>
                    <div className="jc-veh">{j.veh}</div>
                    <div className="jc-cust">{j.cust} · {j.color}</div>
                    {resub
                      ? <div className="atn-meta" style={{ color: 'var(--loss)', marginTop: 6, display:'flex', alignItems:'center', gap:5 }}><Icon name="invoice" size={12} />Resubmit estimate</div>
                      : stale
                      ? <div className="atn-meta" style={{ color: 'var(--loss)', marginTop: 6, display:'flex', alignItems:'center', gap:5, whiteSpace:'nowrap' }}><Icon name="clock" size={12} /><span>No update · {idle}d idle</span></div>
                      : j.flag && <div className="atn-meta" style={{ color: j.priority ? 'var(--loss)' : 'var(--ink-faint)', marginTop: 6 }}>{j.flag}</div>}
                    <div className="jc-foot">
                      <Pill kind={j.carrier === 'Customer Pay' ? 'neutral' : 'teal'}>{j.carrier}</Pill>
                      <span className="jc-amt">{usd(j.amt)}</span>
                    </div>
                  </div>
                  );
                })}
                {!js.length && <div className="col-empty">{drag ? 'Drop here' : 'No jobs here'}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============ Inbox ============ */
function InboxView() {
  const R = window.RECON;
  const [tab, setTab] = React.useState('all');
  const [emails, setEmails] = React.useState(R.emails);
  const tabs = [
    { id:'all', name:'All' },
    { id:'unread', name:'Unread' },
    { id:'insurance', name:'Insurance' },
    { id:'customer', name:'Customers' },
    { id:'parts', name:'Parts' },
  ];
  const counts = {
    all: emails.length, unread: emails.filter(e=>e.unread).length,
    insurance: emails.filter(e=>e.cat==='insurance').length,
    customer: emails.filter(e=>e.cat==='customer').length,
    parts: emails.filter(e=>e.cat==='parts').length,
  };
  const list = emails.filter(e => tab==='all' ? true : tab==='unread' ? e.unread : e.cat===tab);
  const open = (id) => setEmails(es => es.map(e => e.id===id ? {...e, unread:false} : e));

  const catPill = { insurance:['warn','Insurance'], customer:['teal','Customer'], parts:['neutral','Parts'], other:['neutral','Vendor'] };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Inbox</h2>
        <span className="hint">{counts.unread} unread · smart follow-up nudges surfaced inline</span>
      </div>
      <div className="mail-tabs">
        {tabs.map(t => (
          <div key={t.id} className={'mail-tab' + (tab===t.id?' active':'')} onClick={() => setTab(t.id)}>
            {t.name}<span className="ct">{counts[t.id]}</span>
          </div>
        ))}
      </div>
      <div className="card mail">
        {list.map(e => {
          const cp = catPill[e.cat] || ['neutral','—'];
          return (
            <div key={e.id} className={'mail-item ' + (e.unread ? 'unread' : 'read')} onClick={() => open(e.id)}>
              <div className="mail-body">
                <div className="mail-top">
                  <span className="mail-from">{e.from}</span>
                  <Pill kind={cp[0]}>{cp[1]}</Pill>
                  {e.ro && <span className="jc-ro">{e.ro}</span>}
                  <span className="mail-time">{e.time}</span>
                </div>
                <div className="mail-subj" style={{ whiteSpace:'normal' }}>{e.subj}</div>
                <div className="mail-snip" style={{ whiteSpace:'normal' }}>{e.snip}</div>
                {e.nudge && <div className="nudge"><Icon name="trend" size={12} />{e.nudge}</div>}
              </div>
            </div>
          );
        })}
        {!list.length && <div className="empty">Nothing here. Inbox zero in this folder.</div>}
      </div>
    </div>
  );
}

/* ============ Customers ============ */
function CustomersView() {
  const R = window.RECON;
  const [sel, setSel] = React.useState(null);
  const [q, setQ] = React.useState('');
  React.useEffect(() => {
    const openByRo = (ro) => { const c = R.customers.find(x => x.ro === ro); if (c) setSel(c); };
    if (window.__pendingCustomer) { openByRo(window.__pendingCustomer); window.__pendingCustomer = null; }
    const h = (e) => openByRo(e.detail);
    window.addEventListener('recon:open-customer', h);
    return () => window.removeEventListener('recon:open-customer', h);
  }, []);
  const query = q.trim().toLowerCase();
  const list = query
    ? R.customers.filter(c => [c.name, c.veh, c.ro, c.vehicle.plate, c.vehicle.vin].join(' ').toLowerCase().includes(query))
    : R.customers;

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Customers</h2>
        <span className="hint">{R.customers.length} with active or recent jobs · {R.customers.filter(c=>c.priority).length} need contact</span>
        <div className="cust-search">
          <Icon name="search" size={14} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find by name, vehicle, RO, plate…" />
        </div>
      </div>
      <div className="cust-grid">
        {list.map(c => (
          <div key={c.name} className="card cust-card clickable" onClick={() => setSel(c)}>
            <div className="cust-top">
              <div className="cust-av">{initials(c.name)}</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div className="cust-name">{c.name}</div>
                <div className="cust-veh">{c.veh}</div>
              </div>
              {c.priority
                ? <Pill kind="loss" dot="#C24A36">contact</Pill>
                : <Pill kind="neutral">{c.ro}</Pill>}
            </div>
            <div className="row gap6" style={{ marginTop: 12 }}>
              <Pill kind={c.status==='Ready for pickup'?'good':c.status.includes('hold')?'warn':'teal'}>{c.status}</Pill>
              <span className="cust-comms-hint"><Icon name="message" size={12} />{c.comms.length} logged</span>
            </div>
            <div className="cust-stats">
              <div className="cust-stat"><div className="cs-v">{usd(c.lifetime)}</div><div className="cs-l">Lifetime</div></div>
              <div className="cust-stat"><div className="cs-v">{c.visits}</div><div className="cs-l">Visits</div></div>
              <div className="cust-stat"><div className="cs-v">{c.last}</div><div className="cs-l">Last contact</div></div>
            </div>
            <div className="cust-actions" onClick={e => e.stopPropagation()}>
              <button className="btn-ghost btn-teal" onClick={() => openAction({ kind: 'call', customer: c })}><Icon name="phone" size={14} />Call</button>
              <button className="btn-ghost" onClick={() => openAction({ kind: 'text', customer: c })}><Icon name="message" size={14} />Text</button>
              <button className="btn-ghost" onClick={() => openAction({ kind: 'email', customer: c })}><Icon name="mail" size={14} />Email</button>
              <button className="btn-ghost view-rec" onClick={() => setSel(c)} title="Open full record"><Icon name="chevR" size={15} /></button>
            </div>
          </div>
        ))}
        {!list.length && <div className="empty" style={{ gridColumn:'1/-1' }}>No customers match “{q}”.</div>}
      </div>
      <CustomerDrawer cust={sel} onClose={() => setSel(null)} />
    </div>
  );
}

window.PipelineView = PipelineView;
window.InboxView = InboxView;
window.CustomersView = CustomersView;
