/* ============ RECON mock data ============ */
/* A realistic day for a dealership body-shop estimator. */

window.RECON = (function () {

  // Pipeline stages condensed from the real workflow
  const STAGES = [
    { id: 'estimate',  name: 'Estimating',        color: '#8B919A' },
    { id: 'approved',  name: 'Est. Approved',     color: '#5B8AA6' },
    { id: 'insurance', name: 'Insurance Review',  color: '#B5832A' },
    { id: 'parts',     name: 'Parts Ordered',     color: '#7A6FB0' },
    { id: 'teardown',  name: 'Teardown',          color: '#0E9C92' },
    { id: 'repair',    name: 'In Repair',         color: '#0E9C92' },
    { id: 'paint',     name: 'Paint / Refinish',  color: '#0E9C92' },
    { id: 'reassembly',name: 'Reassembly',        color: '#0E9C92' },
    { id: 'ready',     name: 'Ready — Call Cust.',color: '#2E9468' },
    { id: 'payment',   name: 'Payment / Close',   color: '#2E9468' },
  ];

  const carriers = ['State Farm','Progressive','GEICO','Allstate','USAA','Liberty Mutual','American Family','Customer Pay'];

  // active jobs
  const jobs = [
    { ro:'RO-48217', veh:'2023 Honda Accord Sport', color:'Sonic Gray', cust:'Marcus Webb',    carrier:'State Farm',     stage:'insurance', amt:6840, days:4, flag:'Supplement pending 4 days', priority:true },
    { ro:'RO-48211', veh:'2022 Subaru Outback',     color:'Magnetite',  cust:'Dana Holloway',   carrier:'Progressive',    stage:'insurance', amt:3120, days:2, flag:'Awaiting approval' },
    { ro:'RO-48230', veh:'2024 Acura MDX',          color:'Platinum',   cust:'Priya Raman',     carrier:'GEICO',          stage:'estimate',  amt:9450, days:1 },
    { ro:'RO-48229', veh:'2021 Toyota RAV4',        color:'Silver Sky', cust:'Glen Forsythe',   carrier:'Customer Pay',   stage:'estimate',  amt:1980, days:1 },
    { ro:'RO-48205', veh:'2023 GMC Sierra 1500',    color:'Onyx Black', cust:'T. Okafor',       carrier:'Allstate',       stage:'approved',  amt:11220, days:3 },
    { ro:'RO-48198', veh:'2020 Honda CR-V',         color:'Modern Steel',cust:'Lauren Diaz',    carrier:'USAA',           stage:'approved',  amt:4360, days:5, flag:'Parts not ordered', priority:true },
    { ro:'RO-48176', veh:'2022 Acura TLX',          color:'Majestic Blk',cust:'Will Castellano',carrier:'Liberty Mutual', stage:'parts',     amt:7710, days:6, _idle:5 },
    { ro:'RO-48160', veh:'2023 Subaru Crosstrek',   color:'Horizon Blue',cust:'Sofia Marchetti',carrier:'State Farm',     stage:'parts',     amt:2890, days:7, _idle:6 },
    { ro:'RO-48142', veh:'2021 GMC Acadia',         color:'Quicksilver', cust:'Reggie Vaughn',  carrier:'GEICO',          stage:'teardown',  amt:5640, days:8, _idle:4 },
    { ro:'RO-48133', veh:'2024 Honda Pilot',        color:'Diffused Sky',cust:'Amara Bello',     carrier:'Progressive',    stage:'repair',    amt:8980, days:9 },
    { ro:'RO-48120', veh:'2022 Toyota Camry XSE',   color:'Wind Chill',  cust:'Derek Lindqvist', carrier:'American Family',stage:'repair',    amt:4120, days:10 },
    { ro:'RO-48109', veh:'2023 Acura Integra',      color:'Apex Blue',   cust:'Nina Petrov',     carrier:'Customer Pay',   stage:'paint',     amt:3550, days:11 },
    { ro:'RO-48097', veh:'2021 Subaru Forester',    color:'Ice Silver',  cust:'Hank Mueller',    carrier:'State Farm',     stage:'paint',     amt:2670, days:12, _idle:5 },
    { ro:'RO-48081', veh:'2023 Honda Civic Si',     color:'Rallye Red',  cust:'Cody Bautista',   carrier:'GEICO',          stage:'reassembly',amt:5210, days:13 },
    { ro:'RO-48066', veh:'2022 GMC Yukon',          color:'Summit White',cust:'Belinda Frost',   carrier:'USAA',           stage:'reassembly',amt:9340, days:14 },
    { ro:'RO-48040', veh:'2024 Toyota Tacoma',      color:'Bronze Oxide',cust:'Jamal Ortiz',     carrier:'Allstate',       stage:'ready',     amt:6190, days:15, flag:'Not yet contacted', priority:true },
    { ro:'RO-48031', veh:'2021 Honda Odyssey',      color:'Platinum',    cust:'Grace Whitman',   carrier:'Progressive',    stage:'ready',     amt:3870, days:16 },
    { ro:'RO-48019', veh:'2022 Acura RDX',          color:'Performance Rd',cust:'Eli Tanaka',    carrier:'Liberty Mutual', stage:'payment',   amt:4480, days:17, flag:'Payment due' },
  ];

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
  function isStale(ro) { return daysIdle(ro) >= STALE_DAYS; }
  function getStaleJobs() {
    return jobs.filter(j => isStale(j.ro))
               .map(j => ({ ...j, idle: daysIdle(j.ro) }))
               .sort((a, b) => b.idle - a.idle);
  }

  // jobs closed today (feeds daily numbers) — auto-resets each calendar day
  const CLOSED_SEED = [
    { ro:'RO-47990', veh:'2023 Subaru Ascent',    cust:'Rosa Delgado',  carrier:'State Farm',  amt:7240, gp:2390, time:'8:42a' },
    { ro:'RO-47984', veh:'2022 Honda HR-V',        cust:'Trevor Nash',   carrier:'GEICO',       amt:2160, gp:712,  time:'10:15a' },
    { ro:'RO-47971', veh:'2024 GMC Canyon',        cust:'Mei Lin',       carrier:'Customer Pay',amt:4890, gp:1810, time:'11:50a' },
    { ro:'RO-47963', veh:'2021 Toyota Highlander', cust:'Vince Coleman', carrier:'Allstate',    amt:5630, gp:1690, time:'1:20p' },
    { ro:'RO-47958', veh:'2022 Acura ILX',         cust:'Hannah Brooks', carrier:'Progressive', amt:3010, gp:988,  time:'2:55p' },
  ];
  // calendar-day key (local time), e.g. "2026-6-9"
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  const TODAY_KEY = dayKey();
  let closedToday;
  (function initClosedToday() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem('recon-closed-today') || 'null'); } catch (e) {}
    if (stored && stored.day === TODAY_KEY && Array.isArray(stored.list)) {
      closedToday = stored.list;                 // same calendar day — keep what we have
    } else if (!stored) {
      closedToday = CLOSED_SEED.map(j => ({ ...j })); // first-ever load — seed the demo day
      persistClosedToday();
    } else {
      closedToday = [];                          // new calendar day — reset to empty
      persistClosedToday();
    }
  })();
  function persistClosedToday() {
    try { localStorage.setItem('recon-closed-today', JSON.stringify({ day: TODAY_KEY, list: closedToday })); } catch (e) {}
  }

  // daily KPI snapshot
  const today = {
    sales:      closedToday.reduce((s,j)=>s+j.amt,0),     // 22,930
    salesGoal:  28000,
    salesYday:  19420,
    gp:         closedToday.reduce((s,j)=>s+j.gp,0),       // 7,590
    gpYday:     6210,
    gpPct:      33.1,
    gpPctYday:  32.0,
    closed:     closedToday.length,
    closedAmt:  closedToday.reduce((s,j)=>s+j.amt,0),
    wip:        jobs.length,
    wipAmt:     jobs.reduce((s,j)=>s+j.amt,0),
    recoverable: 2027,  // from profit finder (sum of all flags)
  };

  // ---- shop settings (labor rates, tax, goals, targets) ----
  const SETTINGS_DEFAULTS = {
    rateLabor: 58, rateRefinish: 58, ratePaint: 42, rateMaterials: 36, rateFrame: 65, rateMech: 125,
    taxRate: 8.5, gpTarget: 38, salesGoal: 28000, gpGoal: 9200,
    shopName: 'RECON', estimator: 'F. Leta',
  };
  let settings = { ...SETTINGS_DEFAULTS };
  try { const s = JSON.parse(localStorage.getItem('recon-settings') || '{}'); settings = { ...settings, ...s }; } catch (e) {}
  function applyGoals() { today.salesGoal = settings.salesGoal; today.gpGoal = settings.gpGoal; }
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

  // 7-day spark series (gp is NOT proportional to sales — margin varies daily)
  const spark = {
    sales: [16800,19200,21050,17400,24300,19420,22930],
    gp:    [5040, 6340, 6310, 5920, 7050, 6210, 7590],
    closed:[4,5,6,3,7,5,5],
  };

  // emails — inbox + smart nudges
  const emails = [
    { id:1, from:'State Farm Claims', addr:'claims@statefarm.com', subj:'Re: Supplement request — Claim #SF-22841 (Webb)', snip:'We have reviewed the supplement for the 2023 Accord. An adjuster will...', time:'9:12a', unread:true, cat:'insurance', nudge:'Supplement still unapproved — 4 days. Call adjuster.', ro:'RO-48217' },
    { id:2, from:'Marcus Webb', addr:'m.webb@gmail.com', subj:'Any update on my Accord?', snip:'Hi, just checking in — it has been about a week. Do you have a...', time:'8:48a', unread:true, cat:'customer', nudge:'Customer waiting 6 days. Reply with status.', ro:'RO-48217' },
    { id:3, from:'LKQ Parts', addr:'orders@lkqcorp.com', subj:'Backorder notice — bumper reinforcement (CR-V)', snip:'The part you ordered for RO-48198 is on backorder, ETA 6 days...', time:'8:30a', unread:true, cat:'parts', nudge:'Backorder will delay CR-V. Source alt supplier?', ro:'RO-48198' },
    { id:4, from:'Jamal Ortiz', addr:'jortiz88@yahoo.com', subj:'When can I pick up the Tacoma?', snip:'My truck has been ready according to the text I got. What time...', time:'Yest 4:40p', unread:false, cat:'customer', nudge:'Vehicle ready 1 day — schedule pickup.', ro:'RO-48040' },
    { id:5, from:'Progressive Auto', addr:'estimating@progressive.com', subj:'Approval — Claim #PG-90217 (Holloway)', snip:'Your estimate has been approved as written. You may proceed with...', time:'Yest 3:10p', unread:false, cat:'insurance', nudge:'Approved — write RO and order parts.', ro:'RO-48211' },
    { id:6, from:'Priya Raman', addr:'praman@outlook.com', subj:'Photos of the damage', snip:'Attached are the photos you asked for of the rear quarter panel...', time:'Yest 1:25p', unread:false, cat:'customer', ro:'RO-48230' },
    { id:7, from:'GEICO Material Damage', addr:'md@geico.com', subj:'Re: RAV4 estimate clarification', snip:'Can you confirm the labor hours on the quarter panel blend...', time:'Yest 11:05a', unread:false, cat:'insurance', ro:'RO-48229' },
    { id:8, from:'PPG Paint Supply', addr:'sales@ppgrep.com', subj:'Q3 materials pricing update', snip:'Effective July 1, refinish material rates will adjust. See attached...', time:'Mon', unread:false, cat:'other' },
    { id:9, from:'Belinda Frost', addr:'bfrost@gmail.com', subj:'Thank you!', snip:'The Yukon looks brand new. I will be leaving you a great review...', time:'Mon', unread:false, cat:'customer', ro:'RO-48066' },
  ];

  // profit finder — estimates with detected missing-profit areas
  const PF_CAT = {
    labor:    { icon:'wrench', cls:'',        label:'Missed labor' },
    parts:    { icon:'box',    cls:'',        label:'Forgotten part' },
    refinish: { icon:'spray',  cls:'refinish',label:'Refinish step' },
    supp:     { icon:'trend',  cls:'supp',    label:'Supplement' },
  };

  const profitFinder = [
    {
      ro:'RO-48230', veh:'2024 Acura MDX', cust:'Priya Raman', carrier:'GEICO', est:9450,
      flags:[
        { cat:'labor',    name:'Blend adjacent panel — RH front door', why:'Quarter panel refinish booked; adjacent door blend not added (color match risk).', amt:184 },
        { cat:'parts',    name:'One-time-use bolts & clips kit', why:'R&I of rear bumper requires new fasteners — not itemized.', amt:62 },
        { cat:'refinish', name:'Corrosion protection — inner panel', why:'Welded inner structure exposed; cavity wax / corrosion treatment missing.', amt:48 },
        { cat:'supp',     name:'Possible hidden damage — rear rail', why:'Impact severity suggests rail inspection; flag for supplement on teardown.', amt:640 },
      ],
    },
    {
      ro:'RO-48229', veh:'2021 Toyota RAV4', cust:'Glen Forsythe', carrier:'Customer Pay', est:1980,
      flags:[
        { cat:'labor',    name:'Setup & measure — structural pull', why:'Frame dimension noted but setup/measure time not on estimate.', amt:210 },
        { cat:'refinish', name:'De-nib & finesse / final detail', why:'No final refinish detailing line for repaired panels.', amt:55 },
        { cat:'parts',    name:'Bumper absorber / foam', why:'Cover replaced but energy absorber not inspected/itemized.', amt:88 },
      ],
    },
    {
      ro:'RO-48217', veh:'2023 Honda Accord Sport', cust:'Marcus Webb', carrier:'State Farm', est:6840,
      flags:[
        { cat:'supp',     name:'Supplement — sensor recalibration', why:'Front radar disturbed by bumper R&I; ADAS calibration not billed.', amt:380 },
        { cat:'labor',    name:'R&I headlamp for repair access', why:'Fender repair requires headlamp removal — not separately listed.', amt:96 },
      ],
    },
    {
      ro:'RO-48205', veh:'2023 GMC Sierra 1500', cust:'T. Okafor', carrier:'Allstate', est:11220,
      flags:[
        { cat:'refinish', name:'Bedliner edge / underbody refinish', why:'Bedside replaced; underbody + edge refinish not captured.', amt:130 },
        { cat:'parts',    name:'Emblem & molding transfer set', why:'New bedside needs emblems/moldings — adhesive kit missing.', amt:74 },
        { cat:'labor',    name:'Cover car / mask for overspray', why:'Large panel refinish without masking labor line.', amt:60 },
      ],
    },
  ];

  // customers — enriched with contact info, vehicle, comms log, and update timeline
  const customers = [
    {
      name:'Marcus Webb', veh:'2023 Honda Accord Sport', status:'Active job', lifetime:14200, visits:3, last:'Today', priority:false, ro:'RO-48217',
      phone:'(314) 555-0142', email:'m.webb@gmail.com', since:'2021', pref:'Text',
      vehicle:{ color:'Sonic Gray Pearl', vin:'1HGCV1F39PA012345', plate:'WB7 4421', mileage:'31,480', carrier:'State Farm', claim:'SF-22841', est:6840 },
      tags:['Repeat customer','Insurance: State Farm'],
      comms:[
        { type:'text', dir:'out', when:'Today 9:20a', who:'You', body:'Hi Marcus — supplement is in with State Farm, I’m pushing the adjuster today. Will update you the moment it clears.' },
        { type:'email', dir:'in', when:'Today 8:48a', who:'Marcus Webb', body:'Any update on my Accord? It’s been about a week.' },
        { type:'call', dir:'out', when:'Jun 4 2:10p', who:'You', body:'Walked through supplement for rear rail inspection. Customer approved proceeding.', dur:'4:12' },
        { type:'text', dir:'out', when:'Jun 2 11:05a', who:'You', body:'Teardown started — found additional damage behind the bumper, sending photos to insurance.' },
        { type:'inperson', dir:'in', when:'May 30 8:30a', who:'Marcus Webb', body:'Dropped off vehicle. Reviewed estimate and signed authorization.' },
      ],
      timeline:[
        { stage:'Estimate written', when:'May 30', done:true },
        { stage:'Insurance review', when:'Jun 1', done:true },
        { stage:'Supplement requested', when:'Jun 4', done:true, flag:true },
        { stage:'Awaiting approval', when:'In progress', done:false, current:true },
      ],
    },
    {
      name:'Priya Raman', veh:'2024 Acura MDX', status:'Estimating', lifetime:3200, visits:1, last:'Yesterday', priority:false, ro:'RO-48230',
      phone:'(314) 555-0198', email:'praman@outlook.com', since:'2026', pref:'Email',
      vehicle:{ color:'Platinum White Pearl', vin:'5J8YE1H80RL028761', plate:'PRA 220', mileage:'8,910', carrier:'GEICO', claim:'GE-55012', est:9450 },
      tags:['New customer','Insurance: GEICO'],
      comms:[
        { type:'email', dir:'in', when:'Yest 1:25p', who:'Priya Raman', body:'Attached are the photos you asked for of the rear quarter panel.' },
        { type:'email', dir:'out', when:'Yest 10:02a', who:'You', body:'Thanks for coming in. Could you send a few photos of the damage so I can finalize the estimate?' },
        { type:'inperson', dir:'in', when:'Yest 9:15a', who:'Priya Raman', body:'First visit — brought MDX in for rear quarter estimate after parking-lot incident.' },
      ],
      timeline:[
        { stage:'Estimate started', when:'Yesterday', done:true, current:true },
        { stage:'Awaiting photos', when:'Pending', done:false },
      ],
    },
    {
      name:'Jamal Ortiz', veh:'2024 Toyota Tacoma', status:'Ready for pickup', lifetime:9800, visits:2, last:'Yesterday', priority:true, ro:'RO-48040',
      phone:'(314) 555-0177', email:'jortiz88@yahoo.com', since:'2023', pref:'Call',
      vehicle:{ color:'Bronze Oxide', vin:'3TYAX5GN6RT091122', plate:'TAC 0Z1', mileage:'19,205', carrier:'Allstate', claim:'AL-77310', est:6190 },
      tags:['Ready — needs pickup','Insurance: Allstate'],
      comms:[
        { type:'email', dir:'in', when:'Yest 4:40p', who:'Jamal Ortiz', body:'When can I pick up the Tacoma? Got the text that it’s ready.', flag:true },
        { type:'text', dir:'out', when:'Yest 2:00p', who:'You', body:'Great news — your Tacoma is finished and ready for pickup! We’re open until 6pm.' },
        { type:'call', dir:'out', when:'Jun 3 9:45a', who:'You', body:'Let customer know paint was complete, final reassembly underway.', dur:'2:38' },
      ],
      timeline:[
        { stage:'Repairs complete', when:'Jun 6', done:true },
        { stage:'QC passed', when:'Jun 7', done:true },
        { stage:'Ready for pickup', when:'Now', done:false, current:true, flag:true },
        { stage:'Payment / close', when:'Pending', done:false },
      ],
    },
    {
      name:'Belinda Frost', veh:'2022 GMC Yukon', status:'In repair', lifetime:22400, visits:4, last:'Monday', priority:false, ro:'RO-48066',
      phone:'(314) 555-0163', email:'bfrost@gmail.com', since:'2019', pref:'Text',
      vehicle:{ color:'Summit White', vin:'1GKS2BKL9NR140988', plate:'FRST 22', mileage:'42,770', carrier:'USAA', claim:'US-31204', est:9340 },
      tags:['VIP — 4 visits','Insurance: USAA'],
      comms:[
        { type:'email', dir:'in', when:'Mon 3:12p', who:'Belinda Frost', body:'The Yukon looks brand new. I’ll be leaving you a great review!' },
        { type:'text', dir:'out', when:'Mon 9:00a', who:'You', body:'Reassembly is underway, on track to finish this week. I’ll text when it’s ready.' },
        { type:'call', dir:'in', when:'Jun 5 1:30p', who:'Belinda Frost', body:'Customer called to check timeline. Reassured on-schedule.', dur:'3:05' },
        { type:'inperson', dir:'in', when:'May 28 10:00a', who:'Belinda Frost', body:'Dropped off Yukon, rental arranged.' },
      ],
      timeline:[
        { stage:'Parts received', when:'Jun 2', done:true },
        { stage:'Teardown', when:'Jun 3', done:true },
        { stage:'In repair', when:'In progress', done:false, current:true },
        { stage:'Paint / reassembly', when:'Pending', done:false },
      ],
    },
    {
      name:'Dana Holloway', veh:'2022 Subaru Outback', status:'Insurance review', lifetime:5600, visits:2, last:'2d ago', priority:false, ro:'RO-48211',
      phone:'(314) 555-0151', email:'dholloway@gmail.com', since:'2024', pref:'Email',
      vehicle:{ color:'Magnetite Gray', vin:'4S4BTAFC8N3201556', plate:'DAN 882', mileage:'27,640', carrier:'Progressive', claim:'PG-90217', est:3120 },
      tags:['Insurance: Progressive'],
      comms:[
        { type:'email', dir:'out', when:'2d ago 3:30p', who:'You', body:'Your estimate is with Progressive for review. I’ll reach out the moment they approve.' },
        { type:'inperson', dir:'in', when:'4d ago 11:00a', who:'Dana Holloway', body:'Brought Outback in for front bumper and headlamp estimate.' },
      ],
      timeline:[
        { stage:'Estimate written', when:'4d ago', done:true },
        { stage:'Insurance review', when:'In progress', done:false, current:true },
      ],
    },
    {
      name:'Lauren Diaz', veh:'2020 Honda CR-V', status:'Parts hold', lifetime:7100, visits:2, last:'5d ago', priority:true, ro:'RO-48198',
      phone:'(314) 555-0188', email:'l.diaz@gmail.com', since:'2022', pref:'Text',
      vehicle:{ color:'Modern Steel Metallic', vin:'7FARW2H50LE033214', plate:'LRN 470', mileage:'58,300', carrier:'USAA', claim:'US-44820', est:4360 },
      tags:['Parts delay — follow up','Insurance: USAA'],
      comms:[
        { type:'text', dir:'out', when:'5d ago 2:15p', who:'You', body:'Quick update — one part is on backorder. I’m sourcing an alternate supplier to keep us moving.', flag:true },
        { type:'call', dir:'out', when:'Jun 1 10:20a', who:'You', body:'Notified customer repair is approved, parts being ordered.', dur:'1:52' },
        { type:'inperson', dir:'in', when:'May 27 9:30a', who:'Lauren Diaz', body:'Dropped off CR-V for rear bumper and liftgate repair.' },
      ],
      timeline:[
        { stage:'Estimate approved', when:'Jun 1', done:true },
        { stage:'Parts ordered', when:'Jun 2', done:true },
        { stage:'Backorder — on hold', when:'In progress', done:false, current:true, flag:true },
      ],
    },
  ];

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
    nc.forEach(c => { if (!customers.some(x => x._id === c._id)) { if (!c._id) c._id = 'u' + Math.random().toString(36).slice(2); customers.unshift(c); } });
  } catch (e) {}
  // apply persisted edits to existing & new customers
  try {
    const ed = JSON.parse(localStorage.getItem('recon-custedit') || '{}');
    customers.forEach(c => {
      const ov = ed[c._id]; if (!ov) return;
      const { vehicle, ...rest } = ov;
      Object.assign(c, rest);
      if (vehicle) c.vehicle = { ...(c.vehicle || {}), ...vehicle };
    });
  } catch (e) {}
  try {
    const ov = JSON.parse(localStorage.getItem('recon-stages') || '{}');
    jobs.forEach(j => { if (ov[j.ro]) j.stage = ov[j.ro]; });
  } catch (e) {}
  try {
    const am = JSON.parse(localStorage.getItem('recon-amts') || '{}');
    jobs.forEach(j => { if (am[j.ro] != null) j.amt = am[j.ro]; });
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

  function advanceJob(ro) {
    const j = jobs.find(x => x.ro === ro); if (!j) return null;
    const idx = STAGES.findIndex(s => s.id === j.stage);
    const next = STAGES[idx + 1];
    if (next) { j.stage = next.id; j.priority = false; j.flag = null; persistStages(); touchJob(ro); logActivity(ro, { type: 'stage', icon: 'check', label: 'Advanced to ' + next.name }); }
    return next;
  }
  function setStage(ro, stageId) {
    const j = jobs.find(x => x.ro === ro); if (!j || j.stage === stageId) return;
    const s = STAGES.find(x => x.id === stageId);
    j.stage = stageId; persistStages(); touchJob(ro);
    logActivity(ro, { type: 'stage', icon: 'pipeline', label: 'Moved to ' + (s ? s.name : stageId) });
  }
  function nextRo() {
    const max = jobs.reduce((m, j) => { const n = parseInt(String(j.ro).replace(/\D/g, ''), 10) || 0; return n > m ? n : m; }, 48000);
    return 'RO-' + (max + 1);
  }
  function addJob(data) {
    const job = {
      ro: nextRo(), veh: data.veh || 'New vehicle', color: data.color || '—',
      cust: data.cust || 'New customer', carrier: data.carrier || 'Customer Pay',
      stage: 'estimate', amt: data.amt || 0, days: 0, claim: data.claim || '', vin: data.vin || '', _new: true,
    };
    jobs.push(job);
    touchJob(job.ro);
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); nj.push(job); localStorage.setItem('recon-newjobs', JSON.stringify(nj)); } catch (e) {}
    logActivity(job.ro, { type: 'created', icon: 'estimate', label: 'Estimate created' });
    return job;
  }
  function deleteJob(ro) {
    const idx = jobs.findIndex(x => x.ro === ro); if (idx < 0) return false;
    jobs.splice(idx, 1);
    try { const del = JSON.parse(localStorage.getItem('recon-deljobs') || '[]'); if (!del.includes(ro)) { del.push(ro); localStorage.setItem('recon-deljobs', JSON.stringify(del)); } } catch (e) {}
    try { const nj = JSON.parse(localStorage.getItem('recon-newjobs') || '[]'); const fj = nj.filter(x => x.ro !== ro); if (fj.length !== nj.length) localStorage.setItem('recon-newjobs', JSON.stringify(fj)); } catch (e) {}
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
      name: data.name, veh: data.veh || '—', status: 'New', lifetime: 0, visits: 1, last: 'Today', ro: '—',
      phone: data.phone || '—', email: data.email || '—', since: String(new Date().getFullYear()), pref: data.pref || 'Text',
      vehicle: { color: '—', vin: '—', plate: '—', mileage: '—', carrier: '—', claim: '—', est: 0 },
      tags: ['New customer'], comms: [], timeline: [{ stage: 'Customer added', when: 'Today', done: false, current: true }], _new: true,
    };
    customers.unshift(c);
    try { const nc = JSON.parse(localStorage.getItem('recon-newcust') || '[]'); nc.push(c); localStorage.setItem('recon-newcust', JSON.stringify(nc)); } catch (e) {}
    return c;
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

  // estimate-change → resubmit-to-insurance tracking
  let resubmits = {};
  try { resubmits = JSON.parse(localStorage.getItem('recon-resubmit') || '{}'); } catch (e) {}
  function persistResubmits() { try { localStorage.setItem('recon-resubmit', JSON.stringify(resubmits)); } catch (e) {} }
  function markResubmit(info) { resubmits[info.ro] = info; persistResubmits(); touchJob(info.ro); }
  function clearResubmit(ro) {
    delete resubmits[ro]; persistResubmits(); touchJob(ro);
    const j = jobs.find(x => x.ro === ro);
    logActivity(ro, { type: 'insurance', icon: 'mail', label: 'Estimate submitted to ' + (j ? j.carrier : 'insurer') });
  }
  function needsResubmit(ro) { return !!resubmits[ro]; }
  function getResubmits() { return Object.values(resubmits); }

  return { STAGES, jobs, closedToday, today, spark, emails, profitFinder, customers, PF_CAT, carriers, COMM_META, advanceJob, setStage, addJob, setAmt, deleteJob, addCustomer, updateCustomer, getSettings, updateSettings, resetSettings, SETTINGS_DEFAULTS, markResubmit, clearResubmit, needsResubmit, getResubmits, logActivity, getActivity, touchJob, daysIdle, isStale, getStaleJobs, STALE_DAYS };
})();
