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
  const set = (key) => (e) => { setF(p => ({ ...p, [key]: e.target.value })); setSaved(false); };

  const save = () => {
    R.updateSettings({
      rateLabor: +f.rateLabor || 0, rateRefinish: +f.rateRefinish || 0, ratePaint: +f.ratePaint || 0,
      rateMaterials: +f.rateMaterials || 0, rateFrame: +f.rateFrame || 0, rateMech: +f.rateMech || 0,
      taxRate: +f.taxRate || 0, gpTarget: +f.gpTarget || 0,
      salesGoal: Math.round(+f.salesGoal || 0), gpGoal: Math.round(+f.gpGoal || 0),
      shopName: (f.shopName || '').trim() || 'RECON', estimator: (f.estimator || '').trim() || 'Estimator',
    });
    reconRefresh(); setSaved(true); reconToast('Settings saved');
  };
  const reset = () => { R.resetSettings(); setF({ ...R.getSettings() }); reconRefresh(); setSaved(true); reconToast('Settings reset to defaults'); };

  return (
    <div className="page">
      <div className="sec-head">
        <h2>Settings</h2>
        <span className="hint">Shop defaults that drive estimates, margins, and daily goals</span>
        <div className="set-head-actions">
          <button className="btn-flat" onClick={reset}>Reset to defaults</button>
          <button className="btn-primary" onClick={save} disabled={saved}>{saved ? 'Saved' : 'Save changes'}</button>
        </div>
      </div>

      <div className="set-grid">
        {/* Labor rates */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="wrench" size={15} /><span>Labor rates</span><em>per flat-rate hour</em></div>
          <SetRow label="Body labor" hint="R&I and repair operations" prefix="$" suffix="/hr" value={f.rateLabor} onChange={set('rateLabor')} />
          <SetRow label="Paint" hint="Refinish paint & coatings" prefix="$" suffix="/hr" value={f.ratePaint} onChange={set('ratePaint')} />
          <SetRow label="Materials" hint="Shop supplies & consumables" prefix="$" suffix="/hr" value={f.rateMaterials} onChange={set('rateMaterials')} />
          <SetRow label="Frame / structural" prefix="$" suffix="/hr" value={f.rateFrame} onChange={set('rateFrame')} />
          <SetRow label="Mechanical" prefix="$" suffix="/hr" value={f.rateMech} onChange={set('rateMech')} />
        </div>

        {/* Tax & margin */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="trend" size={15} /><span>Tax &amp; margin</span><em>applied to new estimates</em></div>
          <SetRow label="Sales tax" hint="Charged on parts & materials" suffix="%" step={0.1} value={f.taxRate} onChange={set('taxRate')} />
          <SetRow label="GP margin target" hint="Goal line on the estimate sheet" suffix="%" step={0.5} value={f.gpTarget} onChange={set('gpTarget')} />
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

        {/* Shop */}
        <div className="card set-card">
          <div className="set-card-h"><Icon name="users" size={15} /><span>Shop &amp; estimator</span></div>
          <SetRow label="Shop name" type="text" mono={false} value={f.shopName} onChange={set('shopName')} />
          <SetRow label="Estimator" hint="Shown in the sidebar & on emails" type="text" mono={false} value={f.estimator} onChange={set('estimator')} />
        </div>
      </div>
    </div>
  );
}

window.SettingsView = SettingsView;
