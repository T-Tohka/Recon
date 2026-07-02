/* ============ RECON — App shell ============ */

function App() {
  const R = window.RECON;
  const [view, setView] = React.useState(() => localStorage.getItem('recon-view') || 'dashboard');
  const go = (v) => {setView(v);localStorage.setItem('recon-view', v);const sc = document.querySelector('.scroll');if (sc) sc.scrollTop = 0;};

  const unread = R.emails.filter((e) => e.unread).length;
  const needAction = R.jobs.filter((j) => j.priority).length;

  const [menu, setMenu] = React.useState(null); // 'add' | 'bell' | null
  const [toast, setToast] = React.useState(null);
  const [action, setAction] = React.useState(null);
  const [job, setJob] = React.useState(null);
  const [estimate, setEstimate] = React.useState(null);
  const [, setVersion] = React.useState(0);
  React.useEffect(() => {
    const onAction = (e) => { setMenu(null); setAction(e.detail); };
    const onJob = (e) => { setMenu(null); setJob(e.detail); };
    const onEst = (e) => { setMenu(null); setEstimate(e.detail); };
    const onToast = (e) => { setToast(e.detail); clearTimeout(window.__rt); window.__rt = setTimeout(() => setToast(null), 2600); };
    const onNav = (e) => { go(e.detail); };
    const onData = () => setVersion(v => v + 1);
    window.addEventListener('recon:action', onAction);
    window.addEventListener('recon:job', onJob);
    window.addEventListener('recon:estimate', onEst);
    window.addEventListener('recon:toast', onToast);
    window.addEventListener('recon:nav', onNav);
    window.addEventListener('recon:data', onData);
    return () => {
      window.removeEventListener('recon:action', onAction);
      window.removeEventListener('recon:job', onJob);
      window.removeEventListener('recon:estimate', onEst);
      window.removeEventListener('recon:toast', onToast);
      window.removeEventListener('recon:nav', onNav);
      window.removeEventListener('recon:data', onData);
    };
  }, []);
  const flash = (msg) => {setToast(msg);setMenu(null);clearTimeout(window.__rt);window.__rt = setTimeout(() => setToast(null), 2600);};

  // ---- global search ----
  const [query, setQuery] = React.useState('');
  const q = query.trim().toLowerCase();
  const results = [];
  if (q) {
    R.jobs.forEach(j => {
      if ([j.ro, j.veh, j.cust, j.carrier, j.color].join(' ').toLowerCase().includes(q))
        results.push({ type: 'Repair order', icon: 'pipeline', primary: j.veh, secondary: `${j.ro} · ${j.cust} · ${stageById(j.stage).name}`, amt: usd(j.amt), go: 'pipeline' });
    });
    R.customers.forEach(c => {
      if ([c.name, c.veh, c.ro].join(' ').toLowerCase().includes(q))
        results.push({ type: 'Customer', icon: 'users', primary: c.name, secondary: `${c.veh} · ${c.status}`, go: 'customers' });
    });
    R.profitFinder.forEach(e => {
      if ([e.ro, e.veh, e.cust].join(' ').toLowerCase().includes(q))
        results.push({ type: 'Estimate', icon: 'target', primary: e.veh, secondary: `${e.ro} · ${e.flags.length} profit flags`, amt: '+' + usd(e.flags.reduce((a, f) => a + f.amt, 0)), go: 'profit' });
    });
    R.emails.forEach(e => {
      if ([e.from, e.subj, e.ro || ''].join(' ').toLowerCase().includes(q))
        results.push({ type: 'Email', icon: 'mail', primary: e.subj, secondary: e.from, go: 'inbox' });
    });
  }
  const shown = results.slice(0, 8);
  const pickResult = (r) => { setQuery(''); go(r.go); flash(`${r.type}: ${r.primary}`); };

  const addItems = [
  { icon: 'estimate', label: 'New estimate', sub: 'Start a damage estimate', kind: 'new-estimate' },
  { icon: 'pipeline', label: 'New repair order', sub: 'Convert an approved estimate', kind: 'new-ro' },
  { icon: 'users', label: 'Add customer', sub: 'Create a customer record', kind: 'add-customer' },
  { icon: 'message', label: 'Log call / message', sub: 'Record customer contact', kind: 'log' }];


  const notes = [
  { icon: 'alert', cls: 'loss', title: 'Supplement unapproved — Accord (Webb)', meta: 'State Farm · 4 days', go: 'profit' },
  { icon: 'box', cls: 'warn', title: 'Parts not ordered — CR-V (Diaz)', meta: 'USAA · stalled 5 days', go: 'pipeline' },
  { icon: 'phone', cls: 'teal', title: 'Ready for pickup — Tacoma (Ortiz)', meta: 'Customer asking ETA', go: 'customers' },
  { icon: 'trend', cls: 'teal', title: '$2,027 recoverable across 4 estimates', meta: 'Profit Finder', go: 'profit' }];


  const nav = [
  { id: 'dashboard', name: 'Dashboard', icon: 'grid' },
  { id: 'pipeline', name: 'Pipeline', icon: 'pipeline', count: R.jobs.length },
  { id: 'profit', name: 'Profit Finder', icon: 'target', badge: true },
  { id: 'inbox', name: 'Inbox', icon: 'mail', count: unread },
  { id: 'customers', name: 'Customers', icon: 'users', count: R.customers.length }];


  const titles = {
    dashboard: 'Dashboard', pipeline: 'Pipeline', profit: 'Profit Finder', inbox: 'Inbox', customers: 'Customers',
    sales: 'Sales', grossprofit: 'Gross Profit', settings: 'Settings'
  };

  const Body = {
    dashboard: <Dashboard go={go} />,
    pipeline: <PipelineView />,
    profit: <ProfitFinder />,
    inbox: <InboxView />,
    customers: <CustomersView />,
    sales: <SalesView />,
    grossprofit: <GrossProfitView />,
    settings: <SettingsView />
  }[view];

  const today = new Date(2026, 5, 8);
  const dateStr = today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="app">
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
          <div key={n.id} className={'nav-item' + (view === n.id ? ' active' : '')} onClick={() => go(n.id)}>
              <Icon name={n.icon} size={17} />
              <span>{n.name}</span>
              {n.count != null && <span className="nav-count tnum">{n.count}</span>}
              {n.badge && <span className="badge-dot" />}
            </div>
          )}
          <div className="nav-group-label">Today</div>
          <div className={'nav-item' + (view === 'sales' ? ' active' : '')} onClick={() => go('sales')}>
            <Icon name="trend" size={17} /><span>Sales</span>
            <span className="nav-count mono">{usd(R.today.sales)}</span>
          </div>
          <div className={'nav-item' + (view === 'grossprofit' ? ' active' : '')} onClick={() => go('grossprofit')}>
            <Icon name="check" size={17} /><span>Gross profit</span>
            <span className="nav-count mono">{usd(R.today.gp)}</span>
          </div>
          <div className="nav-group-label">Shop</div>
          <div className={'nav-item' + (view === 'settings' ? ' active' : '')} onClick={() => go('settings')}>
            <Icon name="settings" size={17} /><span>Settings</span>
          </div>
        </nav>
        <div className="sidebar-foot">
          <div className="avatar">{(R.getSettings().estimator || 'FL').split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase()}</div>
          <div style={{ minWidth: 0 }}>
            <div className="who">{R.getSettings().estimator}</div>
            <div className="role">Body Shop · Estimator</div>
          </div>
        </div>
      </aside>

      {/* MAIN */}
      <div className="main">
        <header className="topbar">
          <h1>{titles[view]}</h1>
          <span className="date">{dateStr}</span>
          <div className="search-box">
            <div className="search">
              <Icon name="search" size={15} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && shown.length) pickResult(shown[0]); if (e.key === 'Escape') setQuery(''); }}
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
                  <div key={i} className="sr-item" onClick={() => pickResult(r)}>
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
              {notes.map((nt, i) =>
            <div key={i} className="pop-item" onClick={() => {go(nt.go);setMenu(null);}}>
                  <div className={'atn-ic ' + nt.cls} style={{ width: 30, height: 30, flex: '0 0 30px' }}><Icon name={nt.icon} size={15} /></div>
                  <div className="pop-body">
                    <div className="pop-label">{nt.title}</div>
                    <div className="pop-sub">{nt.meta}</div>
                  </div>
                </div>
            )}
              <div className="pop-foot" onClick={() => {go('dashboard');setMenu(null);}}>View all on dashboard →</div>
            </div>
          }
        </header>
        <div className="scroll" style={{ color: "rgb(0, 0, 0)" }}>{Body}</div>
      </div>
      {toast && <div className="toast"><Icon name="check" size={15} />{toast}</div>}
      <ActionModal action={action} onClose={() => setAction(null)} flash={flash} go={go} />
      <JobDrawer job={job} onClose={() => setJob(null)} />
      {estimate && <EstimateSheet job={estimate} onClose={() => setEstimate(null)} />}
    </div>);

}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);