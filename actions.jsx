/* ============ RECON — Action modals (compose + create forms) ============ */

function ActionModal({ action, onClose, flash, go }) {
  if (!action) return null;
  const R = window.RECON;
  const k = action.kind;
  const cust = action.customer;

  // ---------- CALL ----------
  if (k === 'call') return <CallModal cust={cust} onClose={onClose} flash={flash} />;

  // ---------- TEXT ----------
  if (k === 'text') return <TextModal cust={cust} onClose={onClose} flash={flash} />;

  // ---------- EMAIL ----------
  if (k === 'email') return <EmailModal cust={cust} onClose={onClose} flash={flash} />;

  // ---------- NEW ESTIMATE ----------
  if (k === 'new-estimate') return <EstimateForm onClose={onClose} flash={flash} go={go} />;

  // ---------- NEW REPAIR ORDER ----------
  if (k === 'new-ro') return <ROForm onClose={onClose} flash={flash} go={go} />;

  // ---------- ADD CUSTOMER ----------
  if (k === 'add-customer') return <CustomerForm onClose={onClose} flash={flash} go={go} />;

  // ---------- EDIT CUSTOMER ----------
  if (k === 'edit-customer') return <EditCustomerForm cust={cust} onClose={onClose} flash={flash} />;

  // ---------- LOG COMMUNICATION ----------
  if (k === 'log') return <LogForm onClose={onClose} flash={flash} cust={cust} />;

  return null;
}

/* ---- helpers ---- */
function fakePhone(name) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const a = 200 + h % 700, b = 1000 + h % 9000;
  return `(314) ${String(a).padStart(3, '0')}-${String(b).padStart(4, '0')}`;
}
function fakeEmail(name) {
  return name.toLowerCase().replace(/[^a-z ]/g, '').split(' ').join('.') + '@email.com';
}

/* ---- CALL ---- */
function CallModal({ cust, onClose, flash }) {
  const [secs, setSecs] = React.useState(0);
  const [state, setState] = React.useState('ringing'); // ringing | live
  const [muted, setMuted] = React.useState(false);
  const [noted, setNoted] = React.useState(false);
  React.useEffect(() => {
    const t1 = setTimeout(() => setState('live'), 1600);
    return () => clearTimeout(t1);
  }, []);
  React.useEffect(() => {
    if (state !== 'live') return;
    const iv = setInterval(() => setSecs(s => s + 1), 1000);
    return () => clearInterval(iv);
  }, [state]);
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const end = () => { if (cust && cust.ro && window.RECON.touchJob) { window.RECON.touchJob(cust.ro); reconRefresh && reconRefresh(); } onClose(); flash(`Call with ${cust.name} logged${secs ? ' · ' + mmss : ''}`); };
  return (
    <Modal title="" onClose={onClose} width={360}>
      <div className="call-screen">
        <div className="call-av">{initials(cust.name)}</div>
        <div className="call-name">{cust.name}</div>
        <div className="call-num mono">{fakePhone(cust.name)}</div>
        <div className={'call-status' + (state === 'live' ? ' live' : '')}>
          {state === 'ringing' ? 'Calling…' : <><span className="call-dot" /> {mmss}</>}
        </div>
        <div className="call-veh">{cust.veh}</div>
        <div className="call-actions">
          <button className={'call-btn' + (muted ? ' on' : '')} title={muted ? 'Unmute' : 'Mute'} onClick={() => setMuted(m => !m)}><Icon name={muted ? 'message' : 'phone'} size={18} /></button>
          <button className="call-btn end" onClick={end} title="End call"><Icon name="phone" size={20} /></button>
          <button className={'call-btn' + (noted ? ' on' : '')} title="Add note" onClick={() => { setNoted(true); reconToast('Note added to ' + cust.name.split(' ')[0] + '’s call'); }}><Icon name="invoice" size={18} /></button>
        </div>
        <div className="call-hint">{muted ? 'Microphone muted · ' : ''}A call record will be saved to {cust.name.split(' ')[0]}’s timeline.</div>
      </div>
    </Modal>
  );
}

/* ---- TEXT ---- */
function TextModal({ cust, onClose, flash }) {
  const templates = [
    'Hi ' + cust.name.split(' ')[0] + ', your ' + cust.veh.replace(/^\d{4}\s/, '') + ' is ready for pickup! 🎉',
    'Quick update: we’re still waiting on insurance approval. We’ll reach out as soon as it clears.',
    'Good news — your parts arrived and repairs are underway. We’ll keep you posted.',
  ];
  const [msg, setMsg] = React.useState('');
  const send = () => { if (!msg.trim()) return; if (cust && cust.ro && window.RECON.touchJob) { window.RECON.touchJob(cust.ro); reconRefresh && reconRefresh(); } onClose(); flash(`Text sent to ${cust.name}`); };
  return (
    <Modal title={'Text ' + cust.name} sub={fakePhone(cust.name)} accent="message" onClose={onClose} width={440}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!msg.trim()} onClick={send}>Send text</button></>}>
      <div className="tmpl-row">
        {templates.map((t, i) => <button key={i} className="tmpl" onClick={() => setMsg(t)}>{['Ready for pickup', 'Awaiting insurance', 'Parts arrived'][i]}</button>)}
      </div>
      <textarea className="ta" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Write a message or pick a template…" autoFocus />
      <div className="char-hint mono">{msg.length} chars · standard SMS rates</div>
    </Modal>
  );
}

/* ---- EMAIL ---- */
function EmailModal({ cust, onClose, flash }) {
  const first = cust.name.split(' ')[0];
  const st = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : { estimator: 'F. Leta', shopName: 'the shop' };
  const [subject, setSubject] = React.useState('Update on your ' + cust.veh.replace(/^\d{4}\s/, ''));
  const [body, setBody] = React.useState(`Hi ${first},\n\nThanks for choosing our shop. I wanted to give you a quick update on your ${cust.veh}.\n\n\nBest,\n${st.estimator} — ${st.shopName}`);
  const send = () => { if (cust && cust.ro && window.RECON.touchJob) { window.RECON.touchJob(cust.ro); reconRefresh && reconRefresh(); } onClose(); flash(`Email sent to ${cust.name}`); };
  return (
    <Modal title={'Email ' + cust.name} sub={fakeEmail(cust.name)} accent="mail" onClose={onClose} width={520}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={send}>Send email</button></>}>
      <Field label="Subject"><input className="inp" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
      <Field label="Message"><textarea className="ta" rows={8} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
    </Modal>
  );
}

/* ---- NEW ESTIMATE ---- */
function EstimateForm({ onClose, flash, go }) {
  const R = window.RECON;
  const [f, setF] = React.useState({ cust: '', veh: '', vin: '', carrier: 'State Farm', claim: '', notes: '' });
  const [picked, setPicked] = React.useState(null);   // existing customer linked
  const [open, setOpen] = React.useState(false);
  const [addNew, setAddNew] = React.useState(false);
  const [contact, setContact] = React.useState({ phone: '', email: '', pref: 'Text' });
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });
  const setC = (key) => (e) => setContact({ ...contact, [key]: e.target.value });

  const q = f.cust.trim().toLowerCase();
  const matches = (q ? R.customers.filter(c => (c.name + ' ' + c.veh).toLowerCase().includes(q)) : R.customers).slice(0, 6);
  const exact = R.customers.some(c => c.name.toLowerCase() === q);

  const typeCust = (e) => { setF(p => ({ ...p, cust: e.target.value })); setPicked(null); setAddNew(false); setOpen(true); };
  const v = (s) => (s && s !== '—') ? s : '';
  const pick = (c) => {
    setPicked(c); setAddNew(false); setOpen(false);
    const veh = c.vehicle || {};
    setF(p => ({ ...p, cust: c.name, veh: v(c.veh) || p.veh, vin: v(veh.vin) || p.vin, carrier: v(veh.carrier) || p.carrier, claim: v(veh.claim) || p.claim }));
  };
  const startAddNew = () => { setAddNew(true); setPicked(null); setOpen(false); };

  const ok = f.cust.trim() && f.veh.trim();
  const submit = () => {
    const job = R.addJob({ cust: f.cust.trim(), veh: f.veh, vin: f.vin, carrier: f.carrier, claim: f.claim });
    if (addNew && !picked) {
      const c = R.addCustomer({ name: f.cust.trim(), phone: contact.phone, email: contact.email, veh: f.veh, pref: contact.pref });
      if (c && c._id) R.updateCustomer(c._id, { ro: job.ro, status: 'Active job', vehicle: { vin: f.vin, carrier: f.carrier, claim: f.claim } });
    } else if (picked && picked._id) {
      R.updateCustomer(picked._id, { ro: job.ro });   // link an existing (user-created) customer to the new RO
    }
    reconRefresh(); onClose(); go('pipeline');
    flash(`Estimate created — ${job.ro} · ${f.veh}`);
    openEstimate(job);
  };

  return (
    <Modal title="New estimate" sub="Start a damage estimate" accent="estimate" onClose={onClose} width={520}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!ok} onClick={submit}>Create estimate</button></>}>
      <div className="form-grid">
        <div className="field combo-field">
          <span className="field-label">Customer</span>
          <div className="combo">
            <input className="inp" value={f.cust} onChange={typeCust} onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 140)}
              placeholder="Search existing or type a new name" autoFocus autoComplete="off" />
            {picked && <span className="combo-badge">linked</span>}
            {addNew && !picked && <span className="combo-badge new">new</span>}
            {open && (matches.length > 0 || (q && !exact)) &&
              <div className="combo-menu" onMouseDown={(e) => e.preventDefault()}>
                {matches.map((c, i) => (
                  <button type="button" key={i} className="combo-item" onClick={() => pick(c)}>
                    <span className="combo-nm">{c.name}</span>
                    <span className="combo-sub">{v(c.veh) || 'No vehicle on file'}{v(c.vehicle && c.vehicle.carrier) ? ' · ' + c.vehicle.carrier : ''}</span>
                  </button>
                ))}
                {q && !exact &&
                  <button type="button" className="combo-item combo-add" onClick={startAddNew}>
                    <Icon name="plus" size={13} />Add new customer “{f.cust.trim()}”
                  </button>}
              </div>}
          </div>
        </div>
        <Field label="Vehicle (year / make / model)"><input className="inp" value={f.veh} onChange={set('veh')} placeholder="2024 Honda Accord" /></Field>
        <Field label="VIN"><input className="inp mono" value={f.vin} onChange={set('vin')} placeholder="1HGCV…" /></Field>
        <Field label="Pay type / carrier">
          <select className="inp" value={f.carrier} onChange={set('carrier')}>{R.carriers.map(c => <option key={c}>{c}</option>)}</select>
        </Field>
        {f.carrier !== 'Customer Pay' && <Field label="Claim #"><input className="inp mono" value={f.claim} onChange={set('claim')} placeholder="SF-00000" /></Field>}
        <Field label="Point of impact / notes"><input className="inp" value={f.notes} onChange={set('notes')} placeholder="Rear bumper, RH quarter…" /></Field>

        {addNew && !picked &&
          <div className="combo-newcust">
            <div className="combo-newcust-h"><Icon name="users" size={13} />New customer details <em>added to your customer list</em></div>
            <div className="combo-newcust-grid">
              <Field label="Phone"><input className="inp mono" value={contact.phone} onChange={setC('phone')} placeholder="(314) 555-0000" /></Field>
              <Field label="Email"><input className="inp" value={contact.email} onChange={setC('email')} placeholder="name@email.com" /></Field>
              <Field label="Preferred contact">
                <select className="inp" value={contact.pref} onChange={setC('pref')}>{['Text', 'Call', 'Email'].map(p => <option key={p}>{p}</option>)}</select>
              </Field>
            </div>
          </div>}
      </div>
    </Modal>
  );
}

/* ---- NEW REPAIR ORDER ---- */
function ROForm({ onClose, flash, go }) {
  const R = window.RECON;
  const approved = R.jobs.filter(j => j.stage === 'approved' || j.stage === 'estimate');
  const [sel, setSel] = React.useState(approved[0] ? approved[0].ro : '');
  const job = approved.find(j => j.ro === sel);
  const submit = () => { const next = window.RECON.advanceJob(sel); reconRefresh(); onClose(); go('pipeline'); flash(`Repair order opened${job ? ' — ' + job.veh : ''}${next ? ' · ' + next.name : ''}`); };
  return (
    <Modal title="New repair order" sub="Convert an approved estimate into an RO" accent="pipeline" onClose={onClose} width={500}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!sel} onClick={submit}>Open RO</button></>}>
      <Field label="Select estimate">
        <select className="inp" value={sel} onChange={(e) => setSel(e.target.value)}>
          {approved.map(j => <option key={j.ro} value={j.ro}>{j.ro} · {j.veh} · {j.cust}</option>)}
        </select>
      </Field>
      {job &&
        <div className="ro-preview">
          <div className="ro-pv-row"><span>Customer</span><b>{job.cust}</b></div>
          <div className="ro-pv-row"><span>Vehicle</span><b>{job.veh}</b></div>
          <div className="ro-pv-row"><span>Pay type</span><b>{job.carrier}</b></div>
          <div className="ro-pv-row"><span>Estimate total</span><b className="mono">{usd(job.amt)}</b></div>
        </div>}
    </Modal>
  );
}

/* ---- ADD CUSTOMER ---- */
function CustomerForm({ onClose, flash, go }) {
  const [f, setF] = React.useState({ name: '', phone: '', email: '', veh: '', pref: 'Text' });
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });
  const submit = () => { window.RECON.addCustomer({ name: f.name, phone: f.phone, email: f.email, veh: f.veh, pref: f.pref }); reconRefresh(); onClose(); go('customers'); flash(`Customer added — ${f.name}`); };
  return (
    <Modal title="Add customer" sub="Create a customer record" accent="users" onClose={onClose} width={500}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!f.name.trim()} onClick={submit}>Save customer</button></>}>
      <div className="form-grid">
        <Field label="Full name"><input className="inp" value={f.name} onChange={set('name')} placeholder="First Last" autoFocus /></Field>
        <Field label="Phone"><input className="inp mono" value={f.phone} onChange={set('phone')} placeholder="(314) 555-0100" /></Field>
        <Field label="Email"><input className="inp" value={f.email} onChange={set('email')} placeholder="name@email.com" /></Field>
        <Field label="Vehicle"><input className="inp" value={f.veh} onChange={set('veh')} placeholder="2023 Subaru Outback" /></Field>
      </div>
      <div className="pref-row">
        <span className="field-label">Preferred contact</span>
        <div className="seg">
          {['Call', 'Text', 'Email'].map(p => <button key={p} className={'seg-btn' + (f.pref === p ? ' on' : '')} onClick={() => setF({ ...f, pref: p })}>{p}</button>)}
        </div>
      </div>
    </Modal>
  );
}

/* ---- EDIT CUSTOMER ---- */
function EditCustomerForm({ cust, onClose, flash }) {
  const R = window.RECON;
  const v = cust.vehicle || {};
  const STATUSES = ['New', 'Estimating', 'Insurance review', 'Active job', 'In repair', 'Parts hold', 'Ready for pickup'];
  const statusOpts = STATUSES.includes(cust.status) ? STATUSES : [cust.status, ...STATUSES];
  const [f, setF] = React.useState({
    name: cust.name || '', veh: cust.veh || '', status: cust.status || 'New',
    phone: cust.phone || '', email: cust.email || '', pref: cust.pref || 'Text',
    color: v.color || '', vin: v.vin || '', plate: v.plate || '', mileage: v.mileage || '',
    carrier: v.carrier || 'Customer Pay', claim: v.claim || '',
  });
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });
  const ok = f.name.trim() && f.veh.trim();
  const carrierOpts = R.carriers.includes(f.carrier) || !f.carrier ? R.carriers : [f.carrier, ...R.carriers];
  const submit = () => {
    R.updateCustomer(cust._id, {
      name: f.name.trim(), veh: f.veh.trim(), status: f.status, phone: f.phone.trim(), email: f.email.trim(), pref: f.pref,
      vehicle: { color: f.color.trim(), vin: f.vin.trim(), plate: f.plate.trim(), mileage: f.mileage.trim(), carrier: f.carrier, claim: f.claim.trim() },
    });
    reconRefresh(); onClose(); flash(`Saved — ${f.name.trim()}`);
  };
  return (
    <Modal title={'Edit ' + cust.name} sub="Update customer details" accent="edit" onClose={onClose} width={560}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!ok} onClick={submit}>Save changes</button></>}>
      <div className="form-grid">
        <Field label="Full name"><input className="inp" value={f.name} onChange={set('name')} placeholder="First Last" autoFocus /></Field>
        <Field label="Vehicle (year / make / model)"><input className="inp" value={f.veh} onChange={set('veh')} placeholder="2024 Toyota Tacoma" /></Field>
        <Field label="Phone"><input className="inp mono" value={f.phone} onChange={set('phone')} placeholder="(314) 555-0100" /></Field>
        <Field label="Email"><input className="inp" value={f.email} onChange={set('email')} placeholder="name@email.com" /></Field>
        <Field label="Status"><select className="inp" value={f.status} onChange={set('status')}>{statusOpts.map(s => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <div className="pref-row">
        <span className="field-label">Preferred contact</span>
        <div className="seg">
          {['Call', 'Text', 'Email'].map(p => <button key={p} className={'seg-btn' + (f.pref === p ? ' on' : '')} onClick={() => setF({ ...f, pref: p })}>{p}</button>)}
        </div>
      </div>
      <div className="field-label" style={{ margin: '18px 0 2px' }}>Vehicle &amp; claim</div>
      <div className="form-grid">
        <Field label="Color"><input className="inp" value={f.color} onChange={set('color')} placeholder="Bronze Oxide" /></Field>
        <Field label="Mileage"><input className="inp mono" value={f.mileage} onChange={set('mileage')} placeholder="19,205" /></Field>
        <Field label="VIN"><input className="inp mono" value={f.vin} onChange={set('vin')} placeholder="3TYAX…" /></Field>
        <Field label="License plate"><input className="inp mono" value={f.plate} onChange={set('plate')} placeholder="TAC 0Z1" /></Field>
        <Field label="Carrier / pay type"><select className="inp" value={f.carrier} onChange={set('carrier')}>{carrierOpts.map(c => <option key={c}>{c}</option>)}</select></Field>
        {f.carrier !== 'Customer Pay' && <Field label="Claim #"><input className="inp mono" value={f.claim} onChange={set('claim')} placeholder="AL-00000" /></Field>}
      </div>
    </Modal>
  );
}

/* ---- LOG COMMUNICATION ---- */
function LogForm({ onClose, flash, cust }) {
  const [chan, setChan] = React.useState('Call');
  const [who, setWho] = React.useState(cust ? cust.name : '');
  const [notes, setNotes] = React.useState('');
  const submit = () => { if (cust && cust.ro && window.RECON.touchJob) { window.RECON.touchJob(cust.ro); window.RECON.logActivity && window.RECON.logActivity(cust.ro, { type:'comm', icon:'message', label: chan + ' logged' }); reconRefresh && reconRefresh(); } onClose(); flash(`${chan} logged${who ? ' — ' + who : ''}`); };
  return (
    <Modal title="Log communication" sub="Record a customer touchpoint" accent="message" onClose={onClose} width={480}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!who.trim()} onClick={submit}>Save log</button></>}>
      <div className="pref-row">
        <span className="field-label">Channel</span>
        <div className="seg">
          {['Call', 'Text', 'Email', 'In person'].map(p => <button key={p} className={'seg-btn' + (chan === p ? ' on' : '')} onClick={() => setChan(p)}>{p}</button>)}
        </div>
      </div>
      <Field label="Customer"><input className="inp" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Customer name" autoFocus={!cust} /></Field>
      <Field label="Notes / outcome"><textarea className="ta" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was discussed, next steps…" /></Field>
    </Modal>
  );
}

window.ActionModal = ActionModal;
