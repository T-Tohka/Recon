/* ============ RECON — Estimate service catalog (tap-select builder) ============ */
/* Services, panels, operations & preset times distilled from Auto Recon STL's
   real Mobile Tech RX estimates (#223, #302, #322, #397). */

/* extra line icons for the service circles — same 24×24 stroke set as components.jsx */
Object.assign(window.ICON_PATHS || {}, {
  svc_pdr:     'M12 3.5v7M9.5 8l2.5 2.5L14.5 8M3 17h4.5c1.5 0 2.2 1.8 4.5 1.8s3-1.8 4.5-1.8H21',
  svc_toolbox: 'M4 9h16v11H4zM9 9V6.5h6V9M4 14h16M10.5 14v2.4h3V14',
  svc_seat:    'M8.5 3.5c-1.3 3-1.3 6.5 0 9.5H14c2.8 0 5 2.2 5 5v2.5H9.5c-2.8 0-5-2.2-5-5',
  svc_wheel:   'M12 12m-8.5 0a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M12 12m-3.4 0a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0M12 3.5v5.1M12 15.4v5.1M3.5 12h5.1M15.4 12h5.1',
  svc_glass:   'M12 12L5.2 5.2M12 12l8.3-2.6M12 12l-3.6 8.4M12 12l6.6 5.4M12 12l-1.2-8.6',
  svc_detail:  'M12 3.5s5.7 6.3 5.7 10.4a5.7 5.7 0 0 1-11.4 0C6.3 9.8 12 3.5 12 3.5z',
  svc_frame:   'M3 7h18M3 17h18M7 7v10M17 7v10M3 12h18',
});

const ESB_PANELS = [
  'Front Bumper', 'Hood', 'LT Fender', 'RT Fender',
  'LT Front Door', 'RT Front Door', 'LT Rear Door', 'RT Rear Door',
  'LT Quarter', 'RT Quarter', 'Roof', 'Hatch / Decklid', 'Rear Bumper', 'Other',
];

/* h = preset hours (billed at the shop rate for that kind); p = flat price */
const ESB_OPS = {
  ri: [
    { k: 'bumper',    name: 'Bumper Assembly',      h: 1.8, rr: true },
    { k: 'grille',    name: 'Grille',               h: 0.7, rr: true },
    { k: 'headlamp',  name: 'Headlamp',             h: 0.8, rr: true },
    { k: 'taillight', name: 'Taillight',            h: 0.5 },
    { k: 'fender',    name: 'Fender',               h: 2.2, rr: true },
    { k: 'fliner',    name: 'Fender / Wheel Liner', h: 0.4 },
    { k: 'flare',     name: 'Fender Flare',         h: 0.4 },
    { k: 'wheel',     name: 'Wheel',                h: 0.3 },
    { k: 'hood',      name: 'Hood',                 h: 0.5 },
    { k: 'insul',     name: 'Hood Insulator',       h: 0.6 },
    { k: 'door',      name: 'Door',                 h: 2.6 },
    { k: 'trimpanel', name: 'Interior Trim Panel',  h: 0.8 },
    { k: 'mirror',    name: 'Mirror',               h: 1.2 },
    { k: 'handle',    name: 'Door Handle',          h: 0.9 },
    { k: 'molding',   name: 'Molding / Emblem',     h: 0.3 },
    { k: 'antenna',   name: 'Antenna',              h: 0.2 },
    { k: 'splash',    name: 'Splash Guard',         h: 0.5 },
    { k: 'deflector', name: 'Lower Deflector',      h: 0.4, rr: true },
    { k: 'safety',    name: 'Lower Safety Plate',   h: 0.4, rr: true },
    { k: 'spacer',    name: 'Bumper Spacer',        h: 0.3, rr: true },
    { k: 'windshield',name: 'Windshield',           h: 3.8 },
    { k: 'roofrack',  name: 'Roof Rack',            h: 1.5 },
  ],
  paint: [
    { k: 'paint',      name: 'Paint',                h: 2.8 },
    { k: 'blend',      name: 'Blend',                h: 1.2, opc: 'Blnd' },
    { k: 'clear',      name: 'Add for clear coat',   h: 1.1 },
    { k: 'tint',       name: 'Color tint / match',   h: 0.5 },
    { k: 'threestage', name: 'Add for three stage',  h: 1.8 },
    { k: 'sandbuff',   name: 'Sand & Buff',          h: 1.3 },
    { k: 'touchup',    name: 'Touch-up',             h: 1.0 },
  ],
  body: [
    { k: 'repair',     name: 'Repair',               h: 3.0 },
    { k: 'blockprime', name: 'Block & prime',        h: 2.0 },
    { k: 'align',      name: 'Panel alignment',      h: 0.8 },
    { k: 'aligndoor',  name: 'Align door',           h: 1.3 },
  ],
  frame: [
    { k: 'setup',      name: 'Setup & Measure',       h: 2.0 },
    { k: 'pull',       name: 'Frame / Rail Pull',      h: 3.0 },
    { k: 'anchor',     name: 'Anchor to Bench',        h: 1.0 },
    { k: 'section',    name: 'Section Rail / Apron',    h: 4.5 },
    { k: 'straighten', name: 'Straighten & Realign',    h: 2.5 },
    { k: 'weld',       name: 'Structural Weld',         h: 2.0 },
  ],
  mech: [
    { k: 'prescan',    name: 'Pre-Repair Scan',      h: 0.5 },
    { k: 'postscan',   name: 'Post-Repair Scan',     h: 0.5 },
    { k: 'clearcodes', name: 'Clear Codes',          h: 0.5 },
    { k: 'battery',    name: 'Disconnect & Reconnect Battery', h: 0.3 },
    { k: 'radarcal',   name: 'Front Radar Calibration', h: 2.6 },
    { k: 'seatcal',    name: 'Seat Related Calibration', h: 0.5 },
    { k: 'alignment',  name: 'Wheel Alignment',      h: 1.0 },
  ],
  pdr: [
    { k: 'pdr1', name: 'Light · a few small dents',    p: 150 },
    { k: 'pdr2', name: 'Moderate · dime / quarter',    p: 250 },
    { k: 'pdr3', name: 'Heavy · dense or creased',     p: 375 },
    { k: 'pdr4', name: 'Oversize / severe',            p: 495 },
  ],
  detail: [
    { k: 'fulldetail', name: 'Full Detail',            p: 150 },
    { k: 'intdetail',  name: 'Interior Detail',        p: 95 },
    { k: 'buff',       name: 'Buff & Polish',          p: 125 },
    { k: 'engine',     name: 'Engine Bay',             p: 45 },
    { k: 'odor',       name: 'Odor Treatment',         p: 75 },
    { k: 'headlight',  name: 'Headlight Restore (pair)', p: 89 },
  ],
  interior: [
    { k: 'seatrepair', name: 'Seat Repair',            p: 95 },
    { k: 'leather',    name: 'Leather / Vinyl Repair', p: 125 },
    { k: 'carpetdye',  name: 'Carpet Dye',             p: 85 },
    { k: 'headliner',  name: 'Headliner',              p: 180 },
    { k: 'trimrepair', name: 'Door Trim Repair',       p: 65 },
  ],
  wheels: [
    { k: 'refinish',   name: 'Wheel Refinish',         p: 135, qty: true },
    { k: 'straighten', name: 'Wheel Straighten',       p: 95,  qty: true },
    { k: 'curb',       name: 'Curb Rash Repair',       p: 110, qty: true },
  ],
  glass: [
    { k: 'chip',       name: 'Windshield Chip Repair', p: 65 },
    { k: 'wsreplace',  name: 'Windshield Replace',     p: 385 },
    { k: 'doorglass',  name: 'Door Glass Replace',     p: 245 },
    { k: 'backglass',  name: 'Back Glass Replace',     p: 325 },
  ],
};

/* mode: panel = panel strip + op chips · list = op chips only · parts/misc = forms */
const ESB_SERVICES = [
  { id: 'pdr',      name: 'PDR',          icon: 'svc_pdr',     mode: 'panel', kinds: ['pdr'],
    hint: 'Flat-priced per panel — pick the panel, then tap severity.' },
  { id: 'ri',       name: 'R&I / R&R',    icon: 'svc_toolbox', mode: 'panel', kinds: ['ri'],
    hint: 'Tap what comes off the vehicle. Preset times, billed at the R&I rate.' },
  { id: 'paint',    name: 'Paint & Body', icon: 'spray',       mode: 'panel', kinds: ['paint', 'body'],
    hint: 'Refinish billed at the paint rate · bodywork at the body rate.' },
  { id: 'frame',    name: 'Frame',        icon: 'svc_frame',   mode: 'list',  kinds: ['frame'],
    hint: 'Structural pulls, setup & measure — billed at the frame rate.' },
  { id: 'parts',    name: 'Parts',        icon: 'box',         mode: 'parts',
    hint: 'Attach parts to the panel they belong to.' },
  { id: 'mech',     name: 'Mechanical',   icon: 'wrench',      mode: 'list',  kinds: ['mech'],
    hint: 'Scans, calibrations & mechanical ops at the mechanical rate.' },
  { id: 'detail',   name: 'Detail',       icon: 'svc_detail',  mode: 'list',  kinds: ['detail'],
    hint: 'Flat-priced detail services.' },
  { id: 'interior', name: 'Interior',     icon: 'svc_seat',    mode: 'list',  kinds: ['interior'],
    hint: 'Flat-priced interior repairs.' },
  { id: 'wheels',   name: 'Wheels',       icon: 'svc_wheel',   mode: 'list',  kinds: ['wheels'],
    hint: 'Per-wheel pricing — bump the count for multiple wheels.' },
  { id: 'glass',    name: 'Glass',        icon: 'svc_glass',   mode: 'list',  kinds: ['glass'],
    hint: 'Flat-priced glass work.' },
  { id: 'misc',     name: 'Misc',         icon: 'pipeline',    mode: 'misc',
    hint: 'Anything that doesn\u2019t fit a category.' },
];

/* how each op kind books into the GP engine (cat) and which shop rate it bills */
const ESB_KIND = {
  ri:       { cat: 'labor',    rate: 'labor',    op: 'R&I' },
  body:     { cat: 'labor',    rate: 'labor',    op: 'Rep' },
  paint:    { cat: 'refinish', rate: 'refinish', op: 'Refn' },
  mech:     { cat: 'labor',    rate: 'mech',     op: 'Mech' },
  frame:    { cat: 'labor',    rate: 'frame',    op: 'Frame' },
  pdr:      { cat: 'sublet',   op: 'PDR' },
  detail:   { cat: 'sublet',   op: 'Dtl' },
  interior: { cat: 'sublet',   op: 'Int' },
  wheels:   { cat: 'sublet',   op: 'Whl' },
  glass:    { cat: 'sublet',   op: 'Gls' },
  misc:     { cat: 'sublet',   op: 'Misc' },
  part:     { cat: 'part',     op: 'Repl' },
};

function esbRates() {
  const s = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : null;
  return s
    ? { labor: +s.rateLabor || 58, refinish: +s.rateRefinish || 58, frame: +s.rateFrame || 65, mech: +s.rateMech || 125 }
    : { labor: 58, refinish: 58, frame: 65, mech: 125 };
}

function esbSvcOfKind(kind) {
  if (kind === 'paint' || kind === 'body') return 'paint';
  if (kind === 'part') return 'parts';
  return ESB_KIND[kind] ? kind : 'misc';
}

let __esbSeq = 0;
function esbId() { return 'E' + Date.now().toString(36) + (__esbSeq++).toString(36); }

/* build a line from a catalog op */
function esbMakeLine(kind, panel, opDef) {
  const m = ESB_KIND[kind] || ESB_KIND.misc;
  const hourly = opDef.h != null;
  return {
    id: esbId(),
    svc: esbSvcOfKind(kind), kind, okey: opDef.k || null, panel: panel || null,
    cat: m.cat,
    op: opDef.opc || (opDef.rr ? 'R&R' : m.op),
    desc: opDef.name,
    units: hourly ? opDef.h : 1,
    rate: hourly ? (esbRates()[m.rate] || 0) : (opDef.p || 0),
    cost: 0,
    unitLabel: hourly ? 'hrs' : (opDef.qty ? 'qty' : ''),
    flat: !hourly,
  };
}

/* guess the panel from a free-text description (legacy + PDF-imported lines) */
function esbGuessPanel(desc) {
  const d = ' ' + String(desc || '').toLowerCase() + ' ';
  const side = /[^a-z](lt|lh|left|l)[^a-z]/.test(d) ? 'LT '
             : /[^a-z](rt|rh|right|r)[^a-z]/.test(d) ? 'RT ' : '';
  if (d.includes('rear bumper')) return 'Rear Bumper';
  if (d.includes('bumper')) return 'Front Bumper';
  if (d.includes('quarter')) return (side || 'LT ') + 'Quarter';
  if (d.includes('fender')) return (side || 'LT ') + 'Fender';
  if (d.includes('rear door')) return (side || 'LT ') + 'Rear Door';
  if (d.includes('door')) return (side || 'LT ') + 'Front Door';
  if (d.includes('hood')) return 'Hood';
  if (d.includes('roof')) return 'Roof';
  if (/hatch|decklid|liftgate|trunk|tailgate/.test(d)) return 'Hatch / Decklid';
  return null;
}

/* upgrade a line that predates the builder (or came from a PDF) with svc/kind/panel */
function esbUpgradeLine(l) {
  if (!l) return l;
  if (l.svc && l.kind) return l;
  const d = String(l.desc || '').toLowerCase();
  let kind = 'misc';
  if (l.cat === 'part') kind = 'part';
  else if (l.cat === 'refinish') kind = 'paint';
  else if (l.cat === 'labor') {
    if (/scan|calibrat|battery|clear code|diagnos|alignment/.test(d)) kind = 'mech';
    else if (/frame|structural|\brail\b|apron|setup & measure|anchor to bench/.test(d)) kind = 'frame';
    else if (/repair|block|prime|dent|straighten/.test(d)) kind = 'body';
    else kind = 'ri';
  } else if (l.cat === 'sublet') {
    if (/pdr|paintless/.test(d)) kind = 'pdr';
    else if (/glass|windshield/.test(d)) kind = 'glass';
    else if (/detail|wash|polish|buff|odor/.test(d)) kind = 'detail';
    else if (/wheel|rim/.test(d)) kind = 'wheels';
    else if (/seat|carpet|headliner|leather|interior trim/.test(d)) kind = 'interior';
    else if (/calibrat|scan|alignment|tow/.test(d)) kind = 'mech';
    else kind = 'misc';
  }
  /* sublet-origin mech lines stay flat sublet dollars; keep their cat */
  const hourly = (l.cat === 'labor' || l.cat === 'refinish');
  return {
    ...l,
    svc: esbSvcOfKind(kind),
    kind,
    okey: l.okey || null,
    panel: l.panel || esbGuessPanel(l.desc),
    unitLabel: l.unitLabel != null ? l.unitLabel : (hourly ? 'hrs' : ''),
    flat: !hourly,
  };
}

Object.assign(window, { ESB_PANELS, ESB_OPS, ESB_SERVICES, ESB_KIND, esbRates, esbSvcOfKind, esbMakeLine, esbGuessPanel, esbUpgradeLine, esbId });

/* which operations actually apply to which panel — so Front Bumper doesn't offer
   "Hood", a door doesn't offer "Taillight", etc. Keyed by a normalized panel type. */
function esbPanelType(panel) {
  const p = String(panel || '').toLowerCase();
  if (p.includes('rear bumper')) return 'rear-bumper';
  if (p.includes('bumper')) return 'front-bumper';
  if (p.includes('hood')) return 'hood';
  if (p.includes('fender')) return 'fender';
  if (p.includes('front door')) return 'front-door';
  if (p.includes('rear door')) return 'rear-door';
  if (p.includes('quarter')) return 'quarter';
  if (p.includes('roof')) return 'roof';
  if (/hatch|decklid|liftgate|trunk|tailgate/.test(p)) return 'hatch';
  return 'other';
}

const ESB_PANEL_RI = {
  'front-bumper': ['bumper', 'grille', 'deflector', 'safety', 'spacer', 'splash', 'molding'],
  'rear-bumper':  ['bumper', 'taillight', 'splash', 'spacer', 'molding'],
  'hood':         ['hood', 'insul', 'molding'],
  'fender':       ['fender', 'fliner', 'flare', 'wheel', 'splash', 'headlamp', 'antenna', 'molding'],
  'front-door':   ['door', 'trimpanel', 'mirror', 'handle', 'molding'],
  'rear-door':    ['door', 'trimpanel', 'handle', 'molding'],
  'quarter':      ['taillight', 'wheel', 'fliner', 'antenna', 'molding'],
  'roof':         ['windshield', 'roofrack', 'antenna', 'molding'],
  'hatch':        ['handle', 'trimpanel', 'taillight', 'molding'],
  'other': null,   // everything
};
/* body ops that are panel-specific; everything else applies everywhere */
const ESB_PANEL_BODY_ONLY = { aligndoor: ['front-door', 'rear-door'] };

/* filtered operation list for a given kind + panel */
function esbOpsFor(kind, panel) {
  const all = ESB_OPS[kind] || [];
  const type = esbPanelType(panel);
  if (kind === 'ri') {
    const allow = ESB_PANEL_RI[type];
    if (!allow) return all;                       // "Other" → all
    return all.filter(o => allow.includes(o.k));
  }
  if (kind === 'body') {
    return all.filter(o => {
      const only = ESB_PANEL_BODY_ONLY[o.k];
      return !only || only.includes(type);
    });
  }
  return all;   // paint, mech, flat services — no panel restriction
}

Object.assign(window, { esbPanelType, esbOpsFor, ESB_PANEL_RI });
