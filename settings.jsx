/* ============ RECON — Shop Settings ============ */

function SetRow({ label, hint, prefix, suffix, value, onChange, step = 1, type = 'number', mono = true }) {
  return (
    <label className="set-row">
      <div className="set-row-l">
        <span className="set-label">{label}</span>
        {hint && <span className="set-hint">{hint}</span>}
      </div>
      <div className="set-field">
        {prefix && <span className="set-affix">{prefix}</span>}
        <input className={'set-input' + (mono ? ' mono' : '')} type={type} step={step} value={value} onChange={onChange} />
        {suffix && <span className="set-affix suf">{suffix}</span>}
      </div>
    </label>
  );
}

function SettingsView() {
  const R = window.RECON;
  const [f, setF] = React.useState(() => ({ ...R.getSettings() }));
  const [saved, setSaved] = React.useState(true);
  const [confirmReset, setConfirmReset] = React.useState(false);
  const set = (key) => (e) => { setF(p => ({ ...p, [key]: e.target.value })); setSaved(false); };
  const toggleNotify = () => {
    if (f.notifyStale) { setF(p => ({ ...p, notifyStale: false })); setSaved(false); return; }
    R.requestStaleNotify().then(res => {
      if (res === 'granted') { setF(p => ({ ...p, notifyStale: true })); setSaved(false); }
      else if (res === 'denied') reconToast('Notifications are blocked — enable them for this site in your browser');
      else if (res === 'unsupported') reconToast('This browser doesn\u2019t support notifications');
      else reconToast('Allow notifications to turn this on');
    });
  };

  const save = () => {
    R.updateSettings({
      rateLabor: +f.rateLabor || 0, rateRefinish: +f.rateRefinish || 0, ratePaint: +f.ratePaint || 0,
      rateMaterials: +f.rateMaterials || 0, rateFrame: +f.rateFrame || 0, rateMech: +f.rateMech || 0,
      laborCost: +f.laborCost || 0,
      staleDays: Math.max(1, Math.round(+f.staleDays || 4)), notifyStale: !!f.notifyStale,
      materialsMode: f.materialsMode === 'pct' ? 'pct' : 'hr', rateMaterialsPct: +f.rateMaterialsPct || 0,
      taxRate: +f.taxRate || 0, gpTarget: +f.gpTarget || 0, partsCostPct: Math.min(95, Math.max(5, Math.round(+f.partsCostPct || 62))),
      salesGoal: Math.round(+f.salesGoal || 0), gpGoal: Math.round(+f.gpGoal || 0),
      shopName: (f.shopName || '').trim() || 'RECON', estimator: (f.estimator || '').trim() || 'Estimator',
      cpGrossPct: +f.cpGrossPct || 65, cpSuppliesPct: +f.cpSuppliesPct || 10,
      cpCommissionPct: +f.cpCommissionPct || 10, cpPayoutPct: +f.cpPayoutPct || 70,
    });
    if (R.maybeNotifyStale) R.maybeNotifyStale();
    reconRefresh(); setSaved(true); reconToast('Settings saved');
  };
  const doReset = () => {
    const prev = { ...R.getSettings() };
    R.resetSettings(); setF({ ...R.getSettings() }); reconRefresh(); setSaved(true); setConfirmReset(false);
    reconToastUndo('Settings reset to defaults', () => { R.updateSettings(prev); setF({ ...R.getSettings() }); reconRefresh(); setSaved(true); });
  };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Settings</h2>
        <span className="hint">Shop defaults that drive estimates, margins, and daily goals</span>
        <div className="set-head-actions">
          <button className="btn-flat" onClick={() => setConfirmReset(true)}>Reset to defaults</button>
          <button className="btn-primary" onClick={save} disabled={saved}>{saved ? 'Saved' : 'Save changes'}</button>
        </div>
      </div>

      <div className="set-grid">
        {/* Labor rates */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="wrench" size={15} /><span>Labor rates</span><em>per flat-rate hour</em></div>
          <SetRow label="Body labor" hint="R&I and repair operations" prefix="$" suffix="/hr" value={f.rateLabor} onChange={set('rateLabor')} />
          <SetRow label="Refinish labor" hint="Refinish/blend labor operations" prefix="$" suffix="/hr" value={f.rateRefinish} onChange={set('rateRefinish')} />
          <SetRow label="Labor cost" hint="Technician cost removed per hour — the rest is gross profit" prefix="$" suffix="/hr" value={f.laborCost} onChange={set('laborCost')} />
          <SetRow label="Paint" hint="Refinish paint & coatings" prefix="$" suffix="/hr" value={f.ratePaint} onChange={set('ratePaint')} />
          <label className="set-row">
            <div className="set-row-l">
              <span className="set-label">Materials</span>
              <span className="set-hint">Shop supplies & consumables</span>
            </div>
            <div className="set-field">
              <div className="mat-toggle" role="group" aria-label="Materials rate mode">
                <button type="button" className={f.materialsMode === 'pct' ? '' : 'on'} onClick={() => { setF(p => ({ ...p, materialsMode: 'hr' })); setSaved(false); }}>$/hr</button>
                <button type="button" className={f.materialsMode === 'pct' ? 'on' : ''} onClick={() => { setF(p => ({ ...p, materialsMode: 'pct' })); setSaved(false); }}>%</button>
              </div>
              {f.materialsMode === 'pct'
                ? <><input className="set-input mono" type="number" step={0.5} value={f.rateMaterialsPct} onChange={set('rateMaterialsPct')} /><span className="set-affix suf">% of labor</span></>
                : <><span className="set-affix">$</span><input className="set-input mono" type="number" step={1} value={f.rateMaterials} onChange={set('rateMaterials')} /><span className="set-affix suf">/hr</span></>}
            </div>
          </label>
          <SetRow label="Frame / structural" prefix="$" suffix="/hr" value={f.rateFrame} onChange={set('rateFrame')} />
          <SetRow label="Mechanical" prefix="$" suffix="/hr" value={f.rateMech} onChange={set('rateMech')} />
        </div>

        {/* Tax & margin */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="trend" size={15} /><span>Tax &amp; margin</span><em>applied to new estimates</em></div>
          <SetRow label="Sales tax" hint="Charged on parts only" suffix="%" step={0.1} value={f.taxRate} onChange={set('taxRate')} />
          <SetRow label="GP margin target" hint="Goal line on the estimate sheet" suffix="%" step={0.5} value={f.gpTarget} onChange={set('gpTarget')} />
          <SetRow label="Imported parts cost" hint="Assumed part cost when an imported estimate lists only a sale price — drives parts GP" suffix="% of sale" step={1} value={f.partsCostPct} onChange={set('partsCostPct')} />
          <div className="set-note">
            <Icon name="alert" size={13} />
            <span>Rate changes apply to newly generated estimates. Saved estimates keep their original rates until edited.</span>
          </div>
        </div>

        {/* Daily goals */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="target" size={15} /><span>Daily goals</span><em>dashboard & reports</em></div>
          <SetRow label="Sales goal" hint="Target closed sales per day" prefix="$" step={500} value={f.salesGoal} onChange={set('salesGoal')} />
          <SetRow label="Gross profit goal" hint="Target GP per day" prefix="$" step={250} value={f.gpGoal} onChange={set('gpGoal')} />
        </div>

        {/* Customer pay tracker */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="invoice" size={15} /><span>Customer pay tracker</span><em>estimates &amp; commission</em></div>
          <SetRow label="Gross on open labor" hint="Est. gross balance = this % of open RO labor + current gross" suffix="%" step={1} value={f.cpGrossPct} onChange={set('cpGrossPct')} />
          <SetRow label="Shop supplies" hint="Auto-added per RO as % of labor" suffix="%" step={1} value={f.cpSuppliesPct} onChange={set('cpSuppliesPct')} />
          <SetRow label="Commission" hint="% of gross" suffix="%" step={1} value={f.cpCommissionPct} onChange={set('cpCommissionPct')} />
          <SetRow label="Payout factor" hint="Rough gross-from-sales adjustment on the pool" suffix="%" step={5} value={f.cpPayoutPct} onChange={set('cpPayoutPct')} />
        </div>

        {/* Follow-up alerts */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="clock" size={15} /><span>Follow-up alerts</span><em>stale-job nudges</em></div>
          <SetRow label="Stale after" hint="Flag a job with no activity for this many days" suffix="days" step={1} value={f.staleDays} onChange={set('staleDays')} />
          <label className="set-row">
            <div className="set-row-l">
              <span className="set-label">Browser notifications</span>
              <span className="set-hint">{R.notifyPermission && R.notifyPermission() === 'denied' ? 'Blocked — allow notifications for this site in your browser' : 'Alert me when a job first goes stale'}</span>
            </div>
            <div className="set-field">
              <div className="mat-toggle" role="group" aria-label="Browser notifications">
                <button type="button" className={f.notifyStale ? '' : 'on'} onClick={() => { if (f.notifyStale) toggleNotify(); }}>Off</button>
                <button type="button" className={f.notifyStale ? 'on' : ''} onClick={() => { if (!f.notifyStale) toggleNotify(); }}>On</button>
              </div>
            </div>
          </label>
          <div className="set-note">
            <Icon name="alert" size={13} />
            <span>Nudges always appear on the dashboard and the board&rsquo;s &ldquo;Stale&rdquo; filter. Browser notifications also alert you when Recon is open in a background tab.</span>
          </div>
        </div>

        {/* Shop */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="users" size={15} /><span>Shop &amp; estimator</span></div>
          <SetRow label="Shop name" type="text" mono={false} value={f.shopName} onChange={set('shopName')} />
          <SetRow label="Estimator" hint="Shown in the sidebar & on emails" type="text" mono={false} value={f.estimator} onChange={set('estimator')} />
        </div>
      </div>
      {confirmReset &&
        <Modal title="Reset all settings to defaults?" sub="This overwrites your customized shop configuration" accent="settings" width={460} onClose={() => setConfirmReset(false)}
          footer={<><button className="btn-flat" onClick={() => setConfirmReset(false)}>Cancel</button><button className="btn-danger" onClick={doReset}>Reset to defaults</button></>}>
          <div className="field-label" style={{ marginBottom: 8 }}>The following are returned to Recon defaults:</div>
          <ul className="set-reset-list">
            <li>Shop name &amp; estimator</li>
            <li>All labor, refinish, paint, frame &amp; mechanical rates</li>
            <li>Materials, tax rate, parts-cost % &amp; GP target</li>
            <li>Daily sales &amp; gross-profit goals</li>
            <li>CP Tracker split percentages</li>
          </ul>
          <div className="cm-secure"><Icon name="sync" size={13} />You can undo this from the toast right after resetting.</div>
        </Modal>}
    </div>
  );
}

window.SettingsView = SettingsView;
