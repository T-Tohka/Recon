/* ============ RECON — Supabase sync layer ============
 *
 * Adds durable persistence + auth ON TOP of the existing in-memory store
 * (window.RECON). The app keeps reading window.RECON.jobs synchronously; this
 * module:
 *   1. hydrates window.RECON.jobs from the `repair_orders` table on login, and
 *   2. write-throughs local mutations to Supabase (fire-and-forget, so the UI
 *      never blocks on the network).
 *
 * Loads as a plain-ish babel script AFTER data.jsx (window.RECON exists) and
 * BEFORE app.jsx (so the auth gate can call reconHydrate / reconAuth).
 */
(function () {
  const R = window.RECON;
  if (!R) { console.error('[sync] window.RECON is missing — data.jsx must load first'); return; }
  if (!window.supabase || !window.RECON_SUPABASE) {
    console.error('[sync] supabase-js or config.js failed to load — persistence disabled');
    return;
  }

  const TABLE = 'repair_orders';
  const CUST_TABLE = 'customers';
  window.sb = window.supabase.createClient(window.RECON_SUPABASE.url, window.RECON_SUPABASE.anonKey);

  /* ---- column mapping: RECON job <-> repair_orders row ---- */

  // job (epoch ms) -> row (timestamptz ISO string)
  function jobToRow(job) {
    return {
      ro_code: job.ro,
      ro_num: job.roNum ? String(job.roNum) : null,
      cust_name: job.cust,
      veh_label: job.veh,
      color: job.color,
      vin: job.vin || null,
      carrier: job.carrier,
      claim: job.claim || null,
      stage: job.stage,
      amount: Number(job.amt) || 0,
      created_at: job.createdAt ? new Date(job.createdAt).toISOString() : null,
      is_closed: false,
    };
  }

  // row (timestamptz) -> job (epoch ms), matching addJob()'s object shape
  function rowToJob(row) {
    return {
      ro: row.ro_code,
      roNum: row.ro_num || '',
      cust: row.cust_name,
      veh: row.veh_label,
      color: row.color || '—',
      vin: row.vin || '',
      carrier: row.carrier,
      claim: row.claim || '',
      stage: row.stage,
      amt: Number(row.amount) || 0,
      createdAt: row.created_at ? new Date(row.created_at).getTime() : null,
    };
  }

  // Fire an async Supabase call without blocking the UI; log (and swallow) errors.
  function push(label, promiseThunk) {
    Promise.resolve()
      .then(promiseThunk)
      .then((res) => { if (res && res.error) console.error('[sync] ' + label + ' failed', res.error); })
      .catch((e) => console.error('[sync] ' + label + ' threw', e));
  }

  /* ---- column mapping: RECON customer <-> customers row (document model) ---- */

  // The whole customer object — including vehicles[], comms[], timeline[], tags[],
  // activeVehicleId, etc. — is stored as a single JSONB document keyed by client_id.
  function customerToRow(c) { return { client_id: c._id, name: c.name, data: c }; }
  function rowToCustomer(row) { return row.data; }

  // Persist a customer's current in-memory document.
  //  - upsertCustomerDoc: insert-or-replace by client_id (row may not exist yet:
  //    brand-new or ingestion-created customers).
  //  - updateCustomerDoc: UPDATE an existing row's name + data (looks the customer
  //    up by id in the live store so we always write its current state).
  function upsertCustomerDoc(c, label) {
    push(label, () => window.sb.from(CUST_TABLE).upsert(customerToRow(c), { onConflict: 'client_id' }));
  }
  function updateCustomerDoc(id, label) {
    const c = R.customers.find((x) => x._id === id);
    if (c) push(label, () => window.sb.from(CUST_TABLE).update({ name: c.name, data: c }).eq('client_id', id));
  }

  /* ---- hydration: pull open ROs into the in-memory store ---- */

  window.reconHydrate = async function () {
    // repair orders — open ROs only; DB authoritative.
    try {
      const { data, error } = await window.sb.from(TABLE).select('*').eq('is_closed', false);
      if (error) throw error;
      // Replace the contents of the shared array IN PLACE so every existing
      // reference to window.RECON.jobs stays valid.
      R.jobs.splice(0, R.jobs.length);
      (data || []).forEach((row) => R.jobs.push(rowToJob(row)));
    } catch (e) {
      console.error('[sync] hydrate jobs failed', e);
    }
    // customers — full documents; DB authoritative.
    try {
      const { data, error } = await window.sb.from(CUST_TABLE).select('*');
      if (error) throw error;
      R.customers.splice(0, R.customers.length);
      (data || []).forEach((row) => { const c = rowToCustomer(row); if (c) R.customers.push(c); });
      // The DB is now the source of truth for customers; drop the old browser-local
      // customer layer so it can't override or drift from the database on later loads.
      try {
        localStorage.removeItem('recon-newcust');
        localStorage.removeItem('recon-custedit');
        localStorage.removeItem('recon-delcust');
      } catch (e) {}
    } catch (e) {
      console.error('[sync] hydrate customers failed', e);
    }
    window.dispatchEvent(new CustomEvent('recon:data'));
  };

  /* ---- write-through wrappers (original runs first, then the DB call) ---- */

  const _addJob = R.addJob;
  R.addJob = function (data) {
    const job = _addJob.call(R, data);
    if (job && job.ro) {
      push('addJob insert', () => window.sb.from(TABLE).insert(jobToRow(job)));
    }
    return job;
  };

  const _setStage = R.setStage;
  R.setStage = function (ro, stage) {
    const ret = _setStage.call(R, ro, stage);
    push('setStage update', () => window.sb.from(TABLE).update({ stage: stage }).eq('ro_code', ro));
    return ret;
  };

  const _setRoNum = R.setRoNum;
  R.setRoNum = function (ro, num) {
    const ret = _setRoNum.call(R, ro, num);
    const val = (num == null ? '' : String(num)).trim();
    push('setRoNum update', () => window.sb.from(TABLE).update({ ro_num: val || null }).eq('ro_code', ro));
    return ret;
  };

  const _setAmt = R.setAmt;
  R.setAmt = function (ro, amt) {
    const ret = _setAmt.call(R, ro, amt);
    push('setAmt update', () => window.sb.from(TABLE).update({ amount: Number(amt) || 0 }).eq('ro_code', ro));
    return ret;
  };

  const _deleteJob = R.deleteJob;
  R.deleteJob = function (ro) {
    const ok = _deleteJob.call(R, ro);
    if (ok) push('deleteJob delete', () => window.sb.from(TABLE).delete().eq('ro_code', ro));
    return ok;
  };

  const _closeRO = R.closeRO;
  R.closeRO = function (ro) {
    const res = _closeRO.call(R, ro);
    if (res && res.ro) {
      push('closeRO update', () => window.sb.from(TABLE).update({ is_closed: true }).eq('ro_code', res.ro));
    }
    return res;
  };

  const _reopenRO = R.reopenRO;
  R.reopenRO = function (ro) {
    const res = _reopenRO.call(R, ro);
    // reopenRO returns { job, booked } on success, null if it did nothing.
    if (res) {
      const code = (res.job && res.job.ro) || ro;
      push('reopenRO update', () => window.sb.from(TABLE).update({ is_closed: false }).eq('ro_code', code));
    }
    return res;
  };

  // The estimate-upload / ingestion path (queueIngest) opens its RO via the
  // module-internal addJob + setRoNum, NOT window.RECON.addJob — so the addJob
  // wrapper above never fires for uploads. Mirror the same INSERT here, reusing
  // jobToRow. The created job already carries roNum (setRoNum ran internally
  // before we regain control), so no separate ro_num write is needed.
  const _queueIngest = R.queueIngest;
  R.queueIngest = function (id) {
    const prior = R.getIngest(id);
    const alreadyOpen = !!(prior && prior.jobRo); // re-entry: RO was inserted on a prior call
    const res = _queueIngest.call(R, id);
    if (!alreadyOpen && res && res.jobRo) {
      const job = R.jobs.find((j) => j.ro === res.jobRo);
      if (job) push('queueIngest insert', () => window.sb.from(TABLE).insert(jobToRow(job)));
      // Ingestion also creates/links the owning customer via the module-internal
      // addCustomer + linkVehicleToCustomer (both bypass the customer wrappers below),
      // so persist that customer document here too — otherwise it lives only in local
      // storage and gets wiped when the DB-authoritative hydrate runs on the next load.
      const cust = R.customerOfRo(res.jobRo);
      if (cust && cust._id) upsertCustomerDoc(cust, 'queueIngest customer upsert');
    }
    return res;
  };

  // The "Advance" button calls advanceJob, which mutates stage directly and — at
  // the final stage — calls the internal closeRO, bypassing the setStage/closeRO
  // wrappers. Persist both outcomes: a stage advance -> UPDATE stage; a last-stage
  // advance (the job leaves the board) -> UPDATE is_closed = true.
  const _advanceJob = R.advanceJob;
  R.advanceJob = function (ro) {
    const existedBefore = R.jobs.some((j) => j.ro === ro);
    const ret = _advanceJob.call(R, ro);
    if (ret && ret.id) {
      push('advanceJob stage', () => window.sb.from(TABLE).update({ stage: ret.id }).eq('ro_code', ro));
    } else if (existedBefore && !R.jobs.some((j) => j.ro === ro)) {
      push('advanceJob close', () => window.sb.from(TABLE).update({ is_closed: true }).eq('ro_code', ro));
    }
    return ret;
  };

  /* ---- customer write-through (document model, table `customers`) ---- */

  const _addCustomer = R.addCustomer;
  R.addCustomer = function (data) {
    const c = _addCustomer.call(R, data);
    if (c && c._id) upsertCustomerDoc(c, 'addCustomer upsert');
    return c;
  };

  const _updateCustomer = R.updateCustomer;
  R.updateCustomer = function (id, patch) {
    const c = _updateCustomer.call(R, id, patch);
    if (c) push('updateCustomer update', () => window.sb.from(CUST_TABLE).update({ name: c.name, data: c }).eq('client_id', id));
    return c;
  };

  const _deleteCustomer = R.deleteCustomer;
  R.deleteCustomer = function (id) {
    const ok = _deleteCustomer.call(R, id);
    if (ok) push('deleteCustomer delete', () => window.sb.from(CUST_TABLE).delete().eq('client_id', id));
    return ok;
  };

  // addComm, archiveCustomer, unarchiveCustomer and every vehicle mutator change the
  // customer through the module-INTERNAL updateCustomer, which never reaches the
  // window.RECON.updateCustomer wrapper above (the same closure-bypass as jobs'
  // advanceJob/queueIngest). So "they route through updateCustomer, therefore they
  // persist for free" does NOT hold under this architecture — each needs its own
  // write-through. They all take the customer id as their first argument, so a single
  // generic wrapper covers them: run the original, then UPDATE the resulting document.
  ['addComm', 'archiveCustomer', 'unarchiveCustomer', 'addVehicle', 'selectVehicle', 'updateVehicle', 'removeVehicle'].forEach((name) => {
    const orig = R[name];
    if (typeof orig !== 'function') return;
    R[name] = function (id) {
      const ret = orig.apply(R, arguments);
      updateCustomerDoc(id, name + ' -> customer update');
      return ret;
    };
  });

  /* ---- auth surface used by the app's login gate ---- */

  window.reconAuth = {
    getSession: () => window.sb.auth.getSession(),
    signIn: (email, pw) => window.sb.auth.signInWithPassword({ email: email, password: pw }),
    signOut: () => window.sb.auth.signOut(),
  };
})();
