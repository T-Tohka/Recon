/* ============ RECON shared components + icons ============ */

// minimal line-icon set (stroke-based, 1.6)
const ICON_PATHS = {
  grid:    'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  pipeline:'M4 6h16M4 12h10M4 18h6',
  estimate:'M8 3h8l4 4v14H4V3zM14 3v5h5M8 12h8M8 16h5',
  mail:    'M3 6h18v12H3zM3 7l9 6 9-6',
  users:   'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-5-5.9',
  target:  'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0M12 12h.01',
  search:  'M11 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M21 21l-4.3-4.3',
  bell:    'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  plus:    'M12 5v14M5 12h14',
  chevR:   'M9 6l6 6-6 6',
  arrowUp: 'M12 19V5M5 12l7-7 7 7',
  arrowDn: 'M12 5v14M5 12l7 7 7-7',
  clock:   'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2',
  phone:   'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3-8.6A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  wrench:  'M14.7 6.3a4 4 0 0 1-5.2 5.2L4 17l3 3 5.5-5.5a4 4 0 0 0 5.2-5.2l-2.5 2.5-2.7-.5-.5-2.7z',
  box:     'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  spray:   'M9 3h4v6H9zM9 9h4l1 11H8zM16 4h.01M19 6h.01M16 9h.01',
  trend:   'M3 17l6-6 4 4 7-7M14 8h6v6',
  invoice: 'M6 2h9l3 3v17l-3-1.5L12 22l-3-1.5L6 22zM9 8h6M9 12h6M9 16h4',
  alert:   'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  check:   'M20 6L9 17l-5-5',
  flag:    'M4 22V4s1-1 4-1 5 2 8 2 4-1 4-1v10s-1 1-4 1-5-2-8-2-4 1-4 1',
  message: 'M21 11.5a8.4 8.4 0 0 1-9 8.5 9 9 0 0 1-4-1L3 20l1.3-4A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z',
  edit:    'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash:   'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6',
  archive: 'M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M9 12h6',
  settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  shield:  'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  sync:    'M21 12a9 9 0 0 1-15 6.7L3 16M3 12a9 9 0 0 1 15-6.7L21 8M3 21v-5h5M21 3v5h-5',
  link:    'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5',
  unlink:  'M17 7l3-3a5 5 0 0 0-7 0M7 17l-3 3a5 5 0 0 0 7 0M3 3l18 18',
  lock:    'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
};

function Icon({ name, size = 18, sw = 1.7, style, className }) {
  const d = ICON_PATHS[name] || '';
  return (
    <svg width={size} height={size} className={className} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={style}>
      {d.split('M').filter(Boolean).map((seg, i) => <path key={i} d={'M' + seg} />)}
    </svg>
  );
}

const usd = (n, dec = 0) =>
  '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

// A contact/field value that's actually on file. The seed uses '—' as a "not on file"
// placeholder, so treat '—', '', and whitespace all as empty — never display them as a value.
function onFile(v) {
  const s = (v == null ? '' : String(v)).trim();
  return (!s || s === '—') ? '' : s;
}

const pct = (v, dash = '—') => (v == null || !isFinite(v)) ? dash : v.toFixed(1) + '%';

// inline sparkline — responsive, fills its container width
function Spark({ data, color = '#0E9C92', fill = false, height = 40 }) {
  const W = 240, H = height, pad = 6;
  const min = Math.min(...data), max = Math.max(...data);
  const rng = (max - min) || 1;
  const step = W / (data.length - 1);
  const pts = data.map((v, i) => [i * step, H - ((v - min) / rng) * (H - pad * 2) - pad]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = line + ` L${W} ${H} L0 ${H} Z`;
  const lastTopPct = (pts[pts.length - 1][1] / H) * 100;
  return (
    <div className="spark-wrap" style={{ height: H }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} style={{ display: 'block' }}>
        {fill && <path d={area} fill={color} opacity="0.12" />}
        <path d={line} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="spark-dot" style={{ top: lastTopPct + '%', background: color }} />
    </div>
  );
}

function Delta({ now, was, money = false, suffix = '', inverse = false }) {
  const diff = now - was;
  const up = diff >= 0;
  const good = inverse ? !up : up;
  const val = money ? usd(Math.abs(diff)) : Math.abs(diff).toFixed(suffix === '%' ? 1 : 0) + suffix;
  return (
    <span className={'delta ' + (good ? 'up' : 'down')}>
      <Icon name={up ? 'arrowUp' : 'arrowDn'} size={11} sw={2.4} />{val}
    </span>
  );
}

function Pill({ kind = 'neutral', children, dot }) {
  return <span className={'pill ' + kind}>{dot && <span className="pdot" style={{ background: dot }} />}{children}</span>;
}

// ---- reusable Select (keyboard + type-ahead, replaces native <select>) ----
function Select({ value, onChange, options, placeholder, mono }) {
  const opts = (options || []).map(o => (typeof o === 'object' ? o : { value: o, label: String(o) }));
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const [pos, setPos] = React.useState(null);
  const ref = React.useRef(null);
  const triggerRef = React.useRef(null);
  const typed = React.useRef({ s: '', t: 0 });
  const cur = opts.find(o => o.value === value);
  // Anchor the open menu to the viewport (position:fixed) so it isn't clipped by
  // the modal/drawer's overflow; flip upward when there isn't room below.
  React.useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const el = triggerRef.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const gap = 4, spaceBelow = window.innerHeight - r.bottom, spaceAbove = r.top;
      const flipUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      const maxH = Math.max(140, Math.min(300, (flipUp ? spaceAbove : spaceBelow) - 12));
      setPos(flipUp
        ? { left: r.left, width: r.width, maxH, bottom: window.innerHeight - r.top + gap }
        : { left: r.left, width: r.width, maxH, top: r.bottom + gap });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);
  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onScroll = (e) => { if (ref.current && ref.current.contains(e.target)) return; setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('scroll', onScroll, true);
    return () => { document.removeEventListener('mousedown', onDoc); window.removeEventListener('scroll', onScroll, true); };
  }, [open]);
  React.useEffect(() => { if (open) setActive(Math.max(0, opts.findIndex(o => o.value === value))); }, [open]);
  const choose = (o) => { onChange(o.value); setOpen(false); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) { setOpen(true); return; } setActive(a => Math.min(opts.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (open && opts[active]) choose(opts[active]); else setOpen(true); }
    else if (e.key === 'Escape') { setOpen(false); }
    else if (e.key === ' ' && !open) { e.preventDefault(); setOpen(true); }
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const now = Date.now(); typed.current.s = (now - typed.current.t < 800 ? typed.current.s : '') + e.key.toLowerCase(); typed.current.t = now;
      const i = opts.findIndex(o => o.label.toLowerCase().startsWith(typed.current.s));
      if (i >= 0) { setActive(i); if (!open) choose(opts[i]); }
    }
  };
  return (
    <div className={'sel' + (open ? ' open' : '')} ref={ref}>
      <button type="button" ref={triggerRef} className={'sel-trigger' + (mono ? ' mono' : '')} data-empty={!cur} onClick={() => setOpen(o => !o)} onKeyDown={onKey}>
        <span className="sel-val">{cur ? cur.label : (placeholder || 'Select…')}</span>
        <span className="chev" style={{ display: 'inline-flex' }}><Icon name="chevR" size={14} style={{ transform: 'rotate(90deg)' }} /></span>
      </button>
      {open && pos &&
        <div className="sel-menu" role="listbox"
          style={{ position: 'fixed', left: pos.left, width: pos.width, right: 'auto', maxHeight: pos.maxH, overflowY: 'auto', ...(pos.top != null ? { top: pos.top } : { bottom: pos.bottom }) }}>
          {opts.map((o, i) =>
            <button type="button" key={o.value} role="option" aria-selected={o.value === value}
              className={'sel-item' + (i === active ? ' active' : '') + (o.value === value ? ' sel-current' : '')}
              onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</span>
              {o.value === value && <span className="sel-check"><Icon name="check" size={14} sw={2.4} /></span>}
            </button>
          )}
        </div>}
    </div>
  );
}

// ---- unified status chip (pipeline stage id OR customer status string) ----
const STATUS_TOKEN = {
  estimate: 'estimate', insurance: 'insurance', parts: 'parts', teardown: 'teardown', repair: 'repair', ready: 'ready',
  'New': 'estimate', 'Estimating': 'estimate', 'Insurance review': 'insurance', 'Parts hold': 'parts',
  'Active job': 'repair', 'In repair': 'repair', 'Ready for pickup': 'ready', 'Past customer': 'estimate',
};
const STATUS_LABEL = { estimate: 'Estimating', insurance: 'Insurance review', parts: 'Parts hold', teardown: 'Teardown', repair: 'In repair', ready: 'Ready' };
function StatusChip({ status, label }) {
  const tok = STATUS_TOKEN[status] || 'estimate';
  const text = label != null ? label : (STATUS_LABEL[status] || status);
  return <span className="chip" style={{ color: `var(--st-${tok})`, background: `var(--st-${tok}-wash)` }}><span className="dot" />{text}</span>;
}

// ---- mobile shell pieces ----
function MobileTopbar({ title, onMenu, children }) {
  return (
    <header className="mobile-topbar">
      <button className="hamb" onClick={onMenu} aria-label="Open menu"><Icon name="pipeline" size={20} sw={2} /></button>
      <span className="mt-title">{title}</span>
      {children && <div className="mt-actions">{children}</div>}
    </header>
  );
}
function MobileTabbar({ current, go, onAdd, unread = 0, needAction = 0 }) {
  const tabs = [
    { id: 'dashboard', icon: 'grid', label: 'Home' },
    { id: 'pipeline', icon: 'pipeline', label: 'Pipeline', badge: needAction > 0 },
    { id: '__add', add: true },
    { id: 'inbox', icon: 'mail', label: 'Inbox', badge: unread > 0 },
    { id: 'customers', icon: 'users', label: 'Customers' },
  ];
  return (
    <nav className="mobile-tabbar">
      {tabs.map(t => t.add
        ? <button key="add" className="tab tab-add" onClick={onAdd} aria-label="New estimate"><span className="tab-add-fab"><Icon name="plus" size={22} sw={2.4} /></span></button>
        : <button key={t.id} className={'tab' + (current === t.id ? ' active' : '')} onClick={() => go(t.id)}>
            {t.badge && <span className="tab-badge" />}
            <Icon name={t.icon} size={20} />
            <span>{t.label}</span>
          </button>
      )}
    </nav>
  );
}

function initials(name) {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
}

function stageById(id) { return window.RECON.STAGES.find(s => s.id === id); }

// ---- global action dispatcher (opens a modal handled by App) ----
function openAction(action) {
  window.dispatchEvent(new CustomEvent('recon:action', { detail: action }));
}
// ---- global helpers handled by App ----
function openJob(job) { window.dispatchEvent(new CustomEvent('recon:job', { detail: job })); }
function reconToast(msg) { window.dispatchEvent(new CustomEvent('recon:toast', { detail: msg })); }
function reconToastUndo(msg, onUndo, label) { window.dispatchEvent(new CustomEvent('recon:toast', { detail: { msg, action: { label: label || 'Undo', onClick: onUndo } } })); }
function reconGo(view) { window.dispatchEvent(new CustomEvent('recon:nav', { detail: view })); }
function openCustomer(target) { window.__pendingCustomer = target; reconGo('customers'); window.dispatchEvent(new CustomEvent('recon:open-customer', { detail: target })); }
function reconRefresh() { window.dispatchEvent(new CustomEvent('recon:data')); }

// ---- RO number display + stage-move gating ----
// RO numbers are entered manually once a job reaches Insurance Review or later.
// job.ro is the stable internal id; job.roNum is the estimator-entered RO number.
function roRequiredFor(stageId) { return !!stageId && stageId !== 'estimate'; }
// display label for a job (or a record carrying roNum/ro): manual RO number, else fallback
function roLabel(j, fallback) {
  const num = j && j.roNum ? j.roNum : '';
  if (num) return num;
  return fallback != null ? fallback : 'No RO #';
}
// display a customer's current repair order via its linked job
function custRo(c) {
  const R = window.RECON;
  if (!c || !c.ro || c.ro === '—') return 'No RO #';
  const j = R && R.jobs ? R.jobs.find(x => x.ro === c.ro) : null;
  if (!j) return 'No RO #';
  return j.roNum ? j.roNum : 'No RO #';
}
// move a job to a stage, prompting for an RO number first if the target needs one
function moveStage(ro, stageId) {
  const R = window.RECON;
  const j = R.jobs.find(x => x.ro === ro);
  if (!j || j.stage === stageId) return;
  const s = R.STAGES.find(x => x.id === stageId);
  const doMove = () => { R.setStage(ro, stageId); reconRefresh(); reconToast((j.roNum || j.veh) + ' moved to ' + (s ? s.name : stageId)); };
  if (roRequiredFor(stageId) && !j.roNum) openAction({ kind: 'ro-number', ro, veh: j.veh, stageName: s ? s.name : stageId, onDone: doMove });
  else doMove();
}
// advance a job to its next stage, prompting for an RO number first if needed
function advanceStage(ro) {
  const R = window.RECON;
  const j = R.jobs.find(x => x.ro === ro);
  if (!j) return;
  const idx = R.STAGES.findIndex(s => s.id === j.stage);
  const next = R.STAGES[idx + 1];
  // Closing (no next stage) books the sale into today's numbers — confirm first.
  if (!next) { openAction({ kind: 'close-ro', ro, veh: j.veh }); return; }
  const finish = () => { const nx = R.advanceJob(ro); reconRefresh(); reconToast(nx ? ((j.roNum || j.veh) + ' advanced to ' + nx.name) : ((j.roNum || j.veh) + ' closed')); };
  if (next && roRequiredFor(next.id) && !j.roNum) openAction({ kind: 'ro-number', ro, veh: j.veh, stageName: next.name, onDone: finish });
  else finish();
}
function relTime(ts) {
  const d = Date.now() - ts;
  if (d < 60000) return 'Just now';
  if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
  if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
  return Math.floor(d / 86400000) + 'd ago';
}

// ---- modal shell ----
function Modal({ title, sub, onClose, children, footer, accent, width = 460 }) {
  const close = onClose || (() => {});
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal" style={{ width }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          {accent && <div className="modal-accent"><Icon name={accent} size={18} /></div>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="modal-title">{title}</div>
            {sub && <div className="modal-sub">{sub}</div>}
          </div>
          {onClose && <button className="modal-x" onClick={close}>×</button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// labelled field + inputs
function Field({ label, children }) {
  return <label className="field"><span className="field-label">{label}</span>{children}</label>;
}

Object.assign(window, { Icon, ICON_PATHS, usd, pct, onFile, Spark, Delta, Pill, Select, StatusChip, MobileTopbar, MobileTabbar, initials, stageById, openAction, openJob, openCustomer, reconToast, reconToastUndo, reconGo, reconRefresh, relTime, Modal, Field, roLabel, custRo, roRequiredFor, moveStage, advanceStage });
