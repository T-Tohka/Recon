/* ============ RECON — Customer detail drawer ============ */

function CustomerDrawer({ cust, onClose }) {
  const R = window.RECON;
  const [tab, setTab] = React.useState('timeline'); // timeline | comms | vehicle
  const [confirmDel, setConfirmDel] = React.useState(false);
  React.useEffect(() => { setConfirmDel(false); }, [cust]);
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
              <div className="dr-veh">{c.veh}{(() => { const n = R.customerVehicles(c).length; return n > 1 ? <span className="dr-veh-more"> · +{n - 1} more</span> : null; })()}</div>
              <div className="dr-tags">
                {c._archived && <Pill kind="neutral" dot="#9A968C">Archived</Pill>}
                <Pill kind={statusKind}>{c.status}</Pill>
                <span className="dr-ro mono">{custRo(c)}</span>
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
          <div className="dr-fact"><div className="dr-fact-v">{usd(R.customerLifetime ? R.customerLifetime(c) : c.lifetime)}</div><div className="dr-fact-l">Lifetime value</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{R.customerVisits ? R.customerVisits(c) : c.visits}</div><div className="dr-fact-l">Visits</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{c.last}</div><div className="dr-fact-l">Last contact</div></div>
          <div className="dr-fact"><div className="dr-fact-v">{c.since}</div><div className="dr-fact-l">Customer since</div></div>
        </div>

        {/* contact strip — real contact on file, or an add prompt; never a fabricated value */}
        {(() => {
          const ph = onFile(c.phone), em = onFile(c.email), pf = onFile(c.pref);
          return (
            <div className="dr-contact">
              <div className="dr-c-item">
                <Icon name="phone" size={14} />
                {ph
                  ? <a className="mono dr-c-link" href={'tel:' + ph.replace(/[^\d+]/g, '')}>{ph}</a>
                  : <button type="button" className="dr-c-add" onClick={() => openAction({ kind:'edit-customer', customer:c })}>Add phone</button>}
              </div>
              <div className="dr-c-item">
                <Icon name="mail" size={14} />
                {em
                  ? <a className="dr-c-link" href={'mailto:' + em}>{em}</a>
                  : <button type="button" className="dr-c-add" onClick={() => openAction({ kind:'edit-customer', customer:c })}>Add email</button>}
              </div>
              {pf && <div className="dr-c-item"><Icon name="message" size={14} /><span>Prefers {pf}</span></div>}
            </div>
          );
        })()}

        {/* tabs */}
        <div className="dr-tabs">
          {[['timeline','Job updates'],['comms','Communications'],['vehicle','Vehicle & claim']].map(([id, label]) => (
            <button key={id} className={'dr-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>
              {label}{id === 'comms' && c.comms.length > 0 && <span className="dr-tab-ct">{c.comms.length}</span>}
            </button>
          ))}
        </div>

        <div className="dr-body">
          {tab === 'timeline' && (() => {
            const events = R.customerTimeline ? R.customerTimeline(c) : [];
            return (
            <div className="track">
              {events.map((t, i) => (
                <div key={i} className={'track-row' + (i === 0 ? ' current' : ' done')}>
                  <div className="track-marker">
                    <span className={'track-dot' + (t.flag ? ' flag' : '')}>{i !== 0 && !t.flag && <Icon name="check" size={11} sw={2.6} />}</span>
                    {i < events.length - 1 && <span className="track-line" />}
                  </div>
                  <div className="track-content">
                    <div className="track-stage">{t.label}{t.flag && <Pill kind="loss" dot="#C24A36">attention</Pill>}</div>
                    <div className="track-when">{t.ts ? relTime(t.ts) : 'Today'}{t.ro ? ' · ' + t.ro : ''}</div>
                  </div>
                </div>
              ))}
              <div className="dr-note">
                <Icon name="estimate" size={14} />
                <span>Current RO <b className="mono">{custRo(c)}</b> · estimate <b className="mono">{usd(v.est || 0)}</b>{onFile(v.carrier) ? ' · ' + v.carrier : ''}</span>
              </div>

              {(() => {
                const ros = R.customerROs ? R.customerROs(c) : [];
                if (!ros.length) return null;
                const total = ros.reduce((a, r) => a + (r.amt || 0), 0);
                return (
                  <div className="dr-ros">
                    <div className="dr-section-label" style={{ marginTop: 22 }}>Repair orders<span className="dr-ros-ct">{ros.length}</span></div>
                    {ros.map((r) => (
                      <button key={r.ro} className="ro-row" onClick={() => { onClose(); if (r.open && r._job) openJob(r._job); else if (window.openClosedRO) openClosedRO(r); }}>
                        <span className={'ro-row-ic ' + (r.open ? 'open' : 'closed')}><Icon name={r.open ? 'estimate' : 'check'} size={13} sw={r.open ? 2 : 2.6} /></span>
                        <div className="ro-row-main">
                          <div className="ro-row-top">
                            <span className="ro-row-num mono">{r.roNum || 'No RO #'}</span>
                            <span className={'ro-row-status ' + (r.open ? 'open' : 'closed')}>{r.statusName}</span>
                          </div>
                          <div className="ro-row-veh">{r.veh}{r.carrier && r.carrier !== '—' ? ' · ' + r.carrier : ''}</div>
                        </div>
                        <span className="ro-row-amt mono">{usd(r.amt)}</span>
                      </button>
                    ))}
                    <div className="ro-row ro-row-total">
                      <span className="ro-row-ic" style={{ visibility: 'hidden' }} />
                      <div className="ro-row-main"><div className="ro-row-num" style={{ fontWeight: 700 }}>Lifetime value</div></div>
                      <span className="ro-row-amt mono">{usd(total)}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
            );
          })()}

          {tab === 'comms' && (
            <div className="comms">
              {c.comms.length === 0 && (
                <div className="comms-empty">
                  <div className="comms-empty-ic"><Icon name="message" size={20} /></div>
                  <div className="comms-empty-t">No communications yet</div>
                  <div className="comms-empty-s">Log a call or send a text — it’ll show up here.</div>
                  <div className="comms-empty-cta">
                    <button className="btn-primary" onClick={() => openAction({ kind:'log', customer:c })}><Icon name="invoice" size={14} />Log a call</button>
                    <button className="btn-flat" onClick={() => openAction({ kind:'text', customer:c })}><Icon name="message" size={14} />Send a text</button>
                  </div>
                </div>
              )}
              {c.comms.map((m, i) => {
                const meta = R.COMM_META[m.type];
                return (
                  <div key={i} className={'comm' + (m.dir === 'out' ? ' out' : ' in')}>
                    <div className={'comm-ic ' + m.type}><Icon name={meta.icon} size={14} /></div>
                    <div className="comm-bubble">
                      <div className="comm-top">
                        <span className="comm-who">{m.who}</span>
                        <span className="comm-chan">{meta.label}{m.contact ? ' · ' + m.contact : ''}{m.dur && ' · ' + m.dur}</span>
                        <span className="comm-when">{m.ts ? relTime(m.ts) : m.when}</span>
                      </div>
                      <div className="comm-body">{m.body}</div>
                      {m.flag && <div className="comm-flag"><Icon name="alert" size={11} />Needs a reply</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'vehicle' && (() => {
            const vehicles = R.customerVehicles(c);
            const activeId = R.activeVehicleId(c);
            const sv = vehicles.find(x => x.id === activeId) || vehicles[0];
            const multi = vehicles.length > 1;
            return (
              <div className="veh-detail">
                <div className="veh-picker">
                  {vehicles.map(vv => (
                    <button key={vv.id} className={'veh-tab' + (vv.id === activeId ? ' on' : '')}
                      onClick={() => { if (vv.id !== activeId) { R.selectVehicle(c._id, vv.id); reconRefresh(); } }}>
                      <Icon name="pipeline" size={13} />
                      <span className="veh-tab-lbl">{vv.label}</span>
                      {vv.id === activeId && multi && <span className="veh-tab-badge">Active</span>}
                    </button>
                  ))}
                  <button className="veh-add" onClick={() => openAction({ kind:'add-vehicle', customer:c })} title="Add a vehicle">
                    <Icon name="plus" size={14} />Add vehicle
                  </button>
                </div>

                <div className="veh-detail-head">
                  <span className="dr-section-label" style={{ margin: 0 }}>Vehicle details</span>
                  <div className="veh-detail-tools">
                    <button className="veh-tool" onClick={() => openAction({ kind:'edit-vehicle', customer:c, veh: sv })}><Icon name="edit" size={12} />Edit</button>
                    {multi && <button className="veh-tool danger" onClick={() => { const nm = sv.label; R.removeVehicle(c._id, sv.id); reconRefresh(); reconToast(`Removed ${nm}`); }}><Icon name="trash" size={12} />Remove</button>}
                  </div>
                </div>
                <div className="vd-grid">
                  <div className="vd-row"><span>Vehicle</span><b>{sv.label}</b></div>
                  <div className="vd-row"><span>Color</span><b>{sv.color}</b></div>
                  <div className="vd-row"><span>VIN</span><b className="mono">{sv.vin}</b></div>
                  <div className="vd-row"><span>License plate</span><b className="mono">{sv.plate}</b></div>
                  <div className="vd-row"><span>Mileage</span><b className="mono">{sv.mileage}</b></div>
                </div>
                <div className="vd-sub">Insurance & claim</div>
                <div className="vd-grid">
                  <div className="vd-row"><span>Carrier</span><b>{sv.carrier}</b></div>
                  <div className="vd-row"><span>Claim #</span><b className="mono">{sv.claim}</b></div>
                  <div className="vd-row"><span>Estimate total</span><b className="mono">{usd(sv.est || 0)}</b></div>
                  <div className="vd-row"><span>Repair order</span><b className="mono">{(() => { const jj = R.jobs.find(x => x.ro === sv.ro); return jj ? (jj.roNum || 'No RO #') : (sv.ro && sv.ro !== '—' ? 'No RO #' : '—'); })()}</b></div>
                </div>
                <div className="dr-tag-row">
                  {c.tags.map(t => <span key={t} className="dr-chip">{t}</span>)}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="dr-foot" style={{ padding: '0 22px 22px' }}>
          {confirmDel
            ? <div className="dr-confirm">
                <div className="dr-confirm-msg"><Icon name="alert" size={14} /><span>Delete <b>{c.name}</b>? This removes the customer record permanently.</span></div>
                <div className="dr-confirm-row">
                  <button className="btn-flat" onClick={() => setConfirmDel(false)}>Cancel</button>
                  <button className="btn-danger" onClick={() => { const id = c._id, nm = c.name; onClose(); R.deleteCustomer(id); reconRefresh(); reconToast(`${nm} deleted`); }}><Icon name="trash" size={14} />Delete customer</button>
                </div>
              </div>
            : <div className="dr-foot-row">
                {c._archived
                  ? <button className="dr-restore" onClick={() => { const nm = c.name; R.unarchiveCustomer(c._id); reconRefresh(); onClose(); reconToast(`${nm} restored`); }}><Icon name="archive" size={13} />Restore customer</button>
                  : <button className="dr-archive" onClick={() => { const nm = c.name; R.archiveCustomer(c._id); reconRefresh(); onClose(); reconToast(`${nm} archived`); }}><Icon name="archive" size={13} />Archive customer</button>}
                <button className="dr-delete" onClick={() => setConfirmDel(true)}><Icon name="trash" size={13} />Delete</button>
              </div>}
        </div>
      </aside>
    </div>
  );
}

window.CustomerDrawer = CustomerDrawer;
