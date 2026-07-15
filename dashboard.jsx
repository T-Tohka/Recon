/* ============ RECON — Dashboard view ============ */

function KPI({ label, value, children, feature, spark, sparkColor, axis, chart }) {
  const color = sparkColor || (feature ? '#23D3C2' : '#0E9C92');
  return (
    <div className={'kpi' + (feature ? ' feature' : '')}>
      <div className="k-label"><span className="eyebrow">{label}</span></div>
      <div className="k-val tnum">{value}</div>
      {children}
      {(spark || chart) && (
        <div className="k-chart">
          {chart ? chart : <Spark data={spark} color={color} fill />}
          {axis && <div className="k-axis"><span>{axis[0]}</span><span>{axis[1]}</span></div>}
        </div>
      )}
    </div>
  );
}

function MiniStack({ groups }) {
  const total = groups.reduce((a, g) => a + g.n, 0) || 1;
  return (
    <div>
      <div className="mini-stack">
        {groups.filter(g => g.n > 0).map(g => (
          <span key={g.name} style={{ width: (g.n / total * 100) + '%', background: g.color }} title={`${g.name}: ${g.n}`} />
        ))}
      </div>
      <div className="mini-legend">
        {groups.map(g => <span key={g.name}><i style={{ background: g.color }} />{g.name} {g.n}</span>)}
      </div>
    </div>
  );
}

function Dashboard({ go }) {
  const R = window.RECON;
  const t = R.today;

  // pipeline counts
  const counts = R.STAGES.map(s => {
    const js = R.jobs.filter(j => j.stage === s.id);
    return { ...s, n: js.length, amt: js.reduce((a, j) => a + j.amt, 0), flag: js.some(j => j.priority || (R.isStale && R.isStale(j.ro))) };
  });

  // needs attention — resubmit prompts (dynamic) first, then standing nudges
  const resubmits = (R.getResubmits ? R.getResubmits() : []).map(r => r.first ? ({
    ic: 'warn', icon: 'invoice',
    title: `Submit estimate to ${r.carrier} — ${r.veh}`,
    meta: `Estimate ready · ${usd(r.total)} · not yet sent to ${r.carrier}`,
    amt: usd(r.total), amtCls: '', age: 'now',
    onClick: () => window.openEstimate({ ro: r.ro, veh: r.veh, cust: r.cust, carrier: r.carrier, amt: r.total }),
  }) : ({
    ic: 'loss', icon: 'invoice',
    title: `Resubmit to ${r.carrier} — ${r.veh}`,
    meta: `Estimate changed by ${r.delta >= 0 ? '+' : ''}${usd(r.delta)} · submit ${r.delta >= 0 ? 'supplement' : 'revision'} to insurer`,
    amt: (r.delta >= 0 ? '+' : '') + usd(r.delta), amtCls: 'teal', age: 'now',
    onClick: () => window.openEstimate({ ro: r.ro, veh: r.veh, cust: r.cust, carrier: r.carrier, amt: r.total }),
  }));
  // no-activity-in-N-days nudges (auto-generated from each job's last touch)
  const staleNudges = (R.getStaleJobs ? R.getStaleJobs() : []).map(j => {
    const stage = R.STAGES.find(s => s.id === j.stage);
    const last = String(j.cust).split(' ').slice(-1)[0];
    const veh = String(j.veh).replace(/^\d{4}\s/, '');
    return {
      ic: 'warn', icon: 'clock',
      title: `No updates in ${j.idle} days — ${veh} (${last})`,
      meta: `${stage ? stage.name : j.stage} · idle ${j.idle} days · follow up to keep it moving`,
      amt: usd(j.amt), amtCls: '', age: `${j.idle}d`, go: 'pipeline',
    };
  });
  // past-due promised delivery dates (estimator-set ETAs)
  const etaNudges = R.jobs.filter(j => j.eta && R.etaInfo(j.eta) && R.etaInfo(j.eta).overdue).map(j => {
    const ei = R.etaInfo(j.eta);
    const late = -ei.days;
    const stage = R.STAGES.find(s => s.id === j.stage);
    return {
      ic: 'loss', icon: 'clock',
      title: `ETA passed — ${j.veh}`,
      meta: `Promised ${ei.label.toLowerCase() === 'yesterday' ? 'yesterday' : ei.label} · ${late}d overdue · ${stage ? stage.name : j.stage} · update the customer`,
      amt: usd(j.amt), amtCls: '', age: `${late}d`,
      onClick: () => openJob(j),
    };
  });
  const attention = [
    ...etaNudges,
    ...resubmits,
    ...staleNudges,
    ...((() => {
      const flagged = R.getFindings().filter(e => e.recoverable > 0);
      const rec = flagged.reduce((a, e) => a + e.recoverable, 0);
      return rec > 0 ? [{ ic:'loss', icon:'trend', title: flagged.length + (flagged.length === 1 ? ' estimate has' : ' estimates have') + ' recoverable profit', meta:'Open Profit Finder to review flagged opportunities', amt:'+'+usd(rec), amtCls:'teal', age:'now', go:'profit' }] : [];
    })()),
  ];

  const inbox = R.emails.slice(0, 5);

  // daily margin series (gp / sales) — real; 0 on days with no sales
  const hasHist = R.spark.hasData;
  const gpTarget = R.getSettings().gpTarget;
  const marginSeries = R.spark.gp.map((g, i) => { const s = R.spark.sales[i]; return s > 0 ? +(g / s * 100).toFixed(1) : 0; });
  const marginAvg = marginSeries.reduce((a, b) => a + b, 0) / (marginSeries.length || 1);

  // WIP distribution by phase
  const wipGroups = [
    { name: 'Intake',     color: '#5B8AA6', ids: ['estimate','insurance'] },
    { name: 'Production', color: '#0E9C92', ids: ['parts','teardown','repair'] },
    { name: 'Ready',      color: '#2E9468', ids: ['ready'] },
  ].map(p => ({ name: p.name, color: p.color, n: counts.filter(c => p.ids.includes(c.id)).reduce((a, c) => a + c.n, 0) }));

  const firstRun = R.jobs.length === 0 && R.closedToday.length === 0 && !R.hasHistory() && R.customers.length === 0;

  return (
    <div className="page">

      {firstRun &&
        <div className="card first-run">
          <div className="fr-ic"><Icon name="estimate" size={22} sw={1.6} /></div>
          <div className="fr-body">
            <div className="fr-t">Get your first job in</div>
            <div className="fr-s">Start a damage estimate or import one from a PDF — the dashboard fills in as work moves through the shop.</div>
          </div>
          <div className="fr-actions">
            <button className="btn-primary" onClick={() => openAction({ kind: 'new-estimate' })}><Icon name="plus" size={14} />New estimate</button>
            <button className="btn-flat" onClick={() => openAction({ kind: 'upload-estimate' })}><Icon name="invoice" size={14} />Upload estimate</button>
          </div>
        </div>}

      {/* KPI ROW */}
      <div className="kpi-row">
        <KPI feature label="Sales · Today" value={usd(t.sales)} spark={hasHist ? R.spark.sales : null} axis={['7-day','today']}>
          <div className="k-sub">
            {t.salesYday != null && <Delta now={t.sales} was={t.salesYday} money />}
            <span>{t.salesYday != null ? 'vs yesterday · ' : ''}{t.salesGoal ? Math.round(t.sales / t.salesGoal * 100) : 0}% of {usd(t.salesGoal)} goal</span>
          </div>
          <div className="goal-bar"><span style={{ width: Math.min(100, t.salesGoal ? t.sales / t.salesGoal * 100 : 0) + '%' }} /></div>
        </KPI>

        <KPI label="Gross Profit · Today" value={usd(t.gp)} spark={hasHist ? R.spark.gp : null} axis={['7-day','today']}>
          <div className="k-sub">{t.gpYday != null
            ? <React.Fragment><Delta now={t.gp} was={t.gpYday} money /><span>vs yesterday</span></React.Fragment>
            : <span>{t.gpGoal ? Math.round(t.gp / t.gpGoal * 100) + '% of ' + usd(t.gpGoal) + ' goal' : 'booked today'}</span>}</div>
        </KPI>

        <KPI label="GP Margin" value={t.gpPct != null ? pct(t.gpPct) : '—'} spark={hasHist ? marginSeries : null} axis={['7-day avg ' + pct(marginAvg), 'target ' + gpTarget + '%']}>
          <div className="k-sub">{(t.gpPct != null && t.gpPctYday != null)
            ? <React.Fragment><Delta now={t.gpPct} was={t.gpPctYday} suffix="%" /><span>vs yesterday</span></React.Fragment>
            : <span>{t.gpPct != null ? 'target ' + gpTarget + '%' : 'no sales recorded yet'}</span>}</div>
        </KPI>

        <KPI label="Closed · Today" value={t.closed} spark={hasHist ? R.spark.closed : null} axis={['7-day','today']}>
          <div className="k-sub"><span className="mono">{usd(t.closedAmt)}</span><span>booked</span></div>
        </KPI>

        <KPI label="Active Work · WIP" value={t.wip} chart={t.wip > 0 ? <MiniStack groups={wipGroups} /> : null}>
          <div className="k-sub"><span className="mono">{usd(t.wipAmt)}</span><span>in process{t.wip > 0 ? ' · ' + R.jobs.filter(j=>j.priority || (R.isStale && R.isStale(j.ro))).length + ' need action' : ''}</span></div>
        </KPI>
      </div>

      {/* PIPELINE STRIP */}
      <div className="sec-head">
        <h2>Pipeline</h2>
        <span className="hint">{R.jobs.length} repair orders across {R.STAGES.length} stages</span>
        <span className="more" onClick={() => go('pipeline')}>Open board →</span>
      </div>
      <div className="card mb18" style={{ overflow: 'hidden' }}>
        <div className="pipe-strip">
          {counts.map(c => (
            <div key={c.id} className={'pipe-cell' + (c.flag ? ' flag' : '')} onClick={() => go('pipeline')}>
              <div className="pc-stage"><span className="pc-dot" style={{ background: c.color }} />{c.name}</div>
              <div className="pc-count tnum">{c.n}</div>
              <div className="pc-amt">{c.amt ? usd(c.amt) : '—'}</div>
            </div>
          ))}
        </div>
      </div>

      {window.CPTrackerCard && <CPTrackerCard go={go} />}

      {/* TWO COLUMN */}
      <div className="grid-2">
        {/* needs attention */}
        <div>
          <div className="sec-head">
            <h2>Needs you now</h2>
            <span className="hint">smart follow-ups, ranked</span>
          </div>
          <div className="card atn">
            {attention.length === 0 && <div style={{ padding:'26px 18px', color:'var(--ink-faint)', fontSize:13 }}>Nothing needs attention right now.</div>}
            {attention.map((a, i) => (
              <div key={i} className="atn-item" onClick={() => a.onClick ? a.onClick() : go(a.go)}>
                <div className={'atn-ic ' + a.ic}><Icon name={a.icon} size={17} /></div>
                <div className="atn-body">
                  <div className="atn-title">{a.title}</div>
                  <div className="atn-meta">{a.meta}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className={'atn-amt ' + a.amtCls}>{a.amt}</div>
                  <div className="atn-age">{a.age}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* inbox preview */}
        <div>
          <div className="sec-head">
            <h2>Inbox</h2>
            <span className="hint">{R.emails.filter(e => e.unread).length} unread</span>
            <span className="more" onClick={() => go('inbox')}>Open inbox →</span>
          </div>
          <div className="card mail">
            {inbox.map(e => (
              <div key={e.id} className={'mail-item ' + (e.unread ? 'unread' : 'read')} onClick={() => go('inbox')}>
                <div className="mail-body">
                  <div className="mail-top">
                    <span className="mail-from">{e.from}</span>
                    <span className="mail-time">{e.time}</span>
                  </div>
                  <div className="mail-subj">{e.subj}</div>
                  {e.nudge
                    ? <div className="nudge"><Icon name="trend" size={12} />{e.nudge}</div>
                    : <div className="mail-snip">{e.snip}</div>}
                </div>
              </div>
            ))}
            {!inbox.length && <div className="empty">{R.getMailConnection && R.getMailConnection() ? 'Inbox zero — connected mailbox is all caught up.' : 'No mailbox connected. Open the inbox to link Gmail or Outlook.'}</div>}
          </div>
        </div>
      </div>

      {/* CLOSED TODAY */}
      <div className="sec-head" style={{ marginTop: 22 }}>
        <h2>Closed today</h2>
        <span className="hint">{R.closedToday.length} jobs · {usd(t.gp)} gross profit booked</span>
      </div>
      <div className="card tbl-scroll" style={{ overflow: 'hidden' }}>
        <table className="tbl stack">
          <thead>
            <tr>
              <th>RO</th><th>Vehicle</th><th>Customer</th><th>Pay type</th>
              <th className="num">Sale</th><th className="num">Gross profit</th><th className="num">GP%</th><th className="num">Closed</th>
            </tr>
          </thead>
          <tbody>
            {R.closedToday.length === 0 && <tr><td colSpan={8} style={{ padding:'24px 16px', color:'var(--ink-faint)' }}>No repair orders closed yet today — close one from the pipeline to book it here.</td></tr>}
            {R.closedToday.map(j => (
              <tr key={j.ro} className="row-click" onClick={() => openClosedRO(j)} title="View closed RO details">
                <td className="mono" data-label="RO" style={{ color: 'var(--ink-faint)' }}>{j.roNum || 'No RO #'}</td>
                <td className="veh-cell" data-label="Vehicle">{j.veh}</td>
                <td data-label="Customer">{j.cust}</td>
                <td data-label="Pay type">{j.carrier === 'Customer Pay' ? <Pill kind="neutral">Customer Pay</Pill> : <Pill kind="teal">{j.carrier}</Pill>}</td>
                <td className="num" data-label="Sale">{usd(j.amt)}</td>
                <td className="num" data-label="Gross profit" style={{ color: 'var(--good)', fontWeight: 600 }}>{usd(j.gp)}</td>
                <td className="num" data-label="GP%">{pct(j.gp / j.amt * 100)}</td>
                <td className="num cd-closed-cell" data-label="Closed" style={{ color: 'var(--ink-faint)' }}><span>{j.time}</span><Icon name="chevR" size={14} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}

window.Dashboard = Dashboard;
