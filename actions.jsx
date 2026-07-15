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

  // ---------- UPLOAD ESTIMATE ----------
  if (k === 'upload-estimate') return <UploadEstimateModal onClose={onClose} flash={flash} />;

  // ---------- NEW REPAIR ORDER ----------
  if (k === 'new-ro') return <ROForm onClose={onClose} flash={flash} go={go} />;

  // ---------- ADD CUSTOMER ----------
  if (k === 'add-customer') return <CustomerForm onClose={onClose} flash={flash} go={go} />;

  // ---------- EDIT CUSTOMER ----------
  if (k === 'edit-customer') return <EditCustomerForm cust={cust} onClose={onClose} flash={flash} />;

  // ---------- ADD / EDIT VEHICLE ----------
  if (k === 'add-vehicle') return <VehicleForm cust={cust} onClose={onClose} flash={flash} />;
  if (k === 'edit-vehicle') return <VehicleForm cust={cust} veh={action.veh} onClose={onClose} flash={flash} />;

  // ---------- LOG COMMUNICATION ----------
  if (k === 'log') return <LogForm onClose={onClose} flash={flash} cust={cust} />;

  // ---------- CONNECT MAILBOX ----------
  if (k === 'connect-mail') return <ConnectMailModal onClose={onClose} flash={flash} />;

  // ---------- ENTER RO NUMBER (manual, on stage move) ----------
  if (k === 'ro-number') return <RoNumberModal action={action} onClose={onClose} />;

  // ---------- CLOSE RO (confirm booking the sale) ----------
  if (k === 'close-ro') return <CloseROModal action={action} onClose={onClose} flash={flash} />;

  return null;
}

/* ---- helpers ---- */
// Resolve the freshest customer record so we always read the real phone/email on file.
function liveCust(cust) {
  const R = window.RECON;
  if (cust && cust._id && R && R.customers) {
    const found = R.customers.find(c => c._id === cust._id);
    if (found) return found;
  }
  return cust;
}
const telHref = (phone) => 'tel:' + String(phone || '').replace(/[^\d+]/g, '');
const smsHref = (phone, body) => 'sms:' + String(phone || '').replace(/[^\d+]/g, '') + (body ? '?&body=' + encodeURIComponent(body) : '');
const mailtoHref = (email, subject, body) => 'mailto:' + (email || '') + '?subject=' + encodeURIComponent(subject || '') + '&body=' + encodeURIComponent(body || '');
// Inline "add contact" affordance shown when no phone/email is on file — never a fabricated value.
function AddContactPrompt({ cust, kind, onClose }) {
  const canEdit = !!(cust && cust._id);
  const label = kind === 'email' ? 'No email on file' : 'No phone number on file';
  return (
    <button type="button" className="add-contact" disabled={!canEdit}
      onClick={canEdit ? () => { onClose && onClose(); openAction({ kind: 'edit-customer', customer: cust }); } : undefined}>
      <Icon name={kind === 'email' ? 'mail' : 'phone'} size={13} />{label}{canEdit && <em> · Add</em>}
    </button>
  );
}

/* ---- CALL ---- */
function CallModal({ cust, onClose, flash }) {
  cust = liveCust(cust);
  const R = window.RECON;
  const phone = onFile(cust.phone);
  const [note, setNote] = React.useState('');
  const logCall = () => {
    if (cust && cust._id && R.addComm) R.addComm(cust._id, { type:'call', dir:'out', who: cust.name, party:'Customer', contact: phone || null, body: note.trim() || 'Outbound call' });
    if (cust && cust.ro && R.touchJob) R.touchJob(cust.ro);
    reconRefresh && reconRefresh(); onClose(); flash(`Call logged — ${cust.name}`);
  };
  return (
    <Modal title="" onClose={onClose} width={360}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={logCall}><Icon name="invoice" size={14} />Log call</button></>}>
      <div className="call-screen">
        <div className="call-av">{initials(cust.name)}</div>
        <div className="call-name">{cust.name}</div>
        {phone
          ? <a className="call-num mono" href={telHref(phone)}>{phone}</a>
          : <div className="call-num-empty"><AddContactPrompt cust={cust} kind="phone" onClose={onClose} /></div>}
        <div className="call-veh">{cust.veh}</div>
        <a className={'call-dial' + (phone ? '' : ' off')} href={phone ? telHref(phone) : undefined} aria-disabled={!phone}>
          <Icon name="phone" size={20} />{phone ? 'Dial' : 'No number to dial'}
        </a>
        <textarea className="ta call-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Call notes / outcome (optional)…" />
        <div className="call-hint">Dialing uses your device’s phone app. Use <b>Log call</b> to save a record to {cust.name.split(' ')[0]}’s timeline.</div>
      </div>
    </Modal>
  );
}

/* ---- TEXT ---- */
function TextModal({ cust, onClose, flash }) {
  cust = liveCust(cust);
  const phone = onFile(cust.phone);
  const templates = [
    'Hi ' + cust.name.split(' ')[0] + ', your ' + cust.veh.replace(/^\d{4}\s/, '') + ' is ready for pickup! 🎉',
    'Quick update: we’re still waiting on insurance approval. We’ll reach out as soon as it clears.',
    'Good news — your parts arrived and repairs are underway. We’ll keep you posted.',
  ];
  const [msg, setMsg] = React.useState('');
  const log = () => {
    if (!msg.trim()) return;
    const R = window.RECON;
    if (cust && cust._id && R.addComm) R.addComm(cust._id, { type:'text', dir:'out', who: cust.name, party:'Customer', contact: phone || null, body: msg.trim() });
    if (cust && cust.ro && R.touchJob) R.touchJob(cust.ro);
    reconRefresh && reconRefresh(); onClose(); flash(`Message logged to ${cust.name}’s timeline`);
  };
  return (
    <Modal title={'Text ' + cust.name} sub={phone || undefined} accent="message" onClose={onClose} width={440}
      footer={<>
        <button className="btn-flat" onClick={onClose}>Cancel</button>
        {phone && <a className={'btn-flat' + (msg.trim() ? '' : ' is-disabled')} href={msg.trim() ? smsHref(phone, msg.trim()) : undefined} aria-disabled={!msg.trim()}><Icon name="message" size={14} />Open Messages</a>}
        <button className="btn-primary" disabled={!msg.trim()} onClick={log}><Icon name="invoice" size={14} />Log message</button>
      </>}>
      {!phone && <div className="modal-notice"><AddContactPrompt cust={cust} kind="phone" onClose={onClose} /></div>}
      <div className="tmpl-row">
        {templates.map((t, i) => <button key={i} className="tmpl" onClick={() => setMsg(t)}>{['Ready for pickup', 'Awaiting insurance', 'Parts arrived'][i]}</button>)}
      </div>
      <textarea className="ta" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Write a message or pick a template…" autoFocus />
      <div className="char-hint mono">{msg.length} chars</div>
    </Modal>
  );
}

/* ---- EMAIL ---- */
function EmailModal({ cust, onClose, flash }) {
  cust = liveCust(cust);
  const email = onFile(cust.email);
  const first = cust.name.split(' ')[0];
  const st = (window.RECON && window.RECON.getSettings) ? window.RECON.getSettings() : { estimator: 'F. Leta', shopName: 'the shop' };
  const [subject, setSubject] = React.useState('Update on your ' + cust.veh.replace(/^\d{4}\s/, ''));
  const [body, setBody] = React.useState(`Hi ${first},\n\nThanks for choosing our shop. I wanted to give you a quick update on your ${cust.veh}.\n\n\nBest,\n${st.estimator} — ${st.shopName}`);
  const log = () => {
    const R = window.RECON;
    if (cust && cust._id && R.addComm) R.addComm(cust._id, { type:'email', dir:'out', who: cust.name, party:'Customer', contact: email || null, body: subject });
    if (cust && cust.ro && R.touchJob) R.touchJob(cust.ro);
    reconRefresh && reconRefresh(); onClose(); flash(`Email logged to ${cust.name}’s timeline`);
  };
  return (
    <Modal title={'Email ' + cust.name} sub={email || undefined} accent="mail" onClose={onClose} width={520}
      footer={<>
        <button className="btn-flat" onClick={onClose}>Cancel</button>
        {email && <a className="btn-flat" href={mailtoHref(email, subject, body)}><Icon name="mail" size={14} />Open in mail app</a>}
        <button className="btn-primary" onClick={log}><Icon name="invoice" size={14} />Log email</button>
      </>}>
      {!email && <div className="modal-notice"><AddContactPrompt cust={cust} kind="email" onClose={onClose} /></div>}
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
    flash(`Estimate created — ${f.veh}`);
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
          <Select value={R.carriers.includes(f.carrier) ? f.carrier : '__other__'}
            onChange={(val) => setF(p => ({ ...p, carrier: val === '__other__' ? '' : val }))}
            options={[...R.carriers, { value: '__other__', label: 'Other…' }]} />
        </Field>
        {!R.carriers.includes(f.carrier) && <Field label="Carrier name"><input className="inp" value={f.carrier} onChange={set('carrier')} placeholder="Type carrier or pay type…" autoFocus /></Field>}
        {f.carrier !== 'Customer Pay' && <Field label="Claim #"><input className="inp mono" value={f.claim} onChange={set('claim')} placeholder="SF-00000" /></Field>}
        <Field label="Point of impact / notes"><input className="inp" value={f.notes} onChange={set('notes')} placeholder="Rear bumper, RH quarter…" /></Field>

        {addNew && !picked &&
          <div className="combo-newcust">
            <div className="combo-newcust-h"><Icon name="users" size={13} />New customer details <em>added to your customer list</em></div>
            <div className="combo-newcust-grid">
              <Field label="Phone"><input className="inp mono" value={contact.phone} onChange={setC('phone')} placeholder="(314) 555-0000" /></Field>
              <Field label="Email"><input className="inp" value={contact.email} onChange={setC('email')} placeholder="name@email.com" /></Field>
              <Field label="Preferred contact">
                <Select value={contact.pref} onChange={(val) => setContact({ ...contact, pref: val })} options={['Text', 'Call', 'Email']} />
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
  const approved = R.jobs.filter(j => j.stage === 'estimate' || j.stage === 'insurance');
  const [sel, setSel] = React.useState(approved[0] ? approved[0].ro : '');
  const job = approved.find(j => j.ro === sel);
  const [roNum, setRoNum] = React.useState(job && job.roNum ? job.roNum : '');
  React.useEffect(() => { setRoNum(job && job.roNum ? job.roNum : ''); }, [sel]);
  const ok = sel && roNum.trim();
  const submit = () => {
    R.setRoNum(sel, roNum.trim());
    const next = R.advanceJob(sel);
    reconRefresh(); onClose(); go('pipeline');
    flash(`Repair order opened${job ? ' — ' + job.veh : ''}${next ? ' · ' + next.name : ''}`);
  };
  return (
    <Modal title="New repair order" sub="Open an RO from an estimate in Estimating or Insurance Review" accent="pipeline" onClose={onClose} width={500}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!ok} onClick={submit}>Open RO</button></>}>
      {approved.length === 0 &&
        <div className="ro-empty">
          <Icon name="estimate" size={18} />
          <span>No estimates to convert yet — every repair order starts from an estimate.</span>
          <button className="btn-primary sm" onClick={() => { onClose(); openAction({ kind: 'new-estimate' }); }}><Icon name="plus" size={13} />Create an estimate</button>
        </div>}
      <Field label="Select estimate">
        <Select value={sel} onChange={setSel} placeholder="No estimates available"
          options={approved.map(j => ({ value: j.ro, label: `${j.veh} · ${j.cust}${j.roNum ? ' · ' + j.roNum : ''}` }))} />
      </Field>
      <Field label="Repair order number">
        <input className="inp mono" value={roNum} onChange={e => setRoNum(e.target.value)} placeholder="e.g. 48231 or RO-48231" />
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
        <Field label="Status"><Select value={f.status} onChange={(val) => setF({ ...f, status: val })} options={statusOpts} /></Field>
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
        <Field label="Carrier / pay type">
          <Select value={R.carriers.includes(f.carrier) ? f.carrier : '__other__'}
            onChange={(val) => setF({ ...f, carrier: val === '__other__' ? '' : val })}
            options={[...R.carriers, { value: '__other__', label: 'Other…' }]} />
        </Field>
        {!R.carriers.includes(f.carrier) && <Field label="Carrier name"><input className="inp" value={f.carrier} onChange={set('carrier')} placeholder="Type carrier or pay type…" autoFocus /></Field>}
        {f.carrier !== 'Customer Pay' && <Field label="Claim #"><input className="inp mono" value={f.claim} onChange={set('claim')} placeholder="AL-00000" /></Field>}
      </div>
    </Modal>
  );
}

/* ---- ADD / EDIT VEHICLE ---- */
function VehicleForm({ cust, veh, onClose, flash }) {
  const R = window.RECON;
  const editing = !!veh;
  const [f, setF] = React.useState({
    label: veh ? (veh.label === '—' ? '' : veh.label) : '',
    color: veh && veh.color !== '—' ? veh.color : '',
    vin: veh && veh.vin !== '—' ? veh.vin : '',
    plate: veh && veh.plate !== '—' ? veh.plate : '',
    mileage: veh && veh.mileage !== '—' ? veh.mileage : '',
    carrier: veh && veh.carrier !== '—' ? veh.carrier : 'Customer Pay',
    claim: veh && veh.claim !== '—' ? veh.claim : '',
  });
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });
  const ok = f.label.trim();
  const clean = () => ({
    label: f.label.trim(),
    color: f.color.trim() || '—', vin: f.vin.trim() || '—', plate: f.plate.trim() || '—',
    mileage: f.mileage.trim() || '—', carrier: f.carrier || '—', claim: f.claim.trim() || '—',
  });
  const submit = () => {
    if (editing) { R.updateVehicle(cust._id, veh.id, clean()); reconRefresh(); onClose(); flash(`Vehicle updated — ${f.label.trim()}`); }
    else { const nv = R.addVehicle(cust._id, clean()); if (nv) R.selectVehicle(cust._id, nv.id); reconRefresh(); onClose(); flash(`Vehicle added — ${f.label.trim()}`); }
  };
  return (
    <Modal title={editing ? 'Edit vehicle' : 'Add vehicle'} sub={cust.name} accent="pipeline" onClose={onClose} width={560}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!ok} onClick={submit}>{editing ? 'Save vehicle' : 'Add vehicle'}</button></>}>
      <div className="form-grid">
        <Field label="Vehicle (year / make / model)"><input className="inp" value={f.label} onChange={set('label')} placeholder="2024 Toyota Tacoma" autoFocus /></Field>
        <Field label="Color"><input className="inp" value={f.color} onChange={set('color')} placeholder="Bronze Oxide" /></Field>
        <Field label="VIN"><input className="inp mono" value={f.vin} onChange={set('vin')} placeholder="3TYAX…" /></Field>
        <Field label="License plate"><input className="inp mono" value={f.plate} onChange={set('plate')} placeholder="TAC 0Z1" /></Field>
        <Field label="Mileage"><input className="inp mono" value={f.mileage} onChange={set('mileage')} placeholder="19,205" /></Field>
      </div>
      <div className="field-label" style={{ margin: '18px 0 2px' }}>Insurance &amp; claim</div>
      <div className="form-grid">
        <Field label="Carrier / pay type">
          <Select value={R.carriers.includes(f.carrier) ? f.carrier : '__other__'}
            onChange={(val) => setF({ ...f, carrier: val === '__other__' ? '' : val })}
            options={[...R.carriers, { value: '__other__', label: 'Other…' }]} />
        </Field>
        {!R.carriers.includes(f.carrier) && <Field label="Carrier name"><input className="inp" value={f.carrier} onChange={set('carrier')} placeholder="Type carrier or pay type…" autoFocus /></Field>}
        {f.carrier !== 'Customer Pay' && <Field label="Claim #"><input className="inp mono" value={f.claim} onChange={set('claim')} placeholder="AL-00000" /></Field>}
      </div>
    </Modal>
  );
}

/* ---- LOG COMMUNICATION ---- */
function LogForm({ onClose, flash, cust }) {
  const R = window.RECON;
  const [chan, setChan] = React.useState('Call');
  const [party, setParty] = React.useState('Customer'); // Customer | Insurance | Other
  const [who, setWho] = React.useState(cust ? cust.name : '');
  const [notes, setNotes] = React.useState('');
  const [pickedId, setPickedId] = React.useState(cust ? cust._id : null);
  const [open, setOpen] = React.useState(false);
  const [otherName, setOtherName] = React.useState('');
  const [insName, setInsName] = React.useState('');
  const [contact, setContact] = React.useState('');
  // when opened without a customer (e.g. top-bar Quick add), resolve the typed name to a record
  const q = who.trim().toLowerCase();
  const matches = (!cust && q)
    ? R.customers.filter(c => !c._archived && c.name.toLowerCase().includes(q)).slice(0, 6)
    : [];
  const resolved = cust
    || (pickedId && R.customers.find(c => c._id === pickedId))
    || R.customers.find(c => !c._archived && c.name.toLowerCase() === q)
    || null;
  const pick = (c) => { setWho(c.name); setPickedId(c._id); setOpen(false); };

  const isEmail = chan === 'Email';
  const showContact = chan !== 'In person';
  const contactLabel = isEmail ? 'Email address' : 'Phone number';
  const carrier = resolved && resolved.vehicle && resolved.vehicle.carrier && resolved.vehicle.carrier !== '—' ? resolved.vehicle.carrier : '';

  // suggested contact value for the current party + channel
  const suggested = party === 'Customer' && resolved ? (isEmail ? onFile(resolved.email) : onFile(resolved.phone)) : '';
  const resolvedId = resolved ? resolved._id : null;
  // refresh the suggested contact when party / channel / customer changes
  React.useEffect(() => { setContact(suggested); }, [party, chan, resolvedId]); // eslint-disable-line
  // prefill the insurance name from the carrier on file when Insurance is chosen (still editable)
  React.useEffect(() => { if (party === 'Insurance') setInsName(carrier || ''); }, [party, resolvedId]); // eslint-disable-line

  const partyWho =
    party === 'Insurance' ? (insName.trim() || 'Insurance')
    : party === 'Other' ? (otherName.trim() || 'Other contact')
    : (resolved ? resolved.name : who.trim());

  const canSave = !!resolved && (party !== 'Other' || !!otherName.trim());

  const submit = () => {
    const target = resolved;
    if (target && target._id && R.addComm) {
      R.addComm(target._id, {
        type: R.CHAN_TYPE[chan] || 'call',
        dir: 'out',
        who: partyWho,
        party,
        contact: showContact ? (contact.trim() || null) : null,
        body: notes.trim() || `${chan} logged`,
      });
      if (target.ro && target.ro !== '—' && R.touchJob) {
        R.touchJob(target.ro);
        R.logActivity && R.logActivity(target.ro, { type:'comm', icon:'message', label: chan + ' logged' });
      }
    }
    reconRefresh && reconRefresh();
    onClose();
    if (target) flash(`${chan} logged — ${partyWho}`);
    else flash(`No customer named “${who.trim()}” — nothing logged`);
  };
  return (
    <Modal title="Log communication" sub="Record a customer touchpoint" accent="message" onClose={onClose} width={480}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!canSave} onClick={submit}>Save log</button></>}>
      <div className="pref-row">
        <span className="field-label">Channel</span>
        <div className="seg">
          {['Call', 'Text', 'Email', 'In person'].map(p => <button key={p} className={'seg-btn' + (chan === p ? ' on' : '')} onClick={() => setChan(p)}>{p}</button>)}
        </div>
      </div>
      <div className="pref-row">
        <span className="field-label">Contacted</span>
        <div className="seg">
          {['Customer', 'Insurance', 'Other'].map(p => <button key={p} className={'seg-btn' + (party === p ? ' on' : '')} onClick={() => setParty(p)}>{p}</button>)}
        </div>
      </div>
      {cust
        ? <Field label="Customer file"><input className="inp" value={who} readOnly /></Field>
        : <div className="field combo-field">
            <span className="field-label">Customer file</span>
            <div className="combo">
              <input className="inp" value={who} autoFocus autoComplete="off" placeholder="Search your customers…"
                onChange={(e) => { setWho(e.target.value); setPickedId(null); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 140)} />
              {open && q && !resolved && matches.length > 0 &&
                <div className="combo-menu">
                  {matches.map(c => (
                    <button type="button" key={c._id} className="combo-item" onClick={() => pick(c)}>
                      <span className="combo-nm">{c.name}</span><span className="combo-sub">{c.veh}</span>
                    </button>
                  ))}
                </div>}
            </div>
            {q && !resolved && matches.length === 0 && <div className="combo-hint">No customer matches “{who.trim()}”. Add them first from Quick add → Add customer.</div>}
          </div>}
      {party === 'Insurance' &&
        <Field label="Insurance / carrier"><input className="inp" value={insName} onChange={(e) => setInsName(e.target.value)} placeholder="Carrier or adjuster name…" /></Field>}
      {party === 'Other' &&
        <Field label="Who did you contact?"><input className="inp" value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="Parts vendor, tow, lienholder…" /></Field>}
      {showContact &&
        <Field label={contactLabel}>
          <input className={'inp' + (isEmail ? '' : ' mono')} type={isEmail ? 'email' : 'tel'} value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={isEmail ? 'name@email.com' : '(314) 555-0100'} />
        </Field>}
      <Field label="Notes / outcome"><textarea className="ta" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was discussed, next steps…" /></Field>
      {resolved && <div className="combo-hint">Saved to <b>{resolved.name}</b>’s Communications, logged as <b>{partyWho}</b>{showContact && contact.trim() ? ' · ' + contact.trim() : ''}.</div>}
    </Modal>
  );
}

/* ---- CONNECT MAILBOX (OAuth-style flow) ---- */
function ConnectMailModal({ onClose, flash }) {
  const R = window.RECON;
  const PROVIDERS = [
    { id: 'gmail', name: 'Gmail / Google Workspace', host: 'google.com', primary: true },
    { id: 'outlook', name: 'Outlook / Microsoft 365', host: 'microsoft.com' },
    { id: 'imap', name: 'Other (IMAP)', host: 'imap' },
  ];
  const SCOPES = [
    { icon: 'mail', label: 'Read incoming mail', desc: 'Pull customer, insurance & parts email into your inbox' },
    { icon: 'message', label: 'Send & reply', desc: 'Send updates and replies from Recon on your behalf' },
    { icon: 'pipeline', label: 'Read labels & threads', desc: 'Match messages to the right repair order automatically' },
  ];
  const [step, setStep] = React.useState('choose'); // choose → consent → done
  const [provider, setProvider] = React.useState('gmail');
  const [email, setEmail] = React.useState('');
  const prov = PROVIDERS.find(p => p.id === provider);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const grant = () => {
    R.connectMail({ provider, email: email.trim(), scopes: SCOPES.map(s => s.label) });
    reconRefresh();
    setStep('done');
  };
  const finish = () => { onClose(); flash('Mailbox linked (preview) — ' + email.trim()); reconGo('inbox'); };

  const foot = step === 'choose'
    ? <><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!valid} onClick={() => setStep('consent')}>Continue</button></>
    : step === 'consent'
    ? <><button className="btn-flat" onClick={() => setStep('choose')}>Back</button><button className="btn-primary" onClick={grant}><Icon name="shield" size={14} />Allow access</button></>
    : step === 'done'
    ? <button className="btn-primary" onClick={finish}>Go to inbox</button>
    : null;

  return (
    <Modal title="Connect your inbox" sub="Preview of the mailbox connection flow" accent="mail" onClose={onClose} width={520} footer={foot}>
      {step === 'choose' && (
        <div className="cm-body">
          <div className="cm-preview-note"><Icon name="alert" size={13} />This is a preview of how mailbox linking will work. Live email sync isn’t connected yet — no mail is read or sent.</div>
          <div className="field-label">Email provider</div>
          <div className="cm-prov">
            {PROVIDERS.map(p => (
              <button key={p.id} className={'cm-prov-opt' + (provider === p.id ? ' on' : '')} onClick={() => setProvider(p.id)}>
                <span className="cm-prov-mark" data-p={p.id}>{p.id === 'gmail' ? 'M' : p.id === 'outlook' ? 'O' : <Icon name="mail" size={15} />}</span>
                <span className="cm-prov-name">{p.name}</span>
                {p.primary && <span className="cm-prov-tag">Recommended</span>}
                <span className={'cm-radio' + (provider === p.id ? ' on' : '')} />
              </button>
            ))}
          </div>
          <Field label={provider === 'gmail' ? 'Google account' : provider === 'outlook' ? 'Microsoft account' : 'Email address'}>
            <input className="inp" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@shop.com" autoFocus />
          </Field>
          <div className="cm-secure"><Icon name="shield" size={13} />Preview only — no credentials are collected and nothing is authorized.</div>
        </div>
      )}

      {step === 'consent' && (
        <div className="cm-body">
          <div className="cm-consent-head">
            <span className="cm-prov-mark lg" data-p={provider}>{provider === 'gmail' ? 'M' : provider === 'outlook' ? 'O' : <Icon name="mail" size={20} />}</span>
            <div>
              <div className="cm-consent-title">Recon wants to access <b>{email.trim()}</b></div>
              <div className="cm-consent-sub">Review what Recon will be able to do</div>
            </div>
          </div>
          <div className="cm-scopes">
            {SCOPES.map(s => (
              <div key={s.label} className="cm-scope">
                <span className="cm-scope-ic"><Icon name={s.icon} size={15} /></span>
                <div><div className="cm-scope-l">{s.label}</div><div className="cm-scope-d">{s.desc}</div></div>
                <Icon name="check" size={15} sw={2.4} />
              </div>
            ))}
          </div>
          <div className="cm-secure"><Icon name="lock" size={13} />This is a demonstration of the consent screen — access is not actually granted.</div>
        </div>
      )}

      {step === 'done' && (
        <div className="cm-done">
          <div className="cm-done-mark"><Icon name="check" size={30} sw={2.6} /></div>
          <div className="cm-sync-title">Preview connection saved</div>
          <div className="cm-sync-sub"><b>{email.trim()}</b> is linked as a preview. Live email won’t flow in until real Gmail / Outlook integration ships.</div>
        </div>
      )}
    </Modal>
  );
}

window.ActionModal = ActionModal;

/* ---- ENTER RO NUMBER (manual — prompted on move to Insurance Review / Parts Ordered) ---- */
function RoNumberModal({ action, onClose }) {
  const R = window.RECON;
  const [num, setNum] = React.useState('');
  const move = (withNum) => { if (withNum && num.trim()) R.setRoNum(action.ro, num.trim()); reconRefresh(); if (action.onDone) action.onDone(); onClose(); };
  return (
    <Modal title="Enter RO number" sub={action.veh + (action.stageName ? ' \u00b7 moving to ' + action.stageName : '')} accent="pipeline" onClose={onClose} width={440}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><div style={{ flex: 1 }} /><button className="btn-flat" onClick={() => move(false)}>Move without RO #</button><button className="btn-primary" disabled={!num.trim()} onClick={() => move(true)}>Save &amp; move</button></>}>
      <Field label="Repair order number">
        <input className="inp mono" value={num} onChange={e => setNum(e.target.value)} placeholder="e.g. 48231 or RO-48231" autoFocus
          onKeyDown={e => { if (e.key === 'Enter' && num.trim()) move(true); }} />
      </Field>
      <div className="cm-secure"><Icon name="pipeline" size={13} />Enter the repair-order number from your management system. You can change it anytime from the job.</div>
    </Modal>
  );
}
window.RoNumberModal = RoNumberModal;

/* ---- CLOSE RO (confirm before booking the sale into today's numbers) ---- */
function CloseROModal({ action, onClose, flash }) {
  const R = window.RECON;
  const ro = action.ro;
  const prev = R.closePreview ? R.closePreview(ro) : null;
  if (!prev) { onClose(); return null; }
  const label = prev.roNum || prev.veh;
  const doClose = () => {
    R.closeRO(ro);
    reconRefresh(); onClose();
    flash(`${label} closed · ${usd(prev.amt)} booked`);
  };
  return (
    <Modal title="Close repair order" sub={prev.veh + (prev.roNum ? ' · ' + prev.roNum : '')} accent="check" onClose={onClose} width={440}
      footer={<><button className="btn-flat" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={doClose}><Icon name="check" size={14} />Close RO — book sale</button></>}>
      <div className="close-confirm">
        <div className="close-confirm-lead">This books the sale into <b>today’s Sales &amp; GP</b> and moves the job to Closed.</div>
        <div className="ro-preview">
          <div className="ro-pv-row"><span>Customer</span><b>{prev.cust}</b></div>
          <div className="ro-pv-row"><span>Pay type</span><b>{prev.carrier}</b></div>
          <div className="ro-pv-row"><span>Sale booked</span><b className="mono">{usd(prev.amt)}</b></div>
          <div className="ro-pv-row"><span>Gross profit</span><b className="mono" style={{ color:'var(--good)' }}>{usd(prev.gp)}{prev.gpPct ? ' · ' + prev.gpPct + '%' : ''}</b></div>
        </div>
        <div className="cm-secure"><Icon name="shield" size={13} />Reversible — you can Reopen this RO from the closed record to back the sale out.</div>
      </div>
    </Modal>
  );
}
window.CloseROModal = CloseROModal;