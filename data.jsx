/* ============ RECON mock data ============ */
/* A realistic day for a dealership body-shop estimator. */

window.RECON = (function () {

  // One-time cleanup: clear all seeded / test Profit Finder data (ingestion queue,
  // agent log, dismissed flags) so it starts as a clean slate on real data only.
  try {
    if (!localStorage.getItem('recon-pf-reset-v1')) {
      localStorage.removeItem('recon-ingest');
      localStorage.removeItem('recon-agent-log');
      localStorage.removeItem('recon-pf-dismiss');
      localStorage.setItem('recon-pf-reset-v1', '1');
    }
  } catch (e) {}

  // One-time cleanup: purge overlay entries left behind by the removed demo pipeline
  // (stage / amount / touch overrides keyed by the old seeded RO numbers), so a newly
  // created RO can never inherit a stale demo stage or amount. Real added jobs untouched.
  try {
    if (!localStorage.getItem('recon-pipeline-reset-v1')) {
      const DEMO_ROS = ['RO-48217','RO-48211','RO-48230','RO-48229','RO-48205','RO-48198','RO-48176','RO-48160','RO-48142','RO-48133','RO-48120','RO-48109','RO-48097','RO-48081','RO-48066','RO-48040','RO-48031','RO-48019'];
      const scrub = (key, isObj) => {
        try {
          const raw = localStorage.getItem(key); if (!raw) return;
          const data = JSON.parse(raw);
          if (isObj) { DEMO_ROS.forEach(ro => { delete data[ro]; delete data[ro + '|0']; }); }
          const out = isObj ? data : (Array.isArray(data) ? data.filter(x => !DEMO_ROS.includes(x)) : data);
          localStorage.setItem(key, JSON.stringify(out));
        } catch (e) {}
      };
      scrub('recon-stages', true);
      scrub('recon-amts', true);
      scrub('recon-lasttouch', true);
      scrub('recon-activity', true);
      scrub('recon-resubmit', true);
      scrub('recon-submitted', true);
      scrub('recon-deljobs', false);
      DEMO_ROS.forEach(ro => { try { localStorage.removeItem('recon-est-' + ro); } catch (e) {} });
      localStorage.setItem('recon-pipeline-reset-v1', '1');
    }
  } catch (e) {}

  // Pipeline stages condensed from the real workflow
  const STAGES = [
    { id: 'estimate',  name: 'Estimating',        color: '#8B919A' },
    { id: 'insurance', name: 'Insurance Review',  color: '#B5832A' },
    { id: 'parts',     name: 'Parts Ordered',     color: '#7A6FB0' },
    { id: 'teardown',  name: 'Teardown',          color: '#0E9C92' },
    { id: 'repair',    name: 'In Repair',         color: '#0E9C92' },
    { id: 'ready',     name: 'Ready',            color: '#2E9468' },
  ];

  const carriers = ['State Farm','Progressive','GEICO','Allstate','USAA','Liberty Mutual','American Family','Customer Pay'];

  // active jobs — real data only. Empty until repair orders are actually created.
  const jobs = [];

  // ---- "no activity in N days" staleness tracking ----
  // Each job carries a last-touched timestamp; any change (stage move, amount
  // edit, estimate change, intake) refreshes it. A job with no activity for
  // STALE_DAYS becomes an automatic action item on the board & dashboard.
  const DAY_MS = 86400000;
  const STALE_DAYS = 4;
  let lastTouch = {};
  try { lastTouch = JSON.parse(localStorage.getItem('recon-lasttouch') || '{}'); } catch (e) {}
  function persistTouch() { try { localStorage.setItem('recon-lasttouch', JSON.stringify(lastTouch)); } catch (e) {} }
  (function seedTouch() {
    let changed = false;
    jobs.forEach(j => {
      if (lastTouch[j.ro] == null) {
        const idleDays = j._idle != null ? j._idle : 1;   // seed baseline staleness
        lastTouch[j.ro] = Date.now() - idleDays * DAY_MS;
        changed = true;
      }
    });
    if (changed) persistTouch();
  })();
  function touchJob(ro) { if (!ro || ro === '—') return; lastTouch[ro] = Date.now(); persistTouch(); }
  function daysIdle(ro) { const t = lastTouch[ro]; return t == null ? 0 : Math.floor((Date.now() - t) / DAY_MS); }
  // threshold is shop-configurable (Settings › Follow-up alerts); STALE_DAYS is the fallback
  function staleThreshold() { const n = settings && +settings.staleDays; return isFinite(n) && n > 0 ? Math.round(n) : STALE_DAYS; }
  function isStale(ro) { return daysIdle(ro) >= staleThreshold(); }
  function getStaleJobs() {
    return jobs.filter(j => isStale(j.ro))
               .map(j => ({ ...j, idle: daysIdle(j.ro) }))
               .sort((a, b) => b.idle - a.idle);
  }

  // ---- browser notifications for newly-stale jobs (opt-in via Settings) ----
  // Fires once per job when it first crosses the threshold; re-arms if the job
  // is touched (drops out of stale) and later goes idle again.
  function requestStaleNotify() {
    if (!('Notification' in window)) return Promise.resolve('unsupported');
    if (Notification.permission === 'granted') return Promise.resolve('granted');
    if (Notification.permission === 'denied') return Promise.resolve('denied');
    return Notification.requestPermission();
  }
  function notifyPermission() { return ('Notification' in window) ? Notification.permission : 'unsupported'; }
  function maybeNotifyStale() {
    try {
      if (!settings.notifyStale) return;
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      let seen = {};
      try { seen = JSON.parse(localStorage.getItem('recon-stale-notified') || '{}'); } catch (e) {}
      const stale = getStaleJobs();
      const staleRos = {};
      let changed = false;
      stale.forEach(j => {
        staleRos[j.ro] = true;
        if (!seen[j.ro]) {
          const st = STAGES.find(s => s.id === j.stage);
          try {
            new Notification('Job idle ' + j.idle + ' days — follow up', {
              body: (j.veh || 'Repair order') + ' · ' + (st ? st.name : j.stage) + (j.roNum ? ' · RO ' + j.roNum : ''),
              tag: 'recon-stale-' + j.ro,
            });
          } catch (e) {}
          seen[j.ro] = Date.now();
          changed = true;
        }
      });
      // re-arm jobs that are no longer stale (touched since)
      Object.keys(seen).forEach(ro => { if (!staleRos[ro]) { delete seen[ro]; changed = true; } });
      if (changed) { try { localStorage.setItem('recon-stale-notified', JSON.stringify(seen)); } catch (e) {} }
    } catch (e) {}
  }

  // ---- daily history store: { 'YYYY-M-D': { sales, gp, closed } } ----
  // Real data only. Empty until repair orders are actually closed.
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  const TODAY_KEY = dayKey();
  let history = {};
  try { history = JSON.parse(localStorage.getItem('recon-history') || '{}'); } catch (e) {}
  function persistHistory() { try { localStorage.setItem('recon-history', JSON.stringify(history)); } catch (e) {} }

  // today's closed repair orders — the list that feeds today's totals
  let closedToday = [];
  try {
    const stored = JSON.parse(localStorage.getItem('recon-closed-today') || 'null');
    if (stored && stored.day === TODAY_KEY && Array.isArray(stored.list)) closedToday = stored.list;
  } catch (e) {}
  function persistClosedToday() {
    try { localStorage.setItem('recon-closed-today', JSON.stringify({ day: TODAY_KEY, list: closedToday })); } catch (e) {}
  }
  // general closed-record store — EVERY closed RO snapshot lands here, whether or not it
  // is ever linked to a customer. This keeps the reporting record set (allClosedRecords)
  // in lockstep with the daily totals, so every dollar in Reports traces to a real record
  // (closedToday is cleared each day and roArchive only holds customer-linked closes).
  let closedStore = [];
  try { closedStore = JSON.parse(localStorage.getItem('recon-closed-records') || '[]'); } catch (e) {}
  function persistClosedStore() { try { localStorage.setItem('recon-closed-records', JSON.stringify(closedStore)); } catch (e) {} }
  function pushClosedStore(rec) { if (!rec || !rec.ro) return; const i = closedStore.findIndex(x => x.ro === rec.ro); if (i >= 0) closedStore[i] = rec; else closedStore.unshift(rec); persistClosedStore(); }
  function removeClosedStore(ro) { const n = closedStore.length; closedStore = closedStore.filter(x => x.ro !== ro); if (closedStore.length !== n) persistClosedStore(); }
  // keep history[today] in sync with the live closed list
  function syncTodayHistory() {
    const s = closedToday.reduce((a, j) => a + j.amt, 0);
    const g = closedToday.reduce((a, j) => a + j.gp, 0);
    if (closedToday.length === 0) delete history[TODAY_KEY];
    else history[TODAY_KEY] = { sales: s, gp: g, closed: closedToday.length };
    persistHistory();
  }
  syncTodayHistory();

  // ---- history readers (real data; zeros where nothing was recorded) ----
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  // human-friendly "days ago" for a timestamp
  function relDay(ts) {
    if (!ts) return 'Today';
    const days = Math.round((startOfDay(new Date()).getTime() - startOfDay(new Date(ts)).getTime()) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return days + ' days ago';
    if (days < 14) return 'Last week';
    if (days < 31) return Math.floor(days / 7) + ' weeks ago';
    if (days < 60) return 'Last month';
    return Math.floor(days / 30) + ' months ago';
  }
  // creation timestamp: explicit createdAt, else decoded from the 'u<base36-time><rand>' id
  function custCreatedAt(c) {
    if (c.createdAt) return c.createdAt;
    if (c._id && c._id[0] === 'u' && c._id.length > 5) {
      const t = parseInt(c._id.slice(1, -4), 36);
      if (t > 1e12 && t <= Date.now() + 864e5) return t;
    }
    return null;
  }
  // ---- authoritative daily ledger: closed-RO records grouped by close date ----
  // Every reporting total (headline, KPIs, charts, tables) reads from THIS — the exact
  // same record set behind the pay-type & GP-composition panels — so a period's headline
  // always equals the sum of its breakdown, and every dollar traces to a real closed RO.
  function recordDayIndex() {
    const idx = {};
    allClosedRecords().forEach(r => {
      if (r.closedAt == null) return;
      const k = dayKey(startOfDay(new Date(r.closedAt)));
      const b = idx[k] || (idx[k] = { sales: 0, gp: 0, closed: 0 });
      b.sales += (r.amt || 0); b.gp += (r.gp || 0); b.closed += 1;
    });
    return idx;
  }
  function dayTotals(d) { return recordDayIndex()[dayKey(d)] || { sales: 0, gp: 0, closed: 0 }; }
  function recordedDays() {
    return Object.keys(recordDayIndex())
      .map(k => { const [y, m, dd] = k.split('-').map(Number); return startOfDay(new Date(y, m - 1, dd)); })
      .sort((a, b) => a - b);
  }
  function hasHistory() { return Object.keys(recordDayIndex()).length > 0; }
  // literally yesterday, only if a repair order actually closed that day (for "vs yesterday")
  function prevDay() {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const idx = recordDayIndex(), k = dayKey(y);
    return idx[k] || null;
  }
  // last n calendar days ending today → [{date,key,label,sales,gp,closed}]
  function lastNDays(n) {
    const out = [], base = startOfDay(new Date());
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(base); d.setDate(base.getDate() - i);
      out.push({ date: d, key: dayKey(d), label: d.toLocaleDateString('en-US', { weekday: 'short' }), ...dayTotals(d) });
    }
    return out;
  }
  // Monday-anchored current week → values Mon..Sun; upcoming days = null
  function weekValues(field) {
    const base = startOfDay(new Date()), tIdx = (base.getDay() + 6) % 7;
    const mon = new Date(base); mon.setDate(base.getDate() - tIdx);
    return Array.from({ length: 7 }, (_, i) => {
      if (i > tIdx) return null;
      const d = new Date(mon); d.setDate(mon.getDate() + i);
      return dayTotals(d)[field];
    });
  }
  // business days (Mon–Fri) of the current month up to & including today
  // every calendar day of the current month up to & including today (weekends included,
  // so the month total reconciles with the record set — a Saturday close still counts)
  function monthToDate() {
    const base = startOfDay(new Date()), out = { labels: [], sales: [], gp: [] };
    for (let day = 1; day <= base.getDate(); day++) {
      const d = new Date(base.getFullYear(), base.getMonth(), day);
      const t = dayTotals(d);
      out.labels.push((base.getMonth() + 1) + '/' + day); out.sales.push(t.sales); out.gp.push(t.gp);
    }
    return out;
  }
  // total over an inclusive date range → {sales,gp,closed}
  function rangeTotals(start, end) {
    const s0 = startOfDay(start).getTime(), e0 = startOfDay(end).getTime();
    const idx = recordDayIndex();
    let s = 0, g = 0, c = 0;
    Object.keys(idx).forEach(k => {
      const [y, m, d] = k.split('-').map(Number);
      const tm = startOfDay(new Date(y, m - 1, d)).getTime();
      if (tm >= s0 && tm <= e0) { s += idx[k].sales; g += idx[k].gp; c += idx[k].closed; }
    });
    return { sales: s, gp: g, closed: c };
  }
  // last n calendar months (incl. current, to date) aggregated → {labels,sales,gp}
  function lastNMonths(n) {
    const base = startOfDay(new Date()), out = { labels: [], sales: [], gp: [] }, idx = recordDayIndex();
    for (let i = n - 1; i >= 0; i--) {
      const m = new Date(base.getFullYear(), base.getMonth() - i, 1);
      let s = 0, g = 0;
      Object.keys(idx).forEach(k => {
        const [y, mo] = k.split('-').map(Number);
        if (y === m.getFullYear() && (mo - 1) === m.getMonth()) { s += idx[k].sales; g += idx[k].gp; }
      });
      out.labels.push(m.toLocaleDateString('en-US', { month: 'short' })); out.sales.push(s); out.gp.push(g);
    }
    return out;
  }

  // daily KPI snapshot — every field derived from live data
  const today = {
    get sales()     { return closedToday.reduce((s, j) => s + j.amt, 0); },
    get gp()        { return closedToday.reduce((s, j) => s + j.gp, 0); },
    get closed()    { return closedToday.length; },
    get closedAmt() { return closedToday.reduce((s, j) => s + j.amt, 0); },
    get gpPct()     { const s = this.sales; return s > 0 ? +(this.gp / s * 100).toFixed(1) : null; },
    get wip()       { return jobs.length; },
    get wipAmt()    { return jobs.reduce((s, j) => s + j.amt, 0); },
    get salesGoal() { return settings.salesGoal; },
    get gpGoal()    { return settings.gpGoal; },
    get salesYday() { const y = prevDay(); return y ? y.sales : null; },
    get gpYday()    { const y = prevDay(); return y ? y.gp : null; },
    get gpPctYday() { const y = prevDay(); return y && y.sales > 0 ? +(y.gp / y.sales * 100).toFixed(1) : null; },
    get recoverable() { return liveRecoverable(); },
  };

  // current-week daily series (Mon–Sun) — real; upcoming days null
  const weekByDay = {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    get todayIndex() { return (new Date().getDay() + 6) % 7; },
    get sales() { return weekValues('sales'); },
    get gp() { return weekValues('gp'); },
  };

  // ---- shop settings (labor rates, tax, goals, targets) ----
  const SETTINGS_DEFAULTS = {
    rateLabor: 58, rateRefinish: 58, ratePaint: 42, rateMaterials: 36, rateFrame: 65, rateMech: 125,
    materialsMode: 'hr', rateMaterialsPct: 22, laborCost: 40,
    taxRate: 8.5, gpTarget: 38, partsCostPct: 62, salesGoal: 28000, gpGoal: 9200,
    cpGrossPct: 65, cpSuppliesPct: 10, cpCommissionPct: 10, cpPayoutPct: 70,
    shopName: 'RECON', estimator: 'F. Leta',
    staleDays: 4, notifyStale: false,
  };
  let settings = { ...SETTINGS_DEFAULTS };
  let refinishRateMigrated = false;
  try { const s = JSON.parse(localStorage.getItem('recon-settings') || '{}'); settings = { ...settings, ...s }; } catch (e) {}
  // Migration: older saved settings had no editable Refinish field, so rateRefinish
  // stayed at the hidden $58 default even when the shop customized body labor. If refinish
  // is still the stale default but body labor was changed, align refinish to the body rate.
  try {
    if (!settings._refinishMigrated && Number(settings.rateRefinish) === 58 && Number(settings.rateLabor) !== 58) {
      settings.rateRefinish = Number(settings.rateLabor);
      settings._refinishMigrated = true;
      refinishRateMigrated = true;
      localStorage.setItem('recon-settings', JSON.stringify(settings));
    }
  } catch (e) {}
  function applyGoals() { /* salesGoal/gpGoal are live getters on `today` — nothing to copy */ }
  function getSettings() { return settings; }
  function updateSettings(patch) {
    settings = { ...settings, ...patch };
    try { localStorage.setItem('recon-settings', JSON.stringify(settings)); } catch (e) {}
    applyGoals();
  }
  function resetSettings() {
    settings = { ...SETTINGS_DEFAULTS };
    try { localStorage.removeItem('recon-settings'); } catch (e) {}
    applyGoals();
  }
  applyGoals();

  // ---- shared gross-profit engine — single source of truth for every GP figure ----
  // Cost-based model:
  //   • Labor (body + refinish): a flat labor cost ($/hr) is removed per hour; the rest is GP.
  //   • Parts:  GP = sale − cost   (both entered per line).
  //   • Paint & materials: derived — 10% of all labor revenue, booked as pure margin.
  //   • Sublet: GP = sale − cost   (both entered per line).
  function laborCostRate() {
    const c = settings ? Number(settings.laborCost) : NaN;
    return isFinite(c) && c >= 0 ? c : 40;
  }
  // Paint & materials are DERIVED from the shop's Materials setting (Settings › Labor rates),
  // so a change there moves every GP figure downstream:
  //   • mode 'pct' → rateMaterialsPct % of all labor revenue
  //   • mode 'hr'  → rateMaterials $/hr × refinish (paint) hours
  function materialsCfg() {
    const s = settings || {};
    const mode = s.materialsMode === 'pct' ? 'pct' : 'hr';
    const pct = (isFinite(+s.rateMaterialsPct) && +s.rateMaterialsPct >= 0) ? +s.rateMaterialsPct : 10;
    const perHr = (isFinite(+s.rateMaterials) && +s.rateMaterials >= 0) ? +s.rateMaterials : 0;
    return { mode, pct, perHr };
  }
  function materialsBasis() {
    const mc = materialsCfg();
    return mc.mode === 'pct' ? (+mc.pct.toFixed(2) + '% of labor') : ('$' + mc.perHr + '/hr refinish');
  }
  function gpBreakdown(lines) {
    const LC = laborCostRate();
    const mc = materialsCfg();
    let laborRev = 0, laborGP = 0, refinishHrs = 0, partsRev = 0, partsGP = 0, subletRev = 0, subletGP = 0;
    (Array.isArray(lines) ? lines : []).forEach(l => {
      const units = Number(l.units) || 0, rate = Number(l.rate) || 0, cost = Number(l.cost) || 0;
      const amt = units * rate;
      if (l.cat === 'labor' || l.cat === 'refinish') { laborRev += amt; laborGP += units * (rate - LC); if (l.cat === 'refinish') refinishHrs += units; }
      else if (l.cat === 'part')   { partsRev += amt; partsGP += units * (rate - cost); }
      else if (l.cat === 'sublet') { subletRev += amt; subletGP += units * (rate - cost); }
      // legacy 'paint' lines are ignored — materials are derived below
    });
    const materials = mc.mode === 'pct'
      ? Math.round(laborRev * mc.pct / 100)
      : Math.round(refinishHrs * mc.perHr);
    const labor = Math.round(laborGP), parts = Math.round(partsGP), sublet = Math.round(subletGP);
    return {
      labor, parts, materials, sublet,
      gp: labor + parts + materials + sublet,
      laborRev: Math.round(laborRev), partsRev: Math.round(partsRev), subletRev: Math.round(subletRev),
      revenue: Math.round(laborRev + partsRev + subletRev + materials),
      materialsMode: mc.mode, materialsRate: mc.perHr, materialsPctVal: mc.pct, refinishHrs,
      materialsPct: mc.mode === 'pct' ? mc.pct / 100 : (laborRev > 0 ? materials / laborRev : 0),
      materialsBasis: materialsBasis(),
      laborCost: LC,
    };
  }
  // aggregate GP composition across closed records that carry parsed line items
  function gpComposition(recs) {
    const out = { labor: 0, parts: 0, materials: 0, sublet: 0 };
    (recs || []).forEach(r => {
      if (!r || !Array.isArray(r.lines) || !r.lines.length) return;
      const b = gpBreakdown(r.lines);
      out.labor += b.labor; out.parts += b.parts; out.materials += b.materials; out.sublet += b.sublet;
    });
    out.total = out.labor + out.parts + out.materials + out.sublet;
    return out;
  }

  // 7-day spark series — derived from real recorded history
  const spark = {
    get sales()  { return lastNDays(7).map(d => d.sales); },
    get gp()     { return lastNDays(7).map(d => d.gp); },
    get closed() { return lastNDays(7).map(d => d.closed); },
    get hasData() { return hasHistory(); },
  };

  // emails — inbox + smart nudges (no demo mail; populated once a mailbox is connected)
  const emails = [];

  // profit finder — estimates with detected missing-profit areas
  const PF_CAT = {
    labor:    { icon:'wrench', cls:'',        label:'Missed labor' },
    parts:    { icon:'box',    cls:'',        label:'Forgotten part' },
    refinish: { icon:'spray',  cls:'refinish',label:'Refinish step' },
    supp:     { icon:'trend',  cls:'supp',    label:'Supplement' },
  };

  // Profit Finder findings are computed live by `scanEstimate` + `liveFindings()`
  // (defined below) — there is no static store. Each finding is one scanned estimate
  // whose `flags` are the line items the rules pass believes are missing versus standard
  // collision-repair logic. `conf` = confidence (High/Medium/Low); `rule` names the logic
  // that fired; `basis` is the OEM / historical justification.

  // ---- Profit Finder Agent: dismissed-flag tracking ----
  // A flag the estimator rejects is dismissed (keyed RO|flagIndex) so it drops out of
  // the agent's live totals and ranked list. Persisted; restorable.
  let pfDismissed = {};
  try { pfDismissed = JSON.parse(localStorage.getItem('recon-pf-dismiss') || '{}'); } catch (e) {}
  function persistDismissed() { try { localStorage.setItem('recon-pf-dismiss', JSON.stringify(pfDismissed)); } catch (e) {} }
  // Dismissals are keyed by a STABLE per-estimate flag key (the rule that fired,
  // unique within one estimate) — never the array index — so a dismissal stays
  // pinned to its flag even when editing the estimate changes which rules fire (and
  // therefore the order / indices of the flags). See flagKey() + getFindings().
  const pfKey = (ro, key) => ro + '|' + key;
  function isFlagDismissed(ro, key) { return !!pfDismissed[pfKey(ro, key)]; }
  function dismissFlag(ro, key) { pfDismissed[pfKey(ro, key)] = Date.now(); persistDismissed(); }
  function restoreFlag(ro, key) { delete pfDismissed[pfKey(ro, key)]; persistDismissed(); }
  function dismissedCount(ro) { const e = getFindings().find(x => x.ro === ro); return e ? e.dismissedFlags.length : 0; }

  // ---- Profit Finder Agent: removed-finding tracking (recoverable trash) ----
  // An estimator can remove a whole flagged job from the Profit Finder list. It's kept
  // in a recoverable trash (keyed by RO, with a snapshot label + timestamp) so it can be
  // restored. Removed jobs drop out of the agent's ranked list and totals.
  let pfRemoved = {};
  try { pfRemoved = JSON.parse(localStorage.getItem('recon-pf-removed') || '{}'); } catch (e) {}
  function persistRemoved() { try { localStorage.setItem('recon-pf-removed', JSON.stringify(pfRemoved)); } catch (e) {} }
  function isFindingRemoved(uid) { return !!pfRemoved[uid]; }
  function removeFinding(uid, meta) { pfRemoved[uid] = { ts: Date.now(), ...(meta || {}) }; persistRemoved(); }
  function restoreFinding(uid) { delete pfRemoved[uid]; persistRemoved(); }
  // "Clear all" permanently discards the removed jobs: they stay OUT of the Profit Finder
  // (still filtered from entries) but leave the recoverable trash panel.
  function clearRemovedFindings() { Object.keys(pfRemoved).forEach(uid => { pfRemoved[uid] = { ...pfRemoved[uid], permanent: true }; }); persistRemoved(); }
  function getRemovedFindings() { return Object.keys(pfRemoved).filter(uid => !pfRemoved[uid].permanent).map(uid => ({ uid, ...pfRemoved[uid] })).sort((a, b) => (b.ts || 0) - (a.ts || 0)); }

  // ============ Estimate ingestion + parse validation ============
  // Uploaded estimates (EMS/CIECA, PDF, CSV) are parsed into structured line items,
  // then the agent runs an INGESTION pass that checks the parse was entered correctly
  // BEFORE any profit scan. An estimate only enters the Profit Finder scan queue once
  // its validation status is resolved (Clean).
  const LU = { labor:'hrs', refinish:'hrs', part:'qty', paint:'hrs', sublet:'' };
  const KNOWN_OPS = new Set(['r&i','repl','rep','rpr','refn','blnd','blend','add','matl','sub','subl','o/h','algn','calb','d&r','mech']);
  const OP_OPTIONS = ['R&I','Repl','Rep','Refn','Blnd','Add','Matl','Sub','Mech','Algn','Calb'];
  // Vendor / variant op codes mapped to their standard canonical code. Estimating
  // systems (CCC ONE, Mitchell, Audatex) emit shop- or template-specific codes; the
  // agent normalizes recognized aliases so they don't flag as unrecognized.
  const OP_ALIAS = { 'op9':'R&I', 'op-9':'R&I', 'r/i':'R&I', 'ri':'R&I', 'r&r':'Repl', 'rpl':'Repl', 'rfn':'Refn', 'bld':'Blnd' };
  function canonOp(op) { if (!op) return op; const a = OP_ALIAS[String(op).trim().toLowerCase()]; return a || op; }
  function shopLaborRate() { return (settings && +settings.rateLabor > 0) ? +settings.rateLabor : 58; }
  function shopPaintRate() { return (settings && +settings.ratePaint > 0) ? +settings.ratePaint : 42; }
  const _ila = (l) => Math.round((Number(l.units) || 0) * (Number(l.rate) || 0));
  const _iusd = (n) => '$' + Number(n || 0).toLocaleString('en-US');
  const mkLines = (arr) => arr.map((o, i) => ({ id: 'il' + i, op: o.op || 'Rep', unitLabel: LU[o.cat] || '', ...o }));

  // ---- Profit Finder scan engine ----
  // Rule-based scan of a real estimate's line items. Flags likely-missing operations
  // by comparing the written lines against standard collision-repair logic. Deterministic
  // (same lines → same flags in the same order) so add/dismiss indices stay stable.
  // Already-added supplement lines (id 'S…') are ignored during detection, so a captured
  // flag keeps showing (marked "added") rather than vanishing on the next scan.
  function scanEstimate(job) {
    if (!job || !job.ro) return [];
    let all = [];
    try { const s = localStorage.getItem('recon-est-' + job.ro); if (s) all = JSON.parse(s) || []; } catch (e) {}
    const lines = (Array.isArray(all) ? all : []).filter(l => !String(l.id || '').startsWith('S'));
    if (!lines.length) return [];
    const rate = shopLaborRate();
    const has = (re) => lines.some(l => re.test(String(l.desc || '').toLowerCase()));
    const opIs = (l, re) => re.test(String(l.op || '').toLowerCase());
    const refinish = lines.filter(l => l.cat === 'refinish');
    const refinishHrs = refinish.reduce((a, l) => a + (Number(l.units) || 0), 0);
    const hasBodyRepair = lines.some(l => l.cat === 'labor' && /^(rep|repl|rpr)$/.test(String(l.op || '').toLowerCase()));
    const anyBumper = has(/bumper/);
    const flags = [];
    const add = (f) => { if (f.amt > 0) flags.push(f); };

    // 1 · Refinish + body repair but no feather/prime/block prep
    if (refinish.length && hasBodyRepair && !has(/feather|prime|block|\bfpb\b|prep/))
      add({ cat:'labor', conf:'High', name:'Feather, prime & block — repaired panel',
        why:'Body repair labor is present but no feather/prime/block refinish prep line was written.', amt: Math.round(2 * rate),
        rule:'Body repair with no FPB prep line', basis:'Standard refinish prep step on any repaired panel.' });

    // 2 · Refinish with no adjacent-panel blend
    if (refinish.length && !lines.some(l => opIs(l, /blnd|blend/) || /blend/i.test(String(l.desc || ''))))
      add({ cat:'refinish', conf:'Medium', name:'Blend adjacent panel',
        why:'A panel is being refinished with no adjacent-panel blend booked — color-match risk on metallic finishes.', amt: Math.round(1.5 * rate),
        rule:'Refinish with no adjacent blend', basis:'Blend booked on most adjacent-panel refinishes.' });

    // 3 · Bumper work with no one-time-use clip / fastener kit
    if (anyBumper && !has(/clip|fastener|retainer|hardware/))
      add({ cat:'parts', conf:'High', name:'One-time-use clip & fastener kit',
        why:'Bumper R&I consumes single-use clips and retainers that are not itemized.', amt: 48,
        rule:'Bumper R&I → single-use fastener kit', basis:'OEM single-use clips required on reassembly.' });

    // 4 · Bumper / sensor work with no ADAS calibration
    if (anyBumper && !has(/adas|calibrat|recalib|radar|sensor/))
      add({ cat:'supp', conf:'Medium', name:'ADAS — front sensor calibration',
        why:'Front bumper R&I on a sensor-equipped vehicle typically requires ADAS calibration — not billed.', amt: 300,
        rule:'Bumper R&I on ADAS-equipped vehicle → calibration', basis:'OEM requires calibration after front sensor disturbance.' });

    // 5 · Structural / frame work with no setup & measure
    if (has(/frame|structural|\bpull\b|\brail\b|apron/) && !has(/setup|set-up|measure|dimension/))
      add({ cat:'labor', conf:'High', name:'Setup & measure — structural',
        why:'Structural / frame work is referenced but no setup & measure time is on the estimate.', amt: Math.round(3 * rate),
        rule:'Structural repair with no setup & measure', basis:'Setup / measure required on any frame or structural pull.' });

    // 6 · Refinish labor booked with no paint & materials
    if (refinish.length && !lines.some(l => l.cat === 'paint') && !has(/material/))
      add({ cat:'refinish', conf:'High', name:'Paint & materials',
        why:'Refinish labor is booked with no paint & materials line.', amt: Math.round(refinishHrs * shopPaintRate()),
        rule:'Refinish with no paint & materials', basis:'Materials billed on every refinish job.' });

    return flags;
  }

  // ---- shared live-findings selector — SINGLE SOURCE OF TRUTH for Profit Finder ----
  // Runs the rule scan across every scannable board estimate PLUS queued (validated)
  // imports, returning one entry per estimate with its flags. Every consumer — the
  // Profit Finder view, the sidebar badge, the dashboard nudge, today.recoverable, the
  // job drawer, estimate-sheet suggestions and global search — reads THIS, so the
  // "found money" figure is identical everywhere instead of living only in one tab.
  // Entries with zero flags are kept (the Profit Finder view renders them as "cleared").
  function isScannableRo(ro) {
    const cutoff = STAGES.findIndex(s => s.id === 'insurance');
    const j = jobs.find(x => x.ro === ro);
    return !j || STAGES.findIndex(s => s.id === j.stage) <= cutoff;
  }
  function liveFindings() {
    const board = jobs.filter(j => isScannableRo(j.ro)).map(j => ({
      ro: j.ro, roShow: j.roNum || 'No RO #', veh: j.veh, cust: j.cust, carrier: j.carrier,
      est: j.amt || 0, flags: scanEstimate(j), _src: 'board', uid: 'b:' + (j.id != null ? j.id : j.ro),
    }));
    const queued = ingests.filter(g => g.queued && !g.jobRo && !board.some(b => b.ro === g.fields.ro)).map(g => ({
      ro: g.fields.ro, roShow: g.fields.ro || '—', veh: g.fields.veh, cust: g.fields.cust, carrier: g.fields.carrier,
      est: ingestParsedSubtotal(g), flags: g.flags || [], _src: 'import', _fmt: g.fmtLabel, uid: 'i:' + g.id,
    }));
    return [...board, ...queued];
  }
  // ---- stable per-flag identity + capture detection ----
  // A flag's stable key is the rule that produced it (unique within one estimate),
  // with a name+cat fallback for imported flags that carry no rule. Dismissals and
  // captures both key off this, so they stay pinned to the right flag across edits.
  function flagKey(f) { return f ? (f.rule || ((f.name || '') + '·' + (f.cat || ''))) : ''; }
  // supplement-line id written to an estimate when a flag is captured onto it
  function pfLineId(key) { return 'S:' + key; }
  // a flag is CAPTURED once its supplement line exists on the estimate
  function isFlagCaptured(ro, key) {
    try {
      const s = localStorage.getItem('recon-est-' + ro); if (!s) return false;
      const id = pfLineId(key);
      return (JSON.parse(s) || []).some(l => l && l.id === id);
    } catch (e) { return false; }
  }

  // ---- getFindings(): THE single Profit Finder selector ----
  // One entry per scanned estimate; every flag carries a stable `key` and a `status`
  // of open | captured | dismissed. `recoverable` counts OPEN flags only (money still
  // on the table); captured money is already booked to the estimate and tracked apart
  // in `capturedAmt`. The sidebar badge, dashboard nudge, job drawer, estimate-sheet
  // suggestions, global search, notifications and today.recoverable all read THIS, so
  // the "found money" figure is one honest number everywhere.
  function getFindings() {
    return liveFindings().map(e => {
      const flags = (e.flags || []).map(f => {
        const key = flagKey(f);
        const dismissed = isFlagDismissed(e.ro, key);
        const captured = !dismissed && isFlagCaptured(e.ro, key);
        const status = dismissed ? 'dismissed' : (captured ? 'captured' : 'open');
        return { ...f, key, dismissed, captured, status };
      });
      const openFlags = flags.filter(f => f.status === 'open');
      const capturedFlags = flags.filter(f => f.status === 'captured');
      const dismissedFlags = flags.filter(f => f.status === 'dismissed');
      return {
        ...e, flags, openFlags, capturedFlags, dismissedFlags,
        openCount: openFlags.length,
        recoverable: openFlags.reduce((a, f) => a + f.amt, 0),
        capturedAmt: capturedFlags.reduce((a, f) => a + f.amt, 0),
      };
    });
  }
  // recoverable STILL ON THE TABLE for one entry — OPEN flags only (dismissed AND
  // captured excluded; captured money is already on the estimate, so counting it as
  // "recoverable" would double-count it against "captured").
  function findingRecoverable(e) {
    return (e.flags || []).reduce((a, f) => {
      const key = flagKey(f);
      return (isFlagDismissed(e.ro, key) || isFlagCaptured(e.ro, key)) ? a : a + f.amt;
    }, 0);
  }
  // total live recoverable across every scanned estimate (open only)
  function liveRecoverable() {
    return getFindings().reduce((a, e) => a + e.recoverable, 0);
  }

  // ---- ingestion queue starts empty — populated by real uploads only ----
  function ingestSeeds() {
    return [];
  }

  let ingests = null;
  try { ingests = JSON.parse(localStorage.getItem('recon-ingest') || 'null'); } catch (e) {}
  function persistIngests() { try { localStorage.setItem('recon-ingest', JSON.stringify(ingests)); } catch (e) {} }
  if (!Array.isArray(ingests)) { ingests = ingestSeeds(); persistIngests(); }
  // migrate any already-stored imports: remap recognized op-code aliases to canonical
  (function normalizeStoredOps() {
    let changed = false;
    ingests.forEach(ing => (ing.lines || []).forEach(l => { const c = canonOp(l.op); if (c !== l.op) { l.op = c; changed = true; } }));
    if (changed) persistIngests();
  })();

  function getIngests() { return ingests.map(x => ({ ...x })); }
  function getIngest(id) { const x = ingests.find(i => i.id === id); return x ? { ...x } : null; }
  function nextIngestId() { return 'ing-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function addIngest(rec) {
    rec.id = rec.id || nextIngestId();
    rec.uploadedAt = Date.now(); rec.accepted = rec.accepted || {}; rec.queued = false;
    (rec.lines || []).forEach(l => { l.op = canonOp(l.op); });   // normalize known op aliases on intake
    ingests.unshift(rec); persistIngests(); return { ...rec };
  }
  function updateIngest(id, patch) {
    const i = ingests.findIndex(x => x.id === id); if (i < 0) return null;
    ingests[i] = { ...ingests[i], ...patch }; persistIngests(); return { ...ingests[i] };
  }
  function removeIngest(id) { ingests = ingests.filter(x => x.id !== id); persistIngests(); }

  // strip seed-only markers before an estimate is written for editing/scanning
  function cleanLines(lines) {
    return (lines || []).map(l => ({ id:l.id, cat:l.cat, op:l.op, desc:l.desc, units:l.units, rate:l.rate, cost:l.cost, unitLabel:l.unitLabel || LU[l.cat] || '' }));
  }
  // moving a resolved import into the scan queue ALSO opens it on the pipeline: create a
  // real repair order at the Estimating stage from the parsed fields, persist the parsed
  // lines as that RO's working estimate (so Profit Finder + the estimate sheet read the
  // real data), and link the two so the scan isn't double-counted.
  function queueIngest(id) {
    const ing = ingests.find(x => x.id === id); if (!ing) return null;
    if (ingestStatus(ing) !== 'clean') return null;
    if (ing.jobRo) return { ...ing };   // already opened on the pipeline
    const f = ing.fields || {};
    const st = ing.stated || {};
    const amt = (st.total != null ? st.total : ingestParsedSubtotal(ing)) || 0;
    // addJob lands the new RO at the 'estimate' (Estimating) stage
    const job = addJob({ cust: f.cust, veh: f.veh, vin: f.vin, carrier: f.carrier, claim: f.claim, amt });
    try { localStorage.setItem('recon-est-' + job.ro, JSON.stringify(cleanLines(ing.lines))); } catch (e) {}
    // carry the shop RO number the estimator entered during validation (never fabricated)
    if (f.ro) { try { setRoNum(job.ro, f.ro); } catch (e) {} }
    // link the owning customer — reuse an existing record by name, else create one — so the
    // job shows up in Customers (with lifetime value + RO history), not only on the board.
    if (f.cust && String(f.cust).trim()) {
      const nm = String(f.cust).trim().toLowerCase();
      let cust = customers.find(c => (c.name || '').trim().toLowerCase() === nm);
      if (!cust) cust = addCustomer({ name: String(f.cust).trim(), veh: f.veh });
      // merge the imported vehicle into the customer's vehicle list (never stomp an
      // existing one) and make it active, so both the RO *and* its vehicle land on the
      // profile — the vehicle now matches the RO shown in the repair-orders list.
      if (cust && cust._id)
        linkVehicleToCustomer(cust._id, { label: f.veh || cust.veh, vin: f.vin, carrier: f.carrier, claim: f.claim, est: amt, ro: job.ro }, true);
    }
    ing.queued = true; ing.jobRo = job.ro; persistIngests();
    return { ...ing };
  }

  // ---- the ingestion validation engine (pure: recomputes from current parsed state) ----
  function validateIngest(ing) {
    const issues = [];
    const f = ing.fields || {};
    [['ro','RO number'],['vin','VIN'],['cust','Customer'],['veh','Vehicle'],['carrier','Insurer']].forEach(([k,label]) => {
      const empty = !f[k] || !String(f[k]).trim();
      if (k === 'vin')
        issues.push({ key:'field-vin', sev:'error', cat:'Required field', field:'VIN', parsed: empty ? '(not extracted from source)' : String(f.vin), expected:'Enter or map the 17-character VIN', fix:'field', fieldKey:'vin', hint:'The VIN wasn’t found in the CCC ONE / Mitchell / Audatex document. Enter or paste it to map the field.', resolved: !empty });
      else if (k === 'ro')
        issues.push({ key:'field-ro', sev:'error', cat:'Required field', field:'RO number', parsed: empty ? '(enter manually)' : String(f.ro), expected:'Enter the shop repair-order number', fix:'field', fieldKey:'ro', hint:'RO numbers are assigned manually — enter the repair-order number your shop is using for this job. It is never auto-generated from the import.', resolved: !empty });
      else
        issues.push({ key:'field-'+k, sev:'error', cat:'Required field', field:label, parsed: empty ? '(empty / unmapped)' : String(f[k]), expected:'Required value', fix:'field', fieldKey:k, resolved: !empty });
    });
    if (!(Number(f.rateLabor) > 0))
      issues.push({ key:'field-rateLabor', sev:'error', cat:'Labor rate', field:'Labor rate ($/hr)', parsed: f.rateLabor ? _iusd(f.rateLabor) : '(unmapped)', expected:'Shop default '+_iusd(shopLaborRate())+'/hr', fix:'rate', fieldKey:'rateLabor' });

    const lines = ing.lines || [];
    if (!lines.length) issues.push({ key:'no-lines', sev:'error', cat:'Line items', field:'Line items', parsed:'0 parsed', expected:'At least one operation', fix:'none' });

    lines.forEach((l) => {
      const opl = l.op ? String(l.op).trim().toLowerCase() : '';
      if (opl && !KNOWN_OPS.has(opl) && !OP_ALIAS[opl])
        issues.push({ key:'op-'+l.id, sev:'warn', cat:'Operation code', field:(l.desc||'line'), parsed:'op “'+l.op+'”', expected:'Unrecognized — remap to a known code', fix:'op', lineId:l.id });
      if (l._qtyDoc != null && Number(l._qtyDoc) !== Number(l.units))
        issues.push({ key:'qty-'+l.id, sev:'warn', cat:'Quantity mismatch', field:(l.desc||'line'), parsed:l.units+' '+(l.unitLabel||''), expected:'Document shows '+l._qtyDoc+' '+(l.unitLabel||''), fix:'qty', lineId:l.id, qtyDoc:l._qtyDoc });
    });
    // duplicate detection
    const seen = {};
    lines.forEach((l) => {
      const sig = [l.op,l.desc,l.units,l.rate].join('|');
      if (seen[sig]) issues.push({ key:'dup-'+l.id, sev:'warn', cat:'Duplicate line', field:(l.desc||'line'), parsed:'appears more than once', expected:'Confirm or remove the duplicate', fix:'dup', lineId:l.id });
      else seen[sig] = true;
    });
    // dropped lines
    (ing.missingLines || []).forEach((m, idx) => {
      issues.push({ key:'drop-'+idx, sev:'error', cat:'Dropped line', field:(m.desc||'line'), parsed:'in document, not parsed', expected:'Restore · '+_iusd(_ila(m)), fix:'restore', missIdx:idx });
    });
    // totals reconciliation (line items vs document-stated subtotal).
    // Parsed lines exclude paint materials / shop supplies (Recon adds those from the
    // Materials setting), so a parsed subtotal UNDER the document is expected — that's an
    // acknowledgeable warning, not a hard error. Parsed OVER the document is suspicious
    // (double-counted lines) and stays a blocking error.
    const parsedSub = lines.reduce((a,l)=>a+_ila(l),0);
    const st = ing.stated || {};
    if (st.subtotal != null && Math.abs(parsedSub - st.subtotal) > 1) {
      const off = parsedSub - st.subtotal;
      if (off < 0)
        issues.push({ key:'total-sub', sev:'warn', cat:'Totals reconcile', field:'Subtotal', parsed:_iusd(parsedSub), expected:'Document '+_iusd(st.subtotal)+' · under by '+_iusd(-off)+' — usually paint materials, added automatically. Confirm nothing was dropped.', fix:'ack' });
      else
        issues.push({ key:'total-sub', sev:'error', cat:'Totals reconcile', field:'Subtotal', parsed:_iusd(parsedSub), expected:'Document '+_iusd(st.subtotal)+' · over by '+_iusd(off)+' — check for duplicated lines', fix:'none' });
    }
    const acc = ing.accepted || {};
    return issues.map(i => ({ ...i, resolved: i.resolved != null ? i.resolved : (i.sev === 'warn' && !!acc[i.key]) }));
  }
  function ingestStatus(ing) {
    if (ing.queued) return 'queued';
    const open = validateIngest(ing).filter(i => !i.resolved);
    if (open.some(i => i.sev === 'error')) return 'errors';
    if (open.length) return 'review';
    return 'clean';
  }
  function ingestParsedSubtotal(ing) { return (ing.lines || []).reduce((a,l)=>a+_ila(l),0); }

  // ---- agent activity / audit feed ----
  // One running log the Profit Finder assistant writes to: scans, flags raised,
  // lines added to estimates, imports validated, items dismissed.
  function agentLogSeeds() {
    return [];
  }
  let agentLog = null;
  try { agentLog = JSON.parse(localStorage.getItem('recon-agent-log') || 'null'); } catch (e) {}
  if (!Array.isArray(agentLog)) { agentLog = agentLogSeeds(); }
  function persistAgentLog() { try { localStorage.setItem('recon-agent-log', JSON.stringify(agentLog.slice(0, 40))); } catch (e) {} }
  persistAgentLog();
  function logAgent(entry) { agentLog.unshift({ ts: Date.now(), ...entry }); if (agentLog.length > 40) agentLog = agentLog.slice(0, 40); persistAgentLog(); }
  // Display-time scrub: older persisted entries were written with the internal RO id
  // (RO-48xxx). Remap any such token to the job's display label — its estimator-entered
  // RO number, its vehicle, or a generic 'estimate' when nothing better is known.
  function agentLabelScrub(s) {
    return String(s == null ? '' : s).replace(/\bRO-48\d{3}\b/g, (id) => {
      const j = jobs.find(x => x.ro === id);
      if (j) return j.roNum || j.veh || 'estimate';
      const rec = allClosedRecords().find(r => r.ro === id);
      if (rec) return rec.roNum || rec.veh || 'estimate';
      return 'estimate';
    });
  }
  function getAgentLog() { return agentLog.slice(0, 12).map(e => ({ ...e, label: agentLabelScrub(e.label), sub: e.sub != null ? agentLabelScrub(e.sub) : e.sub })); }

  // customers — enriched with contact info, vehicle, comms log, and update timeline
  // Customer records are created in-app (Add customer / new RO). None seeded.
  const customers = [];

  const COMM_META = {
    call:     { icon:'phone',   label:'Call' },
    text:     { icon:'message', label:'Text' },
    email:    { icon:'mail',    label:'Email' },
    inperson: { icon:'users',   label:'In person' },
  };

  // stable id for every seed customer (assigned before merge so it never shifts)
  customers.forEach((c, i) => { c._id = 'seed-' + i; });

  // append user-created jobs & customers, then apply persisted overrides
  try {
    const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]');
    nj.forEach(j => { if (!jobs.some(x => x.ro === j.ro)) jobs.push(j); });
  } catch (e) {}
  // remove repair orders the user deleted
  try {
    const del = JSON.parse(localStorage.getItem('recon-deljobs') || '[]');
    if (del.length) for (let i = jobs.length - 1; i >= 0; i--) if (del.includes(jobs[i].ro)) jobs.splice(i, 1);
  } catch (e) {}
  try {
    const nc = JSON.parse(localStorage.getItem('recon-newcust') || '[]');
    nc.forEach(c => { if (!customers.some(x => x._id === c._id)) {
      if (!c._id) c._id = 'u' + Math.random().toString(36).slice(2);
      const ts = custCreatedAt(c);
      if (ts) { c.last = relDay(ts); if (Array.isArray(c.timeline)) c.timeline.forEach(t => { if (t.stage === 'Customer added' && t.when === 'Today') t.when = relDay(ts); }); }
      customers.unshift(c);
    } });
  } catch (e) {}
  // remove customers the user deleted
  try {
    const delc = JSON.parse(localStorage.getItem('recon-delcust') || '[]');
    if (delc.length) for (let i = customers.length - 1; i >= 0; i--) if (delc.includes(customers[i]._id)) customers.splice(i, 1);
  } catch (e) {}
  // apply persisted edits to existing & new customers
  try {
    const ed = JSON.parse(localStorage.getItem('recon-custedit') || '{}');
    customers.forEach(c => {
      const ov = ed[c._id]; if (!ov) return;
      const { vehicle, ...rest } = ov;
      Object.assign(c, rest);
      if (vehicle) c.vehicle = { ...(c.vehicle || {}), ...vehicle };
      // re-age "last contact" from the most recent logged communication
      const lt = c.lastTs || (Array.isArray(c.comms) ? c.comms.map(m => m.ts).filter(Boolean).sort((a, b) => b - a)[0] : null);
      if (lt) c.last = relDay(lt);
    });
  } catch (e) {}
  try {
    const ov = JSON.parse(localStorage.getItem('recon-stages') || '{}');
    const REMAP = { approved: 'insurance', paint: 'repair', reassembly: 'ready', payment: 'ready' };
    const valid = new Set(STAGES.map(s => s.id));
    jobs.forEach(j => { if (ov[j.ro]) { let s = ov[j.ro]; s = REMAP[s] || s; j.stage = valid.has(s) ? s : 'estimate'; } });
  } catch (e) {}
  try {
    const am = JSON.parse(localStorage.getItem('recon-amts') || '{}');
    jobs.forEach(j => { if (am[j.ro] != null) j.amt = am[j.ro]; });
  } catch (e) {}
  // manual RO numbers (entered by the estimator when a job reaches insurance/parts)
  try {
    const rn = JSON.parse(localStorage.getItem('recon-ronum') || '{}');
    jobs.forEach(j => { if (rn[j.ro] != null) j.roNum = rn[j.ro]; });
  } catch (e) {}
  // estimator-set delivery ETAs ('YYYY-MM-DD')
  try {
    const et = JSON.parse(localStorage.getItem('recon-eta') || '{}');
    jobs.forEach(j => { if (et[j.ro]) j.eta = et[j.ro]; });
  } catch (e) {}

  function persistStages() {
    const ov = {}; jobs.forEach(j => { ov[j.ro] = j.stage; });
    try { localStorage.setItem('recon-stages', JSON.stringify(ov)); } catch (e) {}
  }
  // activity log per RO (estimate edits, stage moves, insurance submissions…)
  let activity = {};
  try { activity = JSON.parse(localStorage.getItem('recon-activity') || '{}'); } catch (e) {}
  function persistActivity() { try { localStorage.setItem('recon-activity', JSON.stringify(activity)); } catch (e) {} }
  function logActivity(ro, entry) { if (!ro || ro === '—') return; (activity[ro] = activity[ro] || []).push({ ts: Date.now(), ...entry }); persistActivity(); }
  function getActivity(ro) { return (activity[ro] || []).slice().reverse(); }
  // creation timestamp for a job → drives "days in shop" cycle time. Prefer an explicit
  // createdAt; else backfill from the FIRST activity-log entry (every job logs "Estimate
  // created" on intake); else fall back to its last-touch baseline.
  function jobCreatedAt(j) {
    if (!j) return null;
    if (j.createdAt) return j.createdAt;
    const log = activity[j.ro];
    if (Array.isArray(log) && log.length) {
      let first = null;
      log.forEach(e => { if (e.ts != null && (first == null || e.ts < first)) first = e.ts; });
      if (first != null) return first;
    }
    return lastTouch[j.ro] != null ? lastTouch[j.ro] : null;
  }
  // calendar days in shop: 0 on the day the job was created, +1 at each midnight since.
  function jobDays(j) {
    const c = jobCreatedAt(j);
    if (c == null) return 0;
    return Math.max(0, Math.round((startOfDay(new Date()).getTime() - startOfDay(new Date(c)).getTime()) / DAY_MS));
  }

  function advanceJob(ro) {
    const j = jobs.find(x => x.ro === ro); if (!j) return null;
    const idx = STAGES.findIndex(s => s.id === j.stage);
    const next = STAGES[idx + 1];
    if (next) { j.stage = next.id; j.priority = false; j.flag = null; persistStages(); touchJob(ro); logActivity(ro, { type: 'stage', icon: 'check', label: 'Advanced to ' + next.name }); return next; }
    closeRO(ro);   // already at the last stage → finalize / book the sale
    return null;
  }
  // booked gross profit for a job: prefer its edited estimate, else the shop GP target
  function estJobGp(j) {
    try {
      const lines = JSON.parse(localStorage.getItem('recon-est-' + j.ro) || 'null');
      if (Array.isArray(lines) && lines.length) {
        const gp = gpBreakdown(lines).gp;
        if (gp > 0) return gp;
      }
    } catch (e) {}
    const tgt = (settings && settings.gpTarget != null) ? +settings.gpTarget : SETTINGS_DEFAULTS.gpTarget;
    return Math.round((j.amt || 0) * tgt / 100);
  }
  // finalize a repair order: book it into today's closed list + history, remove from the board
  function closeRO(ro) {
    const j = jobs.find(x => x.ro === ro); if (!j) return null;
    const gp = estJobGp(j);
    const time = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '').toLowerCase();
    logActivity(ro, { type: 'closed', icon: 'check', label: 'Closed · $' + (j.amt || 0).toLocaleString() + ' · GP $' + gp.toLocaleString() });
    // snapshot the parsed estimate lines (if any) so the closed record is self-contained
    let lines = null;
    try {
      const L = JSON.parse(localStorage.getItem('recon-est-' + j.ro) || 'null');
      if (Array.isArray(L) && L.length) lines = L.map(l => ({ id: l.id, cat: l.cat, op: l.op, desc: l.desc, units: l.units, rate: l.rate, cost: l.cost, unitLabel: l.unitLabel }));
    } catch (e) {}
    const amt = j.amt || 0;
    const rec = {
      ro: j.ro, roNum: j.roNum || '', veh: j.veh, cust: j.cust, carrier: j.carrier, color: j.color || '—',
      vin: j.vin || '', claim: j.claim || '', days: jobDays(j), createdAt: jobCreatedAt(j),
      amt, gp, gpPct: amt > 0 ? Math.round(gp / amt * 100) : 0,
      time, closedAt: Date.now(), lines, log: (getActivity(ro) || []).slice(0, 40),
    };
    closedToday.unshift(rec);
    // archive a booked snapshot onto the owning customer so their lifetime value &
    // full RO history survive after the job leaves the board
    const _cust0 = customerOfRo(ro) || (j.cust ? customers.find(c => (c.name || '').trim().toLowerCase() === j.cust.trim().toLowerCase()) : null);
    if (_cust0) archiveClosedRO(_cust0._id, rec);
    pushClosedStore(rec);
    persistClosedToday(); syncTodayHistory();
    if (resubmits[ro]) { delete resubmits[ro]; persistResubmits(); }
    if (submitted[ro]) { delete submitted[ro]; persistSubmitted(); }
    const idx = jobs.findIndex(x => x.ro === ro); if (idx >= 0) jobs.splice(idx, 1);
    try { const del = JSON.parse(localStorage.getItem('recon-deljobs') || '[]'); if (!del.includes(ro)) { del.push(ro); localStorage.setItem('recon-deljobs', JSON.stringify(del)); } } catch (e) {}
    return { ro, amt, gp };
  }
  // non-mutating preview of what closing a job would book — drives the confirm dialog
  function closePreview(ro) {
    const j = jobs.find(x => x.ro === ro); if (!j) return null;
    const amt = j.amt || 0;
    const gp = estJobGp(j);
    return { ro, veh: j.veh, roNum: j.roNum || '', cust: j.cust, carrier: j.carrier, amt, gp, gpPct: amt > 0 ? Math.round(gp / amt * 100) : 0 };
  }
  // reverse a close: pull the booked snapshot out of today's totals + the customer
  // archive and restore the repair order to the board at the Ready stage.
  function reopenRO(ro) {
    if (jobs.some(x => x.ro === ro)) return null;   // already open
    // locate the booked snapshot — today's live closed list first, then any archive
    let rec = (closedToday || []).find(x => x.ro === ro) || null;
    if (!rec) {
      for (const cid of Object.keys(roArchive)) {
        const found = (roArchive[cid] || []).find(x => x.ro === ro);
        if (found) { rec = found; break; }
      }
    }
    if (!rec) return null;
    // rebuild the job at Ready from the snapshot
    const job = {
      ro: rec.ro, veh: rec.veh, color: rec.color || '—', cust: rec.cust,
      carrier: rec.carrier, stage: 'ready', amt: rec.amt || 0, days: rec.days || 0, createdAt: rec.createdAt || null,
      claim: rec.claim || '', vin: rec.vin || '', roNum: rec.roNum || '',
    };
    jobs.push(job);
    // restore the working estimate lines so the estimate sheet & Profit Finder read real data
    if (Array.isArray(rec.lines) && rec.lines.length) {
      try {
        const L = rec.lines.map((l, i) => ({ id: l.id || ('l' + i), cat: l.cat, op: l.op, desc: l.desc, units: l.units, rate: l.rate, cost: l.cost, unitLabel: l.unitLabel || LU[l.cat] || '' }));
        localStorage.setItem('recon-est-' + ro, JSON.stringify(L));
      } catch (e) {}
    }
    // remove from today's closed list + resync today's Sales/GP
    const ci = (closedToday || []).findIndex(x => x.ro === ro);
    if (ci >= 0) { closedToday.splice(ci, 1); persistClosedToday(); syncTodayHistory(); }
    removeClosedStore(ro);
    // remove the archived booked snapshot from every customer's ledger
    let archChanged = false;
    Object.keys(roArchive).forEach(cid => {
      const list = roArchive[cid]; if (!Array.isArray(list)) return;
      const i = list.findIndex(x => x.ro === ro);
      if (i >= 0) { list.splice(i, 1); archChanged = true; }
    });
    if (archChanged) persistRoArchive();
    // un-block the RO and persist the restored job so it survives a reload
    try { const del = JSON.parse(localStorage.getItem('recon-deljobs') || '[]'); const f = del.filter(x => x !== ro); if (f.length !== del.length) localStorage.setItem('recon-deljobs', JSON.stringify(f)); } catch (e) {}
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); const n = nj.find(x => x.ro === ro); if (n) Object.assign(n, job); else nj.push(job); localStorage.setItem('recon-newjobs', JSON.stringify(nj)); } catch (e) {}
    try { const am = JSON.parse(localStorage.getItem('recon-amts') || '{}'); am[ro] = job.amt; localStorage.setItem('recon-amts', JSON.stringify(am)); } catch (e) {}
    if (job.roNum) { try { const rn = JSON.parse(localStorage.getItem('recon-ronum') || '{}'); rn[ro] = job.roNum; localStorage.setItem('recon-ronum', JSON.stringify(rn)); } catch (e) {} }
    persistStages();   // writes the 'ready' stage override for this RO
    // re-link the owning customer back to this open RO
    const nm = (s) => (s || '').trim().toLowerCase();
    const cust = customers.find(c => c.ro === ro) || (rec.cust ? customers.find(c => nm(c.name) === nm(rec.cust)) : null);
    if (cust) updateCustomer(cust._id, { ro: ro, status: 'Ready for pickup' });
    touchJob(ro);
    logActivity(ro, { type: 'stage', icon: 'pipeline', label: 'Reopened — restored at Ready' });
    return { job, booked: { amt: rec.amt || 0, gp: rec.gp || 0 } };
  }
  function setStage(ro, stageId) {
    const j = jobs.find(x => x.ro === ro); if (!j || j.stage === stageId) return;
    const s = STAGES.find(x => x.id === stageId);
    j.stage = stageId; persistStages(); touchJob(ro);
    logActivity(ro, { type: 'stage', icon: 'pipeline', label: 'Moved to ' + (s ? s.name : stageId) });
  }
  function nextRo() {
    // Monotonic: never reuse a number that has ever been assigned. Reusing a
    // number that's in the deleted/closed blocklist (recon-deljobs) would cause
    // the freshly-created job to be filtered out as "deleted" on the next reload.
    const num = (r) => parseInt(String(r).replace(/\D/g, ''), 10) || 0;
    let max = 48000;
    try { max = Math.max(max, parseInt(localStorage.getItem('recon-ro-seq') || '0', 10) || 0); } catch (e) {}
    jobs.forEach(j => { max = Math.max(max, num(j.ro)); });
    try { (closedToday || []).forEach(j => { max = Math.max(max, num(j.ro)); }); } catch (e) {}
    try { JSON.parse(localStorage.getItem('recon-deljobs') || '[]').forEach(r => { max = Math.max(max, num(r)); }); } catch (e) {}
    try { JSON.parse(localStorage.getItem('recon-newjobs') || '[]').forEach(j => { max = Math.max(max, num(j.ro)); }); } catch (e) {}
    const next = max + 1;
    try { localStorage.setItem('recon-ro-seq', String(next)); } catch (e) {}
    return 'RO-' + next;
  }
  function addJob(data) {
    const job = {
      ro: nextRo(), veh: data.veh || 'New vehicle', color: data.color || '—',
      cust: data.cust || 'New customer', carrier: data.carrier || 'Customer Pay',
      stage: 'estimate', amt: data.amt || 0, days: 0, createdAt: Date.now(), claim: data.claim || '', vin: data.vin || '', roNum: '', _new: true,
    };
    jobs.push(job);
    touchJob(job.ro);
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); nj.push(job); localStorage.setItem('recon-newjobs', JSON.stringify(nj)); } catch (e) {}
    logActivity(job.ro, { type: 'created', icon: 'estimate', label: 'Estimate created' });
    return job;
  }
  // manually assign / change a repair-order number (RO numbers are never auto-filled)
  function setRoNum(ro, num) {
    const j = jobs.find(x => x.ro === ro); if (!j) return;
    num = (num == null ? '' : String(num)).trim();
    j.roNum = num;
    try { const m = JSON.parse(localStorage.getItem('recon-ronum') || '{}'); if (num) m[ro] = num; else delete m[ro]; localStorage.setItem('recon-ronum', JSON.stringify(m)); } catch (e) {}
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); const n = nj.find(x => x.ro === ro); if (n) { n.roNum = num; localStorage.setItem('recon-newjobs', JSON.stringify(nj)); } } catch (e) {}
    touchJob(ro);
    if (num) logActivity(ro, { type: 'stage', icon: 'pipeline', label: 'RO number set · ' + num });
  }
  // 'YYYY-MM-DD' → { label, days, overdue } relative to local today
  function etaInfo(date) {
    if (!date) return null;
    const p = String(date).split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const e = new Date(p[0], p[1] - 1, p[2]);
    const days = Math.round((e - t) / DAY_MS);
    const label = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days === -1 ? 'Yesterday' : e.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return { label, days, overdue: days < 0 };
  }
  // manually set / clear the promised delivery date for a job
  function setEta(ro, date) {
    const j = jobs.find(x => x.ro === ro); if (!j) return;
    date = (date == null ? '' : String(date)).trim();
    j.eta = date || null;
    try { const m = JSON.parse(localStorage.getItem('recon-eta') || '{}'); if (date) m[ro] = date; else delete m[ro]; localStorage.setItem('recon-eta', JSON.stringify(m)); } catch (e) {}
    touchJob(ro);
    const i = etaInfo(date);
    logActivity(ro, { type: 'stage', icon: 'clock', label: date && i ? 'ETA set · ' + i.label : 'ETA cleared' });
  }
  function deleteJob(ro) {
    const idx = jobs.findIndex(x => x.ro === ro); if (idx < 0) return false;
    jobs.splice(idx, 1);
    try { const del = JSON.parse(localStorage.getItem('recon-deljobs') || '[]'); if (!del.includes(ro)) { del.push(ro); localStorage.setItem('recon-deljobs', JSON.stringify(del)); } } catch (e) {}
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); const fj = nj.filter(x => x.ro !== ro); if (fj.length !== nj.length) localStorage.setItem('recon-newjobs', JSON.stringify(fj)); } catch (e) {}
    // unlink any customer pointing at this RO
    customers.filter(c => c.ro === ro).forEach(c => {
      updateCustomer(c._id, { ro: '—', status: c._new ? 'New' : 'Past customer', vehicle: { est: 0, carrier: '—', claim: '—' } });
    });
    // purge all RO-keyed records so a deleted RO leaves nothing behind
    if (activity[ro]) { delete activity[ro]; persistActivity(); }
    if (resubmits[ro]) { delete resubmits[ro]; persistResubmits(); }
    if (submitted[ro]) { delete submitted[ro]; persistSubmitted(); }
    try { localStorage.removeItem('recon-est-' + ro); } catch (e) {}
    try { const am = JSON.parse(localStorage.getItem('recon-amts') || '{}'); if (am[ro] != null) { delete am[ro]; localStorage.setItem('recon-amts', JSON.stringify(am)); } } catch (e) {}
    try { const ov = JSON.parse(localStorage.getItem('recon-stages') || '{}'); if (ov[ro]) { delete ov[ro]; localStorage.setItem('recon-stages', JSON.stringify(ov)); } } catch (e) {}
    try { const rn = JSON.parse(localStorage.getItem('recon-ronum') || '{}'); if (rn[ro] != null) { delete rn[ro]; localStorage.setItem('recon-ronum', JSON.stringify(rn)); } } catch (e) {}
    try { const m = JSON.parse(localStorage.getItem('recon-eta') || '{}'); if (m[ro]) { delete m[ro]; localStorage.setItem('recon-eta', JSON.stringify(m)); } } catch (e) {}
    return true;
  }
  function setAmt(ro, amt) {
    const j = jobs.find(x => x.ro === ro); if (j) j.amt = amt;
    touchJob(ro);
    try { const am = JSON.parse(localStorage.getItem('recon-amts') || '{}'); am[ro] = amt; localStorage.setItem('recon-amts', JSON.stringify(am)); } catch (e) {}
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); const n = nj.find(x => x.ro === ro); if (n) { n.amt = amt; localStorage.setItem('recon-newjobs', JSON.stringify(nj)); } } catch (e) {}
  }
  function addCustomer(data) {
    const c = {
      _id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      createdAt: Date.now(),
      name: data.name, veh: data.veh || '—', status: 'New', lifetime: 0, visits: 1, last: 'Today', ro: '—',
      phone: data.phone || '—', email: data.email || '—', since: String(new Date().getFullYear()), pref: data.pref || 'Text',
      vehicle: { color: '—', vin: '—', plate: '—', mileage: '—', carrier: '—', claim: '—', est: 0 },
      tags: ['New customer'], comms: [], timeline: [{ stage: 'Customer added', when: 'Today', done: false, current: true }], _new: true,
    };
    customers.unshift(c);
    try { const nc = JSON.parse(localStorage.getItem('recon-newcust') || '[]'); nc.push(c); localStorage.setItem('recon-newcust', JSON.stringify(nc)); } catch (e) {}
    return c;
  }
  function deleteCustomer(id) {
    const idx = customers.findIndex(x => x._id === id); if (idx < 0) return false;
    customers.splice(idx, 1);
    try { const nc = JSON.parse(localStorage.getItem('recon-newcust') || '[]'); const fc = nc.filter(x => x._id !== id); if (fc.length !== nc.length) localStorage.setItem('recon-newcust', JSON.stringify(fc)); } catch (e) {}
    try { const delc = JSON.parse(localStorage.getItem('recon-delcust') || '[]'); if (!delc.includes(id)) { delc.push(id); localStorage.setItem('recon-delcust', JSON.stringify(delc)); } } catch (e) {}
    try { const ed = JSON.parse(localStorage.getItem('recon-custedit') || '{}'); if (ed[id]) { delete ed[id]; localStorage.setItem('recon-custedit', JSON.stringify(ed)); } } catch (e) {}
    return true;
  }
  function updateCustomer(id, patch) {
    const c = customers.find(x => x._id === id); if (!c) return null;
    const { vehicle, ...rest } = patch;
    Object.assign(c, rest);
    if (vehicle) c.vehicle = { ...(c.vehicle || {}), ...vehicle };
    // persist as an override keyed by stable id
    try {
      const ed = JSON.parse(localStorage.getItem('recon-custedit') || '{}');
      const prev = ed[id] || {};
      const merged = { ...prev, ...rest };
      if (vehicle) merged.vehicle = { ...(prev.vehicle || {}), ...vehicle };
      ed[id] = merged;
      localStorage.setItem('recon-custedit', JSON.stringify(ed));
    } catch (e) {}
    // if it's a user-created record, keep the newcust store in sync too
    try {
      const nc = JSON.parse(localStorage.getItem('recon-newcust') || '[]');
      const n = nc.find(x => x._id === id);
      if (n) { Object.assign(n, rest); if (vehicle) n.vehicle = { ...(n.vehicle || {}), ...vehicle }; localStorage.setItem('recon-newcust', JSON.stringify(nc)); }
    } catch (e) {}
    return c;
  }
  // record a communication on a customer's Communications tab (and persist it)
  const CHAN_TYPE = { 'Call': 'call', 'Text': 'text', 'Email': 'email', 'In person': 'inperson' };
  function addComm(id, comm) {
    const c = customers.find(x => x._id === id); if (!c) return null;
    const entry = {
      type: comm.type || 'call',
      dir: comm.dir || 'out',
      who: comm.who || c.name,
      party: comm.party || null,
      contact: comm.contact || null,
      body: comm.body || '',
      when: comm.when || null,
      dur: comm.dur || null,
      flag: comm.flag || false,
      ts: Date.now(),
    };
    const next = [entry, ...(Array.isArray(c.comms) ? c.comms : [])];
    updateCustomer(id, { comms: next, last: relDay(entry.ts), lastTs: entry.ts });
    return entry;
  }

  // ---- per-customer repair-order ledger ----
  // Lifetime value, visit count, and the profile's RO history all read from the full
  // set of repair orders ever tied to a customer. Open ROs are read live from `jobs`;
  // closed ROs leave the board, so a booked snapshot is archived here (keyed by the
  // customer's stable id) at close time and is never lost.
  let roArchive = {};
  try { roArchive = JSON.parse(localStorage.getItem('recon-ro-archive') || '{}'); } catch (e) {}
  function persistRoArchive() { try { localStorage.setItem('recon-ro-archive', JSON.stringify(roArchive)); } catch (e) {} }
  function archiveClosedRO(custId, rec) {
    if (!custId || !rec) return;
    const list = roArchive[custId] = roArchive[custId] || [];
    const i = list.findIndex(x => x.ro === rec.ro);
    if (i >= 0) list[i] = rec; else list.unshift(rec);
    persistRoArchive();
  }
  // the customer a repair order belongs to (its current RO or any of their vehicles)
  function customerOfRo(ro) {
    if (!ro || ro === '—') return null;
    const linked = customers.find(c => c.ro === ro || customerVehicles(c).some(v => v.ro === ro));
    if (linked) return linked;
    // fallback: an unlinked RO (e.g. imported before auto-linking existed) — match the
    // owning open job's customer name to its profile so it still resolves.
    const j = jobs.find(x => x.ro === ro);
    if (j && j.cust) { const nm = j.cust.trim().toLowerCase();
      return customers.find(c => (c.name || '').trim().toLowerCase() === nm) || null; }
    return null;
  }
  // every repair order ever on a customer's profile — open jobs (live) + closed (archived)
  function customerROs(c) {
    if (!c) return [];
    const out = [];
    const linked = new Set();
    if (c.ro && c.ro !== '—') linked.add(c.ro);
    customerVehicles(c).forEach(v => { if (v.ro && v.ro !== '—') linked.add(v.ro); });
    // open jobs owned by this customer but not linked by RO (imported before auto-linking) —
    // match by name so the RO still surfaces on their profile
    const cnm = (c.name || '').trim().toLowerCase();
    if (cnm) jobs.forEach(j => { if (j.cust && j.cust.trim().toLowerCase() === cnm && j.ro && j.ro !== '—') linked.add(j.ro); });
    linked.forEach(ro => {
      const j = jobs.find(x => x.ro === ro); if (!j) return;
      const st = STAGES.find(s => s.id === j.stage);
      out.push({ ro: j.ro, roNum: j.roNum || '', veh: j.veh, carrier: j.carrier, amt: j.amt || 0,
        gp: estJobGp(j), open: true, statusName: st ? st.name : 'Open', ts: (lastTouch[j.ro] || null), _job: j });
    });
    // closed ROs: those archived under this customer, plus any of today's closed
    // records that belong to them (matched by RO link or by customer name — covers
    // ROs closed before archiving existed, or after the RO link was severed)
    const nm = (s) => (s || '').trim().toLowerCase();
    const closedRecs = (roArchive[c._id] || []).slice();
    (closedToday || []).forEach(rec => {
      if (closedRecs.some(x => x.ro === rec.ro)) return;
      if (linked.has(rec.ro) || (rec.cust && nm(rec.cust) === nm(c.name))) closedRecs.push(rec);
    });
    closedRecs.forEach(rec => {
      if (out.some(x => x.ro === rec.ro)) return;
      out.push({ ...rec, open: false, statusName: 'Closed', ts: rec.closedAt || null });
    });
    out.sort((a, b) => (a.open === b.open) ? ((b.ts || 0) - (a.ts || 0)) : (a.open ? -1 : 1));
    return out;
  }
  // lifetime value = sum of every RO ever on the profile (open estimates + closed sales)
  function customerLifetime(c) { return customerROs(c).reduce((a, r) => a + (r.amt || 0), 0); }
  // visits = number of repair orders on the profile (falls back to any stored count)
  function customerVisits(c) { const n = customerROs(c).length; return n > 0 ? n : (c.visits || 0); }
  // ---- derived "Job updates" timeline for a customer ----
  // A single living feed, computed (never stored): the customer record being created, plus
  // every activity-log entry of every repair order ever tied to them — stage moves, estimate
  // edits, submissions, closes/reopens. Newest first, so moving a stage on a linked RO shows
  // up here on the next refresh. Replaces the old one-entry static timeline.
  function customerTimeline(c) {
    if (!c) return [];
    const events = [];
    const ros = customerROs(c);
    const multi = ros.length > 1;
    ros.forEach(r => {
      (activity[r.ro] || []).forEach(a => {
        events.push({ ts: a.ts, label: a.label, flag: !!a.flag, ro: multi ? (r.roNum || r.veh) : null });
      });
    });
    const created = custCreatedAt(c);
    events.push({ ts: created || 0, label: 'Customer added', flag: false, ro: null });
    events.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    return events;
  }

  // ---- period reporting: REAL closed-RO records within a date range ----
  // Every closed repair order still available to the app — today's live closed list
  // plus every booked snapshot archived onto a customer — deduped by RO number. This
  // is the honest record set behind the Sales/GP reports' pay-type & composition
  // panels: each record carries its real carrier and (where captured) parsed lines,
  // so nothing has to be modeled from an assumed split.
  function allClosedRecords() {
    const out = [], seen = new Set();
    const push = (r) => { if (r && r.ro && !seen.has(r.ro)) { seen.add(r.ro); out.push(r); } };
    (closedToday || []).forEach(push);
    (closedStore || []).forEach(push);
    Object.keys(roArchive).forEach(cid => (roArchive[cid] || []).forEach(push));
    return out;
  }
  // closed records whose close date falls within [start, end] inclusive (by calendar day)
  function closedInRange(start, end) {
    const s0 = startOfDay(start).getTime();
    const e0 = startOfDay(end).getTime() + 86400000 - 1;
    return allClosedRecords().filter(r => r.closedAt != null && r.closedAt >= s0 && r.closedAt <= e0);
  }

  // backfill: persist today's closed ROs onto their owning customer's archive so the
  // record survives past today (closedToday is cleared daily). Runs while c.ro is still
  // linked (before the self-heal unlink below), so RO-link matching works; name is a
  // fallback for records whose link was already severed.
  (function backfillClosedArchive() {
    let any = false;
    const nm = (s) => (s || '').trim().toLowerCase();
    (closedToday || []).forEach(rec => {
      let owner = customerOfRo(rec.ro);
      if (!owner && rec.cust) owner = customers.find(c => nm(c.name) === nm(rec.cust));
      if (!owner) return;
      const list = roArchive[owner._id] = roArchive[owner._id] || [];
      if (!list.some(x => x.ro === rec.ro)) { list.unshift(rec); any = true; }
    });
    if (any) persistRoArchive();
  })();

  // ---- recompute records booked under the old margin model to the cost-based engine ----
  // Any closed record that still carries parsed line items is re-derived through the live
  // gpBreakdown so its sale, GP and GP% reconcile with the headline, KPI cards, the
  // Margin-by-job table and the "Where GP comes from" composition (all one model now).
  (function reconcileClosedGp() {
    const fix = (rec) => {
      if (!rec || !Array.isArray(rec.lines) || !rec.lines.length) return false;
      const b = gpBreakdown(rec.lines);
      const pct = b.revenue > 0 ? Math.round(b.gp / b.revenue * 100) : 0;
      if (b.gp === rec.gp && b.revenue === rec.amt && pct === rec.gpPct) return false;
      rec.amt = b.revenue; rec.gp = b.gp; rec.gpPct = pct;
      return true;
    };
    let ct = false;
    (closedToday || []).forEach(rec => { if (fix(rec)) ct = true; });
    if (ct) { persistClosedToday(); syncTodayHistory(); }
    let cs = false;
    (closedStore || []).forEach(rec => { if (fix(rec)) cs = true; });
    if (cs) persistClosedStore();
    let ar = false;
    Object.keys(roArchive).forEach(cid => (roArchive[cid] || []).forEach(rec => { if (fix(rec)) ar = true; }));
    if (ar) persistRoArchive();
  })();

  // ---- multi-vehicle model ----
  // Normalized vehicles array for a customer. Legacy records (single c.veh / c.vehicle)
  // are projected into a one-entry list so the rest of the app keeps working.
  function customerVehicles(c) {
    if (!c) return [];
    if (Array.isArray(c.vehicles) && c.vehicles.length) return c.vehicles;
    const v = c.vehicle || {};
    return [{
      id: 'v0', label: c.veh || '—',
      color: v.color || '—', vin: v.vin || '—', plate: v.plate || '—', mileage: v.mileage || '—',
      carrier: v.carrier || '—', claim: v.claim || '—', est: v.est || 0, ro: c.ro || '—',
    }];
  }
  function activeVehicleId(c) {
    const list = customerVehicles(c);
    return list.some(x => x.id === c.activeVehicleId) ? c.activeVehicleId : list[0].id;
  }
  // mirror the active vehicle onto legacy top-level fields so lists/estimates stay in sync
  function mirrorActive(list, activeId) {
    const a = list.find(x => x.id === activeId) || list[0];
    return {
      veh: a.label, ro: a.ro,
      vehicle: { color: a.color, vin: a.vin, plate: a.plate, mileage: a.mileage, carrier: a.carrier, claim: a.claim, est: a.est },
    };
  }
  function normVeh(v) {
    return {
      id: v.id || ('v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4)),
      label: (v.label || 'New vehicle').trim() || 'New vehicle',
      color: v.color || '—', vin: v.vin || '—', plate: v.plate || '—', mileage: v.mileage || '—',
      carrier: v.carrier || '—', claim: v.claim || '—', est: v.est || 0, ro: v.ro || '—',
    };
  }
  function addVehicle(id, veh) {
    const c = customers.find(x => x._id === id); if (!c) return null;
    const list = customerVehicles(c).slice();
    const nv = normVeh(veh);
    list.push(nv);
    updateCustomer(id, { vehicles: list });
    return nv;
  }
  function selectVehicle(id, vehId) {
    const c = customers.find(x => x._id === id); if (!c) return;
    const list = customerVehicles(c);
    if (!list.some(x => x.id === vehId)) return;
    updateCustomer(id, { vehicles: list, activeVehicleId: vehId, ...mirrorActive(list, vehId) });
  }
  function updateVehicle(id, vehId, patch) {
    const c = customers.find(x => x._id === id); if (!c) return;
    const list = customerVehicles(c).map(x => x.id === vehId ? normVeh({ ...x, ...patch, id: x.id }) : x);
    const activeId = activeVehicleId(c);
    const extra = activeId === vehId ? mirrorActive(list, activeId) : {};
    updateCustomer(id, { vehicles: list, ...extra });
  }
  function removeVehicle(id, vehId) {
    const c = customers.find(x => x._id === id); if (!c) return;
    const list = customerVehicles(c).filter(x => x.id !== vehId);
    if (!list.length) return; // never remove the last vehicle
    const wasActive = activeVehicleId(c) === vehId;
    const newActive = wasActive ? list[0].id : c.activeVehicleId;
    const extra = wasActive ? { activeVehicleId: newActive, ...mirrorActive(list, newActive) } : {};
    updateCustomer(id, { vehicles: list, ...extra });
  }
  // Link a repair order's vehicle onto its customer's profile. A vehicle is matched by
  // IDENTITY — VIN, then label, then a bare placeholder — never by RO, because an RO can
  // migrate off a legacy record and leave the label pointing at the wrong car (the exact
  // bug where an old vehicle's name showed for a newly-imported RO). Meaningful values
  // only overwrite placeholders ('—'), so re-linking can't wipe details already captured.
  // Since an RO belongs to exactly one vehicle, it's stripped off any other entry that
  // still claims it. `activate` sets it as the current vehicle and mirrors the legacy
  // fields; pass false to add without disturbing the active selection.
  function linkVehicleToCustomer(id, v, activate) {
    const c = customers.find(x => x._id === id); if (!c) return null;
    const ro = v.ro && v.ro !== '—' ? v.ro : '';
    const vin = v.vin && v.vin !== '—' ? String(v.vin).toUpperCase() : '';
    const lbl = (v.label || '').trim().toLowerCase();
    const isPlaceholder = (x) => (!x.label || x.label === '—') && (!x.vin || x.vin === '—');
    const list = customerVehicles(c).slice();
    let idx = -1;
    if (vin) idx = list.findIndex(x => x.vin && x.vin !== '—' && String(x.vin).toUpperCase() === vin);
    if (idx < 0 && lbl) idx = list.findIndex(x => (x.label || '').trim().toLowerCase() === lbl);
    if (idx < 0 && list.length === 1 && isPlaceholder(list[0])) idx = 0;
    let target;
    if (idx >= 0) {
      const merged = { ...list[idx] };
      Object.keys(v).forEach(k => { const val = v[k]; if (val != null && val !== '' && val !== '—') merged[k] = val; });
      merged.id = list[idx].id;
      target = normVeh(merged); list[idx] = target;
    } else { target = normVeh(v); list.push(target); }
    if (ro) list.forEach(x => { if (x.id !== target.id && x.ro === ro) x.ro = '—'; });
    const patch = { vehicles: list };
    if (activate) { patch.activeVehicleId = target.id; patch.status = 'Active job'; Object.assign(patch, mirrorActive(list, target.id)); }
    else if (target.id === activeVehicleId(c)) Object.assign(patch, mirrorActive(list, target.id));
    updateCustomer(id, patch);
    return target;
  }
  function archiveCustomer(id) {
    const c = customers.find(x => x._id === id); if (!c) return null;
    updateCustomer(id, { _archived: true, _archivedAt: Date.now() });
    if (c.ro && c.ro !== '—') logActivity(c.ro, { type: 'note', icon: 'archive', label: 'Customer archived' });
    return c;
  }
  function unarchiveCustomer(id) {
    const c = customers.find(x => x._id === id); if (!c) return null;
    updateCustomer(id, { _archived: false, _archivedAt: null });
    if (c.ro && c.ro !== '—') logActivity(c.ro, { type: 'note', icon: 'archive', label: 'Customer restored from archive' });
    return c;
  }
  function archivedCount() { return customers.filter(c => c._archived).length; }
  let resubmits = {};
  try { resubmits = JSON.parse(localStorage.getItem('recon-resubmit') || '{}'); } catch (e) {}
  function persistResubmits() { try { localStorage.setItem('recon-resubmit', JSON.stringify(resubmits)); } catch (e) {} }
  // Per-RO snapshot of the estimate total at the moment it was last SUBMITTED to the
  // insurer. A missing entry means the estimate has never been submitted — the flag it
  // carries is "submit this estimate", not "resubmit a supplement".
  let submitted = {};
  try { submitted = JSON.parse(localStorage.getItem('recon-submitted') || '{}'); } catch (e) {}
  function persistSubmitted() { try { localStorage.setItem('recon-submitted', JSON.stringify(submitted)); } catch (e) {} }
  function submittedTotal(ro) { return submitted[ro] != null ? submitted[ro].total : null; }
  function hasSubmitted(ro) { return submitted[ro] != null; }
  function submittedInfo(ro) { return submitted[ro] != null ? submitted[ro] : null; }
  function markResubmit(info) { resubmits[info.ro] = info; persistResubmits(); touchJob(info.ro); }
  function clearResubmit(ro) { if (resubmits[ro]) { delete resubmits[ro]; persistResubmits(); touchJob(ro); } }
  // Record that the current estimate was sent to the insurer: snapshot the submitted
  // total and clear any outstanding submit/resubmit flag.
  function markSubmitted(ro, total) {
    const j = jobs.find(x => x.ro === ro);
    const t = total != null ? total : (j ? j.amt : 0);
    submitted[ro] = { total: t, at: Date.now() };
    persistSubmitted();
    if (resubmits[ro]) { delete resubmits[ro]; persistResubmits(); }
    touchJob(ro);
    logActivity(ro, { type: 'insurance', icon: 'mail', label: 'Estimate submitted to ' + (j ? j.carrier : 'insurer') });
  }
  function needsResubmit(ro) { return !!resubmits[ro]; }
  // Annotate each outstanding flag with whether the estimate was ever submitted, so the
  // UI can distinguish a first submission from a genuine resubmission/supplement.
  function getResubmits() {
    return Object.values(resubmits)
      .filter(r => jobs.some(j => j.ro === r.ro))
      .map(r => ({ ...r, first: !hasSubmitted(r.ro) }));
  }

  // ---- mailbox connection (Gmail / IMAP) ----
  let mailConn = null;
  try { mailConn = JSON.parse(localStorage.getItem('recon-mail') || 'null'); } catch (e) {}
  function getMailConnection() { return mailConn; }
  function connectMail(info) {
    mailConn = { provider: info.provider || 'gmail', email: info.email, name: info.name || '', connectedAt: Date.now(), lastSync: Date.now(), scopes: info.scopes || ['read', 'send', 'labels'] };
    try { localStorage.setItem('recon-mail', JSON.stringify(mailConn)); } catch (e) {}
    return mailConn;
  }
  function disconnectMail() { mailConn = null; try { localStorage.removeItem('recon-mail'); } catch (e) {} }
  function syncMail() { if (mailConn) { mailConn.lastSync = Date.now(); try { localStorage.setItem('recon-mail', JSON.stringify(mailConn)); } catch (e) {} } return mailConn; }

  // self-heal: unlink any customer pointing at a repair order that no longer exists,
  // and purge activity logs for deleted ROs (handles records orphaned before delete-cleanup existed)
  try {
    const del = JSON.parse(localStorage.getItem('recon-deljobs') || '[]');
    customers.forEach(c => {
      if (c.ro && c.ro !== '—' && !jobs.some(j => j.ro === c.ro)) {
        updateCustomer(c._id, { ro: '—', status: c._new ? 'New' : 'Past customer', vehicle: { est: 0 } });
      }
    });
    let purged = false;
    del.forEach(ro => { if (activity[ro]) { delete activity[ro]; purged = true; } });
    if (purged) persistActivity();
    // one-time backfill: every open job carries a customer NAME, but imported jobs from
    // before auto-linking existed never created a customer record — so they never appear
    // in Customers. Create + link a record for any such job (dedup by name).
    jobs.forEach(j => {
      if (!j.cust || !String(j.cust).trim() || !j.ro || j.ro === '—') return;
      const nm = j.cust.trim().toLowerCase();
      let c = customers.find(x => (x.name || '').trim().toLowerCase() === nm);
      if (!c) c = addCustomer({ name: j.cust.trim(), veh: j.veh });
      // Heal any job whose ACTUAL vehicle isn't on the profile. The match requires both
      // the RO and the vehicle label — so a legacy record whose RO points at this job but
      // whose label is a stale/other vehicle counts as unlinked and gets corrected.
      const jlbl = (j.veh || '').trim().toLowerCase();
      const linked = customerVehicles(c).some(v => v.ro === j.ro && (v.label || '').trim().toLowerCase() === jlbl);
      if (!linked) {
        // activate when this IS the customer's current job (or they have none), so the
        // right vehicle is shown by default; otherwise add it as a secondary vehicle.
        const isCurrent = !c.ro || c.ro === '—' || c.ro === j.ro;
        linkVehicleToCustomer(c._id, { label: j.veh || c.veh, color: j.color, vin: j.vin, carrier: j.carrier, claim: j.claim, est: j.amt || 0, ro: j.ro }, isCurrent);
      }
    });
  } catch (e) {}

  // ---- one-time migration: index-keyed → rule-keyed dismissals & captures ----
  // Fix #1 changed a flag's identity from its array index to its stable rule name.
  // Anything the user had already dismissed or captured was stored under the OLD index
  // scheme, so without this it would be orphaned: dismissed flags would reappear as
  // "open" (inflating recoverable), and captured supplement lines ('S0','S1',…) would
  // stop registering as captured — clicking "Add" again would double-bill them.
  // Rewrite both in place, once, matching captures by line description (== flag name,
  // which is what capture wrote) so it survives even when indices shifted.
  try {
    if (!localStorage.getItem('recon-pf-key-migrate-v1')) {
      // 1) dismissals: 'RO-x|<index>' → 'RO-x|<rule>'
      let dChanged = false;
      Object.keys(pfDismissed).forEach(k => {
        const m = k.match(/^(.*)\|(\d+)$/);          // old keys end in a numeric index
        if (!m) return;                               // already rule-keyed → leave it
        const ro = m[1], idx = +m[2];
        const f = scanEstimate({ ro })[idx];          // same rule order the dismissal was made against
        if (f && f.rule) { const nk = ro + '|' + f.rule; if (!pfDismissed[nk]) pfDismissed[nk] = pfDismissed[k]; }
        delete pfDismissed[k];
        dChanged = true;
      });
      if (dChanged) persistDismissed();

      // 2) captures: supplement line ids 'S<index>' → 'S:<rule>' (matched by description)
      const estKeys = [];
      for (let i = 0; i < localStorage.length; i++) { const kk = localStorage.key(i); if (kk && kk.indexOf('recon-est-') === 0) estKeys.push(kk); }
      estKeys.forEach(key => {
        let lines; try { lines = JSON.parse(localStorage.getItem(key)); } catch (e) { return; }
        if (!Array.isArray(lines) || !lines.some(l => l && /^S\d+$/.test(String(l.id || '')))) return;
        const ro = key.slice('recon-est-'.length);
        const flags = scanEstimate({ ro });           // 'S…' lines are ignored by the scan, so captured flags still fire
        let changed = false;
        lines.forEach(l => {
          if (!l || !/^S\d+$/.test(String(l.id || ''))) return;
          const f = flags.find(x => x.name === l.desc);
          if (f && f.rule) { l.id = 'S:' + f.rule; changed = true; }
        });
        if (changed) { try { localStorage.setItem(key, JSON.stringify(lines)); } catch (e) {} }
      });

      localStorage.setItem('recon-pf-key-migrate-v1', '1');
    }
  } catch (e) {}

  try { setTimeout(maybeNotifyStale, 0); } catch (e) {}

  return { STAGES, jobs, closedToday, today, weekByDay, spark, emails, scanEstimate, liveFindings, getFindings, findingRecoverable, liveRecoverable, isScannableRo, isFlagCaptured, pfLineId, get profitFinder() { return getFindings().filter(e => e.recoverable > 0); }, isFlagDismissed, dismissFlag, restoreFlag, dismissedCount, isFindingRemoved, removeFinding, restoreFinding, clearRemovedFindings, getRemovedFindings, getIngests, getIngest, addIngest, updateIngest, removeIngest, queueIngest, validateIngest, ingestStatus, ingestParsedSubtotal, OP_OPTIONS, shopLaborRate, gpBreakdown, gpComposition, laborCostRate, logAgent, getAgentLog, customers, PF_CAT, carriers, COMM_META, advanceJob, closeRO, closePreview, reopenRO, setStage, addJob, setAmt, setRoNum, setEta, etaInfo, deleteJob, addCustomer, deleteCustomer, updateCustomer, addComm, CHAN_TYPE, customerVehicles, activeVehicleId, addVehicle, selectVehicle, updateVehicle, removeVehicle, customerROs, customerLifetime, customerVisits, customerTimeline, customerOfRo, archiveCustomer, unarchiveCustomer, archivedCount, getSettings, updateSettings, resetSettings, SETTINGS_DEFAULTS, get refinishRateMigrated() { return refinishRateMigrated; }, markResubmit, clearResubmit, needsResubmit, getResubmits, markSubmitted, submittedTotal, hasSubmitted, submittedInfo, logActivity, getActivity, touchJob, daysIdle, jobDays, jobCreatedAt, isStale, getStaleJobs, STALE_DAYS, staleThreshold, requestStaleNotify, notifyPermission, maybeNotifyStale, monthToDate, lastNMonths, lastNDays, prevDay, hasHistory, rangeTotals, allClosedRecords, closedInRange, getMailConnection, connectMail, disconnectMail, syncMail };
})();
