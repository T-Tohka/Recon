/* ============ RECON — App shell ============ */

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "boardLayout": "grid",
  "boardColumns": 4,
  "compactCards": false,
  "cpPlacement": "both"
}/*EDITMODE-END*/;

function App() {
  const R = window.RECON;
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  React.useEffect(() => {
    if (R.refinishRateMigrated) {
      const rate = R.getSettings().rateRefinish;
      setTimeout(() => reconToast('Refinish labor now bills at $' + rate + '/hr — review it in Settings'), 400);
    }
  }, []);
  React.useEffect(() => {
    const el = document.documentElement;
    el.setAttribute('data-board', t.boardLayout);
    el.setAttribute('data-cards', t.compactCards ? 'compact' : 'regular');
    el.style.setProperty('--board-cols', t.boardColumns);
    el.setAttribute('data-cp', t.cpPlacement);
  }, [t.boardLayout, t.boardColumns, t.compactCards, t.cpPlacement]);
  const [view, setView] = React.useState(() => localStorage.getItem('recon-view') || 'dashboard');
  const go = (v) => {setView(v);localStorage.setItem('recon-view', v);const sc = document.querySelector('.scroll');if (sc) sc.scrollTop = 0;};
  const [navOpen, setNavOpen] = React.useState(false);
  const goNav = (v) => { go(v); setNavOpen(false); };

  const unread = R.emails.filter((e) => e.unread).length;

  const [menu, setMenu] = React.useState(null); // 'add' | 'bell' | null
  const [toast, setToast] = React.useState(null);
  const [action, setAction] = React.useState(null);
  const [job, setJob] = React.useState(null);
  const [estimate, setEstimate] = React.useState(null);
  const [importId, setImportId] = React.useState(null);
  const [closedRO, setClosedRO] = React.useState(null);
  const [, setVersion] = React.useState(0);
  React.useEffect(() => {
    const onAction = (e) => { setMenu(null); setAction(e.detail); };
    const onJob = (e) => { setMenu(null); setJob(e.detail); };
    const onEst = (e) => { setMenu(null); setEstimate(e.detail); };
    const onImport = (e) => { setMenu(null); setImportId(e.detail); };
    const onClosed = (e) => { setMenu(null); setClosedRO(e.detail); };
    const onToast = (e) => { const d = e.detail; setToast(d); clearTimeout(window.__rt); window.__rt = setTimeout(() => setToast(null), (d && d.action) ? 6000 : 2600); };
    const onNav = (e) => { go(e.detail); };
    const onData = () => setVersion(v => v + 1);
    window.addEventListener('recon:action', onAction);
    window.addEventListener('recon:job', onJob);
    window.addEventListener('recon:estimate', onEst);
    window.addEventListener('recon:import', onImport);
    window.addEventListener('recon:closed-ro', onClosed);
    window.addEventListener('recon:toast', onToast);
    window.addEventListener('recon:nav', onNav);
    window.addEventListener('recon:data', onData);
    return () => {
      window.removeEventListener('recon:action', onAction);
      window.removeEventListener('recon:job', onJob);
      window.removeEventListener('recon:estimate', onEst);
      window.removeEventListener('recon:import', onImport);
      window.removeEventListener('recon:closed-ro', onClosed);
      window.removeEventListener('recon:toast', onToast);
      window.removeEventListener('recon:nav', onNav);
      window.removeEventListener('recon:data', onData);
    };
  }, []);
  const flash = (msg) => {setToast(msg);setMenu(null);clearTimeout(window.__rt);window.__rt = setTimeout(() => setToast(null), 2600);};
  const signOut = async () => {
    try { await window.reconAuth.signOut(); } catch (e) { console.error('[auth] signOut failed', e); }
    location.reload();
  };

  // ---- global search ----
  const [query, setQuery] = React.useState('');
  const q = query.trim().toLowerCase();
  const [sel, setSel] = React.useState(0);
  React.useEffect(() => { setSel(0); }, [q]);
  const results = [];
  if (q) {
    R.jobs.forEach(j => {
      if ([j.ro, j.roNum, j.veh, j.cust, j.carrier, j.color, j.vin, j.claim].join(' ').toLowerCase().includes(q))
        results.push({ type: 'Repair order', icon: 'pipeline', primary: j.veh, secondary: `${j.roNum || 'No RO #'} · ${j.cust} · ${stageById(j.stage).name}`, amt: usd(j.amt), open: () => openJob(j) });
    });
    R.customers.forEach(c => {
      const vehs = (Array.isArray(c.vehicles) && c.vehicles.length) ? c.vehicles : [c.vehicle || {}];
      const hay = [c.name, c.veh, c.ro, c.phone, c.email].concat(vehs.flatMap(v => [v.vin, v.plate, v.label]));
      if (hay.join(' ').toLowerCase().includes(q))
        results.push({ type: 'Customer', icon: 'users', primary: c.name, secondary: `${c.veh} · ${c.status}`, open: () => openCustomer(c) });
    });
    R.getFindings().forEach(e => {
      if (e.recoverable > 0 && [e.ro, e.veh, e.cust].join(' ').toLowerCase().includes(q)) {
        const pj = R.jobs.find(x => x.ro === e.ro);
        const rs = pj ? (pj.roNum || 'No RO #') : (e.roShow || 'No RO #');
        results.push({ type: 'Estimate', icon: 'target', primary: e.veh, secondary: `${rs} · ${e.openCount} profit flag${e.openCount > 1 ? 's' : ''}`, amt: '+' + usd(e.recoverable), open: () => { if (pj && window.openEstimate) window.openEstimate(pj); else go('profit'); } });
      }
    });
    R.emails.forEach(e => {
      if ([e.from, e.subj, e.ro || ''].join(' ').toLowerCase().includes(q))
        results.push({ type: 'Email', icon: 'mail', primary: e.subj, secondary: e.from, go: 'inbox' });
    });
  }
  const shown = results.slice(0, 8);
  const selIdx = Math.min(sel, Math.max(0, shown.length - 1));
  const pickResult = (r) => { if (!r) return; setQuery(''); setSel(0); if (r.open) r.open(); else if (r.go) go(r.go); };

  const addItems = [
  { icon: 'estimate', label: 'New estimate', sub: 'Start a damage estimate', kind: 'new-estimate' },
  { icon: 'invoice', label: 'Upload estimate', sub: 'Import EMS / PDF / CSV & validate', kind: 'upload-estimate' },
  { icon: 'pipeline', label: 'New repair order', sub: 'Open an RO from an existing estimate', kind: 'new-ro' },
  { icon: 'users', label: 'Add customer', sub: 'Create a customer record', kind: 'add-customer' },
  { icon: 'message', label: 'Log call / message', sub: 'Record customer contact', kind: 'log' }];


  // Notifications — derived entirely from live shop signals (no demo data).
  // Resubmit queue, stale jobs, Ready-for-pickup jobs, and live Profit Finder recoverable.
  const shortVeh = (v) => String(v || '').replace(/^\d{4}\s/, '');
  const lastName = (n) => String(n || '').split(' ').slice(-1)[0];
  const notes = [
    ...(R.getResubmits ? R.getResubmits() : []).map((r) => (r.first ? {
      icon: 'invoice', cls: 'warn',
      title: `Submit estimate to ${r.carrier} — ${shortVeh(r.veh)}`,
      meta: `Estimate ready · ${usd(r.total)} · not yet sent`,
      go: 'pipeline',
    } : {
      icon: 'invoice', cls: 'loss',
      title: `Resubmit to ${r.carrier} — ${shortVeh(r.veh)}`,
      meta: `Estimate changed ${r.delta >= 0 ? '+' : ''}${usd(r.delta)} · submit ${r.delta >= 0 ? 'supplement' : 'revision'}`,
      go: 'pipeline',
    })),
    ...(R.getStaleJobs ? R.getStaleJobs() : []).map((j) => {
      const st = R.STAGES.find((s) => s.id === j.stage);
      return {
        icon: 'clock', cls: 'warn',
        title: `No updates in ${j.idle} days — ${shortVeh(j.veh)} (${lastName(j.cust)})`,
        meta: `${st ? st.name : j.stage} · idle ${j.idle} days`,
        go: 'pipeline',
      };
    }),
    ...R.jobs.filter((j) => j.stage === 'ready').map((j) => ({
      icon: 'phone', cls: 'teal',
      title: `Ready for pickup — ${shortVeh(j.veh)} (${lastName(j.cust)})`,
      meta: 'Awaiting customer pickup',
      go: 'pipeline',
    })),
    ...((() => {
      const flagged = R.getFindings().filter(e => e.recoverable > 0);
      const rec = flagged.reduce((a, e) => a + e.recoverable, 0);
      const n = flagged.length;
      return rec > 0 && n
        ? [{ icon: 'trend', cls: 'loss', title: `${usd(rec)} recoverable across ${n} estimate${n > 1 ? 's' : ''}`, meta: 'Profit Finder', go: 'profit' }]
        : [];
    })()),
  ];
  const needAction = notes.length;


  const nav = [
  { id: 'dashboard', name: 'Dashboard', icon: 'grid' },
  { id: 'pipeline', name: 'Pipeline', icon: 'pipeline', count: R.jobs.length },
  ...(t.cpPlacement !== 'dashboard' ? [{ id: 'cptracker', name: 'CP Tracker', icon: 'invoice', count: window.RECON_CP ? window.RECON_CP.openCount() : null }] : []),
  { id: 'profit', name: 'Profit Finder', icon: 'target', badge: R.getFindings().some(e => e.recoverable > 0) },
  { id: 'inbox', name: 'Inbox', icon: 'mail', count: unread },
  { id: 'customers', name: 'Customers', icon: 'users', count: R.customers.length }];


  const titles = {
    dashboard: 'Dashboard', pipeline: 'Pipeline', cptracker: 'Customer Pay Tracker', profit: 'Profit Finder', inbox: 'Inbox', customers: 'Customers',
    sales: 'Sales', grossprofit: 'Gross Profit', settings: 'Settings'
  };

  const Body = {
    dashboard: <Dashboard go={go} />,
    pipeline: <PipelineView />,
    cptracker: <CPTrackerView />,
    profit: <ProfitFinder />,
    inbox: <InboxView />,
    customers: <CustomersView />,
    sales: <SalesView />,
    grossprofit: <GrossProfitView />,
    settings: <SettingsView />
  }[view];

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className={'app' + (navOpen ? ' nav-open' : '')}>
      <div className="nav-scrim" onClick={() => setNavOpen(false)} />
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Icon name="target" size={18} sw={2} /></div>
          <div>
            <div className="brand-name">RECON</div>
            <div className="brand-sub">ESTIMATOR OS</div>
          </div>
        </div>
        <nav className="nav">
          <div className="nav-group-label">Workspace</div>
          {nav.map((n) =>
          <button type="button" key={n.id} className={'nav-item' + (view === n.id ? ' active' : '')} onClick={() => goNav(n.id)}>
              <Icon name={n.icon} size={17} />
              <span>{n.name}</span>
              {n.count != null && <span className="nav-count tnum">{n.count}</span>}
              {n.badge && <span className="badge-dot" />}
            </button>
          )}
          <div className="nav-group-label">Today</div>
          <button type="button" className={'nav-item' + (view === 'sales' ? ' active' : '')} onClick={() => goNav('sales')}>
            <Icon name="trend" size={17} /><span>Sales</span>
            <span className="nav-metric mono">{usd(R.today.sales)}</span>
          </button>
          <button type="button" className={'nav-item' + (view === 'grossprofit' ? ' active' : '')} onClick={() => goNav('grossprofit')}>
            <Icon name="check" size={17} /><span>Gross profit</span>
            <span className="nav-metric mono">{usd(R.today.gp)}</span>
          </button>
          <div className="nav-group-label">Shop</div>
          <button type="button" className={'nav-item' + (view === 'settings' ? ' active' : '')} onClick={() => goNav('settings')}>
            <Icon name="settings" size={17} /><span>Settings</span>
          </button>
        </nav>
        <div className="sidebar-foot">
          <div className="avatar">{(R.getSettings().estimator || 'FL').split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase()}</div>
          <div style={{ minWidth: 0 }}>
            <div className="who">{R.getSettings().estimator}</div>
            <div className="role">Body Shop · Estimator</div>
          </div>
          <button
            type="button"
            title="Sign out"
            onClick={signOut}
            style={{ marginLeft: 'auto', display: 'grid', placeItems: 'center', width: 30, height: 30, flex: '0 0 30px', border: 0, borderRadius: 8, background: 'transparent', color: '#6B7280', cursor: 'pointer' }}>
            <Icon name="lock" size={16} />
          </button>
        </div>
      </aside>

      {/* MAIN */}
      <div className="main">
        <MobileTopbar title={titles[view]} onMenu={() => setNavOpen(true)} />
        <header className="topbar">
          <h1>{titles[view]}</h1>
          <span className="date">{dateStr}</span>
          <div className="search-box">
            <div className="search">
              <Icon name="search" size={15} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, shown.length - 1)); }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
                  else if (e.key === 'Enter') { if (shown.length) pickResult(shown[selIdx]); }
                  else if (e.key === 'Escape') { setQuery(''); }
                }}
                placeholder="Search RO, customer, VIN…" />
              {query && <button className="search-clear" onClick={() => setQuery('')} title="Clear">×</button>}
            </div>
            {q &&
            <React.Fragment>
              <div className="pop-overlay" onClick={() => setQuery('')} />
              <div className="search-results">
                {shown.length ?
                <React.Fragment>
                  {shown.map((r, i) =>
                  <div key={i} className={'sr-item' + (i === selIdx ? ' is-sel' : '')} onMouseEnter={() => setSel(i)} onClick={() => pickResult(r)}>
                    <div className="sr-ic"><Icon name={r.icon} size={15} /></div>
                    <div className="sr-body">
                      <div className="sr-primary">{r.primary}</div>
                      <div className="sr-secondary">{r.secondary}</div>
                    </div>
                    {r.amt && <span className="sr-amt mono">{r.amt}</span>}
                    <span className="sr-type">{r.type}</span>
                  </div>
                  )}
                  {results.length > shown.length && <div className="sr-foot">+{results.length - shown.length} more matches</div>}
                </React.Fragment> :
                <div className="sr-empty">No matches for “{query}”</div>}
              </div>
            </React.Fragment>}
          </div>
          <button className="icon-btn" title="Quick add" onClick={() => setMenu(menu === 'add' ? null : 'add')}><Icon name="plus" size={18} /></button>
          <button className="icon-btn" title="Notifications" onClick={() => setMenu(menu === 'bell' ? null : 'bell')}><Icon name="bell" size={17} />{needAction > 0 && <span className="dot" />}</button>

          {menu && <div className="pop-overlay" onClick={() => setMenu(null)} />}

          {menu === 'add' &&
          <div className="pop pop-add">
              <div className="pop-head">Quick add</div>
              {addItems.map((it) =>
            <div key={it.label} className="pop-item" onClick={() => openAction({ kind: it.kind })}>
                  <div className="pop-ic"><Icon name={it.icon} size={16} /></div>
                  <div className="pop-body">
                    <div className="pop-label">{it.label}</div>
                    <div className="pop-sub">{it.sub}</div>
                  </div>
                </div>
            )}
            </div>
          }

          {menu === 'bell' &&
          <div className="pop pop-bell">
              <div className="pop-head">Notifications<span className="pop-count">{notes.length}</span></div>
              {notes.length === 0 ?
            <div className="pop-empty">
                  <Icon name="check" size={18} />
                  <div>You're all caught up — no open action items.</div>
                </div> :
            notes.map((nt, i) =>
            <div key={i} className="pop-item" onClick={() => {go(nt.go);setMenu(null);}}>
                  <div className={'atn-ic ' + nt.cls} style={{ width: 30, height: 30, flex: '0 0 30px' }}><Icon name={nt.icon} size={15} /></div>
                  <div className="pop-body">
                    <div className="pop-label">{nt.title}</div>
                    <div className="pop-sub">{nt.meta}</div>
                  </div>
                </div>
            )}
              {notes.length > 0 && <div className="pop-foot" onClick={() => {go('dashboard');setMenu(null);}}>View all on dashboard →</div>}
            </div>
          }
        </header>
        <div className="scroll" style={{ color: "rgb(0, 0, 0)" }}>{Body}</div>
      </div>
      <MobileTabbar current={view} go={goNav} onAdd={() => openAction({ kind: 'new-estimate' })} unread={unread} needAction={needAction} />
      {toast && <div className="toast"><Icon name="check" size={15} /><span>{typeof toast === 'string' ? toast : toast.msg}</span>{toast.action && <button className="toast-undo" onClick={() => { clearTimeout(window.__rt); setToast(null); toast.action.onClick(); }}>{toast.action.label}</button>}</div>}
      <TweaksPanel title="Tweaks">
        <TweakSection label="Pipeline board" />
        <TweakRadio label="Layout" value={t.boardLayout}
          options={[{ value: 'row', label: 'Single row' }, { value: 'grid', label: 'Grid' }]}
          onChange={(v) => setTweak('boardLayout', v)} />
        {t.boardLayout === 'grid' &&
          <TweakSlider label="Columns" value={t.boardColumns} min={2} max={5} step={1}
            onChange={(v) => setTweak('boardColumns', v)} />}
        <TweakToggle label="Compact cards" value={t.compactCards}
          onChange={(v) => setTweak('compactCards', v)} />
        <TweakSection label="CP Tracker" />
        <TweakRadio label="Placement" value={t.cpPlacement}
          options={[{ value: 'sidebar', label: 'Sidebar' }, { value: 'dashboard', label: 'Dashboard' }, { value: 'both', label: 'Both' }]}
          onChange={(v) => setTweak('cpPlacement', v)} />
      </TweaksPanel>
      <ActionModal action={action} onClose={() => setAction(null)} flash={flash} go={go} />
      <JobDrawer job={job} onClose={() => setJob(null)} />
      {estimate && <EstimateSheet job={estimate} onClose={() => setEstimate(null)} />}
      {importId && <ImportPreviewSheet id={importId} onClose={() => setImportId(null)} />}
      <ClosedRODrawer rec={closedRO} onClose={() => setClosedRO(null)} />
    </div>);

}

/* ============ Auth gate ============
 * Wraps the app: check for a Supabase session, show a login screen when there
 * isn't one, and hydrate the store exactly once before rendering the app.
 */
function LoginScreen({ onSignedIn }) {
  const [email, setEmail] = React.useState('');
  const [pw, setPw] = React.useState('');
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setErr(''); setBusy(true);
    try {
      const { error } = await window.reconAuth.signIn(email.trim(), pw);
      if (error) { setErr(error.message || 'Sign in failed'); setBusy(false); return; }
      onSignedIn();
    } catch (ex) {
      setErr((ex && ex.message) || 'Sign in failed'); setBusy(false);
    }
  };
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--chrome)', padding: 24 }}>
      <form onSubmit={submit} style={{ width: 340, maxWidth: '100%', background: 'var(--surface)', borderRadius: 14, padding: '26px 24px 24px', boxShadow: '0 24px 60px rgba(0,0,0,.4)' }}>
        <div className="brand" style={{ padding: 0, marginBottom: 20 }}>
          <div className="brand-mark"><Icon name="target" size={18} sw={2} /></div>
          <div>
            <div className="brand-name" style={{ color: 'var(--ink)' }}>RECON</div>
            <div className="brand-sub">ESTIMATOR OS</div>
          </div>
        </div>
        <div className="field">
          <label className="field-label">Email</label>
          <input className="inp" type="email" autoComplete="username" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="you@shop.com" autoFocus />
        </div>
        <div className="field">
          <label className="field-label">Password</label>
          <input className="inp" type="password" autoComplete="current-password" value={pw}
            onChange={(e) => setPw(e.target.value)} placeholder="••••••••" />
        </div>
        {err && <div style={{ fontSize: 12.5, color: 'var(--loss)', margin: '2px 0 12px' }}>{err}</div>}
        <button className="btn-primary" type="submit" disabled={busy} style={{ width: '100%', marginTop: 4 }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

function Root() {
  const [phase, setPhase] = React.useState('checking'); // 'checking' | 'login' | 'app'
  React.useEffect(() => {
    let alive = true;
    window.reconAuth.getSession()
      .then(({ data }) => {
        if (!alive) return;
        if (data && data.session) { window.reconHydrate(); setPhase('app'); }
        else setPhase('login');
      })
      .catch((e) => { console.error('[auth] getSession failed', e); if (alive) setPhase('login'); });
    return () => { alive = false; };
  }, []);
  if (phase === 'checking') {
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--chrome)' }}><div className="est-spinner" /></div>;
  }
  if (phase === 'login') {
    return <LoginScreen onSignedIn={() => { window.reconHydrate(); setPhase('app'); }} />;
  }
  return <App />;
}

ReactDOM.createRoot(document.getElementById('root')).render(<Root />);