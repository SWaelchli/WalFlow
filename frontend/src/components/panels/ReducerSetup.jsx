import { BoltIcon, CrossIcon, SwapIcon, WarningIcon } from '../symbols/IconLibrary';
import React from 'react';
import {
  DEFAULT_REDUCER_STANDARD,
  CUSTOM_REDUCER_STANDARD,
  normalizeReducerStandard,
  getReducerStandardOptions,
  getReducerDataset,
  getLargeEndDns,
  getSmallEndDns,
  findReducerEntry,
  coneAngleFromGeometry,
  getEdgePipeClass,
  resolveBore,
  endScheduleStandard,
  classReducerOptions,
  formatDnOption
} from '../../utils/reducer_catalog';
import {
  getScheduleStandardOptions,
  getScheduleStandardName,
  listSchedules,
  equivalentSchedule,
  defaultScheduleFor,
  scheduleLabel,
  classReducerCodes
} from '../../utils/pipe_schedules';
import { mToIn } from '../../utils/converters';

/**
 * Inspector fields of a reducer / expander (standard, sizes, geometry). `ctx` carries the helpers of the
 * SetupPanel it belongs to: its field label and draft/commit handling, the unit system and the pipe data.
 */
export default function ReducerSetup({ ctx }) {
  const {
    allEdges, availablePipeClasses, fieldId, effectiveData, handleDraftChange, id, isImperial, localDrafts, onUpdate,
    reducerNotice, reducerStandards, scheduleStandards, renderLabel, setReducerNotice, smallLengthToM, validateAndCommit,
  } = ctx;
  return (() => {
            const isCustom = effectiveData.standard === CUSTOM_REDUCER_STANDARD;
            const reducerType = effectiveData.reducer_type || 'concentric';
            const dnLarge = Number(effectiveData.dn_large || 80);
            const dnSmall = Number(effectiveData.dn_small || 50);
            const isExpanding = effectiveData.orientation === 'expanding'; // Small -> Large

            // Catalog standard (from the fitting catalog API)
            const standardOptions = getReducerStandardOptions(reducerStandards);
            const standardCode = isCustom ? DEFAULT_REDUCER_STANDARD : normalizeReducerStandard(effectiveData.standard);
            const standardName = standardOptions.find(o => o.code === standardCode)?.name || standardCode;
            const dataset = getReducerDataset(standardCode, standardOptions);
            const scheduleOptions = getScheduleStandardOptions(scheduleStandards);

            // Find connected inlet and outlet pipe edges and their pipe classes
            const connectedInletEdge = allEdges.find(e => e.target === id && (e.targetHandle === 'inlet-0' || !e.targetHandle));
            const connectedOutletEdge = allEdges.find(e => e.source === id && (e.sourceHandle === 'outlet-0' || !e.sourceHandle));
            const inletClass = getEdgePipeClass(connectedInletEdge, availablePipeClasses);
            const outletClass = getEdgePipeClass(connectedOutletEdge, availablePipeClasses);
            const lineClass = inletClass || outletClass;
            // The line's pipe class allows its reducer catalogs only (first = default)
            const lineReducerCodes = classReducerCodes(lineClass).map(normalizeReducerStandard);
            const classReducerStandard = lineReducerCodes[0] || null;
            const classStandardMismatch = !isCustom && lineReducerCodes.length > 0 && !lineReducerCodes.includes(standardCode);
            const selectableStandards = classReducerOptions(lineClass, standardOptions);
            const classStandardName = standardOptions.find(o => o.code === classReducerStandard)?.name || classReducerStandard;

            const pipeInletDn = Number(connectedInletEdge?.data?.standardDn) || null;
            const pipeOutletDn = Number(connectedOutletEdge?.data?.standardDn) || null;
            const pipeInletDiameterM = connectedInletEdge?.data?.diameter_m;
            const pipeOutletDiameterM = connectedOutletEdge?.data?.diameter_m;

            // Large end sits on the inlet when reducing, on the outlet when expanding
            const largeClass = isExpanding ? outletClass : inletClass;
            const smallClass = isExpanding ? inletClass : outletClass;
            // Each end reads its walls from the catalog of its line's pipe class size, else the one matching the reducer standard
            const largeScheduleStd = endScheduleStandard(largeClass, standardCode, scheduleOptions, dnLarge);
            const smallScheduleStd = endScheduleStandard(smallClass, standardCode, scheduleOptions, dnSmall);
            const schLarge = effectiveData.sch_large || defaultScheduleFor(largeScheduleStd);
            const schSmall = effectiveData.sch_small || defaultScheduleFor(smallScheduleStd);
            const largeBore = resolveBore(dnLarge, schLarge, largeClass, largeScheduleStd, scheduleOptions);
            const smallBore = resolveBore(dnSmall, schSmall, smallClass, smallScheduleStd, scheduleOptions);
            const largeSchFromClass = !!(largeBore && largeClass && largeBore.source === largeClass.code);
            const smallSchFromClass = !!(smallBore && smallClass && smallBore.source === smallClass.code);

            const activeEntry = findReducerEntry(dataset, dnLarge, dnSmall);
            const lengthMm = Number(effectiveData.length_m || 0.089) * 1000;
            const coneAngleDeg = Number(effectiveData.cone_angle_deg || 18.2);

            // The bores the solver actually uses
            const dInMeters = Number(effectiveData.diameter_in_m || 0.07792);
            const dOutMeters = Number(effectiveData.diameter_out_m || 0.05248);

            const hasInletMismatch = pipeInletDiameterM && Math.abs(pipeInletDiameterM - dInMeters) > 0.0015;
            const hasOutletMismatch = pipeOutletDiameterM && Math.abs(pipeOutletDiameterM - dOutMeters) > 0.0015;

            const showNotice = (kind, text) => setReducerNotice({ nodeId: id, kind, text });

            // Builds a consistent geometry update; refuses to guess when a bore is unknown.
            const applySizes = ({ dl, ds, sl = schLarge, ss = schSmall, expanding = isExpanding, std = standardCode }) => {
              const lClass = expanding ? outletClass : inletClass;
              const sClass = expanding ? inletClass : outletClass;
              const stdDataset = getReducerDataset(std, standardOptions);
              const stdName = standardOptions.find(o => o.code === std)?.name || std;
              const entry = findReducerEntry(stdDataset, dl, ds);
              // A schedule of the other standard (e.g. ASME STD on a DIN EN reducer) maps to its counterpart
              const lStd = endScheduleStandard(lClass, std, scheduleOptions, dl);
              const sStd = endScheduleStandard(sClass, std, scheduleOptions, ds);
              sl = equivalentSchedule(sl, lStd, dl, scheduleOptions) || sl;
              ss = equivalentSchedule(ss, sStd, ds, scheduleOptions) || ss;
              const lBore = resolveBore(dl, sl, lClass, lStd, scheduleOptions);
              const sBore = resolveBore(ds, ss, sClass, sStd, scheduleOptions);

              const missing = [];
              if (!lBore) missing.push(`DN${dl} ${scheduleLabel(sl)}`);
              if (!sBore) missing.push(`DN${ds} ${scheduleLabel(ss)}`);
              if (missing.length > 0) {
                showNotice('error', `No bore data for ${missing.join(' and ')}. Choose a listed schedule, assign a pipe class to the line, or switch to Custom dimensions.`);
                return;
              }

              const newLengthMm = entry ? Number(entry.length_mm) : lengthMm;
              const newCone = entry ? Number(entry.cone_angle_deg) : coneAngleFromGeometry(lBore.id_mm, sBore.id_mm, newLengthMm);

              onUpdate(id, {
                standard: std,
                dn_large: dl,
                nps_large: lBore.nps || '',
                dn_small: ds,
                nps_small: sBore.nps || '',
                sch_large: lBore.sch,
                sch_small: sBore.sch,
                orientation: expanding ? 'expanding' : 'reducing',
                length_m: newLengthMm / 1000.0,
                cone_angle_deg: Number(newCone.toFixed(2)),
                diameter_in_m: (expanding ? sBore.id_mm : lBore.id_mm) / 1000.0,
                diameter_out_m: (expanding ? lBore.id_mm : sBore.id_mm) / 1000.0,
              });

              if (entry) {
                setReducerNotice(null);
              } else {
                showNotice('warning', `DN${dl} × DN${ds} is not listed in ${stdName}. Length kept at ${newLengthMm.toFixed(0)} mm; cone angle derived from the bores.`);
              }
            };

            const handleAutoInheritFromLines = () => {
              if (!connectedInletEdge && !connectedOutletEdge) {
                showNotice('error', 'No pipe lines are connected to the inlet or outlet port.');
                return;
              }
              const missingDn = [];
              if (connectedInletEdge && !pipeInletDn) missingDn.push('inlet');
              if (connectedOutletEdge && !pipeOutletDn) missingDn.push('outlet');
              if (missingDn.length > 0) {
                showNotice('error', missingDn.length > 1
                ? 'The inlet and outlet lines have no nominal size (DN). Select a pipe class size or schedule preset on each line first.'
                : `The ${missingDn[0]} line has no nominal size (DN). Select a pipe class size or schedule preset on the line first.`);
                return;
              }

              // An open port keeps the reducer's current size on that side
              const dnIn = pipeInletDn || (isExpanding ? dnSmall : dnLarge);
              const dnOut = pipeOutletDn || (isExpanding ? dnLarge : dnSmall);
              if (dnIn === dnOut) {
                showNotice('error', `Both ends resolve to DN${dnIn}; a reducer needs two different sizes.`);
                return;
              }
              const schIn = connectedInletEdge?.data?.standardSch || (isExpanding ? schSmall : schLarge);
              const schOut = connectedOutletEdge?.data?.standardSch || (isExpanding ? schLarge : schSmall);
              const expanding = dnIn < dnOut;

              applySizes({
                dl: expanding ? dnOut : dnIn,
                ds: expanding ? dnIn : dnOut,
                sl: expanding ? schOut : schIn,
                ss: expanding ? schIn : schOut,
                expanding,
                std: classStandardMismatch ? classReducerStandard : standardCode,
              });
            };

            const handleLargeDnChange = (newDnLarge) => {
              const dl = Number(newDnLarge);
              const smalls = getSmallEndDns(dataset, dl);
              const ds = smalls.includes(dnSmall) ? dnSmall : (smalls[0] || dnSmall);
              applySizes({ dl, ds });
            };

            const handleStandardChange = (newStandard) => {
              if (newStandard === CUSTOM_REDUCER_STANDARD) {
                setReducerNotice(null);
                onUpdate(id, { standard: CUSTOM_REDUCER_STANDARD });
                return;
              }
              const newDataset = getReducerDataset(newStandard, standardOptions);
              let dl = dnLarge;
              let ds = dnSmall;
              if (!findReducerEntry(newDataset, dl, ds)) {
                const larges = getLargeEndDns(newDataset);
                dl = larges.includes(dnLarge) ? dnLarge : (larges.find(d => d >= dnLarge) || larges[larges.length - 1]);
                const smalls = getSmallEndDns(newDataset, dl);
                ds = smalls.includes(dnSmall) ? dnSmall : smalls[0];
              }
              applySizes({ dl, ds, std: newStandard });
            };

            const availableLargeDNs = getLargeEndDns(dataset);
            if (!availableLargeDNs.includes(dnLarge)) availableLargeDNs.push(dnLarge);
            const availableSmallDNs = getSmallEndDns(dataset, dnLarge);
            if (!availableSmallDNs.includes(dnSmall)) availableSmallDNs.push(dnSmall);
            const dnLabel = (dn, end) => {
              const entry = dataset.find(r => Number(r[`dn_${end}`]) === dn);
              return formatDnOption(dn, entry?.[`nps_${end}`]);
            };
            // Designations of the end's schedule standard; an unlisted stored value stays visible
            const scheduleChoices = (current, dn, std) => {
              const listed = listSchedules(dn, std, scheduleOptions);
              return listed.includes(current) ? listed : [current, ...listed];
            };
            const largeScheduleName = getScheduleStandardName(largeScheduleStd, scheduleOptions);
            const smallScheduleName = getScheduleStandardName(smallScheduleStd, scheduleOptions);
            const notice = reducerNotice?.nodeId === id ? reducerNotice : null;

            const betaRatio = Math.min(dInMeters, dOutMeters) / Math.max(1e-6, Math.max(dInMeters, dOutMeters));

            return (
              <>
                {/* Auto-Detect from Lines Action Card */}
                {(connectedInletEdge || connectedOutletEdge) && (
                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-surface-muted)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-brand-ink)' }}>
                        Connected Lines Spec
                      </span>
                      <button
                        type="button"
                        onClick={handleAutoInheritFromLines}
                        className="btn-secondary"
                        style={{ height: '22px', padding: '0 8px', fontSize: 'var(--fs-xs)', fontWeight: '700', gap: '4px' }}
                        title="Match reducer sizes, schedules and fitting standard to the connected lines"
                      >
                        <BoltIcon size={10} /> Auto-Detect Sizes
                      </button>
                    </div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Inlet: {connectedInletEdge ? `${pipeInletDn ? `DN${pipeInletDn}` : 'No DN'} (${connectedInletEdge.data?.pipe_class_code || 'Custom'})` : 'Open'}</span>
                      <span>Outlet: {connectedOutletEdge ? `${pipeOutletDn ? `DN${pipeOutletDn}` : 'No DN'} (${connectedOutletEdge.data?.pipe_class_code || 'Custom'})` : 'Open'}</span>
                    </div>
                  </div>
                )}

                {/* Inline result of the last size action (replaces blocking alerts) */}
                {notice && (
                  <div
                    role={notice.kind === 'error' ? 'alert' : 'status'}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      backgroundColor: notice.kind === 'error' ? 'var(--color-danger-tint)' : 'var(--color-warning-bg)',
                      border: `1px solid ${notice.kind === 'error' ? 'var(--color-danger-border)' : 'var(--color-warning-border)'}`,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '6px',
                      fontSize: 'var(--fs-xs)',
                      color: notice.kind === 'error' ? 'var(--color-danger-text)' : 'var(--color-warning-text-strong)'
                    }}
                  >
                    <WarningIcon size={12} style={{ flexShrink: 0, marginTop: '1px' }} />
                    <span style={{ flex: 1 }}>{notice.text}</span>
                    <button
                      type="button"
                      onClick={() => setReducerNotice(null)}
                      aria-label="Dismiss message"
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0, display: 'inline-flex' }}
                    >
                      <CrossIcon size={10} />
                    </button>
                  </div>
                )}

                {/* Pipe class prescribes a different fitting standard */}
                {classStandardMismatch && (
                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-surface-muted)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    fontSize: 'var(--fs-xs)',
                    color: 'var(--color-text-primary)'
                  }}>
                    <span>
                      Pipe class <strong>{lineClass.code}</strong> specifies <strong>{classStandardName}</strong>; this reducer uses <strong>{standardName}</strong>.
                    </span>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleStandardChange(classReducerStandard)}
                      style={{ alignSelf: 'flex-start', height: '22px', padding: '0 8px', fontSize: 'var(--fs-xs)', fontWeight: '700' }}
                    >
                      Use {classStandardName}
                    </button>
                  </div>
                )}

                {/* Size Mismatch Warning Alert */}
                {(hasInletMismatch || hasOutletMismatch) && (
                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-warning-bg)',
                    border: '1px solid var(--color-warning-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <WarningIcon size={12} color="var(--color-warning-text-strong)" />
                      <strong style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text-strong)' }}>Pipe Size Mismatch Detected</strong>
                    </div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text)' }}>
                      {hasInletMismatch && <div>• Inlet: Pipe is {(pipeInletDiameterM * 1000).toFixed(1)}mm vs Reducer {(dInMeters * 1000).toFixed(1)}mm</div>}
                      {hasOutletMismatch && <div>• Outlet: Pipe is {(pipeOutletDiameterM * 1000).toFixed(1)}mm vs Reducer {(dOutMeters * 1000).toFixed(1)}mm</div>}
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoInheritFromLines}
                      style={{
                        marginTop: '4px',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        border: '1px solid var(--color-warning-text)',
                        backgroundColor: 'var(--color-warning-text)',
                        color: 'var(--color-surface)',
                        fontSize: 'var(--fs-xs)',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      Fix to Connected Line Sizes
                    </button>
                  </div>
                )}

                <div>
                  {renderLabel('Dimensional Standard', 'standard')}
                  <select
                    id={fieldId('standard')}
                    className="form-select"
                    style={{ width: '100%', height: '32px', fontSize: 'var(--fs-xs)' }}
                    value={isCustom ? CUSTOM_REDUCER_STANDARD : standardCode}
                    onChange={(e) => handleStandardChange(e.target.value)}
                  >
                    {selectableStandards.map(o => (
                      <option key={o.code} value={o.code}>
                        {o.name}{lineReducerCodes.includes(o.code) ? ' (pipe class)' : ''}
                      </option>
                    ))}
                    {!isCustom && !selectableStandards.some(o => o.code === standardCode) && (
                      <option value={standardCode}>
                        {standardOptions.find(o => o.code === standardCode)?.name || standardCode}
                        {standardOptions.some(o => o.code === standardCode) ? ' (not in pipe class)' : ' (not in catalog)'}
                      </option>
                    )}
                    <option value={CUSTOM_REDUCER_STANDARD}>Custom / Manual Dimensions</option>
                  </select>
                </div>

                <div>
                  {renderLabel('Reducer Type', 'reducer_type')}
                  <select
                    id={fieldId('reducer_type')}
                    className="form-select"
                    style={{ width: '100%', height: '32px', fontSize: 'var(--fs-xs)' }}
                    value={reducerType}
                    onChange={(e) => onUpdate(id, { reducer_type: e.target.value })}
                  >
                    <option value="concentric">Concentric (Symmetrical)</option>
                    <option value="eccentric">Eccentric (Flat-on-Top / Suction)</option>
                  </select>
                </div>


                {!isCustom ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--color-surface-hover)', padding: '6px 8px', borderRadius: '4px', border: '1px solid var(--color-border)' }}>
                      <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '600', color: 'var(--color-text-primary)' }}>
                        Flow: {isExpanding ? 'Expander (Small → Large)' : 'Reducer (Large → Small)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => applySizes({ dl: dnLarge, ds: dnSmall, expanding: !isExpanding })}
                        style={{ fontSize: 'var(--fs-xs)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--color-border)', background: 'var(--color-surface)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        title="Flip flow orientation between reducing and expanding"
                      >
                        <SwapIcon size={12} /> Invert
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label htmlFor={fieldId('reducer_large_nps')} style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', fontWeight: '700' }}>Large end (NPS)</label>
                        <select
                          id={fieldId('reducer_large_nps')}
                          className="form-select"
                          style={{ width: '100%', height: '30px', fontSize: 'var(--fs-xs)' }}
                          value={dnLarge}
                          onChange={(e) => handleLargeDnChange(e.target.value)}
                        >
                          {availableLargeDNs.map(dn => (
                            <option key={dn} value={dn}>{dnLabel(dn, 'large')}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor={fieldId('reducer_small_nps')} style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', fontWeight: '700' }}>Small end (NPS)</label>
                        <select
                          id={fieldId('reducer_small_nps')}
                          className="form-select"
                          style={{ width: '100%', height: '30px', fontSize: 'var(--fs-xs)' }}
                          value={dnSmall}
                          onChange={(e) => applySizes({ dl: dnLarge, ds: Number(e.target.value) })}
                        >
                          {availableSmallDNs.map(dn => (
                            <option key={dn} value={dn}>{dnLabel(dn, 'small')}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label htmlFor={fieldId('reducer_large_schedule')} style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', fontWeight: '700' }}>Large schedule</label>
                        <select
                          id={fieldId('reducer_large_schedule')}
                          className="form-select"
                          style={{ width: '100%', height: '30px', fontSize: 'var(--fs-xs)' }}
                          value={schLarge}
                          disabled={largeSchFromClass}
                          title={largeSchFromClass ? `Wall thickness taken from pipe class ${largeClass.code}` : undefined}
                          onChange={(e) => applySizes({ dl: dnLarge, ds: dnSmall, sl: e.target.value })}
                        >
                          {scheduleChoices(schLarge, dnLarge, largeScheduleStd).map(s => (
                            <option key={s} value={s}>{scheduleLabel(s)}</option>
                          ))}
                        </select>
                        {largeSchFromClass && (
                          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', marginTop: '2px' }}>From {largeClass.code}</div>
                        )}
                      </div>

                      <div>
                        <label htmlFor={fieldId('reducer_small_schedule')} style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', fontWeight: '700' }}>Small schedule</label>
                        <select
                          id={fieldId('reducer_small_schedule')}
                          className="form-select"
                          style={{ width: '100%', height: '30px', fontSize: 'var(--fs-xs)' }}
                          value={schSmall}
                          disabled={smallSchFromClass}
                          title={smallSchFromClass ? `Wall thickness taken from pipe class ${smallClass.code}` : undefined}
                          onChange={(e) => applySizes({ dl: dnLarge, ds: dnSmall, ss: e.target.value })}
                        >
                          {scheduleChoices(schSmall, dnSmall, smallScheduleStd).map(s => (
                            <option key={s} value={s}>{scheduleLabel(s)}</option>
                          ))}
                        </select>
                        {smallSchFromClass && (
                          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', marginTop: '2px' }}>From {smallClass.code}</div>
                        )}
                      </div>
                    </div>

                    <div style={{ background: 'var(--color-surface-muted)', padding: '8px', borderRadius: '4px', border: '1px solid var(--color-border)', fontSize: 'var(--fs-xs)', color: 'var(--color-text-primary)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <span>Catalog:</span>
                        <strong style={{ color: activeEntry ? 'inherit' : 'var(--color-warning-text)' }}>
                          {activeEntry ? standardName : `Not listed in ${standardName}`}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '3px' }}>
                        <span>Pipe dimensions:</span>
                        <strong style={{ textAlign: 'right' }}>
                          {largeScheduleName === smallScheduleName ? largeScheduleName : `${largeScheduleName} / ${smallScheduleName}`}
                        </strong>
                      </div>
                      {(!largeBore || !smallBore) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-danger-text)', marginBottom: '3px' }}>
                          <WarningIcon size={10} />
                          <span>No bore data for {[!largeBore && `DN${dnLarge} Sch ${schLarge}`, !smallBore && `DN${dnSmall} Sch ${schSmall}`].filter(Boolean).join(' and ')}; diameters below are the last valid values.</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <span>Fitting Length (H):</span>
                        <strong>{isImperial ? `${(lengthMm / 25.4).toFixed(2)} in` : `${lengthMm.toFixed(1)} mm`}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <span>Cone Angle (θ):</span>
                        <strong>{coneAngleDeg.toFixed(1)}°</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <span>Inlet ID (D₁):</span>
                        <strong>{isImperial ? `${mToIn(dInMeters)} in` : `${(dInMeters * 1000).toFixed(2)} mm`}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Outlet ID (D₂):</span>
                        <strong>{isImperial ? `${mToIn(dOutMeters)} in` : `${(dOutMeters * 1000).toFixed(2)} mm`}</strong>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      {renderLabel(`Inlet Diameter [${isImperial ? 'in' : 'mm'}]`, 'diameter_in_m')}
                      <input
                        id={fieldId('diameter_in_m')}
                        type="number"
                        step="0.1"
                        className="form-input"
                        style={{ width: '100%' }}
                        value={localDrafts.diameter_in_m !== undefined ? localDrafts.diameter_in_m : (isImperial ? mToIn(effectiveData.diameter_in_m || 0.07792) : (Number(effectiveData.diameter_in_m || 0.07792) * 1000).toFixed(2))}
                        onChange={(e) => handleDraftChange('diameter_in_m', e.target.value)}
                        onBlur={(e) => validateAndCommit('diameter_in_m', e.target.value, true, { toSi: smallLengthToM })}
                      />
                    </div>

                    <div>
                      {renderLabel(`Outlet Diameter [${isImperial ? 'in' : 'mm'}]`, 'diameter_out_m')}
                      <input
                        id={fieldId('diameter_out_m')}
                        type="number"
                        step="0.1"
                        className="form-input"
                        style={{ width: '100%' }}
                        value={localDrafts.diameter_out_m !== undefined ? localDrafts.diameter_out_m : (isImperial ? mToIn(effectiveData.diameter_out_m || 0.05248) : (Number(effectiveData.diameter_out_m || 0.05248) * 1000).toFixed(2))}
                        onChange={(e) => handleDraftChange('diameter_out_m', e.target.value)}
                        onBlur={(e) => validateAndCommit('diameter_out_m', e.target.value, true, { toSi: smallLengthToM })}
                      />
                    </div>

                    <div>
                      {renderLabel(`Transition Length [${isImperial ? 'in' : 'mm'}]`, 'length_m')}
                      <input
                        id={fieldId('length_m')}
                        type="number"
                        step="1.0"
                        className="form-input"
                        style={{ width: '100%' }}
                        value={localDrafts.length_m !== undefined ? localDrafts.length_m : (isImperial ? mToIn(effectiveData.length_m || 0.089, 2) : (Number(effectiveData.length_m || 0.089) * 1000).toFixed(1))}
                        onChange={(e) => handleDraftChange('length_m', e.target.value)}
                        onBlur={(e) => validateAndCommit('length_m', e.target.value, true, { toSi: smallLengthToM })}
                      />
                    </div>

                    <div>
                      {renderLabel('Included Angle (deg)', 'cone_angle_deg')}
                      <input
                        id={fieldId('cone_angle_deg')}
                        type="number"
                        step="0.5"
                        className="form-input"
                        style={{ width: '100%' }}
                        value={localDrafts.cone_angle_deg !== undefined ? localDrafts.cone_angle_deg : Number(effectiveData.cone_angle_deg || 18.2).toFixed(1)}
                        onChange={(e) => handleDraftChange('cone_angle_deg', e.target.value)}
                        onBlur={(e) => validateAndCommit('cone_angle_deg', Number(e.target.value))}
                      />
                    </div>
                  </>
                )}

                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', background: 'var(--color-surface-hover)', padding: '6px', borderRadius: '4px', border: '1px solid var(--color-border)' }}>
                  <span><strong>Hydraulic Ratio (β):</strong> {betaRatio.toFixed(3)} | <strong>Loss Standard:</strong> Crane TP 410 conical transition with Bernoulli static pressure shift.</span>
                </div>
              </>
            );
          })();
}
