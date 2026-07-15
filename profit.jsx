/* ============ RECON — Profit Finder Agent ============ */

const PF_CONF = {
  High:   { cls: 'conf-high', label: 'High' },
  Medium: { cls: 'conf-med',  label: 'Med'  },
  Low:    { cls: 'conf-low',  label: 'Low'  },
};
const PF_CONF_RANK = { High: 3, Medium: 2, Low: 1 };

function ConfBadge({ level }) {
  const c = PF_CONF[level] || PF_CONF.Low;
  return <span className={'conf ' + c.cls} title={level + ' confidence'}><span className="conf-dot" />{c.label}</span>;
}

function fmtIcon(fmt) { const m = (window.INGEST_FMT || {})[fmt]; return (m && m.icon) || 'invoice'; }

const AGENT_EVT = {
  scan:      { icon: 'sync',    cls: 'evt-teal'    },
  flag:      { icon: 'flag',    cls: 'evt-loss'    },
  added:     { icon: 'check',   cls: 'evt-good'    },
  validated: { icon: 'shield',  cls: 'evt-teal'    },
  import:    { icon: 'invoice', cls: 'evt-warn'    },
  dismissed: { icon: 'trash',   cls: 'evt-neutral' },
};

function AgentFeed() {
  const R = window.RECON;
  const log = R.getAgentLog ? R.getAgentLog() : [];
  return (
    <aside className="card agent-feed">
      <div className="af-head"><Icon name="clock" size={14} />Agent activity</div>
      <div className="af-list">
        {log.length === 0 && <div className="af-empty">No recent agent activity yet.</div>}
        {log.map((ev, i) => {
          const m = AGENT_EVT[ev.type] || AGENT_EVT.scan;
          return (
            <div key={i} className="af-row">
              <span className={'af-ic ' + m.cls}><Icon name={m.icon} size={12} /></span>
              <div className="af-main">
                <div className="af-label">{ev.label}</div>
                {ev.sub && <div className="af-sub">{ev.sub}</div>}
              </div>
              <span className="af-time">{relTime(ev.ts)}</span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function ProfitFinder() {
  const R = window.RECON;
  // The agent only scans estimates up through Insurance Review — once parts are
  // ordered (or beyond), the estimate is locked, so the job drops off.
  // Scan queue = the shared live-findings selector (same source the sidebar badge,
  // dashboard nudge, job drawer, estimate suggestions and search all read): every open
  // board estimate scanned live by the rule engine, plus validated imports.
  // exclude findings the estimator has removed (they live in a recoverable trash)
  const entries = R.getFindings().filter(e => !R.isFindingRemoved(e.uid));
  // "Ingestion verified" applies only to estimates that actually went through import validation
  const importedRos = new Set(R.getIngests().filter(g => g.jobRo).map(g => g.jobRo));
  const isVerified = (e) => e._src === 'import' || importedRos.has(e.ro);
  const removedList = R.getRemovedFindings();
  // imports still awaiting ingestion review (not yet scannable)
  const pending = R.getIngests().filter(g => !g.queued);

  const jobOf = (e) => ({ ro: e.ro, veh: e.veh, cust: e.cust, carrier: e.carrier, amt: e.est });
  // Per-flag status (open / captured / dismissed) and entry totals come straight from
  // the shared selector, so every number here matches the dashboard, drawer & sidebar.
  const jobRecover = (e) => e.recoverable;        // open flags only — still on the table
  const jobLiveCount = (e) => e.openCount;
  const jobConf = (e) => {
    let best = null, bestAmt = -1;
    e.openFlags.forEach(f => { if (f.amt > bestAmt) { bestAmt = f.amt; best = f.conf; } });
    return best;
  };

  // ranked: most recoverable first
  const ranked = entries.slice().sort((a, b) => jobRecover(b) - jobRecover(a));
  const [open, setOpen] = React.useState(ranked[0] ? ranked[0].uid : null);
  const [review, setReview] = React.useState(null);          // { e, f } | null
  const [scanning, setScanning] = React.useState(false);

  // ---- live agent totals (open = on the table; captured / dismissed tracked apart) ----
  const total = entries.reduce((s, e) => s + e.recoverable, 0);
  const flagCount = entries.reduce((s, e) => s + e.openCount, 0);
  const capturedTotal = entries.reduce((s, e) => s + e.capturedAmt, 0);
  const capturedCount = entries.reduce((s, e) => s + e.capturedFlags.length, 0);
  const dismissedCount = entries.reduce((s, e) => s + e.dismissedFlags.length, 0);
  const jobsFlagged = entries.filter(e => e.openCount > 0).length;

  const byCat = {};
  entries.forEach(e => e.openFlags.forEach(f => { byCat[f.cat] = (byCat[f.cat] || 0) + f.amt; }));
  const biggest = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a])[0];

  // ---- actions (keyed by each flag's stable rule key, never its array index) ----
  const add = (e, f) => {
    if (f.dismissed) R.restoreFlag(e.ro, f.key);
    window.addFlagToEstimate(jobOf(e), f);
    R.logAgent({ type:'added', label:'Added to estimate · ' + e.roShow, sub: f.name + ' · +' + usd(f.amt), amt: f.amt });
    reconToast('Added to ' + e.roShow + ' estimate · +' + usd(f.amt));
    setReview(null); reconRefresh();
  };
  const removeAdd = (e, f) => {
    window.removeFlagFromEstimate(jobOf(e), f);
    reconToast('Removed from ' + e.roShow + ' estimate');
    reconRefresh();
  };
  const dismiss = (e, f) => {
    const wasCaptured = f.captured;
    if (wasCaptured) window.removeFlagFromEstimate(jobOf(e), f);
    R.dismissFlag(e.ro, f.key);
    R.logAgent({ type:'dismissed', label:'Flag dismissed · ' + e.roShow, sub: f.name });
    reconToastUndo('Flag dismissed · ' + e.roShow, () => {
      R.restoreFlag(e.ro, f.key);
      if (wasCaptured) window.addFlagToEstimate(jobOf(e), f);
      reconRefresh();
    });
    setReview(null); reconRefresh();
  };
  const restore = (e, f) => { R.restoreFlag(e.ro, f.key); reconToast('Flag restored · ' + e.roShow); reconRefresh(); };

  // ---- remove / restore an entire flagged job (recoverable trash) ----
  const removeJob = (e) => {
    const recover = jobRecover(e);
    R.removeFinding(e.uid, { ro: e.ro, veh: e.veh, roShow: e.roShow, cust: e.cust, recover });
    R.logAgent({ type:'dismissed', label:'Removed from Profit Finder · ' + e.roShow, sub: e.veh + (recover > 0 ? ' · ' + usd(recover) + ' set aside' : '') });
    if (open === e.uid) setOpen(null);
    reconToast(e.roShow + ' removed — restore it from Removed jobs below');
    reconRefresh();
  };
  const restoreJob = (uid) => { R.restoreFinding(uid); reconToast('Job restored to Profit Finder'); reconRefresh(); };
  const clearRemoved = () => { R.clearRemovedFindings(); reconToast('Removed jobs discarded for good'); reconRefresh(); };

  const rescan = () => {
    if (scanning) return;
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      R.logAgent({ type:'scan', label:'Re-scan complete · ' + flagCount + ' flags across ' + jobsFlagged + ' estimates', sub: usd(total) + ' recoverable at time of scan' });
      reconToast('Scan complete · ' + flagCount + ' flags across ' + jobsFlagged + ' estimates');
      reconRefresh();
    }, 1300);
  };

  const catLabel = (c) => (R.PF_CAT[c] ? R.PF_CAT[c].label : c);

  // ---- unified assistant status (ties scanning + ingestion together) ----
  const scanCount = entries.length;
  const pendingCount = pending.length;
  const errorImports = pending.filter(g => R.ingestStatus(g) === 'errors').length;
  let statusPrimary;
  if (scanning) statusPrimary = 'Scanning ' + scanCount + ' open ' + (scanCount === 1 ? 'estimate' : 'estimates') + '…';
  else if (scanCount === 0 && pendingCount === 0) statusPrimary = 'Idle — all clear';
  else if (scanCount > 0) statusPrimary = 'Scanning ' + scanCount + ' open ' + (scanCount === 1 ? 'estimate' : 'estimates');
  else statusPrimary = pendingCount + ' ' + (pendingCount === 1 ? 'import' : 'imports') + ' awaiting validation';

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Profit Finder Agent</h2>
        <span className="hint">Actively scans every open estimate for missed labor, parts, refinish steps &amp; supplement opportunities</span>
        <button className="pf-upload" onClick={() => openAction({ kind: 'upload-estimate' })}><Icon name="invoice" size={13} />Upload estimate</button>
      </div>

      {/* unified agent status header */}
      <div className="agent-hd">
        <div className={'agent-hd-mark' + (scanning ? ' scanning' : '')}><Icon name="target" size={20} sw={1.9} /></div>
        <div className="agent-hd-copy">
          <div className="agent-hd-eyebrow">ESTIMATOR OS · Profit Finder Agent</div>
          <div className="agent-hd-title">
            <span className={'agent-live' + (scanning ? ' busy' : '')}><span className="agent-pulse" />{scanning ? 'Working' : (scanCount === 0 && pendingCount === 0 ? 'Idle' : 'Active')}</span>
            {statusPrimary}
          </div>
          <div className="agent-hd-chips">
            <span className="agent-chip"><Icon name="target" size={11} />{scanCount} in scan queue</span>
            {pendingCount > 0 &&
              <span className={'agent-chip' + (errorImports ? ' bad' : ' warn')}><Icon name="invoice" size={11} />{pendingCount} awaiting validation</span>}
            <span className="agent-chip teal"><Icon name="trend" size={11} />{usd(total)} recoverable</span>
          </div>
        </div>
        <button className={'agent-hd-btn' + (scanning ? ' busy' : '')} onClick={rescan} disabled={scanning}>
          <Icon name="sync" size={14} />{scanning ? 'Scanning…' : 'Re-scan'}
        </button>
      </div>

      {/* live summary — totals from the agent's findings */}
      <div className="pf-summary">
        <div className="card pf-stat" style={{ background:'var(--chrome)', borderColor:'#000' }}>
          <span className="eyebrow" style={{ color:'#7E848E' }}>Recoverable found</span>
          <div className="v" style={{ color:'var(--teal-bright)' }}>{usd(total)}</div>
          <div className="s" style={{ color:'#9AA0AA' }}>across {jobsFlagged} flagged {jobsFlagged === 1 ? 'estimate' : 'estimates'}</div>
        </div>
        <div className="card pf-stat">
          <span className="eyebrow">Open flags</span>
          <div className="v">{flagCount}</div>
          <div className="s">{capturedCount} captured{dismissedCount > 0 ? ' · ' + dismissedCount + ' dismissed' : ''} · avg {usd(flagCount ? total / flagCount : 0)} open</div>
        </div>
        <div className="card pf-stat">
          <span className="eyebrow">Captured so far</span>
          <div className="v" style={{ color:'var(--good)' }}>{usd(capturedTotal)}</div>
          <div className="s">{capturedCount} {capturedCount === 1 ? 'line' : 'lines'} added to estimates</div>
        </div>
        <div className="card pf-stat">
          <span className="eyebrow">Biggest leak</span>
          <div className="v" style={{ fontSize: 19 }}>{biggest ? catLabel(biggest) : '—'}</div>
          <div className="s">{biggest ? usd(byCat[biggest]) + ' across this category' : 'No open flags'}</div>
        </div>
      </div>

      {/* main column (scan list) + agent activity rail */}
      <div className="pf-layout">
        <div className="pf-main">
          {/* ingestion queue — imports awaiting parse validation before they can be scanned */}
          {pending.length > 0 &&
        <div className="ing-queue">
          <div className="ing-queue-head">
            <Icon name="shield" size={14} />
            <span className="ing-queue-t">Ingestion queue</span>
            <span className="ing-queue-s">{pending.length} uploaded {pending.length === 1 ? 'estimate' : 'estimates'} must pass parse validation before scanning</span>
          </div>
          {pending.map(g => {
            const stt = R.ingestStatus(g);
            const sm = (window.INGEST_STATUS_META || {})[stt] || { label: stt, cls: '', icon: 'alert' };
            const issues = R.validateIngest(g).filter(i => !i.resolved);
            return (
              <div key={g.id} className="ing-q-row" onClick={() => openImport(g.id)}>
                <div className={'ing-q-fmt ' + sm.cls}><Icon name={fmtIcon(g.fmt)} size={15} /></div>
                <div className="ing-q-main">
                  <div className="ing-q-veh">{g.fields.veh || 'Unmapped vehicle'} <span className="leak-ro">{g.fields.ro || 'No RO #'}</span></div>
                  <div className="ing-q-meta mono">{g.fileName} · {g.fmtLabel}</div>
                </div>
                <div className="ing-q-issues">{issues.length > 0 ? issues.length + ' ' + (issues.length === 1 ? 'issue' : 'issues') : 'ready'}</div>
                <div className={'ing-status sm ' + sm.cls}><Icon name={sm.icon} size={12} sw={2.2} />{sm.label}</div>
                <button className="ing-q-btn" onClick={(ev) => { ev.stopPropagation(); openImport(g.id); }}>{stt === 'clean' ? 'Review & queue' : 'Resolve'}</button>
              </div>
            );
          })}
        </div>}

      {/* ranked list of flagged jobs */}
      {ranked.length === 0 &&
        <div className="card"><div className="empty">No open estimates to scan. All flagged jobs have been closed or captured. 🎉</div></div>}

      {ranked.map((e, rank) => {
        const recover = jobRecover(e);
        const live = jobLiveCount(e);
        const isOpen = open === e.uid;
        const conf = jobConf(e);
        const previews = e.openFlags.slice(0, 3).map(f => f.name.split(' — ')[0]);
        return (
          <div key={e.uid} className={'card leak-card' + (isOpen ? ' open' : '') + (live === 0 ? ' all-clear' : '')}>
            <div className="leak-head" onClick={() => setOpen(isOpen ? null : e.uid)}>
              <span className="leak-rank">{rank + 1}</span>
              <Icon name="chevR" size={16} style={{ color: 'var(--ink-faint)' }} className="chev" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="leak-veh">{e.veh} <span className="leak-ro">{e.roShow}</span></div>
                <div className="leak-meta">{e.cust} · {e.carrier} · current estimate {usd(e.est)}</div>
                {live > 0 &&
                  <div className="leak-preview">{previews.join(' · ')}{live > previews.length ? ' · +' + (live - previews.length) + ' more' : ''}</div>}
              </div>
              <div className="leak-tags">
                {isVerified(e) && <span className="ing-verified" title="Passed ingestion checks before scanning"><Icon name="shield" size={11} sw={2.2} />Ingestion verified</span>}
                {conf && <ConfBadge level={conf} />}
                {live > 0
                  ? <Pill kind="loss">{live} {live === 1 ? 'flag' : 'flags'}</Pill>
                  : <Pill kind="neutral">cleared</Pill>}
                <button className="leak-remove" title="Remove this job from Profit Finder"
                  onClick={(ev) => { ev.stopPropagation(); removeJob(e); }}>
                  <Icon name="trash" size={14} />
                </button>
              </div>
              <div className="leak-recover">
                <div className="lr-amt">{recover > 0 ? '+' + usd(recover) : usd(0)}</div>
                <div className="lr-lbl">recoverable</div>
              </div>
            </div>
            <div className="leak-flags">
              {e.flags.map((f) => {
                const cat = R.PF_CAT[f.cat];
                const added = f.captured;
                const dismissed = f.dismissed;
                return (
                  <div key={f.key} className={'flag-row' + (dismissed ? ' dismissed' : '') + (added ? ' captured' : '')}>
                    <div className={'flag-cat ' + cat.cls}><Icon name={cat.icon} size={16} /></div>
                    <div className="flag-main">
                      <div className="flag-name">
                        {f.name}
                        <span className="flag-cat-lbl"> · {cat.label}</span>
                        {!dismissed && <ConfBadge level={f.conf} />}
                      </div>
                      <div className="flag-why">{dismissed ? 'Dismissed — not counted toward recoverable totals.' : f.why}</div>
                    </div>
                    <div className="flag-amt">{dismissed ? <s>+{usd(f.amt)}</s> : '+' + usd(f.amt)}</div>
                    <div className="flag-actions">
                      {dismissed
                        ? <button className="flag-btn ghost" onClick={() => restore(e, f)}><Icon name="sync" size={12} />Restore</button>
                        : <>
                            <button className={'flag-btn add' + (added ? ' added' : '')} onClick={() => added ? removeAdd(e, f) : add(e, f)} title={added ? 'Click to remove from estimate' : 'Add to estimate'}>
                              {added ? <><Icon name="check" size={12} /> Added</> : 'Add to estimate'}
                            </button>
                            <button className="flag-btn ghost" onClick={() => setReview({ e, f })} title="Review the rule & basis">Review</button>
                            <button className="flag-btn ghost danger" onClick={() => dismiss(e, f)} title="Dismiss this flag">Dismiss</button>
                          </>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="pf-disclaimer">
        <Icon name="alert" size={13} />
        <span>The agent flags <em>likely</em>-missing items by comparing each estimate against repair logic and your historical line items. Always verify against the vehicle and OEM repair procedures before billing.</span>
      </div>

      {removedList.length > 0 &&
        <div className="pf-trash">
          <div className="pf-trash-head">
            <Icon name="trash" size={14} />
            <span className="pf-trash-t">Removed jobs</span>
            <span className="pf-trash-s">{removedList.length} {removedList.length === 1 ? 'job' : 'jobs'} pulled from the scan list · restore anytime</span>
            <button className="pf-trash-clear" onClick={clearRemoved}>Clear all</button>
          </div>
          {removedList.map(r => (
            <div key={r.uid} className="pf-trash-row">
              <span className="pf-trash-ic"><Icon name="invoice" size={13} /></span>
              <div className="pf-trash-main">
                <div className="pf-trash-veh">{r.veh || r.ro} <span className="leak-ro">{r.roShow || ''}</span></div>
                <div className="pf-trash-meta">{r.cust ? r.cust + ' · ' : ''}removed {relTime(r.ts)}{r.recover > 0 ? ' · ' + usd(r.recover) + ' set aside' : ''}</div>
              </div>
              <button className="flag-btn ghost" onClick={() => restoreJob(r.uid)}><Icon name="sync" size={12} />Restore</button>
            </div>
          ))}
        </div>}
        </div>
        <AgentFeed />
      </div>

      {review && (() => {
        const { e, f } = review;
        const cat = R.PF_CAT[f.cat];
        const added = f.captured;
        const dismissed = f.dismissed;
        return (
          <Modal title={f.name} sub={e.roShow + ' · ' + e.veh} accent={cat.icon} width={520} onClose={() => setReview(null)}
            footer={<>
              <button className="btn-flat" onClick={() => { setReview(null); openEstimate(jobOf(e)); }}><Icon name="estimate" size={14} />Open estimate</button>
              <div style={{ flex: 1 }} />
              {!dismissed && <button className="btn-flat" onClick={() => dismiss(e, f)}>Dismiss</button>}
              {added
                ? <button className="btn-flat" onClick={() => { removeAdd(e, f); setReview(null); }}><Icon name="check" size={14} />Added — remove</button>
                : <button className="btn-primary" onClick={() => add(e, f)}><Icon name="plus" size={14} />Add to estimate · +{usd(f.amt)}</button>}
            </>}>
            <div className="rv-top">
              <div className={'flag-cat ' + cat.cls} style={{ width: 38, height: 38, flex: '0 0 38px' }}><Icon name={cat.icon} size={19} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="rv-cat">{cat.label}</div>
                <div className="rv-amt">+{usd(f.amt)} recoverable</div>
              </div>
              <ConfBadge level={f.conf} />
            </div>
            <div className="rv-block">
              <div className="rv-label">Why the agent flagged this</div>
              <p>{f.why}</p>
            </div>
            <div className="rv-block">
              <div className="rv-label">Rule that fired</div>
              <p className="rv-rule">{f.rule}</p>
            </div>
            <div className="rv-block">
              <div className="rv-label">Basis</div>
              <p>{f.basis}</p>
            </div>
            <div className="rv-verify"><Icon name="alert" size={13} />Confirm against the vehicle &amp; OEM repair procedures before billing.</div>
          </Modal>
        );
      })()}
    </div>
  );
}

window.ProfitFinder = ProfitFinder;
