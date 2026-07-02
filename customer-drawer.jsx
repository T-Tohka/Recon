/* ============ RECON — Customer detail drawer ============ */

function CustomerDrawer({ cust, onClose }) {
  const R = window.RECON;
  const [tab, setTab] = React.useState('timeline'); // timeline | comms | vehicle
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!cust) return null;
  const c = cust;
  const v = c.vehicle || {};
  const statusKind = c.status === 'Ready for pickup' ? 'good' : c.status.includes('hold') ? 'warn' : 'teal';

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>

        {/* header */}
        <div className="dr-head">
          <button className="dr-edit" onClick={() => openAction({ kind:'edit-customer', customer:c })} title="Edit customer"><Icon name="edit" size={13} />Edit</button>
          <button className="dr-close" onClick={onClose} title="Close">×</button>
          <div className="dr-id">
            <div className="dr-av">{initials(c.name)}</div>
            <div style={{ minWidth: 0 }}>
              <div className="dr-name">{c.name}</div>
              <div className="dr-veh">{c.veh}</div>
              <div className="dr-tags">
                <Pill kind={statusKind}>{c.status}</Pill>
                <span className="dr-ro mono">{c.ro}</span>
              </div>
            </div>
          </div>
          <div className="dr-actions">
            <button className="btn-ghost btn-teal" onClick={() => openAction({ kind:'call', customer:c })}><Icon name="phone" size={14} />Call</button>
            <button className="btn-ghost" onClick={() => openAction({ kind:'text', customer:c })}><Icon name="message" size={14} />Text</button>
            <button className="btn-ghost" onClick={() => openAction({ kind:'email', customer:c })}><Icon name="mail" size={14} />Email</button>
            <button className="btn-ghost" onClick={() => openAction({ kind:'log', customer:c })}><Icon name="invoice" size={14} />Log</button>
          </div>
        </div>

        {/* quick facts */}
        <div className="dr-facts">
          <div className="dr-fact"><div className="dr-fact-v">{usd(c.lifetime)}</div><div className="dr-fact-l">Lifetime value</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{c.visits}</div><div className="dr-fact-l">Visits</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{c.last}</div><div className="dr-fact-l">Last contact</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{c.since}</div><div className="dr-fact-l">Customer since</div></div>
        </div>

        {/* contact strip */}
        <div className="dr-contact">
          <div className="dr-c-item"><Icon name="phone" size={14} /><span className="mono">{c.phone}</span></div>
          <div className="dr-c-item"><Icon name="mail" size={14} /><span>{c.email}</span></div>
          <div className="dr-c-item"><Icon name="message" size={14} /><span>Prefers {c.pref}</span></div>
        </div>

        {/* tabs */}
        <div className="dr-tabs">
          {[['timeline','Job updates'],['comms','Communications'],['vehicle','Vehicle & claim']].map(([id, label]) => (
            <button key={id} className={'dr-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>
              {label}{id === 'comms' && <span className="dr-tab-ct">{c.comms.length}</span>}
            </button>
          ))}
        </div>

        <div className="dr-body">
          {tab === 'timeline' && (
            <div className="track">
              {c.timeline.map((t, i) => (
                <div key={i} className={'track-row' + (t.current ? ' current' : '') + (t.done ? ' done' : '')}>
                  <div className="track-marker">
                    <span className={'track-dot' + (t.flag ? ' flag' : '')}>{t.done && <Icon name="check" size={11} sw={2.6} />}</span>
                    {i < c.timeline.length - 1 && <span className="track-line" />}
                  </div>
                  <div className="track-content">
                    <div className="track-stage">{t.stage}{t.flag && <Pill kind="loss" dot="#C24A36">attention</Pill>}</div>
                    <div className="track-when">{t.when}</div>
                  </div>
                </div>
              ))}
              <div className="dr-note">
                <Icon name="estimate" size={14} />
                <span>Current RO <b className="mono">{c.ro}</b> · estimate <b className="mono">{usd(v.est || 0)}</b> · {v.carrier}</span>
              </div>

              {(() => {
                const log = R.getActivity ? R.getActivity(c.ro) : [];
                if (!log.length) return null;
                return (
                  <div className="dr-activity">
                    <div className="dr-section-label" style={{ marginTop: 20 }}>Activity log</div>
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
                );
              })()}
            </div>
          )}

          {tab === 'comms' && (
            <div className="comms">
              {c.comms.map((m, i) => {
                const meta = R.COMM_META[m.type];
                return (
                  <div key={i} className={'comm' + (m.dir === 'out' ? ' out' : ' in')}>
                    <div className={'comm-ic ' + m.type}><Icon name={meta.icon} size={14} /></div>
                    <div className="comm-bubble">
                      <div className="comm-top">
                        <span className="comm-who">{m.who}</span>
                        <span className="comm-chan">{meta.label}{m.dur && ' · ' + m.dur}</span>
                        <span className="comm-when">{m.when}</span>
                      </div>
                      <div className="comm-body">{m.body}</div>
                      {m.flag && <div className="comm-flag"><Icon name="alert" size={11} />Needs a reply</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'vehicle' && (
            <div className="veh-detail">
              <div className="vd-grid">
                <div className="vd-row"><span>Vehicle</span><b>{c.veh}</b></div>
                <div className="vd-row"><span>Color</span><b>{v.color}</b></div>
                <div className="vd-row"><span>VIN</span><b className="mono">{v.vin}</b></div>
                <div className="vd-row"><span>License plate</span><b className="mono">{v.plate}</b></div>
                <div className="vd-row"><span>Mileage</span><b className="mono">{v.mileage}</b></div>
              </div>
              <div className="vd-sub">Insurance & claim</div>
              <div className="vd-grid">
                <div className="vd-row"><span>Carrier</span><b>{v.carrier}</b></div>
                <div className="vd-row"><span>Claim #</span><b className="mono">{v.claim}</b></div>
                <div className="vd-row"><span>Estimate total</span><b className="mono">{usd(v.est || 0)}</b></div>
                <div className="vd-row"><span>Repair order</span><b className="mono">{c.ro}</b></div>
              </div>
              <div className="dr-tag-row">
                {c.tags.map(t => <span key={t} className="dr-chip">{t}</span>)}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

window.CustomerDrawer = CustomerDrawer;
