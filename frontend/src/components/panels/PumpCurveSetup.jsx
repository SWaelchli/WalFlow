import React, { useMemo, useState } from 'react';
import {
  ComposedChart, Line, Scatter, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
} from 'recharts';
import { useUnits } from '../../context/UnitContext';
import {
  LMIN_TO_M3H, M3H_TO_LMIN,
  LMIN_TO_LS, LS_TO_LMIN,
  LMIN_TO_GPM, GPM_TO_LMIN,
  M_TO_FT, FT_TO_M,
} from '../../utils/converters';
import { parseTwoColumnPaste, detectPumpHeaderUnits } from '../../utils/curvePasteParser';
import { centrifugalCurveHeadM, validatePumpCurvePoints } from '../../utils/pumpCurves';
import { niceTicks, formatTick } from '../../utils/chartTicks';
import { WarningIcon } from '../symbols/IconLibrary';
import SegmentedToggle from '../details/SegmentedToggle';
import { CHART_TICK, CHART_GRID, CHART_MARGIN } from '../details/chartProps';
import CurvePointsTable from '../common/CurvePointsTable';

const CURVE_MODE_OPTIONS = [
  { value: 'duty_point', label: 'Duty point' },
  { value: 'datasheet_points', label: 'Datasheet points' },
];

const FLOW_UNIT_OPTIONS = [
  { value: 'lmin', label: 'L/min' },
  { value: 'm3h', label: 'm³/h' },
  { value: 'ls', label: 'L/s' },
  { value: 'gpm', label: 'GPM' },
];

const HEAD_UNIT_OPTIONS = [
  { value: 'm', label: 'm' },
  { value: 'ft', label: 'ft' },
];

const flowFromLmin = (lmin, unit) => {
  if (unit === 'm3h') return lmin * LMIN_TO_M3H;
  if (unit === 'ls') return lmin * LMIN_TO_LS;
  if (unit === 'gpm') return lmin * LMIN_TO_GPM;
  return lmin;
};

const flowToLmin = (val, unit) => {
  if (unit === 'm3h') return val * M3H_TO_LMIN;
  if (unit === 'ls') return val * LS_TO_LMIN;
  if (unit === 'gpm') return val * GPM_TO_LMIN;
  return val;
};

const headFromM = (m, unit) => (unit === 'ft' ? m * M_TO_FT : m);
const headToM = (val, unit) => (unit === 'ft' ? val * FT_TO_M : val);

const formatDisplayNum = (num) => {
  if (!Number.isFinite(num)) return '';
  return String(Number(num.toPrecision(6)));
};

const seedPointsFromDutyPoint = (effectiveData) => {
  const qRated = Math.max(Number(effectiveData.flow_rated_lmin) || 100, 1);
  const hRated = Math.max(Number(effectiveData.head_rated_m) || 50, 1);
  const rise = Number(effectiveData.rise_to_shutoff_pct ?? 20);
  const h0 = hRated * (1 + rise / 100);
  const c = (hRated - h0) / (qRated * qRated);
  return [0, 0.5, 1.0, 1.25].map((frac) => {
    const q = qRated * frac;
    const h = Math.max(0, h0 + c * q * q);
    return {
      flow_lmin: Number(q.toPrecision(6)),
      head_m: Number(h.toPrecision(6)),
    };
  });
};

const LAST_TABLE_UNITS_BY_NODE = new Map();

const getInitialTableUnits = (nodeId, isImperial, flowUnit) => {
  const saved = nodeId ? LAST_TABLE_UNITS_BY_NODE.get(nodeId) : undefined;
  return {
    flowUnit: saved?.flowUnit || (isImperial ? 'gpm' : (flowUnit === 'm3h' ? 'm3h' : 'lmin')),
    headUnit: saved?.headUnit || (isImperial ? 'ft' : 'm'),
  };
};

/**
 * Centrifugal pump curve editor inside the Inspector Setup tab.
 * Switches between `duty_point` (rated Q, H, rise %) and `datasheet_points` (PCHIP table + live preview).
 */
export default function PumpCurveSetup({
  id,
  effectiveData,
  data,
  isNode,
  onUpdate,
  renderLabel,
  fieldId,
  localDrafts,
  handleDraftChange,
  validateAndCommit,
  toDisplayValue,
}) {
  const { labels, isImperial, flowUnit } = useUnits();
  const curveMode = effectiveData.curve_mode === 'datasheet_points' ? 'datasheet_points' : 'duty_point';

  const [prevId, setPrevId] = useState(id);
  const [tableFlowUnit, setTableFlowUnit] = useState(() => getInitialTableUnits(id, isImperial, flowUnit).flowUnit);
  const [tableHeadUnit, setTableHeadUnit] = useState(() => getInitialTableUnits(id, isImperial, flowUnit).headUnit);
  const [pasteNotice, setPasteNotice] = useState(null);
  const [draftEmptyRows, setDraftEmptyRows] = useState([]);

  if (id !== prevId) {
    const nextUnits = getInitialTableUnits(id, isImperial, flowUnit);
    setPrevId(id);
    setTableFlowUnit(nextUnits.flowUnit);
    setTableHeadUnit(nextUnits.headUnit);
    setPasteNotice(null);
    setDraftEmptyRows([]);
  }

  const updateTableFlowUnit = (nextFlow) => {
    setTableFlowUnit(nextFlow);
    if (id) LAST_TABLE_UNITS_BY_NODE.set(id, { flowUnit: nextFlow, headUnit: tableHeadUnit });
  };

  const updateTableHeadUnit = (nextHead) => {
    setTableHeadUnit(nextHead);
    if (id) LAST_TABLE_UNITS_BY_NODE.set(id, { flowUnit: tableFlowUnit, headUnit: nextHead });
  };

  const canonicalPoints = useMemo(
    () => (Array.isArray(effectiveData.curve_points) ? effectiveData.curve_points : []),
    [effectiveData.curve_points]
  );

  // Convert canonical points to display rows for the editable table (keeping any blank user rows at the end)
  const displayRows = useMemo(() => {
    const mapped = canonicalPoints.map((pt) => ({
      x: Number.isFinite(Number(pt?.flow_lmin)) ? formatDisplayNum(flowFromLmin(Number(pt.flow_lmin), tableFlowUnit)) : '',
      y: Number.isFinite(Number(pt?.head_m)) ? formatDisplayNum(headFromM(Number(pt.head_m), tableHeadUnit)) : '',
    }));
    return [...mapped, ...draftEmptyRows];
  }, [canonicalPoints, tableFlowUnit, tableHeadUnit, draftEmptyRows]);

  const handleModeChange = (nextMode) => {
    if (!isNode || nextMode === curveMode) return;
    setPasteNotice(null);
    setDraftEmptyRows([]);
    if (nextMode === 'datasheet_points' && !canonicalPoints.length) {
      const seeded = seedPointsFromDutyPoint(effectiveData);
      onUpdate(id, { curve_mode: 'datasheet_points', curve_points: seeded });
    } else {
      onUpdate(id, { curve_mode: nextMode });
    }
  };

  const handleRowsChange = (nextRows) => {
    if (!isNode) return;
    setPasteNotice(null);
    const nextCanonical = [];
    const nextEmpty = [];

    for (const row of nextRows) {
      const xBlank = row.x === '' || row.x === null || row.x === undefined;
      const yBlank = row.y === '' || row.y === null || row.y === undefined;
      if (xBlank && yBlank) {
        nextEmpty.push({ x: '', y: '' });
        continue;
      }
      const xVal = Number(row.x);
      const yVal = Number(row.y);
      nextCanonical.push({
        flow_lmin: xBlank || !Number.isFinite(xVal) ? '' : flowToLmin(xVal, tableFlowUnit),
        head_m: yBlank || !Number.isFinite(yVal) ? '' : headToM(yVal, tableHeadUnit),
      });
    }

    setDraftEmptyRows(nextEmpty);
    onUpdate(id, { curve_points: nextCanonical });
  };

  const handlePasteRows = (rawText) => {
    if (!isNode) return;
    const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim().length > 0);
    let nextFlowUnit = tableFlowUnit;
    let nextHeadUnit = tableHeadUnit;

    const detectedUnits = [];
    if (lines.length > 0) {
      const detected = detectPumpHeaderUnits(lines[0]);
      if (detected.flowUnit && detected.flowUnit !== tableFlowUnit) {
        nextFlowUnit = detected.flowUnit;
        setTableFlowUnit(detected.flowUnit);
        detectedUnits.push(FLOW_UNIT_OPTIONS.find((o) => o.value === detected.flowUnit)?.label);
      }
      if (detected.headUnit && detected.headUnit !== tableHeadUnit) {
        nextHeadUnit = detected.headUnit;
        setTableHeadUnit(detected.headUnit);
        detectedUnits.push(HEAD_UNIT_OPTIONS.find((o) => o.value === detected.headUnit)?.label);
      }
      if (id && (nextFlowUnit !== tableFlowUnit || nextHeadUnit !== tableHeadUnit)) {
        LAST_TABLE_UNITS_BY_NODE.set(id, { flowUnit: nextFlowUnit, headUnit: nextHeadUnit });
      }
    }

    const { rows, skippedHeaders, extraColumnsDropped, errors: parseErrors } = parseTwoColumnPaste(rawText);
    if (rows.length > 0) {
      const nextCanonical = rows.map((r) => ({
        flow_lmin: flowToLmin(r.x, nextFlowUnit),
        head_m: headToM(r.y, nextHeadUnit),
      }));
      setDraftEmptyRows([]);
      onUpdate(id, { curve_points: nextCanonical });
    }

    const notices = [];
    if (rows.length > 0) notices.push(`Pasted ${rows.length} points`);
    if (skippedHeaders > 0) notices.push(`${skippedHeaders} header line${skippedHeaders > 1 ? 's' : ''} skipped`);
    if (extraColumnsDropped > 0) notices.push(`${extraColumnsDropped} extra column${extraColumnsDropped > 1 ? 's' : ''} ignored`);
    if (detectedUnits.length > 0) notices.push(`units set to ${detectedUnits.filter(Boolean).join(', ')}`);
    if (parseErrors.length > 0) notices.push(parseErrors[0]);
    setPasteNotice(notices.length > 0 ? `${notices.join(' · ')}.` : 'No numeric rows found in pasted text.');
  };

  const handleSort = () => {
    if (!isNode || canonicalPoints.length < 2) return;
    const sorted = [...canonicalPoints].sort((a, b) => (Number(a.flow_lmin) || 0) - (Number(b.flow_lmin) || 0));
    onUpdate(id, { curve_points: sorted });
  };

  const validation = useMemo(() => {
    if (curveMode !== 'datasheet_points') return { errors: [], warnings: [] };
    return validatePumpCurvePoints(canonicalPoints);
  }, [curveMode, canonicalPoints]);

  // Build compact live preview data in the selected display units
  const preview = useMemo(() => {
    if (curveMode !== 'datasheet_points' || validation.errors.length > 0) return null;
    const sorted = [...canonicalPoints]
      .map((p) => ({ flow_lmin: Number(p.flow_lmin), head_m: Number(p.head_m) }))
      .sort((a, b) => a.flow_lmin - b.flow_lmin);
    const qMaxM3s = sorted[sorted.length - 1].flow_lmin / 60000;
    if (!(qMaxM3s > 0)) return null;

    const plotMaxQ = qMaxM3s * 1.15;
    const samples = 40;
    const lineData = [];
    for (let i = 0; i <= samples; i += 1) {
      const qM3s = (plotMaxQ * i) / samples;
      const hM = centrifugalCurveHeadM(sorted, qM3s);
      lineData.push({
        q: flowFromLmin(qM3s * 60000, tableFlowUnit),
        h: headFromM(Math.max(0, hM), tableHeadUnit),
      });
    }
    const scatterData = sorted.map((p) => ({
      q: flowFromLmin(p.flow_lmin, tableFlowUnit),
      h: headFromM(p.head_m, tableHeadUnit),
    }));
    const xMax = flowFromLmin(plotMaxQ * 60000, tableFlowUnit);
    const yPeak = Math.max(
      ...lineData.map((d) => d.h),
      ...scatterData.map((d) => d.h),
      1
    );
    const xTicks = niceTicks(xMax, 4).filter((t) => t <= xMax * (1 + 1e-9));
    const yTicks = niceTicks(yPeak * 1.1, 4);
    const yMax = yTicks[yTicks.length - 1];
    return { lineData, scatterData, xMax, yMax, xTicks, yTicks };
  }, [curveMode, validation.errors.length, canonicalPoints, tableFlowUnit, tableHeadUnit]);

  return (
    <>
      <div className="curve-mode-field">
        {renderLabel('Curve Mode', curveMode === 'datasheet_points' ? 'curve_points' : 'curve_mode', { group: true })}
        <SegmentedToggle
          options={CURVE_MODE_OPTIONS}
          value={curveMode}
          onChange={handleModeChange}
          ariaLabel="Pump curve mode"
        />
      </div>

      {curveMode === 'duty_point' ? (
        <>
          <div>
            {renderLabel(`Rated Flow [${labels.flow}]`, 'flow_rated_lmin')}
            <input
              id={fieldId('flow_rated_lmin')}
              type="number"
              className="form-input"
              style={{ width: '100%' }}
              value={localDrafts.flow_rated_lmin !== undefined ? localDrafts.flow_rated_lmin : toDisplayValue('flow_rated_lmin', effectiveData.flow_rated_lmin || 100)}
              onChange={(e) => handleDraftChange('flow_rated_lmin', e.target.value)}
              onBlur={(e) => validateAndCommit('flow_rated_lmin', e.target.value, true)}
            />
          </div>
          <div>
            {renderLabel(`Rated Head [${isImperial ? 'ft' : 'm'}]`, 'head_rated_m')}
            <input
              id={fieldId('head_rated_m')}
              type="number"
              step="0.1"
              className="form-input"
              style={{ width: '100%' }}
              placeholder={effectiveData.head_rated_m ? undefined : 'Enter rated head'}
              value={localDrafts.head_rated_m !== undefined ? localDrafts.head_rated_m : (effectiveData.head_rated_m ? (isImperial ? (Number(effectiveData.head_rated_m) * M_TO_FT).toFixed(1) : effectiveData.head_rated_m) : '')}
              onChange={(e) => handleDraftChange('head_rated_m', e.target.value)}
              onBlur={(e) => { if (e.target.value !== '' || effectiveData.head_rated_m) validateAndCommit('head_rated_m', e.target.value, true); }}
            />
            {!effectiveData.head_rated_m ? (
              <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', marginTop: '6px', padding: '6px 8px', borderRadius: '6px', backgroundColor: 'var(--color-warning-bg)', border: '1px solid var(--color-warning-border)', fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text-strong)' }}>
                <WarningIcon size={12} color="var(--color-warning-text-strong)" style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>
                  Rated head missing. Pumps are rated in head since v0.2; this pump{effectiveData.pressure_rated_bar ? ` had a rated pressure difference of ${effectiveData.pressure_rated_bar} bar` : ''}. Enter the head from the pump datasheet; the simulation will not run until then.
                </span>
              </div>
            ) : (
              <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', margin: '4px 0 0' }}>
                Pressure rise = ρ·g·head, so it follows the fluid density.
                {data.telemetry?.inlets?.[0]?.density ? ` At the last result (ρ = ${data.telemetry.inlets[0].density.toFixed(0)} kg/m³) the rated head equals ${isImperial ? `${(data.telemetry.inlets[0].density * 9.81 * effectiveData.head_rated_m / 6894.757).toFixed(1)} psi` : `${(data.telemetry.inlets[0].density * 9.81 * effectiveData.head_rated_m / 1e5).toFixed(2)} bar`}.` : ''}
              </p>
            )}
          </div>
          <div>
            {renderLabel('Rise to Shut-off [%]', 'rise_to_shutoff_pct')}
            <input
              id={fieldId('rise_to_shutoff_pct')}
              type="number"
              className="form-input"
              style={{ width: '100%' }}
              value={localDrafts.rise_to_shutoff_pct !== undefined ? localDrafts.rise_to_shutoff_pct : (effectiveData.rise_to_shutoff_pct ?? 20.0)}
              onChange={(e) => handleDraftChange('rise_to_shutoff_pct', e.target.value)}
              onBlur={(e) => validateAndCommit('rise_to_shutoff_pct', e.target.value)}
            />
          </div>
        </>
      ) : (
        <div className="curve-datasheet-section">
          <CurvePointsTable
            rows={displayRows}
            onChangeRows={handleRowsChange}
            xLabel="Flow"
            yLabel="Head"
            xUnitOptions={FLOW_UNIT_OPTIONS}
            yUnitOptions={HEAD_UNIT_OPTIONS}
            selectedXUnit={tableFlowUnit}
            selectedYUnit={tableHeadUnit}
            onXUnitChange={updateTableFlowUnit}
            onYUnitChange={updateTableHeadUnit}
            onPasteRows={handlePasteRows}
            onSort={handleSort}
            errors={validation.errors}
            warnings={validation.warnings}
            pasteNotice={pasteNotice}
            addLabel="Add point"
          />

          <p className="curve-points-caption">
            Head H = ΔP / (ρ·g); for water, 1 bar ≈ 10.2 m.
          </p>

          {preview && (
            <div className="curve-preview-chart" aria-label="Pump curve preview">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 240, height: 130 }}>
                <ComposedChart data={preview.lineData} margin={CHART_MARGIN}>
                  <CartesianGrid {...CHART_GRID} />
                  <XAxis
                    dataKey="q"
                    type="number"
                    domain={[0, preview.xMax]}
                    ticks={preview.xTicks}
                    tickFormatter={formatTick}
                    tick={CHART_TICK}
                    height={22}
                  />
                  <YAxis
                    type="number"
                    domain={[0, preview.yMax]}
                    ticks={preview.yTicks}
                    tickFormatter={formatTick}
                    tick={CHART_TICK}
                    width={36}
                    allowDataOverflow
                  />
                  <Line
                    dataKey="h"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Scatter
                    data={preview.scatterData}
                    dataKey="h"
                    fill="var(--color-surface)"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </>
  );
}
