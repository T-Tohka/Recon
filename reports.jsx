/* ============ RECON — Sales & Gross Profit reports (period-driven) ============ */

const PERIODS = [
  { id:'today', label:'Today' },
  { id:'week',  label:'Week' },
  { id:'month', label:'Month' },
  { id:'q',     label:'3 Mo' },
  { id:'half',  label:'6 Mo' },
  { id:'year',  label:'Year' },
];

const MONTHS_LBL = ['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'];
// trailing 12 months ($), Jun = month-to-date
const MO_SALES = [512000,498000,545000,531000,487000,463000,502000,519000,558000,571000,549000,139000];
const MO_GP    = [169000,162000,181000,174000,158000,149000,164000,171000,187000,192000,181000,45000];

const compact = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + Math.round(v / 1e3) + 'k';
  return '$' + Math.round(v);
};
const sum = (a) => a.reduce((x, y) => x + y, 0);

/* ---- build everything a period needs for a given metric ---- */
function buildPeriod(pid) {
  const R = window.RECON, t = R.today;
  const last7Sales = R.spark.sales, last7Gp = R.spark.gp;
  const DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

  if (pid === 'today') {
    return {
      sales: { actual: t.sales, lastYear: t.salesYday, goal: t.salesGoal,
        chart: { data: last7Sales, labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Today'], goal: t.salesGoal },
        kpis: [ ['Last 7 days', usd(sum(last7Sales))], ['Daily avg', usd(Math.round(sum(last7Sales)/7))], ['Closed today', t.closed] ],
        compare: { label: 'vs yesterday', a: t.sales, b: t.salesYday } },
      gp: { actual: t.gp, lastYear: t.gpYday,
        chart: { data: last7Gp, labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Today'], color: '#2E9468' },
        kpis: [ ['This week', usd(sum(last7Gp))], ['Avg margin', pct(sum(last7Gp)/sum(last7Sales)*100)], ['Closed today', t.closed] ],
        compare: { label: 'vs yesterday', a: t.gp, b: t.gpYday } },
    };
  }

  if (pid === 'week') {
    const ds = [22930,23000,24500,22800,24000,13000,0];
    const dg = [7590,7600,8100,7500,7900,4300,0];
    const sPace = sum(ds), gPace = sum(dg);
    const sLY = 21200, gLY = 7050;   // last-year week-to-date (also a Monday)
    return {
      rowsLabel: 'This week · by day',
      rows: DOW.map((d,i)=>({ label: d, sales: ds[i], gp: dg[i], projected: i>=1 && i<6, closed: i===6 })),
      sales: { actual: 22930, lastYear: sLY, pace: sPace,
        chart: { data: ds, labels: DOW, projectedFrom: 1 },
        kpis: [ ['Projected (pace)', usd(sPace)], ['Last yr · WTD', usd(sLY)], ['YoY', deltaPct(22930, sLY), 'pct'] ],
        compare: { label: 'WTD vs last year', a: 22930, b: sLY } },
      gp: { actual: 7590, lastYear: gLY, pace: gPace,
        chart: { data: dg, labels: DOW, projectedFrom: 1, color:'#2E9468' },
        kpis: [ ['Projected (pace)', usd(gPace)], ['Last yr · WTD', usd(gLY)], ['YoY', deltaPct(7590, gLY), 'pct'] ],
        compare: { label: 'WTD vs last year', a: 7590, b: gLY } },
    };
  }

  if (pid === 'month') {
    const labels = ['6/1','6/2','6/3','6/4','6/5','6/8'];
    const ds = [23100,21400,24800,22300,24470,22930];
    const dg = [7600,6950,8150,7250,7460,7590];
    const sAct = sum(ds), gAct = sum(dg);
    const sPace = Math.round(sAct/6*26), gPace = Math.round(gAct/6*26);
    const sLY = 121300, gLY = 39900;
    return {
      rowsLabel: 'Month-to-date · by business day (day 6 of 26)',
      rows: labels.map((d,i)=>({ label: d, sales: ds[i], gp: dg[i], current: i===labels.length-1 })),
      sales: { actual: sAct, lastYear: sLY, pace: sPace,
        chart: { data: ds, labels },
        kpis: [ ['Projected (pace)', usd(sPace)], ['Last yr · MTD', usd(sLY)], ['YoY', deltaPct(sAct, sLY), 'pct'] ],
        compare: { label: 'MTD vs last year', a: sAct, b: sLY } },
      gp: { actual: gAct, lastYear: gLY, pace: gPace,
        chart: { data: dg, labels, color:'#2E9468' },
        kpis: [ ['Projected (pace)', usd(gPace)], ['Last yr · MTD', usd(gLY)], ['YoY', deltaPct(gAct, gLY), 'pct'] ],
        compare: { label: 'MTD vs last year', a: gAct, b: gLY } },
    };
  }

  // trailing-month periods
  const cfg = { q: { n: 3, sLY: 1180000, gLY: 392000 }, half: { n: 6, sLY: 2640000, gLY: 876000 }, year: { n: 12, sLY: 5420000, gLY: 1790000 } }[pid];
  const sliceS = MO_SALES.slice(12 - cfg.n), sliceG = MO_GP.slice(12 - cfg.n), labels = MONTHS_LBL.slice(12 - cfg.n);
  const sAct = sum(sliceS), gAct = sum(sliceG);
  return {
    rowsLabel: 'By month',
    rows: labels.map((m,i)=>({ label: m, sales: sliceS[i], gp: sliceG[i], current: i===labels.length-1 })),
    sales: { actual: sAct, lastYear: cfg.sLY,
      chart: { data: sliceS, labels, currentIndex: labels.length-1 },
      kpis: [ ['Last year', usd(cfg.sLY)], ['YoY', deltaPct(sAct, cfg.sLY), 'pct'], ['Monthly avg', usd(Math.round(sAct/cfg.n))] ],
      compare: { label: 'vs last year', a: sAct, b: cfg.sLY } },
    gp: { actual: gAct, lastYear: cfg.gLY,
      chart: { data: sliceG, labels, currentIndex: labels.length-1, color:'#2E9468' },
      kpis: [ ['Last year', usd(cfg.gLY)], ['YoY', deltaPct(gAct, cfg.gLY), 'pct'], ['Monthly avg', usd(Math.round(gAct/cfg.n))] ],
      compare: { label: 'vs last year', a: gAct, b: cfg.gLY } },
  };
}

function deltaPct(a, b) { return (a >= b ? '+' : '') + ((a - b) / b * 100).toFixed(1) + '%'; }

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
        return (
          <div key={i} className="bar-col">
            {showVals && <div className="bar-val mono">{v ? compact(v) : ''}</div>}
            <div className="bar-track">
              <div className={'bar-fill' + (proj ? ' proj' : '')} style={{ height: (v / max * 100) + '%', background: proj ? 'transparent' : (isCur ? color : color + '88'), borderColor: color }} />
            </div>
            <div className={'bar-lbl' + (isCur ? ' cur' : '')}>{labels[i]}</div>
          </div>
        );
      })}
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
  const periodLabel = PERIODS.find(p => p.id === pid).label;
  const eyebrow = pid === 'today' ? 'Today · ' + new Date(2026,5,8).toLocaleDateString('en-US',{weekday:'long', month:'long', day:'numeric'})
    : pid === 'week' ? 'This week · Mon Jun 8 → to date'
    : pid === 'month' ? 'Month to date · June 2026'
    : pid === 'q' ? 'Last 3 months · Apr–Jun 2026'
    : pid === 'half' ? 'Last 6 months · Jan–Jun 2026'
    : 'Trailing 12 months · Jul 2025 – Jun 2026';

  // breakdown scaled to period actual
  const insRatio = 0.78;
  const payRows = [
    { label:'Insurance', v: Math.round(M.actual * insRatio), color:'#0E9C92' },
    { label:'Customer pay', v: Math.round(M.actual * (1 - insRatio)), color:'#B5832A' },
  ];
  const gpComp = [
    { label:'Labor', v: Math.round(M.actual*0.46), color:'#0E9C92' },
    { label:'Parts markup', v: Math.round(M.actual*0.24), color:'#5B8AA6' },
    { label:'Paint & materials', v: Math.round(M.actual*0.20), color:'#B5832A' },
    { label:'Sublet', v: Math.round(M.actual*0.10), color:'#7A6FB0' },
  ];

  const cmpUp = M.compare.a >= M.compare.b;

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
            <span className={'delta ' + (cmpUp ? 'up' : 'down')}>
              <Icon name={cmpUp ? 'arrowUp' : 'arrowDn'} size={11} sw={2.4} />{usd(Math.abs(M.compare.a - M.compare.b))}
            </span>
            <span>{M.compare.label}</span>
            {metric === 'gp' && <span>· {pct(M.actual / (P.sales.actual) * 100)} margin</span>}
            {pid === 'today' && metric === 'sales' && <span>· {Math.round(M.actual/t.salesGoal*100)}% of {usd(t.salesGoal)} goal</span>}
          </div>
        </div>
        <div className="rep-kpis">
          {M.kpis.map((k, i) => <KpiChip key={i} data={k} />)}
        </div>
      </div>

      <div className="grid-2b" style={{ marginTop: 20 }}>
        <div>
          <div className="sec-head">
            <h2>{metric === 'sales' ? 'Sales' : 'Gross profit'} · {periodLabel.toLowerCase() === 'today' ? 'last 7 days' : periodLabel}</h2>
            <span className="hint">{M.chart.projectedFrom != null ? 'solid = actual · outline = projected' : pid === 'q' || pid === 'half' || pid === 'year' ? 'by month' : 'by day'}</span>
          </div>
          <div className="card" style={{ padding: '20px 18px 12px' }}>
            <BarChart {...M.chart} />
          </div>
        </div>
        <div>
          <div className="sec-head">
            <h2>{metric === 'sales' ? 'Pay type' : 'Where GP comes from'}</h2>
            <span className="hint">{periodLabel} composition</span>
          </div>
          <div className="card" style={{ padding: '16px 18px' }}>
            <BreakdownBar rows={metric === 'sales' ? payRows : gpComp} />
            {metric === 'sales' &&
              <div className="gp-leak" onClick={() => { localStorage.setItem('recon-view','profit'); location.reload(); }}>
                <div className="atn-ic teal" style={{ width:30, height:30, flex:'0 0 30px' }}><Icon name="trend" size={15} /></div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:12.5, fontWeight:600 }}>+{usd(t.recoverable)} more profit available</div>
                  <div style={{ fontSize:11, color:'var(--ink-faint)' }}>across 4 open estimates · open Profit Finder</div>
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
      <div className="card" style={{ overflow:'hidden' }}>
        <table className="tbl">
          <thead><tr><th>Period</th><th className="num">Sales</th><th className="num">Gross profit</th><th className="num">GP%</th><th></th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const m = r.sales ? r.gp / r.sales * 100 : 0;
              return (
                <tr key={i} style={r.current ? { background:'var(--teal-wash)' } : null}>
                  <td className="veh-cell">{r.label}{r.current && <span className="row-tag">current</span>}{r.projected && <span className="row-tag proj">projected</span>}{r.closed && <span className="row-tag muted">closed</span>}</td>
                  <td className="num" style={metric==='sales'?{fontWeight:600}:null}>{r.sales ? usd(r.sales) : '—'}</td>
                  <td className="num" style={metric==='gp'?{fontWeight:600, color:'var(--good)'}:{color:'var(--good)'}}>{r.gp ? usd(r.gp) : '—'}</td>
                  <td className="num">{r.sales ? pct(m) : '—'}</td>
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
      <div className="card" style={{ overflow:'hidden' }}>
        <table className="tbl">
          <thead><tr><th>RO</th><th>Vehicle</th><th>Customer</th><th>Pay type</th><th className="num">Sale</th><th className="num">Closed</th></tr></thead>
          <tbody>
            {R.closedToday.map(j => (
              <tr key={j.ro}>
                <td className="mono" style={{ color:'var(--ink-faint)' }}>{j.ro}</td>
                <td className="veh-cell">{j.veh}</td>
                <td>{j.cust}</td>
                <td>{j.carrier === 'Customer Pay' ? <Pill kind="neutral">Customer Pay</Pill> : <Pill kind="teal">{j.carrier}</Pill>}</td>
                <td className="num" style={{ fontWeight:600 }}>{usd(j.amt)}</td>
                <td className="num" style={{ color:'var(--ink-faint)' }}>{j.time}</td>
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
      <div className="card" style={{ overflow:'hidden' }}>
        <table className="tbl">
          <thead><tr><th>RO</th><th>Vehicle</th><th className="num">Sale</th><th className="num">Gross profit</th><th className="num">GP%</th><th>Margin</th></tr></thead>
          <tbody>
            {jobs.map(j => {
              const m = j.gp/j.amt*100;
              return (
                <tr key={j.ro}>
                  <td className="mono" style={{ color:'var(--ink-faint)' }}>{j.ro}</td>
                  <td className="veh-cell">{j.veh}</td>
                  <td className="num">{usd(j.amt)}</td>
                  <td className="num" style={{ color:'var(--good)', fontWeight:600 }}>{usd(j.gp)}</td>
                  <td className="num">{pct(m)}</td>
                  <td style={{ width:140 }}><div className="mbar"><span style={{ width: Math.min(100, m/45*100)+'%', background: m>=33?'var(--good)':m>=28?'var(--warn)':'var(--loss)' }} /></div></td>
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
