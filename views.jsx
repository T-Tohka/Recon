/* ============ RECON — Pipeline board ============ */

// persisted local state (remembers morning filters)
function usePersist(key, init) {
  const [v, setV] = React.useState(() => { try { const s = JSON.parse(localStorage.getItem(key)); return s == null ? init : s; } catch (e) { return init; } });
  React.useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }, [v]);
  return [v, setV];
}

// reusable filter bar (search + selects + toggle pills + live count)
function FilterBar({ q, setQ, placeholder, selects = [], toggles = [], count, total }) {
  return (
    <div className="filterbar">
      <div className="fb-search">
        <Icon name="search" size={14} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder || 'Search…'} />
        {q && <button className="search-clear" onClick={() => setQ('')} title="Clear">×</button>}
      </div>
      {selects.map(s => <div key={s.key} className="fb-sel"><Select value={s.value} onChange={s.onChange} options={s.options} /></div>)}
      {toggles.map(t =>
        <button key={t.key} className="filter-toggle" aria-pressed={t.value} onClick={() => t.onChange(!t.value)}>
          {t.icon ? <Icon name={t.icon} size={13} /> : <span className="ft-dot" />}{t.label}
          {t.badge != null && t.badge > 0 && <span className="ft-badge tnum">{t.badge}</span>}
        </button>)}
      <span className="filter-count tnum">{count} of {total}</span>
    </div>
  );
}

function PipelineView() {
  const R = window.RECON;
  const [drag, setDrag] = React.useState(null);     // ro being dragged
  const [overCol, setOverCol] = React.useState(null); // stage id hovered
  const [q, setQ] = React.useState('');
  const [stageF, setStageF] = usePersist('recon-filter-pl-stage', 'all');
  const [carrierF, setCarrierF] = usePersist('recon-filter-pl-carrier', 'all');
  const [actionF, setActionF] = usePersist('recon-filter-pl-action', false);
  const [staleF, setStaleF] = usePersist('recon-filter-pl-stale', false);
  const qq = q.trim().toLowerCase();

  const carriers = Array.from(new Set(R.jobs.map(j => j.carrier)));
  const match = (j) => {
    if (carrierF !== 'all' && j.carrier !== carrierF) return false;
    if (stageF !== 'all' && j.stage !== stageF) return false;
    const isAction = j.priority || (R.needsResubmit && R.needsResubmit(j.ro)) || (R.isStale && R.isStale(j.ro)) || (j.eta && R.etaInfo(j.eta) && R.etaInfo(j.eta).overdue);
    if (actionF && !isAction) return false;
    if (staleF && !(R.isStale && R.isStale(j.ro))) return false;
    if (qq && ![j.ro, j.roNum, j.veh, j.cust, j.carrier, j.color, j.vin, j.claim].join(' ').toLowerCase().includes(qq)) return false;
    return true;
  };
  const filtered = R.jobs.filter(match);
  const staleCount = R.jobs.filter(j => R.isStale && R.isStale(j.ro)).length;
  const staleDays = R.staleThreshold ? R.staleThreshold() : 4;
  const anyFilter = qq || stageF !== 'all' || carrierF !== 'all' || actionF || staleF;

  const drop = (stageId) => {
    if (drag) {
      const j = R.jobs.find(x => x.ro === drag);
      if (j && j.stage !== stageId) moveStage(drag, stageId);
    }
    setDrag(null); setOverCol(null);
  };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Pipeline board</h2>
        <span className="hint">{R.jobs.length} active repair orders · {usd(R.jobs.reduce((a,j)=>a+j.amt,0))} in process (pre-tax) · drag a card to move stage</span>
      </div>
      <FilterBar
        q={q} setQ={setQ} placeholder="Search RO, VIN, vehicle, customer…"
        selects={[
          { key: 'stage', value: stageF, onChange: setStageF, options: [{ value: 'all', label: 'All stages' }, ...R.STAGES.map(s => ({ value: s.id, label: s.name }))] },
          { key: 'carrier', value: carrierF, onChange: setCarrierF, options: [{ value: 'all', label: 'All carriers' }, ...carriers] },
        ]}
        toggles={[
          { key: 'action', value: actionF, onChange: setActionF, label: 'Needs action' },
          { key: 'stale', value: staleF, onChange: setStaleF, icon: 'clock', label: `Stale ${staleDays}d+`, badge: staleCount },
        ]}
        count={filtered.length} total={R.jobs.length} />
      <div className="board-grid">
        {R.STAGES.map(s => {
          const js = filtered.filter(j => j.stage === s.id);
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
                <span className="ch-count tnum">{js.length} {js.length === 1 ? 'job' : 'jobs'}{js.length ? ' · ' + usd(js.reduce((a,j)=>a+j.amt,0)) : ''}</span>
              </div>
              <div className="col-body">
                {js.map(j => {
                  const resub = R.needsResubmit && R.needsResubmit(j.ro);
                  const resubFirst = resub && R.hasSubmitted && !R.hasSubmitted(j.ro);
                  const stale = R.isStale && R.isStale(j.ro);
                  const idle = R.daysIdle ? R.daysIdle(j.ro) : 0;
                  const etaLate = j.eta && R.etaInfo(j.eta) && R.etaInfo(j.eta).overdue;
                  return (
                  <div key={j.ro} className={'job-card' + (drag === j.ro ? ' dragging' : '')} draggable
                    onClick={() => openJob(j)}
                    onDragStart={(e) => { setDrag(j.ro); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', j.ro); } catch (err) {} }}
                    onDragEnd={() => { setDrag(null); setOverCol(null); }}>
                    <div className="jc-top">
                      <span className="jc-ro">{j.roNum || 'No RO #'}</span>
                      {(j.priority || resub || stale || etaLate) && <Pill kind="loss" dot="#C24A36">action</Pill>}
                    </div>
                    <div className="jc-veh">{j.veh}</div>
                    <div className="jc-cust">{j.cust}{onFile(j.color) ? ' · ' + j.color : ''}</div>
                    {resub
                      ? <div className="atn-meta" style={{ color: 'var(--loss)', marginTop: 6, display:'flex', alignItems:'center', gap:5 }}><Icon name="invoice" size={12} />{resubFirst ? 'Submit estimate' : 'Resubmit estimate'}</div>
                      : stale
                      ? <div className="atn-meta" style={{ color: 'var(--loss)', marginTop: 6, display:'flex', alignItems:'center', gap:5, whiteSpace:'nowrap' }}><Icon name="clock" size={12} /><span>No update · {idle}d idle</span></div>
                      : j.flag && <div className="atn-meta" style={{ color: j.priority ? 'var(--loss)' : 'var(--ink-faint)', marginTop: 6 }}>{j.flag}</div>}
                    <div className="jc-foot">
                      <Pill kind={j.carrier === 'Customer Pay' ? 'neutral' : 'teal'}>{j.carrier}</Pill>
                      {j.eta && (() => { const ei = R.etaInfo(j.eta); return ei && <span className={'jc-eta' + (ei.overdue ? ' late' : '')} title={'Promised ' + j.eta}><Icon name="clock" size={11} />{ei.label}</span>; })()}
                      <span className="jc-amt">{usd(j.amt)}</span>
                    </div>
                  </div>
                  );
                })}
                {!js.length && <div className="col-empty">{drag ? 'Drop here' : anyFilter ? 'No matches' : 'No jobs here'}</div>}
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
  const conn = R.getMailConnection ? R.getMailConnection() : null;
  const disconnect = () => { R.disconnectMail(); reconRefresh(); reconToast('Mailbox disconnected'); };

  const catPill = { insurance:['warn','Insurance'], customer:['teal','Customer'], parts:['neutral','Parts'], other:['neutral','Vendor'] };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Inbox</h2>
        <span className="hint">{conn ? `Preview connection · ${conn.email}` : 'Preview the mailbox connection flow · live email sync is not yet available'}</span>
        <div className="inbox-conn">
          {conn ? (
            <>
              <span className="conn-chip"><span className="conn-dot" /><span className="conn-mark" data-p={conn.provider}>{conn.provider==='outlook'?'O':'M'}</span>{conn.email}<span className="conn-preview">Preview</span></span>
              <button className="btn-flat sm" onClick={disconnect}><Icon name="unlink" size={13} />Disconnect</button>
            </>
          ) : (
            <button className="btn-primary sm" onClick={() => openAction({ kind: 'connect-mail' })}><Icon name="link" size={14} />Connect mailbox</button>
          )}
        </div>
      </div>
      {conn && (
        <div className="mail-tabs">
          {tabs.map(t => (
            <div key={t.id} className={'mail-tab' + (tab===t.id?' active':'')} onClick={() => setTab(t.id)}>
              {t.name}<span className="ct">{counts[t.id]}</span>
            </div>
          ))}
        </div>
      )}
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
        {!list.length && (
          <div className="empty cm-empty">
            {emails.length ? 'Nothing here. Inbox zero in this folder.' : conn
              ? <><Icon name="mail" size={26} /><div className="cm-empty-t">Preview connection active</div><div className="cm-empty-s">{conn.email} is linked as a preview. Live email sync isn’t available yet — connect a real Gmail or Outlook account once integration ships.</div></>
              : <><Icon name="link" size={26} /><div className="cm-empty-t">No mailbox connected</div><div className="cm-empty-s">Connect Gmail or Outlook to pull customer, insurance, and parts email into Recon.</div><button className="btn-primary sm" style={{marginTop:14}} onClick={() => openAction({ kind: 'connect-mail' })}><Icon name="link" size={14} />Connect mailbox</button></>}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============ Customers ============ */
function CustomersView() {
  const R = window.RECON;
  const [sel, setSel] = React.useState(null);
  const [q, setQ] = React.useState('');
  const [statusF, setStatusF] = usePersist('recon-filter-cu-status', 'all');
  const [contactF, setContactF] = usePersist('recon-filter-cu-contact', false);
  const [archF, setArchF] = usePersist('recon-filter-cu-archived', false);
  React.useEffect(() => {
    const openTarget = (t) => {
      if (!t) return;
      let c = null;
      if (typeof t === 'object') c = (t._id && R.customers.find(x => x._id === t._id)) || t;
      else c = R.customerOfRo(t) || R.customers.find(x => x.ro === t);
      if (c) setSel(c);
    };
    if (window.__pendingCustomer) { openTarget(window.__pendingCustomer); window.__pendingCustomer = null; }
    const h = (e) => openTarget(e.detail);
    window.addEventListener('recon:open-customer', h);
    return () => window.removeEventListener('recon:open-customer', h);
  }, []);
  const query = q.trim().toLowerCase();
  const active = R.customers.filter(c => !c._archived);
  const archived = R.customers.filter(c => c._archived);
  const statuses = Array.from(new Set((archF ? archived : active).map(c => c.status)));
  const list = R.customers.filter(c => {
    if (archF ? !c._archived : !!c._archived) return false;
    if (statusF !== 'all' && c.status !== statusF) return false;
    if (contactF && !c.priority) return false;
    if (query && ![c.name, c.veh, c.ro, c.phone, c.email, c.vehicle.plate, c.vehicle.vin].join(' ').toLowerCase().includes(query)) return false;
    return true;
  });

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Customers</h2>
        <span className="hint">{active.length} with active or recent jobs · {active.filter(c=>c.priority).length} need contact{archived.length ? ` · ${archived.length} archived` : ''}</span>
      </div>
      <FilterBar
        q={q} setQ={setQ} placeholder="Find by name, vehicle, RO, plate, phone…"
        selects={[{ key: 'status', value: statusF, onChange: setStatusF, options: [{ value: 'all', label: 'All statuses' }, ...statuses] }]}
        toggles={[
          { key: 'contact', value: contactF, onChange: setContactF, label: 'Needs contact' },
          { key: 'archived', value: archF, onChange: setArchF, label: archived.length ? `Archived (${archived.length})` : 'Archived' },
        ]}
        count={list.length} total={archF ? archived.length : active.length} />
      <div className="cust-grid">
        {list.map(c => (
          <div key={c._id} className={'card cust-card clickable' + (c._archived ? ' archived' : '')} onClick={() => setSel(c)}>
            <div className="cust-top">
              <div className="cust-av">{initials(c.name)}</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div className="cust-name">{c.name}</div>
                <div className="cust-veh">{c.veh}</div>
              </div>
              {c._archived
                ? <Pill kind="neutral" dot="#9A968C">archived</Pill>
                : c.priority
                  ? <Pill kind="loss" dot="#C24A36">contact</Pill>
                  : <Pill kind="neutral">{custRo(c)}</Pill>}
            </div>
            <div className="row gap6" style={{ marginTop: 12 }}>
              <Pill kind={c.status==='Ready for pickup'?'good':c.status.includes('hold')?'warn':'teal'}>{c.status}</Pill>
              <span className="cust-comms-hint"><Icon name="message" size={12} />{c.comms.length} logged</span>
            </div>
            <div className="cust-stats">
              <div className="cust-stat"><div className="cs-v">{usd(R.customerLifetime ? R.customerLifetime(c) : c.lifetime)}</div><div className="cs-l">Lifetime</div></div>
              <div className="cust-stat"><div className="cs-v">{R.customerVisits ? R.customerVisits(c) : c.visits}</div><div className="cs-l">Visits</div></div>
              <div className="cust-stat"><div className="cs-v">{c.last}</div><div className="cs-l">Last contact</div></div>
            </div>
            <div className="cust-actions" onClick={e => e.stopPropagation()}>
              {c._archived
                ? <>
                    <button className="btn-ghost btn-teal" onClick={() => { const nm = c.name; R.unarchiveCustomer(c._id); reconRefresh(); reconToast(`${nm} restored`); }}><Icon name="archive" size={14} />Restore</button>
                    <button className="btn-ghost view-rec" onClick={() => setSel(c)} title="Open full record"><Icon name="chevR" size={15} /></button>
                  </>
                : <>
                    <button className="btn-ghost btn-teal" onClick={() => openAction({ kind: 'call', customer: c })}><Icon name="phone" size={14} />Call</button>
                    <button className="btn-ghost" onClick={() => openAction({ kind: 'text', customer: c })}><Icon name="message" size={14} />Text</button>
                    <button className="btn-ghost" onClick={() => { const id = c._id, nm = c.name; R.archiveCustomer(id); reconRefresh(); reconToastUndo(`${nm} archived`, () => { R.unarchiveCustomer(id); reconRefresh(); }); }} title="Archive customer"><Icon name="archive" size={14} /></button>
                    <button className="btn-ghost view-rec" onClick={() => setSel(c)} title="Open full record"><Icon name="chevR" size={15} /></button>
                  </>}
            </div>
          </div>
        ))}
        {!list.length && <div className="empty" style={{ gridColumn:'1/-1' }}>{archF ? 'No archived customers.' : (q ? `No customers match “${q}”.` : 'No customers yet — add one with + above, or they’re created automatically when you start a repair order.')}</div>}
      </div>
      <CustomerDrawer cust={sel} onClose={() => setSel(null)} />
    </div>
  );
}

window.FilterBar = FilterBar;
window.PipelineView = PipelineView;
window.InboxView = InboxView;
window.CustomersView = CustomersView;
