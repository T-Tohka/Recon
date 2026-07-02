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
  settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
};

function Icon({ name, size = 18, sw = 1.7, style }) {
  const d = ICON_PATHS[name] || '';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={style}>
      {d.split('M').filter(Boolean).map((seg, i) => <path key={i} d={'M' + seg} />)}
    </svg>
  );
}

const usd = (n, dec = 0) =>
  '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const pct = (n) => n.toFixed(1) + '%';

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
function reconGo(view) { window.dispatchEvent(new CustomEvent('recon:nav', { detail: view })); }
function openCustomer(ro) { window.__pendingCustomer = ro; reconGo('customers'); window.dispatchEvent(new CustomEvent('recon:open-customer', { detail: ro })); }
function reconRefresh() { window.dispatchEvent(new CustomEvent('recon:data')); }
function relTime(ts) {
  const d = Date.now() - ts;
  if (d < 60000) return 'Just now';
  if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
  if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
  return Math.floor(d / 86400000) + 'd ago';
}

// ---- modal shell ----
function Modal({ title, sub, onClose, children, footer, accent, width = 460 }) {
  React.useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          {accent && <div className="modal-accent"><Icon name={accent} size={18} /></div>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="modal-title">{title}</div>
            {sub && <div className="modal-sub">{sub}</div>}
          </div>
          <button className="modal-x" onClick={onClose}>×</button>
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

Object.assign(window, { Icon, ICON_PATHS, usd, pct, Spark, Delta, Pill, initials, stageById, openAction, openJob, openCustomer, reconToast, reconGo, reconRefresh, relTime, Modal, Field });
