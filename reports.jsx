/* ============ RECON — Sales & Gross Profit reports (period-driven) ============ */

const PERIODS = [
  { id:'today', label:'Today' },
  { id:'week',  label:'Week' },
  { id:'month', label:'Month' },
  { id:'q',     label:'3 Mo' },
  { id:'half',  label:'6 Mo' },
  { id:'year',  label:'Year' },
];

const compact = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + Math.round(v / 1e3) + 'k';
  return '$' + Math.round(v);
};
const sum = (a) => a.reduce((x, y) => x + y, 0);
// honest averages divide the total by the number of periods that actually recorded
// activity (sales-days / sales-months), never by every elapsed day — a zero-sales day
// no longer drags a "per day" figure down toward a number no real day ever hit.
const avgPer = (total, series) => { const n = (series || []).filter(v => v > 0).length; return n > 0 ? Math.round(total / n) : 0; };

/* ---- date helpers ---- */
const _sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const _add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const _monday = (d) => _add(_sod(d), -((_sod(d).getDay() + 6) % 7));
const _monthStart = (d, back = 0) => new Date(d.getFullYear(), d.getMonth() - back, 1);
// inclusive [start, end] date range for a period id — used to pull the real closed
// repair-order records that back the pay-type & GP-composition panels
function periodRange(pid) {
  const now = new Date();
  if (pid === 'today') return [_sod(now), now];
  if (pid === 'week')  return [_monday(now), now];
  if (pid === 'month') return [_monthStart(now), now];
  const n = { q: 3, half: 6, year: 12 }[pid] || 1;
  return [_monthStart(now, n - 1), now];
}

/* ---- build everything a period needs for a given metric ---- */
function buildPeriod(pid) {
  const R = window.RECON, t = R.today;
  const now = new Date();

  if (pid === 'today') {
    const w = R.weekByDay, ti = w.todayIndex;
    const wkLabels = w.labels.map((d, i) => i === ti ? 'Today' : d);
    const dS = w.sales.map(v => v || 0), dG = w.gp.map(v => v || 0);
    const actS = dS.slice(0, ti + 1), actG = dG.slice(0, ti + 1);   // Mon–today
    const wtdS = sum(actS), wtdG = sum(actG);
    return {
      sales: { actual: t.sales, goal: t.salesGoal,
        chart: { data: dS, labels: wkLabels, currentIndex: ti, goal: t.salesGoal },
        kpis: [ ['Week to date', usd(wtdS)], ['Goal', usd(t.salesGoal)], ['Closed today', t.closed] ],
        compare: t.salesYday != null ? { label: 'vs yesterday', a: t.sales, b: t.salesYday } : null },
      gp: { actual: t.gp,
        chart: { data: dG, labels: wkLabels, currentIndex: ti, color: '#2E9468' },
        kpis: [ ['Week to date', usd(wtdG)], ['Margin · WTD', wtdS > 0 ? pct(wtdG / wtdS * 100) : '—'], ['Closed today', t.closed] ],
        compare: t.gpYday != null ? { label: 'vs yesterday', a: t.gp, b: t.gpYday } : null },
    };
  }

  if (pid === 'week') {
    const w = R.weekByDay, ti = w.todayIndex;
    const ds = w.sales.map(v => v || 0), dg = w.gp.map(v => v || 0);
    const wtdS = sum(ds), wtdG = sum(dg);
    const mon = _monday(now);
    const cur = R.rangeTotals(mon, _add(mon, 6));
    const prev = R.rangeTotals(_add(mon, -7), _add(mon, -1));   // prior Mon–Sun
    return {
      rowsLabel: 'This week · by day',
      rows: w.labels.map((d, i) => ({ label: d, sales: ds[i], gp: dg[i], current: i === ti })),
      sales: { actual: wtdS,
        chart: { data: ds, labels: w.labels, currentIndex: ti },
        kpis: [ ['Avg / sales day', usd(avgPer(wtdS, ds))], ['Last week', usd(prev.sales)], ['Closed', cur.closed] ],
        compare: prev.sales > 0 ? { label: 'vs last week', a: wtdS, b: prev.sales } : null },
      gp: { actual: wtdG,
        chart: { data: dg, labels: w.labels, currentIndex: ti, color: '#2E9468' },
        kpis: [ ['Margin', wtdS > 0 ? pct(wtdG / wtdS * 100) : '—'], ['Last week', usd(prev.gp)], ['Closed', cur.closed] ],
        compare: prev.gp > 0 ? { label: 'vs last week', a: wtdG, b: prev.gp } : null },
    };
  }

  if (pid === 'month') {
    const m = R.monthToDate();                 // business days to date
    const sAct = sum(m.sales), gAct = sum(m.gp);
    const firstThis = new Date(now.getFullYear(), now.getMonth(), 1);
    const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const samePrev = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
    const prev = R.rangeTotals(firstPrev, samePrev);
    const cur = R.rangeTotals(firstThis, now);
    return {
      rowsLabel: 'Month to date · by day',
      rows: m.labels.map((d, i) => ({ label: d, sales: m.sales[i], gp: m.gp[i], current: i === m.labels.length - 1 })),
      sales: { actual: sAct,
        chart: { data: m.sales, labels: m.labels, currentIndex: m.labels.length - 1 },
        kpis: [ ['Avg / sales day', usd(avgPer(sAct, m.sales))], ['Last month', usd(prev.sales)], ['Best day', usd(Math.max(0, ...m.sales))] ],
        compare: prev.sales > 0 ? { label: 'vs last month (to date)', a: sAct, b: prev.sales } : null },
      gp: { actual: gAct,
        chart: { data: m.gp, labels: m.labels, currentIndex: m.labels.length - 1, color: '#2E9468' },
        kpis: [ ['Margin', sAct > 0 ? pct(gAct / sAct * 100) : '—'], ['Last month', usd(prev.gp)], ['Closed', cur.closed] ],
        compare: prev.gp > 0 ? { label: 'vs last month (to date)', a: gAct, b: prev.gp } : null },
    };
  }

  // trailing-month periods (3 / 6 / 12)
  const cfg = { q: { n: 3 }, half: { n: 6 }, year: { n: 12 } }[pid];
  const mo = R.lastNMonths(cfg.n);
  const sAct = sum(mo.sales), gAct = sum(mo.gp);
  const curStart = new Date(now.getFullYear(), now.getMonth() - (cfg.n - 1), 1);
  const prevEnd = new Date(curStart.getFullYear(), curStart.getMonth(), 0);            // last day of prior month
  const prevStart = new Date(prevEnd.getFullYear(), prevEnd.getMonth() - (cfg.n - 1), 1);
  const prev = R.rangeTotals(prevStart, prevEnd);
  const lbl = 'vs prior ' + cfg.n + ' mo';
  return {
    rowsLabel: 'By month',
    rows: mo.labels.map((m, i) => ({ label: m, sales: mo.sales[i], gp: mo.gp[i], current: i === mo.labels.length - 1 })),
    sales: { actual: sAct,
      chart: { data: mo.sales, labels: mo.labels, currentIndex: mo.labels.length - 1 },
      kpis: [ ['Avg / sales mo', usd(avgPer(sAct, mo.sales))], ['Prior ' + cfg.n + ' mo', usd(prev.sales)], ['Best mo', usd(Math.max(0, ...mo.sales))] ],
      compare: prev.sales > 0 ? { label: lbl, a: sAct, b: prev.sales } : null },
    gp: { actual: gAct,
      chart: { data: mo.gp, labels: mo.labels, currentIndex: mo.labels.length - 1, color: '#2E9468' },
      kpis: [ ['Margin', sAct > 0 ? pct(gAct / sAct * 100) : '—'], ['Prior ' + cfg.n + ' mo', usd(prev.gp)], ['Avg / sales mo', usd(avgPer(gAct, mo.gp))] ],
      compare: prev.gp > 0 ? { label: lbl, a: gAct, b: prev.gp } : null },
  };
}

/* ---- shared bar chart ---- */
function BarChart({ data, labels, color = '#0E9C92', goal, currentIndex, projectedFrom, height = 150 }) {
  const ci = currentIndex == null ? data.length - 1 : currentIndex;
  const pf = projectedFrom == null ? data.length : projectedFrom;
  const max = Math.max(...data, goal || 0) * 1.14 || 1;
  const showVals = data.length <= 8;
  return (
    <div className="bars" style={{ height }}>
      {goal != null &&
        <div className="bars-goal" style={{ bottom: (goal / max * 100) + '%' }} />}
      {data.map((v, i) => {
        const proj = i >= pf;
        const isCur = i === ci && !proj;
        const future = i > ci;                 // upcoming day in a to-date week/month
        return (
          <div key={i} className="bar-col">
            <div className="bar-tip">{labels[i]} · <b>{future ? '—' : usd(v)}</b></div>
            {showVals && <div className="bar-val mono">{v ? compact(v) : ''}</div>}
            <div className="bar-track">
              {v > 0 && <div className={'bar-fill' + (proj ? ' proj' : '')} style={{ height: (v / max * 100) + '%', background: proj ? 'transparent' : (isCur ? color : color + '88'), borderColor: color }} />}
            </div>
            <div className={'bar-lbl' + (isCur ? ' cur' : '')}>{labels[i]}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ---- empty state shown when a period recorded nothing ---- */
function chartPeriodPhrase(pid) {
  return pid === 'today' || pid === 'week' ? 'this week'
    : pid === 'month' ? 'this month'
    : pid === 'q' ? 'in the last 3 months'
    : pid === 'half' ? 'in the last 6 months'
    : 'in the last 12 months';
}
function ChartEmpty({ metric, pid, height = 150 }) {
  return (
    <div className="chart-empty" style={{ height }}>
      <Icon name="invoice" size={22} />
      <div className="ce-t">No {metric === 'gp' ? 'gross profit' : 'sales'} recorded {chartPeriodPhrase(pid)}</div>
      <div className="ce-s">Bars appear here as repair orders close.</div>
    </div>
  );
}

function BreakdownBar({ rows }) {
  const total = rows.reduce((a, r) => a + r.v, 0) || 1;
  return (
    <div>
      <div className="bd-stack">
        {rows.map(r => <span key={r.label} style={{ width: (r.v / total * 100) + '%', background: r.color }} title={`${r.label}: ${usd(r.v)}`} />)}
      </div>
      <div className="bd-rows">
        {rows.map(r => (
          <div key={r.label} className="bd-row">
            <span className="bd-key"><i style={{ background: r.color }} />{r.label}</span>
            <span className="bd-pct mono">{Math.round(r.v / total * 100)}%</span>
            <span className="bd-amt mono">{usd(r.v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BreakdownEmpty({ title, note }) {
  return (
    <div className="bd-empty">
      <Icon name="invoice" size={20} />
      <div className="bd-empty-t">{title}</div>
      <div className="bd-empty-s">{note}</div>
    </div>
  );
}

function PeriodTabs({ value, onChange }) {
  return (
    <div className="per-tabs">
      {PERIODS.map(p => (
        <button key={p.id} className={'per-tab' + (value === p.id ? ' on' : '')} onClick={() => onChange(p.id)}>{p.label}</button>
      ))}
    </div>
  );
}

function KpiChip({ data }) {
  const [label, val, mode] = data;
  const up = typeof val === 'string' && val.startsWith('+');
  return (
    <div className={'rep-kpi' + (mode === true ? ' feature' : '')}>
      <div className={'rk-v mono' + (mode === 'pct' ? (up ? ' up' : ' down') : '')}>{val}</div>
      <div className="rk-l">{label}</div>
    </div>
  );
}

/* ---- the report view (metric = 'sales' | 'gp') ---- */
function ReportView({ metric }) {
  const R = window.RECON, t = R.today;
  const key = 'recon-' + metric + '-period';
  const [pid, setPid] = React.useState(() => localStorage.getItem(key) || 'today');
  const choose = (p) => { setPid(p); localStorage.setItem(key, p); };
  const P = buildPeriod(pid);
  const M = P[metric];
  const chartHasData = sum(M.chart.data) > 0;
  const periodLabel = PERIODS.find(p => p.id === pid).label;
  const _now = new Date();
  const eyebrow = pid === 'today' ? 'Today · ' + _now.toLocaleDateString('en-US',{weekday:'long', month:'long', day:'numeric'})
    : pid === 'week' ? 'This week · ' + _monday(_now).toLocaleDateString('en-US',{month:'short', day:'numeric'}) + ' → to date'
    : pid === 'month' ? _now.toLocaleDateString('en-US',{month:'long', year:'numeric'}) + ' · to date'
    : pid === 'q' ? 'Last 3 months · to date'
    : pid === 'half' ? 'Last 6 months · to date'
    : 'Last 12 months · to date';

  // Panel data — computed from the REAL closed repair orders in this period, never a
  // modeled ratio. Pay type splits sales by each record's stored carrier; GP
  // composition aggregates parsed line-item snapshots. Where the data isn't there
  // (no closed ROs, or none carry line detail), the panel says so instead of inventing.
  const [rangeStart, rangeEnd] = periodRange(pid);
  const periodRecs = R.closedInRange(rangeStart, rangeEnd);
  // pay type — insurance vs customer-pay, from each record's real carrier
  let insSales = 0, custSales = 0;
  periodRecs.forEach(r => {
    const isCust = String(r.carrier || '').trim().toLowerCase() === 'customer pay';
    if (isCust) custSales += (r.amt || 0); else insSales += (r.amt || 0);
  });
  const payRows = [
    { label:'Insurance', v: insSales, color:'#0E9C92' },
    { label:'Customer pay', v: custSales, color:'#B5832A' },
  ];
  const payHasData = (insSales + custSales) > 0;
  // GP composition — aggregated across records that carry parsed line items
  const comp = R.gpComposition(periodRecs);
  const compHasData = comp.total > 0;
  const recsWithLines = periodRecs.filter(r => Array.isArray(r.lines) && r.lines.length).length;
  const gpComp = [
    { label:'Labor', v: comp.labor, color:'#0E9C92' },
    { label:'Parts markup', v: comp.parts, color:'#5B8AA6' },
    { label:'Paint & materials', v: comp.materials, color:'#B5832A' },
    { label:'Sublet', v: comp.sublet, color:'#7A6FB0' },
  ];

  const cmp = M.compare;
  const cmpUp = cmp ? cmp.a >= cmp.b : true;

  return (
    <div className="page">
      <div className="rep-bar">
        <PeriodTabs value={pid} onChange={choose} />
      </div>

      <div className="rep-head">
        <div>
          <div className="eyebrow">{eyebrow}</div>
          <div className="rep-hero mono">{usd(M.actual)}</div>
          <div className="rep-sub">
            {cmp
              ? <React.Fragment><span className={'delta ' + (cmpUp ? 'up' : 'down')}>
                  <Icon name={cmpUp ? 'arrowUp' : 'arrowDn'} size={11} sw={2.4} />{usd(Math.abs(cmp.a - cmp.b))}
                </span><span>{cmp.label}</span></React.Fragment>
              : <span>no prior period to compare yet</span>}
            {metric === 'gp' && P.sales && P.sales.actual > 0 && <span>· {pct(M.actual / P.sales.actual * 100)} margin</span>}
            {pid === 'today' && metric === 'sales' && t.salesGoal > 0 && <span>· {Math.round(M.actual/t.salesGoal*100)}% of {usd(t.salesGoal)} goal</span>}
          </div>
        </div>
        <div className="rep-kpis">
          {M.kpis.map((k, i) => <KpiChip key={i} data={k} />)}
        </div>
      </div>

      <div className="grid-2b" style={{ marginTop: 20 }}>
        <div>
          <div className="sec-head">
            <h2>{metric === 'sales' ? 'Sales' : 'Gross profit'} · {periodLabel.toLowerCase() === 'today' ? 'this week' : periodLabel}</h2>
            <span className="hint">{chartHasData ? (pid === 'q' || pid === 'half' || pid === 'year' ? 'by month · hover for detail' : 'by day · hover for detail') : ''}</span>
          </div>
          <div className="card" style={{ padding: '20px 18px 12px' }}>
            {chartHasData ? <BarChart {...M.chart} /> : <ChartEmpty metric={metric} pid={pid} />}
          </div>
        </div>
        <div>
          <div className="sec-head">
            <h2>{metric === 'sales' ? 'Pay type' : 'Where GP comes from'}</h2>
            <span className="hint">{metric === 'gp'
              ? (compHasData ? recsWithLines + ' RO' + (recsWithLines === 1 ? '' : 's') + ' · from line items' : 'from closed line items')
              : (payHasData ? periodLabel + ' · by carrier' : periodLabel + ' composition')}</span>
          </div>
          <div className="card" style={{ padding: '16px 18px' }}>
            {metric === 'sales'
              ? (payHasData
                  ? <BreakdownBar rows={payRows} />
                  : <BreakdownEmpty title="No closed repair orders" note="The pay-type split appears once repair orders close in this period." />)
              : (compHasData
                  ? <BreakdownBar rows={gpComp} />
                  : <BreakdownEmpty title="Not enough line detail" note="This breakdown reads closed repair orders with parsed line items — none in this period carry line data yet." />)}
            {metric === 'sales' && t.recoverable > 0 &&
              <div className="gp-leak" onClick={() => reconGo('profit')}>
                <div className="atn-ic teal" style={{ width:30, height:30, flex:'0 0 30px' }}><Icon name="trend" size={15} /></div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:12.5, fontWeight:600 }}>+{usd(t.recoverable)} more profit available</div>
                  <div style={{ fontSize:11, color:'var(--ink-faint)' }}>across {R.profitFinder.length} open estimates · open Profit Finder</div>
                </div>
                <Icon name="chevR" size={15} style={{ color:'var(--ink-faint)' }} />
              </div>}
          </div>
        </div>
      </div>

      {/* table */}
      {pid === 'today' && metric === 'sales' && <ClosedTodayTable />}
      {pid === 'today' && metric === 'gp' && <MarginByJobTable />}
      {pid !== 'today' && <PeriodRowsTable label={P.rowsLabel} rows={P.rows} metric={metric} />}
    </div>
  );
}

function PeriodRowsTable({ label, rows, metric }) {
  const totS = sum(rows.map(r => r.sales)), totG = sum(rows.map(r => r.gp));
  return (
    <React.Fragment>
      <div className="sec-head" style={{ marginTop: 22 }}>
        <h2>{label}</h2><span className="hint">{rows.length} periods</span>
      </div>
      <div className="card tbl-scroll" style={{ overflow:'hidden' }}>
        <table className="tbl stack">
          <thead><tr><th>Period</th><th className="num">Sales</th><th className="num">Gross profit</th><th className="num">GP%</th><th></th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const m = r.sales ? r.gp / r.sales * 100 : 0;
              return (
                <tr key={i} style={r.current ? { background:'var(--teal-wash)' } : null}>
                  <td className="veh-cell" data-label="Period">{r.label}{r.current && <span className="row-tag">current</span>}{r.projected && <span className="row-tag proj">projected</span>}{r.closed && <span className="row-tag muted">closed</span>}</td>
                  <td className="num" data-label="Sales" style={metric==='sales'?{fontWeight:600}:null}>{r.sales ? usd(r.sales) : '—'}</td>
                  <td className="num" data-label="Gross profit" style={metric==='gp'?{fontWeight:600, color:'var(--good)'}:{color:'var(--good)'}}>{r.gp ? usd(r.gp) : '—'}</td>
                  <td className="num" data-label="GP%">{r.sales ? pct(m) : '—'}</td>
                  <td style={{ width:120 }}>{r.sales ? <div className="mbar"><span style={{ width: Math.min(100, m/45*100)+'%', background: m>=33?'var(--good)':m>=28?'var(--warn)':'var(--loss)' }} /></div> : null}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td className="tf-label" style={{textAlign:'left'}}>Total</td><td className="num tf-total mono">{usd(totS)}</td><td className="num tf-total mono" style={{color:'var(--good)'}}>{usd(totG)}</td><td className="num tf-total mono">{pct(totG/totS*100)}</td><td></td></tr>
          </tfoot>
        </table>
      </div>
    </React.Fragment>
  );
}

function ClosedTodayTable() {
  const R = window.RECON;
  const closedAmt = sum(R.closedToday.map(j => j.amt));
  return (
    <React.Fragment>
      <div className="sec-head" style={{ marginTop: 22 }}>
        <h2>Closed today</h2><span className="hint">{R.closedToday.length} repair orders · {usd(closedAmt)} booked</span>
      </div>
      <div className="card tbl-scroll" style={{ overflow:'hidden' }}>
        <table className="tbl stack">
          <thead><tr><th>RO</th><th>Vehicle</th><th>Customer</th><th>Pay type</th><th className="num">Sale</th><th className="num">Closed</th></tr></thead>
          <tbody>
            {R.closedToday.length === 0 && <tr><td colSpan={6} style={{ padding:'24px 16px', color:'var(--ink-faint)' }}>No repair orders closed yet today.</td></tr>}
            {R.closedToday.map(j => (
              <tr key={j.ro} className="row-click" onClick={() => openClosedRO(j)} title="View closed RO details">
                <td className="mono" data-label="RO" style={{ color:'var(--ink-faint)' }}>{j.roNum || 'No RO #'}</td>
                <td className="veh-cell" data-label="Vehicle">{j.veh}</td>
                <td data-label="Customer">{j.cust}</td>
                <td data-label="Pay type">{j.carrier === 'Customer Pay' ? <Pill kind="neutral">Customer Pay</Pill> : <Pill kind="teal">{j.carrier}</Pill>}</td>
                <td className="num" data-label="Sale" style={{ fontWeight:600 }}>{usd(j.amt)}</td>
                <td className="num" data-label="Closed" style={{ color:'var(--ink-faint)' }}>{j.time}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={4} className="tf-label">Total booked</td><td className="num tf-total mono">{usd(closedAmt)}</td><td></td></tr></tfoot>
        </table>
      </div>
    </React.Fragment>
  );
}

function MarginByJobTable() {
  const R = window.RECON;
  const jobs = [...R.closedToday].sort((a,b)=> (b.gp/b.amt) - (a.gp/a.amt));
  return (
    <React.Fragment>
      <div className="sec-head" style={{ marginTop: 22 }}>
        <h2>Margin by job · closed today</h2><span className="hint">ranked by GP%</span>
      </div>
      <div className="card tbl-scroll" style={{ overflow:'hidden' }}>
        <table className="tbl stack">
          <thead><tr><th>RO</th><th>Vehicle</th><th className="num">Sale</th><th className="num">Gross profit</th><th className="num">GP%</th><th>Margin</th></tr></thead>
          <tbody>
            {jobs.length === 0 && <tr><td colSpan={6} style={{ padding:'24px 16px', color:'var(--ink-faint)' }}>No repair orders closed yet today.</td></tr>}
            {jobs.map(j => {
              const m = j.gp/j.amt*100;
              return (
                <tr key={j.ro} className="row-click" onClick={() => openClosedRO(j)} title="View closed RO details">
                  <td className="mono" data-label="RO" style={{ color:'var(--ink-faint)' }}>{j.roNum || 'No RO #'}</td>
                  <td className="veh-cell" data-label="Vehicle">{j.veh}</td>
                  <td className="num" data-label="Sale">{usd(j.amt)}</td>
                  <td className="num" data-label="Gross profit" style={{ color:'var(--good)', fontWeight:600 }}>{usd(j.gp)}</td>
                  <td className="num" data-label="GP%">{pct(m)}</td>
                  <td data-label="Margin" style={{ width:140 }}><div className="mbar"><span style={{ width: Math.min(100, m/45*100)+'%', background: m>=33?'var(--good)':m>=28?'var(--warn)':'var(--loss)' }} /></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </React.Fragment>
  );
}

function SalesView() { return <ReportView metric="sales" />; }
function GrossProfitView() { return <ReportView metric="gp" />; }

window.SalesView = SalesView;
window.GrossProfitView = GrossProfitView;
