import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { confirmDialog, notify } from '../../utils/dialogs';
import { componentLabel } from '../../constants/componentLabels';
import { NEUTRAL_TYPES } from '../../utils/networkValidation';
import { BOUNDARY_PORT_TYPES } from '../../utils/boundaryLayout';
import { neutralPorts, firstPiped, netPortFlow, junctionThroughflow, netMassFlow, ownerNodeId } from '../../utils/nodeReadouts';
import { isPortStagnant, isNodeStagnant, isPipeStagnant, shutInCsvValue, SHUT_IN_LABEL, SHUT_IN_TITLE } from '../../utils/stagnant';
import StatusBadge from '../common/StatusBadge';
import { npsLabel, pipeSummaryText } from '../../utils/pipeSizeLabel';
import { TrashIcon, SpinnerIcon, ArrowUpIcon, ArrowDownIcon, SortIcon, WarningIcon, CheckIcon, DragHandleIcon, CrossIcon } from '../symbols/IconLibrary';
import { getScheduleStandardOptions, getScheduleDataset, listSchedules, scheduleLabel, DEFAULT_SCHEDULE_STANDARD } from '../../utils/pipe_schedules';
import { formatDnOption } from '../../utils/reducer_catalog';
import { useFittingStandards } from '../../hooks/useFittingStandards';

import { updateCaseOverride, effectiveForcedState } from '../../utils/case_resolver';
import { useUnits } from '../../context/UnitContext';
import { BAR_TO_PA, FT_TO_M, mToFt, absPaToDisplayPressure, formatAbsPressureFromBar } from '../../utils/converters';
import { resolvePipeSelection, findPipeClass, manualSelectionPatch, classSelectionPatch, classSizePatch, schedulePatch, matchScheduleByInnerDiameter, nearestDnByInnerDiameter, unavailablePipeClassLabel } from '../../utils/pipeDefaults';
import DraftNumberInput from '../common/DraftNumberInput';
import MeasurementsTable from './MeasurementsTable';
import { buildCsv, buildCsvFileName } from '../../utils/csvExport';
import usePanelHeight from '../../hooks/usePanelHeight';
import { toSolverGraph } from '../../utils/diagramFile';
import { computeCaseInputHashes, isCaseResultStale } from '../../utils/resultHash';


import { clickableProps, clickableRowProps } from '../../utils/a11yProps';
import { caseHeaderProps } from '../../utils/caseHeaderProps';

// Short tab labels; the full title is the accessible name and the tooltip
// Column highlight of the active operating case
const ACTIVE_CASE_BG = 'var(--color-primary-tint)';

// Same limit and hint as the inspector's Pipe Length field
const MAX_TYPICAL_PIPE_LENGTH_M = 10000;
const LONG_PIPE_HINT = 'Longer than 10 km — check the value';

const RESULT_TABS = [
  { id: 'pipes', label: 'Pipes', title: 'Pipe Network List' },
  { id: 'all', label: 'Equipment', title: 'Full Equipment Data' },
  { id: 'cases', label: 'Cases', title: 'Operating Cases Matrix' },
  { id: 'relief', label: 'Relief', title: 'Relief Analysis Matrix' },
  { id: 'measurements', label: 'Measurements', title: 'Measurements' },
];
const autoSortLogic = (nodes, edges) => {
  const ordered = [];
  const visitedNodes = new Set();
  const visitedEdges = new Set();
  const inDegree = {};
  nodes.forEach(n => inDegree[n.id] = edges.filter(e => e.target === n.id).length);
  const reachedCount = {};
  nodes.forEach(n => reachedCount[n.id] = 0);
  const sources = nodes.filter(n => !edges.some(e => e.target === n.id));
  sources.sort((a, b) => a.position.y - b.position.y);

  const traverse = (nodeId) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;
    reachedCount[nodeId]++;
    if (inDegree[nodeId] > 1 && reachedCount[nodeId] < inDegree[nodeId]) return;
    if (visitedNodes.has(nodeId)) return;
    visitedNodes.add(nodeId);
    ordered.push({ type: 'node', id: nodeId });
    let outgoing = edges.filter(e => e.source === nodeId);
    outgoing.sort((a, b) => (a.sourceHandle || "outlet-0").localeCompare(b.sourceHandle || "outlet-0"));
    outgoing.forEach(edge => {
      if (!visitedEdges.has(edge.id)) {
        visitedEdges.add(edge.id);
        ordered.push({ type: 'edge', id: edge.id });
        traverse(edge.target);
      }
    });
  };
  sources.forEach(s => traverse(s.id));
  nodes.forEach(n => { if (!visitedNodes.has(n.id)) traverse(n.id); });
  edges.forEach(e => { if (!visitedEdges.has(e.id)) { ordered.push({ type: 'edge', id: e.id }); visitedEdges.add(e.id); } });
  return ordered;
};

// Shared by the Cases, Relief and Measurements tabs: the solving state or the batch error, one rendering for all three
function BatchStatus({ isLoading, error }) {
  if (isLoading) {
    return (
      <div role="status" style={{ padding: 'var(--space-xl)', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-base)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-md)' }}>
        <SpinnerIcon size={14} color="var(--color-text-secondary)" /> Running batch simulations across all operating cases...
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" style={{ margin: 'var(--space-md) var(--space-lg)', padding: 'var(--space-md) var(--space-lg)', color: 'var(--color-danger-text)', background: 'var(--color-danger-tint)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-danger-border)' }}>
        <strong>Batch Simulation Error:</strong> {error}
      </div>
    );
  }
  return null;
}

function SortHeader({ label, sortKey, sortConfig, requestSort, align = 'left' }) {
  const isSorted = sortConfig.key === sortKey;
  return (
    <th {...clickableRowProps} onClick={() => requestSort(sortKey)} style={{ padding: '8px', cursor: 'pointer', textAlign: align, userSelect: 'none', backgroundColor: isSorted ? 'var(--color-border)' : 'inherit', transition: 'background 0.2s' }}>
      {label}{' '}
      {isSorted
        ? (sortConfig.direction === 'asc' ? <ArrowUpIcon size={11} /> : <ArrowDownIcon size={11} />)
        : <SortIcon size={11} color="var(--color-text-muted)" />}
    </th>
  );
}

const formatDelta = (val, baseVal, unit = '') => {
  if (val === undefined || baseVal === undefined || val === null || baseVal === null) return null;
  const delta = val - baseVal;
  if (Math.abs(delta) < 1e-4) return null;
  const pct = baseVal !== 0 ? (delta / baseVal) * 100 : 0;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(2)} ${unit} (${sign}${pct.toFixed(1)}%)`;
};

const calculateMaxPressureBar = (telemetry) => {
  if (!telemetry) return undefined;
  if (telemetry.kpis?.max_pressure_bar !== undefined) return telemetry.kpis.max_pressure_bar;
  let maxPa = 0;
  if (telemetry.nodes) {
    Object.values(telemetry.nodes).forEach(node => {
      (node.inlets || []).forEach(port => {
        if (typeof port.pressure === 'number' && port.pressure > maxPa) maxPa = port.pressure;
      });
      (node.outlets || []).forEach(port => {
        if (typeof port.pressure === 'number' && port.pressure > maxPa) maxPa = port.pressure;
      });
      (node.ports || []).forEach(port => {
        if (typeof port?.pressure === 'number' && port.pressure > maxPa) maxPa = port.pressure;
      });
    });
  }
  if (telemetry.edges) {
    Object.values(telemetry.edges).forEach(edge => {
      (edge.inlets || []).forEach(port => {
        if (typeof port.pressure === 'number' && port.pressure > maxPa) maxPa = port.pressure;
      });
      (edge.outlets || []).forEach(port => {
        if (typeof port.pressure === 'number' && port.pressure > maxPa) maxPa = port.pressure;
      });
    });
  }
  return maxPa > 0 ? maxPa / 100000.0 : undefined;
};

// Relief device result badge (status as text, colour is secondary)
const RELIEF_BADGES = {
  open: { color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)', border: 'var(--color-warning-border)' },
  overcapacity: { color: 'var(--color-danger-text)', bg: 'var(--color-danger-tint)', border: 'var(--color-danger-border)' },
  closed: { color: 'var(--color-text-secondary)', bg: 'var(--color-surface-muted)', border: 'var(--color-border)' },
};

const reliefBadge = (result) => {
  if (result.forced_state === 'forced_closed') return { label: 'Forced closed', ...RELIEF_BADGES.closed };
  if (result.status === 'overcapacity') return { label: 'Overcapacity', ...RELIEF_BADGES.overcapacity };
  if (result.status === 'burst') return { label: 'Burst', ...RELIEF_BADGES.open };
  if (result.status === 'cycling') return { label: 'Cycling', ...RELIEF_BADGES.open, title: 'Pop valve oversized for this load: the inlet cycles between reseat and set pressure. The flow is the average relief load.' };
  if (result.status === 'modulating') return { label: result.lift_pct != null ? `Modulating ${Math.round(result.lift_pct)} %` : 'Modulating', ...RELIEF_BADGES.open };
  if (result.status === 'open' || result.status === 'cracked') return { label: result.forced_state === 'forced_open' ? 'Forced open' : 'Open', ...RELIEF_BADGES.open };
  return { label: 'Closed', ...RELIEF_BADGES.closed };
};

function ReliefDeviceResult({ result, hasResults, formatPressure, unit, formatPressureGauge, formatFlow, flowUnit }) {
  const muted = { fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' };
  if (!hasResults || !result) return null;
  const badge = reliefBadge(result);
  const opens = result.inlet_at_opening_bara != null;
  const title = [
    opens
      ? `Opening #${result.opening_order}: inlet reaches the set pressure at ${result.opening_ramp_pct} % driver load. Final (relieved) inlet pressure and relief flow are at 100 % load.`
      : 'Inlet pressure in the final (relieved) state.',
    badge.title,
  ].filter(Boolean).join(' ');
  return (
    <div title={title} style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
        <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: badge.color, background: badge.bg, border: `1px solid ${badge.border}`, padding: '1px 6px', borderRadius: '10px' }}>
          {badge.label}{result.opening_order ? ` #${result.opening_order}` : ''}
        </span>
      </div>
      <span style={{ ...muted, whiteSpace: 'nowrap' }}>
        {opens && `Opens ${formatPressure(result.inlet_at_opening_bara)} · `}
        Final {result.inlet_relieved_bara != null ? formatPressure(result.inlet_relieved_bara) : '—'} {unit}
      </span>
      {result.status === 'cycling' && result.cycle_low_barg != null && formatPressureGauge && (
        <span style={{ ...muted, whiteSpace: 'nowrap' }}>
          Cycles {formatPressureGauge(result.cycle_low_barg)}–{formatPressureGauge(result.cycle_high_barg)} · avg {formatFlow(result.relief_flow_lmin)} {flowUnit}
        </span>
      )}
      {result.blowdown_check?.valid === false && (
        <span
          title={(result.blowdown_check.issues || []).join(' ')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-warning-text-strong)', whiteSpace: 'nowrap' }}
        >
          <WarningIcon size={11} color="var(--color-warning-text-strong)" />
          Blowdown outside ISO range
        </span>
      )}
      {result.bp_exceeded && (
        <span
          title={result.bp_basis === 'built_up' ? 'Built-up backpressure above 10 % of set (conventional valve)' : 'Total backpressure above 50 % of set (balanced bellows valve)'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-danger-text)', whiteSpace: 'nowrap' }}
        >
          <WarningIcon size={11} color="var(--color-danger-text)" />
          BP {result.bp_pct_of_set.toFixed(0)} % &gt; {result.bp_limit_pct} %
        </span>
      )}
    </div>
  );
}

// A case has results once the solver has returned KPIs or telemetry for it

const ROW_ENTRY_KEYS = ['type', 'id', 'originalIndex', 'label', 'displayType', 'flow', 'dp', 'pStart', 'pEnd', 'temp', 'velocity', 'length', 'massFlow', 'from', 'to', 'shutIn', 'stagStart', 'stagEnd', 'stagTemp'];
// An entry is rebuilt on every list change; a row only needs to render again when what it shows has changed
function sameRowProps(prev, next) {
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (k === 'entry') continue;
    if (prev[k] !== next[k]) return false;
  }
  const a = prev.entry;
  const b = next.entry;
  if (a === b) return true;
  return ROW_ENTRY_KEYS.every((k) => a[k] === b[k])
    && a.item.data === b.item.data && a.item.selected === b.item.selected && a.item.id === b.item.id;
}
const NO_CLASSES = [];

// One row of the pipes / components table. It re-renders only when its own entry or one of the shared inputs changes
// (see sameRowProps); the callbacks it receives are stable.
const DataListRow = React.memo(function DataListRow({
  entry, idx, activeTab, isDragged, isDragOver, sortActive, isEditing, scheduleOptions, classList, catalogPipeClasses,
  projectRulesLoaded, allowCustomPipes, isImperial, rowOptions, rowRefs, setIsEditing, onDragStart, onDragOver, onDrop,
  handleRowClick, onUpdateEdge, onUpdateNode, formatFlowM3s, formatMassFlow, formatVelocity, formatDiffPressure, formatPressure, formatTemperatureK
}) {
        const isNode = entry.type === 'node';
        const item = entry.item;
        const diaValue = isNode ? (item.data.orifice_diameter_m || item.data.pipe_diameter_m || 0) : (item.data.diameter_m || 0);
        // Pipes without a class reference (older files) show as Manual; display never rewrites data
        const pipeSel = isNode ? null : resolvePipeSelection(item.data, scheduleOptions);
        const scheduleStd = pipeSel?.scheduleStandard;
        const match = isNode && diaValue > 0
          ? (matchScheduleByInnerDiameter(diaValue, DEFAULT_SCHEDULE_STANDARD, scheduleOptions)
            || { dn: nearestDnByInnerDiameter(diaValue, DEFAULT_SCHEDULE_STANDARD, scheduleOptions) })
          : null;
  
        const currentClassId = isNode ? (item.data.pipe_class_id || 'manual') : pipeSel.classId;
        const selectedClass = isNode ? classList.find(c => c.id === currentClassId) : findPipeClass(classList, currentClassId);
        const supportedSizes = selectedClass?.sizes || [];
  
        const currentDn = isNode ? Number(item.data.standardDn || (match ? match.dn : 50)) : pipeSel.dn;
        const isCustomId = !isNode && pipeSel.isCustomId;
        const currentSch = isNode ? (item.data.standardSch || 'STD') : (pipeSel.sch || '');
        const customIdLabel = diaValue > 0
          ? `Custom ID ${isImperial ? `${(diaValue * 39.37007874).toFixed(3)} in` : `${(diaValue * 1000).toFixed(2)} mm`}`
          : 'Custom ID (not set)';
        const npsDisplay = npsLabel(currentDn, scheduleStd, scheduleOptions);
  
        // Same pipe data changes as the inspector's PipeSelector (utils/pipeDefaults.js)
        const handleClassChange = (newClassId) => {
          const patch = newClassId === 'manual'
            ? manualSelectionPatch(currentDn, currentSch, scheduleStd, scheduleOptions)
            : classSelectionPatch(findPipeClass(classList, newClassId), currentDn);
          if (patch) onUpdateEdge(item.id, patch);
        };
  
        const handleDnChange = (newDn) => {
          const dnInt = parseInt(newDn, 10);
          const patch = classSizePatch(selectedClass, dnInt)
            || (!isNode ? schedulePatch(dnInt, currentSch || 'STD', scheduleStd, scheduleOptions) : null);
          if (patch) onUpdateEdge(item.id, patch);
        };
  
        // The schedule follows the pipe class; it is free only for manual / custom dimensions
        const scheduleLocked = currentClassId !== 'manual';
  
        const handleScheduleChange = (newSch) => {
          if (isNode || scheduleLocked) return;
          const patch = schedulePatch(currentDn, newSch, scheduleStd, scheduleOptions);
          if (patch) onUpdateEdge(item.id, patch);
        };
  
        const rowLabel = item.data.label || item.id;
  
        const handleNameChange = (newName) => {
          if (isNode) { if (onUpdateNode) onUpdateNode(item.id, { label: newName }); }
          else { if (onUpdateEdge) onUpdateEdge(item.id, { label: newName }); }
        };
  
        const lengthM = Number(item.data.length_m ?? 25);
        const lengthLong = lengthM > MAX_TYPICAL_PIPE_LENGTH_M;

        const handleLengthCommit = (text) => {
          const raw = parseFloat(text);
          if (isNode || !onUpdateEdge) return;
          if (isNaN(raw) || raw <= 0) {
            // The input reverts to the stored length; say why
            notify('Pipe length must be greater than zero.', 'warning');
            return;
          }
          onUpdateEdge(item.id, { length_m: isImperial ? raw * FT_TO_M : raw });
        };
  
        const baseBg = item.selected ? 'var(--color-primary-tint)' : (idx % 2 === 0 ? 'var(--color-surface)' : 'var(--color-surface-hover)');
        const hoverBg = item.selected ? 'color-mix(in srgb, var(--color-primary) 18%, var(--color-surface))' : 'var(--color-bg-canvas)';
  
  const sizeOptionNodes = rowOptions.sizeOptionsFor(selectedClass, supportedSizes, scheduleStd);
  const classOptionNodes = rowOptions.classOptions;

  return (
          <tr {...clickableRowProps} key={item.id} ref={(el) => { if (el) rowRefs.current.set(item.id, el); else rowRefs.current.delete(item.id); }} draggable={!sortActive && !isEditing} onDragStart={(e) => onDragStart(e, entry.originalIndex)}
            onDragOver={(e) => onDragOver(e, entry.originalIndex)} onDrop={(e) => onDrop(e, entry.originalIndex)}
            onClick={() => handleRowClick(entry)}
            style={{ 
              borderBottom: '1px solid var(--color-border-hover)', cursor: sortActive ? 'pointer' : (isEditing ? 'text' : 'grab'), transition: 'background 0.15s ease',
              backgroundColor: isDragged ? 'var(--color-border-hover)' : baseBg,
              borderTop: isDragOver ? '2px solid var(--color-primary)' : 'none', opacity: isDragged ? 0.5 : 1
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = hoverBg}
            onMouseLeave={(e) => e.currentTarget.style.background = baseBg}
          >
            <td style={{ padding: '8px', color: 'var(--color-text-muted)', fontSize: 'var(--fs-xs)' }} title={sortActive ? 'Clear sorting to reorder rows' : 'Drag to reorder'}>{sortActive ? "—" : <DragHandleIcon size={12} />}</td>
            <td style={{ padding: '8px', color: 'var(--color-text-secondary)', fontWeight: '600' }}>{entry.displayType}</td>
            <td style={{ padding: '8px' }}>
              <div className="datalist-name-cell">
              <input 
                aria-label={`${rowLabel} name`}
                style={{ width: '110px', fontSize: 'var(--fs-xs)', border: '1px solid var(--color-border)', padding: '3px 6px', borderRadius: '5px', fontWeight: '700', color: 'var(--color-text-primary)', outline: 'none' }}
                value={item.data.label || item.id} 
                onChange={(e) => handleNameChange(e.target.value)} 
                onFocus={() => { handleRowClick(entry); setIsEditing(true); }}
                onBlur={() => setIsEditing(false)}
                onPointerDown={(e) => e.stopPropagation()} 
                onMouseDown={(e) => e.stopPropagation()}
                onDragStart={(e) => e.stopPropagation()}
                draggable={false}
              />
              {entry.shutIn && <StatusBadge kind="neutral" title={SHUT_IN_TITLE}>{SHUT_IN_LABEL}</StatusBadge>}
              </div>
            </td>
            {activeTab === 'pipes' && <td style={{ padding: '8px', color: 'var(--color-text-secondary)' }}>{entry.from}</td>}
            {activeTab === 'pipes' && <td style={{ padding: '8px', color: 'var(--color-text-secondary)' }}>{entry.to}</td>}
            <td className="result-value" style={{ padding: '8px' }}>
              {entry.massFlow != null ? '' : formatFlowM3s(entry.flow)}
            </td>
            {activeTab !== 'pipes' && (
              <td className="result-value" style={{ padding: '8px' }} title={entry.massFlow != null ? 'Net mass flow into the tank; a balanced tank shows 0' : undefined}>
                {entry.massFlow != null ? formatMassFlow(entry.massFlow) : ''}
              </td>
            )}
            <td className="result-value" style={{ padding: '8px' }}>
              {formatVelocity(entry.velocity)}
            </td>
            <td className="result-value" style={{ padding: '8px' }}>{formatDiffPressure(entry.dp, 3)}</td>
            <td className={`result-value${entry.shutIn || entry.stagStart ? ' result-value-assumed' : ''}`} style={{ padding: '8px' }} title={entry.stagStart && !entry.shutIn ? SHUT_IN_TITLE : undefined}>{formatPressure(entry.pStart)}</td>
            <td className={`result-value${entry.shutIn || entry.stagEnd ? ' result-value-assumed' : ''}`} style={{ padding: '8px' }} title={entry.stagEnd && !entry.shutIn ? SHUT_IN_TITLE : undefined}>{formatPressure(entry.pEnd)}</td>
            <td className={`result-value${entry.shutIn || entry.stagTemp ? ' result-value-assumed' : ''}`} style={{ padding: '8px' }} title={entry.stagTemp && !entry.shutIn ? SHUT_IN_TITLE : undefined}>{formatTemperatureK(entry.temp)}</td>
            {activeTab === 'pipes' && (
              <td style={{ padding: '8px' }} onClick={(e) => e.stopPropagation()}>
                {!isNode ? (
                  <select 
                    className="form-select"
                    aria-label={`${rowLabel} nominal size`}
                    style={{ fontSize: 'var(--fs-xs)', padding: '2px 6px', height: '26px' }}
                    value={isCustomId ? '' : currentDn}
                    disabled={!projectRulesLoaded || (currentClassId !== 'manual' && !selectedClass)}
                    title={!projectRulesLoaded ? 'Project settings are not loaded.' : currentClassId !== 'manual' && !selectedClass ? 'Pipe class not available: choose another pipe class to change the size.' : undefined}
                    onChange={(e) => { handleDnChange(e.target.value); }}
                    onFocus={() => { handleRowClick(entry); setIsEditing(true); }}
                    onBlur={() => setIsEditing(false)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    {isCustomId && <option value="" disabled>{customIdLabel}</option>}
                    {sizeOptionNodes}
                  </select>
                ) : npsDisplay}
              </td>
            )}
            {activeTab === 'pipes' && (
              <td style={{ padding: '8px' }} onClick={(e) => e.stopPropagation()}>
                {!isNode ? (
                  <select 
                    className="form-select"
                    aria-label={`${rowLabel} schedule`}
                    style={{ fontSize: 'var(--fs-xs)', padding: '2px 6px', height: '26px' }}
                    value={currentSch}
                    disabled={!projectRulesLoaded || scheduleLocked}
                    title={!projectRulesLoaded ? 'Project settings are not loaded.' : scheduleLocked ? 'Schedule is defined by the pipe class. Select Custom / Manual to change it.' : undefined}
                    onChange={(e) => handleScheduleChange(e.target.value)}
                    onFocus={() => { handleRowClick(entry); setIsEditing(true); }}
                    onBlur={() => setIsEditing(false)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    {isCustomId && <option value="" disabled>—</option>}
                    {(() => {
                      const listed = listSchedules(currentDn, scheduleStd, scheduleOptions);
                      // Keep a value the catalogue does not list for this size (e.g. an imported file) visible
                      const options = currentSch && !listed.includes(currentSch) ? [...listed, currentSch] : listed;
                      return options.map(s => (
                        <option key={s} value={s} disabled={!listed.includes(s)}>{scheduleLabel(s)}</option>
                      ));
                    })()}
                  </select>
                ) : '—'}
              </td>
            )}
            {activeTab === 'pipes' && (
              <td style={{ padding: '8px' }} onClick={(e) => e.stopPropagation()}>
                {!isNode ? (
                  <select 
                    className="form-select"
                    aria-label={`${rowLabel} pipe class`}
                    style={{ fontSize: 'var(--fs-xs)', padding: '2px 6px', height: '26px', minWidth: '160px' }}
                    value={selectedClass ? selectedClass.id : currentClassId}
                    disabled={!projectRulesLoaded}
                    onChange={(e) => handleClassChange(e.target.value)}
                    onFocus={() => { handleRowClick(entry); setIsEditing(true); }}
                    onBlur={() => setIsEditing(false)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    {classOptionNodes}
                    {!isNode && currentClassId !== 'manual' && !selectedClass && (
                      <option value={currentClassId} disabled>
                        {unavailablePipeClassLabel(item.data.pipe_class_code || currentClassId, currentClassId, catalogPipeClasses)}
                      </option>
                    )}
                    {(allowCustomPipes || currentClassId === 'manual') && (
                      <option value="manual" disabled={!allowCustomPipes}>
                        Custom / Manual{allowCustomPipes ? '' : ' (not allowed)'}
                      </option>
                    )}
                  </select>
                ) : (item.data.pipe_class_code || '—')}
              </td>
            )}
            {activeTab === 'pipes' && (
              <td style={{ padding: '8px', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                {!isNode && (
                  <DraftNumberInput
                    aria-label={`${rowLabel} length`}
                    aria-description={lengthLong ? LONG_PIPE_HINT : undefined}
                    title={lengthLong ? LONG_PIPE_HINT : undefined}
                    step="0.1"
                    style={{ width: '9.5em', fontSize: 'var(--fs-xs)', border: '1px solid var(--color-border)', padding: '3px 6px', borderRadius: '5px', textAlign: 'right', fontWeight: '600', color: lengthLong ? 'var(--color-warning-text)' : 'var(--color-brand-ink)', outline: 'none' }}
                    displayValue={isImperial ? mToFt(lengthM, 2) : lengthM}
                    onCommit={handleLengthCommit}
                    onFocus={() => { handleRowClick(entry); setIsEditing(true); }}
                    onBlur={() => setIsEditing(false)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onDragStart={(e) => e.stopPropagation()}
                    draggable={false}
                  />
                )}
              </td>
            )}
          </tr>
  );
}, sameRowProps);

export default function DataList({
  nodes,
  edges,
  rawNodes,
  rawEdges,
  onUpdateEdge,
  onUpdateNode,
  onSelectNode,
  onSelectEdge,
  cases = [],
  activeCaseId = 'case_base',
  globalSettings = {},
  onRenameCase,
  onDeleteCase,
  onReorderCases,
  onBatchResults,
  telemetryMode = 'mitigated',
  telemetryUnmitigated,
  caseInputHashes = {},
  onSetCaseOverride,
  runSimulation,
  availablePipeClasses = NO_CLASSES,
  catalogPipeClasses = NO_CLASSES,
  projectRulesLoaded = true,
  allowCustomPipes = true,
  commandsRef,
  onSelectCase,
  isBoxSelecting = false,
  onSolveAll
}) {
  const { labels, isImperial, unitSystem, pressureBasis, lminToDisplay, formatPressure, formatDiffPressure, formatPressureGauge, formatFlow, formatFlowM3s, formatMassFlow, formatPower, formatTemperatureK, formatVelocity } = useUnits();

  const classList = useMemo(() => availablePipeClasses || NO_CLASSES, [availablePipeClasses]);

  // Each case converts absolute pressures with its own site atmospheric pressure, so case deltas do not depend on the active case
  const caseAtmPa = (c) => c?.overrides?.global_settings?.atmospheric_pressure ?? globalSettings?.atmospheric_pressure;
  const caseFormatPressure = (c) => (valBar, decimals = 2) => formatAbsPressureFromBar(valBar, unitSystem, pressureBasis, caseAtmPa(c), decimals);
  const caseDisplayPressure = (c, valBar) => absPaToDisplayPressure(valBar === undefined || valBar === null ? null : valBar * BAR_TO_PA, { unitSystem, basis: pressureBasis, atmPa: caseAtmPa(c) });



  const [activeTab, setActiveTab] = useState('pipes');
  const pipeScheduleStandards = useFittingStandards('pipe_schedule');
  const scheduleOptions = useMemo(() => getScheduleStandardOptions(pipeScheduleStandards), [pipeScheduleStandards]);
  const panel = usePanelHeight('walflow_datalist_panel');

  const [manualOrder, setManualOrder] = useState([]);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [filterText, setFilterText] = useState("");
  
  const [draggedIdx, setDraggedIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  // Column drag and drop state for Operating Cases Matrix
  const [caseDragIdx, setCaseDragIdx] = useState(null);
  const [caseDragOverIdx, setCaseDragOverIdx] = useState(null);

  // Multi-Case Batch Matrix State
  const [batchResults, setBatchResults] = useState(null);
  const [isBatchLoading, setIsBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState(null);

  // A caller that has just changed cases or nodes passes them in; the props still hold the previous state
  const fetchBatchSimulations = useCallback(async (next = {}) => {
    setIsBatchLoading(true);
    setBatchError(null);
    try {
      const baseNodes = next.nodes || rawNodes || nodes;
      const baseEdges = rawEdges || edges;
      const batchCases = next.cases || cases;
      const payload = toSolverGraph({
        nodes: baseNodes,
        edges: baseEdges,
        globalSettings,
        cases: batchCases,
        activeCaseId
      });
      // Results are tagged with the inputs they are solved from
      const inputHashes = computeCaseInputHashes({ nodes: baseNodes, edges: baseEdges, globalSettings, cases: batchCases });
      const response = await fetch('/api/simulation/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error(`Batch server error (${response.status})`);
      }
      const data = await response.json();
      const resList = data.results || [];
      setBatchResults(resList);
      if (onBatchResults) {
        onBatchResults(resList, inputHashes);
      }
    } catch (err) {
      console.error("Batch simulation failed:", err);
      setBatchError(err.message || 'Failed to run batch simulation');
    } finally {
      setIsBatchLoading(false);
    }
  }, [nodes, edges, rawNodes, rawEdges, globalSettings, cases, activeCaseId, onBatchResults]);

  const displayCases = useMemo(() => {
    if (!cases || cases.length === 0) return [];
    
    return cases.map(c => {
      const batchMatch = batchResults?.find(b => b.case_id === c.id);
      return {
        ...c,
        case_id: c.id,
        case_name: c.name,
        telemetry: c.telemetry || batchMatch?.telemetry,
        telemetry_unmitigated: c.telemetry_unmitigated || batchMatch?.telemetry_unmitigated,
        telemetry_peak: c.telemetry ? c.telemetry_peak : batchMatch?.telemetry_peak,
        kpis: c.kpis || batchMatch?.kpis
      };
    });
  }, [cases, batchResults]);


  const onCaseDragStart = (e, colIdx) => {
    if (colIdx === 0) return; // Base Case cannot be dragged
    setCaseDragIdx(colIdx);
    e.dataTransfer.effectAllowed = "move";
    const img = new Image();
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    e.dataTransfer.setDragImage(img, 0, 0);
  };

  const onCaseDragOver = (e, colIdx) => {
    e.preventDefault();
    if (colIdx === 0 || caseDragIdx === null || caseDragIdx === colIdx) return;
    setCaseDragOverIdx(colIdx);
  };

  const onCaseDrop = (e, colIdx) => {
    e.preventDefault();
    if (colIdx !== 0 && caseDragIdx !== null && caseDragIdx !== colIdx && onReorderCases) {
      onReorderCases(caseDragIdx, colIdx);
    }
    setCaseDragIdx(null);
    setCaseDragOverIdx(null);
  };

  useEffect(() => {
    setManualOrder(prev => {
      const currentIds = new Set([...nodes.map(n => n.id), ...edges.map(e => e.id)]);
      let newOrder = prev.filter(item => currentIds.has(item.id));
      const existingIds = new Set(newOrder.map(item => item.id));
      nodes.forEach(n => { if (!existingIds.has(n.id)) newOrder.push({ type: 'node', id: n.id }); });
      edges.forEach(e => { if (!existingIds.has(e.id)) newOrder.push({ type: 'edge', id: e.id }); });
      if (prev.length === 0 && newOrder.length > 0) return autoSortLogic(nodes, edges);
      return newOrder;
    });
  }, [nodes, edges]);
  const reliefDevices = useMemo(() => {
    return (rawNodes || nodes || []).filter(
      n => n.type === 'pressure_safety_valve' || n.type === 'psv' || n.type === 'rupture_disc'
    );
  }, [rawNodes, nodes]);

  const reliefDeviceLabel = useCallback(
    (id) => reliefDevices.find(d => d.id === id)?.data?.label || id,
    [reliefDevices]
  );

  const [pendingRerun, setPendingRerun] = useState(null);   // active-case re-run waiting for the new state

  const handleMatrixForcedStateChange = useCallback((caseId, nodeId, value) => {
    const targetCase = displayCases.find(c => (c.id || c.case_id) === caseId);
    if (!targetCase) return;

    let nextCases = cases;
    let nextNodes = rawNodes || nodes;

    if (targetCase.is_base) {
      if (onUpdateNode) {
        onUpdateNode(nodeId, { forced_state: value }, caseId);
      }
      nextNodes = (rawNodes || nodes || []).map(n => n.id === nodeId ? { ...n, data: { ...n.data, forced_state: value } } : n);
    } else {
      const nodeObj = (rawNodes || nodes || []).find(n => n.id === nodeId);
      const baseValue = nodeObj?.data?.forced_state;
      if (onSetCaseOverride) {
        onSetCaseOverride(caseId, nodeId, 'forced_state', value);
      }
      nextCases = updateCaseOverride(cases, caseId, nodeId, 'forced_state', value, baseValue);
    }

    fetchBatchSimulations({ cases: nextCases, nodes: nextNodes });

    // The active case is re-run once the new state has reached the props (and with it runSimulation's graph)
    if (caseId === activeCaseId && runSimulation) {
      setPendingRerun({ caseId, nodeId, value });
    }
  }, [displayCases, cases, nodes, rawNodes, onUpdateNode, onSetCaseOverride, fetchBatchSimulations, activeCaseId, runSimulation]);

  useEffect(() => {
    if (!pendingRerun || !runSimulation) return;
    const { caseId, nodeId, value } = pendingRerun;
    if (effectiveForcedState(cases, rawNodes || nodes, caseId, nodeId) !== value) return;
    setPendingRerun(null);
    runSimulation();
  }, [pendingRerun, cases, rawNodes, nodes, runSimulation]);

  const handleAutoSortClick = () => {
    const newOrder = autoSortLogic(nodes, edges);
    setManualOrder(newOrder);
    setSortConfig({ key: null, direction: 'asc' });
  };

  const moveItem = (fromIdx, toIdx) => {
    const newOrder = [...manualOrder];
    const [moved] = newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, moved);
    setManualOrder(newOrder);
  };

  const onDragStart = (e, index) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = "move";
    const img = new Image();
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    e.dataTransfer.setDragImage(img, 0, 0);
  };

  const onDragOver = (e, index) => {
    e.preventDefault();
    if (draggedIdx === index) return;
    setDragOverIdx(index);
  };

  const onDrop = (e, index) => {
    e.preventDefault();
    if (draggedIdx !== null) moveItem(draggedIdx, index);
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleRowClick = (entry) => {
    if (entry.type === 'node') onSelectNode(entry.id);
    else onSelectEdge(entry.id);
  };

  // Rows are memoised, so they get callbacks that never change and call the latest handlers
  const latestHandlers = useRef({});
  latestHandlers.current = { onDragStart, onDragOver, onDrop, handleRowClick, onUpdateEdge, onUpdateNode };
  const stableDragStart = useCallback((e, i) => latestHandlers.current.onDragStart(e, i), []);
  const stableDragOver = useCallback((e, i) => latestHandlers.current.onDragOver(e, i), []);
  const stableDrop = useCallback((e, i) => latestHandlers.current.onDrop(e, i), []);
  const stableRowClick = useCallback((entry) => latestHandlers.current.handleRowClick(entry), []);
  const stableUpdateEdge = useCallback((...args) => latestHandlers.current.onUpdateEdge?.(...args), []);
  const stableUpdateNode = useCallback((...args) => latestHandlers.current.onUpdateNode?.(...args), []);

  // Option lists that are the same for every row are built once; sizes and schedule catalogues per class / standard
  const rowOptions = useMemo(() => {
    const sizesByClass = new Map();
    const datasetByStd = new Map();
    return {
      classOptions: classList.map(c => (
        <option key={c.id} value={c.id}>
          [{c.code}] {c.name}
        </option>
      )),
      sizeOptionsFor: (selectedClass, supportedSizes, scheduleStd) => {
        if (supportedSizes.length > 0) {
          if (!sizesByClass.has(selectedClass)) {
            sizesByClass.set(selectedClass, supportedSizes.map(s => (
              <option key={s.dn} value={s.dn}>
                {formatDnOption(s.dn, s.nps)}
              </option>
            )));
          }
          return sizesByClass.get(selectedClass);
        }
        if (!datasetByStd.has(scheduleStd)) {
          datasetByStd.set(scheduleStd, getScheduleDataset(scheduleStd, scheduleOptions).map(p => <option key={p.dn} value={p.dn}>{formatDnOption(p.dn, p.nps)}</option>));
        }
        return datasetByStd.get(scheduleStd);
      }
    };
  }, [classList, scheduleOptions]);

  const requestSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key) {
      if (sortConfig.direction === 'asc') direction = 'desc';
      else if (sortConfig.direction === 'desc') {
        setSortConfig({ key: null, direction: 'asc' });
        return;
      }
    }
    setSortConfig({ key, direction });
  };

  const processedItems = useMemo(() => {
    const filterType = activeTab === 'pipes' ? 'edge' : 'node';
    
    // Filter manualOrder to exclude any items that are SIGNAL edges
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    let items = manualOrder.map((ref, index) => {
      if (ref.type === 'node') {
        const node = nodeById.get(ref.id);
        if (!node || node.type === 'text_bubble' || node.type === 'note') return null;
        // Missing results stay null and show as "—", never as 0 bar / 20 °C
        const telemetry = node.data?.telemetry;
        // Two-port components list their upstream port first
        const neutral = NEUTRAL_TYPES.has(node.type) ? neutralPorts(telemetry) : null;
        // Tank and boundaries report per port: the first piped port stands for the node, flow is the net exchange
        const isBoundary = BOUNDARY_PORT_TYPES.has(node.type);
        const bPort = isBoundary ? firstPiped(telemetry) : null;
        const bNet = isBoundary ? netPortFlow(telemetry) : null;
        // A tank shows its net exchange as mass flow (volumes at different temperatures do not balance); a junction its throughflow
        const massFlow = node.type === 'tank' ? netMassFlow(node.id, telemetry, edges) : null;
        const startPort = isBoundary ? bPort : neutral ? neutral.up : telemetry?.inlets?.[0];
        const endPort = isBoundary ? bPort : neutral ? neutral.down : telemetry?.outlets?.[0];
        const tempPort = isBoundary ? bPort : neutral ? neutral.down : (telemetry?.outlets?.[0]?.temperature != null ? telemetry.outlets[0] : telemetry?.inlets?.[0]);
        const pStart = startPort?.pressure ?? null;
        const pEnd = endPort?.pressure ?? null;
        return {
          ...ref, originalIndex: index, item: node, label: node.data.label || node.id,
          displayType: componentLabel(node.type),
          massFlow,
          flow: node.type === 'tank' ? null : isBoundary ? (bNet != null ? Math.abs(bNet) : null) : neutral ? neutral.flow : node.type === 'junction' ? junctionThroughflow(telemetry) : (telemetry?.outlets?.[0]?.flow_rate ?? null),
          dp: pStart != null && pEnd != null ? Math.abs(pStart - pEnd) / 100000 : null,
          pStart: pStart != null ? pStart / 100000 : null,
          pEnd: pEnd != null ? pEnd / 100000 : null,
          temp: isBoundary ? (bPort?.temperature ?? null) : neutral ? (neutral.down.temperature ?? null) : (telemetry?.outlets?.[0]?.temperature ?? telemetry?.inlets?.[0]?.temperature ?? null),
          // Shut in: the whole node, or only the cells read from a flagged port
          shutIn: isNodeStagnant(telemetry),
          stagStart: isPortStagnant(startPort),
          stagEnd: isPortStagnant(endPort),
          stagTemp: isPortStagnant(tempPort),
          length: 0,
          velocity: null
        };
      } else {
        const edge = edges.find(e => e.id === ref.id);
        if (!edge) return null;
        
        // EXCLUDE SIGNALS
        if (edge.data?.type === 'SIGNAL') return null;

        const telemetry = edge.data?.telemetry;
        const pStart = telemetry?.inlets?.[0]?.pressure ?? null;
        const pEnd = telemetry?.outlets?.[0]?.pressure ?? null;
        const flow = telemetry?.outlets?.[0]?.flow_rate ?? null;
        const nameOfNode = (id) => { const n = nodeById.get(ownerNodeId(id)); return n ? (n.data?.label || n.id) : ownerNodeId(id); };
        const diaValue = edge.data.diameter_m || 0.1;
        const area = Math.PI * Math.pow(diaValue, 2) / 4;
        return {
          ...ref, originalIndex: index, item: edge, label: edge.data.label || edge.id, displayType: 'Pipe', from: nameOfNode(edge.source), to: nameOfNode(edge.target), massFlow: null,
          flow: flow, dp: pStart != null && pEnd != null ? Math.abs(pStart - pEnd) / 100000 : null,
          pStart: pStart != null ? pStart / 100000 : null, pEnd: pEnd != null ? pEnd / 100000 : null,
          temp: telemetry?.outlets?.[0]?.temperature ?? telemetry?.inlets?.[0]?.temperature ?? null,
          velocity: flow != null && area > 0 ? flow / area : null,
          shutIn: isPipeStagnant(telemetry),
          stagStart: false, stagEnd: false, stagTemp: false,
          length: edge.data.length_m || 0
        };
      }
    }).filter(i => i !== null && i.type === filterType);

    if (filterText) {
      const lower = filterText.toLowerCase();
      items = items.filter(i => [i.label, i.displayType, i.from, i.to].some(t => t && String(t).toLowerCase().includes(lower)));
    }
    if (sortConfig.key) {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      items.sort((a, b) => {
        const av = a[sortConfig.key];
        const bv = b[sortConfig.key];
        // Rows without a value sort last in either direction
        if (av == null || bv == null) return av == null && bv == null ? 0 : (av == null ? 1 : -1);
        if (typeof av === 'string' && typeof bv === 'string') {
          return dir * av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
        }
        if (av < bv) return -dir;
        if (av > bv) return dir;
        return 0;
      });
    }
    return items;
  }, [manualOrder, nodes, edges, activeTab, filterText, sortConfig]);

  // Rows by id, so the selected row is found without building a selector from an id
  const rowRefs = useRef(new Map());
  const scrollRef = useRef(null);
  const processedRef = useRef(processedItems);
  processedRef.current = processedItems;
  const prevSelectedRef = useRef({ tab: null, ids: [], collapsed: false });
  const manualOrderRef = useRef(manualOrder);
  manualOrderRef.current = manualOrder;
  const pendingScrollRef = useRef(null);
  // Bring a row fully into view under the sticky header; false when the row is not rendered
  const scrollRowIntoView = (id) => {
    const row = rowRefs.current.get(id);
    const box = scrollRef.current;
    if (!row || !box) return false;
    const headH = box.querySelector('thead')?.offsetHeight || 0;
    const boxRect = box.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const top = boxRect.top + headH;
    const bottom = boxRect.top + box.clientHeight;
    if (rowRect.top < top) box.scrollTop -= top - rowRect.top;
    else if (rowRect.bottom > bottom) box.scrollTop += rowRect.bottom - bottom;
    return true;
  };
  const isRowTab = activeTab === 'pipes' || activeTab === 'all';
  // Ids selected on the canvas that belong to the open tab, sorted so a reorder of nodes/edges does not change the key
  const selectedKey = useMemo(() => {
    if (!isRowTab) return '';
    const ids = activeTab === 'pipes'
      ? edges.filter(e => e.selected && e.data?.type !== 'SIGNAL').map(e => e.id)
      : nodes.filter(n => n.selected && n.type !== 'text_bubble' && n.type !== 'note').map(n => n.id);
    return JSON.stringify(ids.sort());
  }, [isRowTab, activeTab, nodes, edges]);

  // First of the given ids that is in the visible list, in list order (filter-hidden rows are not in it)
  const firstVisibleInListOrder = (idSet) => processedRef.current.find(i => idSet.has(i.id))?.id;

  // Scroll to a newly selected row when the selection grows, or when the tab opens or the panel is expanded
  // (all selected then count as new). Removing a selection never scrolls.
  // While a box selection is being dragged the baseline stays frozen, so on release every id caught counts as added.
  useEffect(() => {
    if (isBoxSelecting) return;
    const ids = selectedKey ? JSON.parse(selectedKey) : [];
    const prev = prevSelectedRef.current;
    prevSelectedRef.current = { tab: activeTab, ids, collapsed: panel.collapsed };
    pendingScrollRef.current = null;
    if (ids.length === 0 || panel.collapsed) return;
    const prevSet = new Set(prev.tab === activeTab && !prev.collapsed ? prev.ids : []);
    const added = ids.filter(id => !prevSet.has(id));
    if (added.length === 0) return;
    const addedSet = new Set(added);
    const targetId = firstVisibleInListOrder(addedSet);
    if (targetId !== undefined) {
      scrollRowIntoView(targetId);
    } else if (added.some(id => !manualOrderRef.current.some(item => item.id === id))) {
      // None rendered and some not in the row list yet (it is filled after nodes/edges arrive): retry when the list changes.
      // All known but hidden by the filter: leave the list alone.
      pendingScrollRef.current = addedSet;
    }
  }, [selectedKey, activeTab, panel.collapsed, isBoxSelecting]);

  // Complete a scroll that found no row yet, once a row appears
  useEffect(() => {
    const idSet = pendingScrollRef.current;
    if (!idSet || panel.collapsed) return;
    const targetId = firstVisibleInListOrder(idSet);
    if (targetId !== undefined) {
      scrollRowIntoView(targetId);
      pendingScrollRef.current = null;
    } else if ([...idSet].every(id => manualOrder.some(item => item.id === id))) {
      pendingScrollRef.current = null;
    }
  }, [processedItems, manualOrder, panel.collapsed]);

  const selectTab = (tab) => {
    if (panel.collapsed) panel.setCollapsed(false);
    setActiveTab(tab);
    setSortConfig({ key: null, direction: 'asc' });
  };

  const exportCSV = useCallback(() => {
    const isPipes = activeTab === 'pipes';
    const headers = ["Type", "Name", ...(isPipes ? ["From", "To"] : []), `Flow [${labels.flow}]`, ...(isPipes ? [] : [`Mass Flow [${labels.massFlow}]`]), `Velocity [${labels.velocity}]`, `ΔP [${labels.pressureDiff}]`, `P Start [${labels.pressureAbs}]`, `P End [${labels.pressureAbs}]`, `Temp [${labels.temperature}]`];
    if (isPipes) headers.push("NPS / Size", "Schedule", "Pipe Class", `Length [${labels.length}]`);
    headers.push("Shut in");
    const rows = processedItems.map(i => {
      const lenDisplay = isImperial ? (i.length * 3.280839895).toFixed(2) : i.length;
      const flowCell = i.massFlow != null ? '' : formatFlowM3s(i.flow);
      const massFlowCell = i.massFlow != null ? formatMassFlow(i.massFlow) : '';
      const row = [i.displayType, i.label, ...(isPipes ? [i.from, i.to] : []), flowCell, ...(isPipes ? [] : [massFlowCell]), formatVelocity(i.velocity), formatDiffPressure(i.dp, 3), formatPressure(i.pStart), formatPressure(i.pEnd), formatTemperatureK(i.temp)];
      if (isPipes) {
        const sum = pipeSummaryText(i.item.data, scheduleOptions, classList);
        row.push(sum.size, sum.schedule, sum.pipeClass, lenDisplay);
      }
      // 'yes' for a fully shut-in pipe or component; a component shut in on one side names that side
      row.push(i.shutIn ? 'yes' : shutInCsvValue(i.item?.data?.telemetry));
      return row;
    });
    const blob = new Blob([buildCsv(headers, rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url); link.setAttribute("download", buildCsvFileName(cases.find(c => c.id === activeCaseId)?.name, activeTab)); link.click();
    URL.revokeObjectURL(url);
  }, [processedItems, activeTab, cases, activeCaseId, labels, isImperial, scheduleOptions, classList, formatMassFlow, formatFlowM3s, formatVelocity, formatPressure, formatDiffPressure, formatTemperatureK]);

  // The command list reaches the results panel's actions through this ref (Solve all cases, Export table as CSV, collapse)
  useEffect(() => {
    if (!commandsRef) return undefined;
    commandsRef.current = {
      solveAll: () => fetchBatchSimulations(),
      isBatchLoading,
      exportCsv: exportCSV,
      canExportCsv: activeTab === 'pipes' || activeTab === 'all',
      collapsed: panel.collapsed,
      toggleCollapsed: () => panel.setCollapsed(!panel.collapsed),
    };
    return () => { commandsRef.current = null; };
  });

  return (
    <section className="shell-results" aria-label="Results" style={{ height: `${panel.height}px` }}>
      {!panel.collapsed && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize data panel"
          aria-valuenow={panel.height}
          tabIndex={0}
          onPointerDown={panel.startDrag}
          onKeyDown={panel.onKeyDown}
          className="panel-resize-handle"
          title="Drag to resize (or use the arrow keys)"
        />
      )}
      <div className="datalist-header">
        <button
          type="button"
          onClick={() => panel.setCollapsed(!panel.collapsed)}
          aria-label={panel.collapsed ? 'Expand data panel' : 'Collapse data panel'}
          aria-expanded={!panel.collapsed}
          title={panel.collapsed ? 'Expand data panel' : 'Collapse data panel'}
          className="panel-collapse-btn"
        >
          <svg className={`panel-collapse-glyph${panel.collapsed ? ' is-collapsed' : ''}`} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 6l5 5 5-5" />
          </svg>
        </button>
        <div className="datalist-tabs">
          {RESULT_TABS.map(({ id, label, title }) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              className={`datalist-tab ${activeTab === id ? 'active' : ''}`}
              title={title}
            >
              {label}
            </button>
          ))}
        </div>

        {!panel.collapsed && (
        <div className="datalist-toolbar">
          {activeTab === 'pipes' || activeTab === 'all' ? (
            <>
              <div className="datalist-filter">
                <input
                  type="text"
                  placeholder="Filter list…"
                  aria-label="Filter list"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="form-input datalist-filter-input"
                />
                {filterText && <button onClick={() => setFilterText("")} aria-label="Clear filter" title="Clear filter" className="datalist-filter-clear"><CrossIcon size={12} /></button>}
              </div>
              <button
                onClick={handleAutoSortClick}
                className="btn-secondary btn-compact"
              >
                Auto sort
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSolveAll}
              disabled={isBatchLoading}
              title={isBatchLoading ? 'Cases are being solved' : 'Solve every operating case'}
              className="btn-secondary btn-compact"
            >
              Solve all cases
            </button>
          )}
        </div>
        )}
      </div>

      <div ref={scrollRef} className="matrix-scroll-container" style={{ flexGrow: 1, overflowY: 'auto', overflowX: 'auto', maxWidth: '100%', display: 'block' }}>
        {activeTab === 'cases' ? (
          <div style={{ display: 'inline-block', minWidth: '100%', boxSizing: 'border-box', verticalAlign: 'top' }}>
            {isBatchLoading || batchError ? (
              <BatchStatus isLoading={isBatchLoading} error={batchError} />
            ) : (
              <table style={{ width: '100%', height: 'max-content', borderCollapse: 'collapse', fontSize: 'var(--fs-xs)', textAlign: 'left', tableLayout: 'auto' }}>
                <thead>
                  <tr style={{ background: 'var(--color-surface-muted)', borderBottom: '2px solid var(--color-border)', color: 'var(--color-brand-ink)', fontWeight: '700', height: '40px' }}>
                    <th style={{ padding: '6px 12px', verticalAlign: 'middle', minWidth: '200px', whiteSpace: 'nowrap' }}>Performance Metric</th>
                    {displayCases.map((c, colIdx) => {
                      const caseId = c.case_id || c.id;
                      const caseName = c.case_name || c.name || '';
                      const isBase = c.is_base;
                      const isActive = caseId === activeCaseId;
                      const inputWidth = Math.max(65, Math.min(220, (caseName.length || 6) * 8 + 14));
                      const headerProps = caseHeaderProps({ caseId, caseName, isActive, onSelectCase, draggable: !isBase });

                      return (
                        <th 
                          key={caseId}
                          {...headerProps}
                          aria-current={isActive ? 'true' : undefined}
                          draggable={!isBase}
                          onDragStart={(e) => onCaseDragStart(e, colIdx)}
                          onDragOver={(e) => onCaseDragOver(e, colIdx)}
                          onDrop={(e) => onCaseDrop(e, colIdx)}
                          style={{ 
                            padding: '6px 12px', 
                            background: isActive ? ACTIVE_CASE_BG : 'inherit',
                            borderLeft: caseDragOverIdx === colIdx ? '3px solid var(--color-primary)' : '1px solid var(--color-border)',
                            opacity: caseDragIdx === colIdx ? 0.5 : 1,
                            ...headerProps.style,
                            verticalAlign: 'middle',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap', whiteSpace: 'nowrap' }}>
                            {!isBase && (
                              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-muted)', cursor: 'grab', userSelect: 'none' }} title="Drag column to reorder">
                                ⋮⋮
                              </span>
                            )}
                            <input 
                              aria-label="Case name"
                              style={{ 
                                width: `${inputWidth}px`, 
                                fontSize: 'var(--fs-xs)', 
                                border: '1px solid var(--color-border)', 
                                padding: '3px 6px', 
                                borderRadius: '5px', 
                                fontWeight: '700', 
                                color: isActive ? 'var(--color-primary-text)' : 'var(--color-text-primary)', 
                                outline: 'none', 
                                background: 'var(--color-surface)',
                                transition: 'width 0.15s ease'
                              }}
                              value={caseName} 
                              onChange={(e) => onRenameCase && onRenameCase(caseId, e.target.value)}
                              onPointerDown={(e) => e.stopPropagation()} 
                              onMouseDown={(e) => e.stopPropagation()}
                            />
                            {isBase && <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '800', color: 'var(--color-brand-ink)' }}>(Base)</span>}
                            {!isBase && onDeleteCase && (
                              <button aria-label="Delete this operating case"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  const ok = await confirmDialog({
                                    title: 'Delete case?',
                                    message: `Delete case "${caseName}"?`,
                                    confirmLabel: 'Delete',
                                    danger: true,
                                  });
                                  if (ok) onDeleteCase(caseId);
                                }}
                                title="Delete this operating case"
                                style={{ padding: '2px 6px', fontSize: 'var(--fs-xs)', borderRadius: '4px', border: '1px solid var(--color-danger-border)', background: 'var(--color-danger-tint)', cursor: 'pointer', color: 'var(--color-danger-text)', fontWeight: '600', whiteSpace: 'nowrap' }}
                              >
                                <TrashIcon size={12} style={{ color: 'var(--color-danger-text)' }} />
                              </button>
                            )}
                            {isCaseResultStale(c, caseInputHashes) && (
                              <span title="The diagram changed since this case was solved. Run the simulation again." style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-warning-text-strong)', background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning-border)', padding: '1px 6px', borderRadius: '10px', whiteSpace: 'nowrap' }}>Out of date</span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {/* Max Pressure */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px' }}>
                    <td style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle', minWidth: '200px', whiteSpace: 'nowrap' }}>System Max Pressure [{labels.pressureAbs}]</td>
                    {displayCases.map((c, colIdx) => {
                      const baseKpis = displayCases.find(b => b.is_base)?.kpis;
                      const kpis = c.kpis || {};
                      const val = kpis.max_pressure_bar;
                      const deltaStr = !c.is_base && baseKpis ? formatDelta(caseDisplayPressure(c, val), caseDisplayPressure(displayCases.find(b => b.is_base), baseKpis.max_pressure_bar), labels.pressureDiff) : null;
                      return (
                        <td key={c.case_id || c.id} style={{ padding: '6px 12px', background: (c.case_id || c.id) === activeCaseId ? ACTIVE_CASE_BG : 'inherit', borderLeft: caseDragOverIdx === colIdx ? '3px solid var(--color-primary)' : '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>{val !== undefined ? caseFormatPressure(c)(val) : '—'}</span>
                          {deltaStr && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text)', marginLeft: '8px' }}>{deltaStr}</span>}
                        </td>
                      );
                    })}
                  </tr>
                  {/* Min Pressure */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', background: 'var(--color-surface-hover)', height: '36px' }}>
                    <td style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle', minWidth: '200px', whiteSpace: 'nowrap' }}>System Min Pressure [{labels.pressureAbs}]</td>
                    {displayCases.map((c, colIdx) => {
                      const baseKpis = displayCases.find(b => b.is_base)?.kpis;
                      const kpis = c.kpis || {};
                      const val = kpis.min_pressure_bar;
                      const deltaStr = !c.is_base && baseKpis ? formatDelta(caseDisplayPressure(c, val), caseDisplayPressure(displayCases.find(b => b.is_base), baseKpis.min_pressure_bar), labels.pressureDiff) : null;
                      return (
                        <td key={c.case_id || c.id} style={{ padding: '6px 12px', background: (c.case_id || c.id) === activeCaseId ? ACTIVE_CASE_BG : 'inherit', borderLeft: caseDragOverIdx === colIdx ? '3px solid var(--color-primary)' : '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>{val !== undefined ? caseFormatPressure(c)(val) : '—'}</span>
                          {deltaStr && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text)', marginLeft: '8px' }}>{deltaStr}</span>}
                        </td>
                      );
                    })}
                  </tr>
                  {/* Sum of Pump Flows */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px' }}>
                    <td style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle', minWidth: '200px', whiteSpace: 'nowrap' }}>Sum of Pump Flows [{labels.flow}]</td>
                    {displayCases.map((c, colIdx) => {
                      const baseKpis = displayCases.find(b => b.is_base)?.kpis;
                      const kpis = c.kpis || {};
                      const val = kpis.total_flow_lmin;
                      const deltaStr = !c.is_base && baseKpis ? formatDelta(lminToDisplay(val), lminToDisplay(baseKpis.total_flow_lmin), labels.flow) : null;
                      return (
                        <td key={c.case_id || c.id} style={{ padding: '6px 12px', background: (c.case_id || c.id) === activeCaseId ? ACTIVE_CASE_BG : 'inherit', borderLeft: caseDragOverIdx === colIdx ? '3px solid var(--color-primary)' : '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>{val !== undefined ? formatFlow(val) : '—'}</span>
                          {deltaStr && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text)', marginLeft: '8px' }}>{deltaStr}</span>}
                        </td>
                      );
                    })}
                  </tr>
                  {/* Total Pump Power */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', background: 'var(--color-surface-hover)', height: '36px' }}>
                    <td style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle', minWidth: '200px', whiteSpace: 'nowrap' }}>Total Pump Power [{labels.power}]</td>
                    {displayCases.map((c, colIdx) => {
                      const baseKpis = displayCases.find(b => b.is_base)?.kpis;
                      const kpis = c.kpis || {};
                      const val = kpis.total_pump_power_kw;
                      const deltaStr = !c.is_base && baseKpis ? formatDelta(isImperial ? val * 1.34102209 : val, isImperial ? baseKpis.total_pump_power_kw * 1.34102209 : baseKpis.total_pump_power_kw, labels.power) : null;
                      return (
                        <td key={c.case_id || c.id} style={{ padding: '6px 12px', background: (c.case_id || c.id) === activeCaseId ? ACTIVE_CASE_BG : 'inherit', borderLeft: caseDragOverIdx === colIdx ? '3px solid var(--color-primary)' : '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>{val !== undefined ? formatPower(val) : '—'}</span>
                          {deltaStr && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text)', marginLeft: '8px' }}>{deltaStr}</span>}
                        </td>
                      );
                    })}
                  </tr>
                  {/* Cavitation Warning */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px' }}>
                    <td style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle', minWidth: '200px', whiteSpace: 'nowrap' }}>Cavitation Risk Status</td>
                    {displayCases.map((c, colIdx) => {
                      const hasCav = c.kpis?.has_cavitation_warning;
                      return (
                        <td key={c.case_id || c.id} style={{ padding: '6px 12px', background: (c.case_id || c.id) === activeCaseId ? ACTIVE_CASE_BG : 'inherit', borderLeft: caseDragOverIdx === colIdx ? '3px solid var(--color-primary)' : '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          {!c.kpis ? (
                            <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>—</span>
                          ) : hasCav ? (
                            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-danger-text)', background: 'var(--color-danger-tint)', padding: '2px 8px', borderRadius: '10px', border: '1px solid var(--color-danger-border)' }}>
                              <WarningIcon size={11} style={{ marginRight: '3px', verticalAlign: '-1px' }} />Cavitation risk
                            </span>
                          ) : (
                            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-success-text)', background: 'var(--color-success-tint)', padding: '2px 8px', borderRadius: '10px', border: '1px solid var(--color-success-border)' }}>
                              <CheckIcon size={11} style={{ marginRight: '3px', verticalAlign: '-1px' }} />Normal
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        ) : activeTab === 'measurements' ? (
          <div style={{ display: 'inline-block', minWidth: '100%', boxSizing: 'border-box', verticalAlign: 'top' }}>
            <BatchStatus isLoading={isBatchLoading} error={batchError} />
            <MeasurementsTable
              nodes={rawNodes || nodes}
              edges={rawEdges || edges}
              cases={displayCases}
              activeCaseId={activeCaseId}
              onSelectCase={onSelectCase}
              onSelectNode={onSelectNode}
              onUpdateNode={onUpdateNode}
              caseInputHashes={caseInputHashes}
              telemetryMode={telemetryMode}
              globalSettings={globalSettings}
              isImperial={isImperial}
            />
          </div>
        ) : activeTab === 'relief' ? (
          <div style={{ display: 'inline-block', minWidth: '100%', boxSizing: 'border-box', verticalAlign: 'top' }}>
            <BatchStatus isLoading={isBatchLoading} error={batchError} />
            {reliefDevices.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-base)', fontWeight: '600' }}>
                ℹ No Pressure Safety Valves or Rupture Discs in the current diagram. Drag a PSV or Rupture Disc from the sidebar onto the canvas to enable relief contingency analysis.
              </div>
            ) : (
              <>
              {!displayCases.some(c => c.telemetry?.relief) && (
                <div style={{ padding: '8px 12px', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)', fontWeight: '600' }}>
                  Run the simulation for results.
                </div>
              )}
              <table style={{ width: '100%', height: 'max-content', borderCollapse: 'collapse', fontSize: 'var(--fs-xs)', textAlign: 'left', tableLayout: 'auto' }}>
                <thead>
                  <tr style={{ background: 'var(--color-surface-muted)', borderBottom: '2px solid var(--color-border)', color: 'var(--color-brand-ink)', fontWeight: '700', height: '40px' }}>
                    <th style={{ padding: '6px 12px', verticalAlign: 'middle', width: '180px', minWidth: '180px', whiteSpace: 'nowrap' }}>Relief Equipment Tag</th>
                    <th style={{ padding: '6px 12px', verticalAlign: 'middle', width: '140px', minWidth: '140px', whiteSpace: 'nowrap' }}>Equipment Type</th>
                    <th style={{ padding: '6px 12px', verticalAlign: 'middle', width: '120px', minWidth: '120px', whiteSpace: 'nowrap' }}>Set / Burst Rating</th>
                    {displayCases.map(c => {
                      const caseId = c.id || c.case_id;
                      const isActive = caseId === activeCaseId;
                      const headerProps = caseHeaderProps({ caseId, caseName: c.name || c.case_name || '', isActive, onSelectCase });
                      return (
                        <th key={caseId} {...headerProps} aria-current={isActive ? 'true' : undefined} style={{ ...headerProps.style, padding: '6px 12px', verticalAlign: 'middle', minWidth: '160px', background: isActive ? ACTIVE_CASE_BG : 'inherit', borderLeft: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap', whiteSpace: 'nowrap' }}>
                            <span>{c.name || c.case_name} {c.is_base ? '(Base)' : ''}</span>
                            {isCaseResultStale(c, caseInputHashes) && (
                              <span title="The diagram changed since this case was solved. Run the simulation again." style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: 'var(--color-warning-text-strong)', background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning-border)', padding: '1px 6px', borderRadius: '10px', whiteSpace: 'nowrap' }}>Out of date</span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {reliefDevices.map((dev, idx) => {
                    const devTypeLabel = dev.type === 'rupture_disc'
                      ? 'Rupture Disc'
                      : (dev.data?.action_mode === 'modulating' ? 'PSV (Modulating)' : 'PSV (Pop Action)');
                    // Set / burst pressure in gauge; older files without it show "missing"
                    const ratingBarg = dev.type === 'rupture_disc' ? dev.data?.burst_pressure_barg : dev.data?.set_pressure_barg;
                    const ratingLabel = ratingBarg ? formatPressureGauge(Number(ratingBarg)) : 'missing';

                    return (
                      <tr key={dev.id} style={{ borderBottom: '1px solid var(--color-border-hover)', background: idx % 2 === 0 ? 'var(--color-surface)' : 'var(--color-surface-hover)', height: '36px' }}>
                        <td {...clickableProps} 
                          onClick={() => onSelectNode && onSelectNode(dev.id)} 
                          style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-primary-text)', cursor: 'pointer', verticalAlign: 'middle' }}
                          title="Click to locate on canvas"
                        >
                          {dev.data?.label || dev.id}
                        </td>
                        <td style={{ padding: '6px 12px', color: 'var(--color-text-secondary)', verticalAlign: 'middle' }}>{devTypeLabel}</td>
                        <td style={{ padding: '6px 12px', fontWeight: '600', color: 'var(--color-text-primary)', verticalAlign: 'middle' }}>{ratingLabel}</td>
                        
                        {displayCases.map(c => {
                          const caseId = c.id || c.case_id;
                          const forcedState = effectiveForcedState(cases, rawNodes || nodes, caseId, dev.id);

                          return (
                            <td key={caseId} style={{ padding: '4px 12px', background: caseId === activeCaseId ? ACTIVE_CASE_BG : 'inherit', borderLeft: '1px solid var(--color-border)', verticalAlign: 'middle' }}>
                              <select
                                aria-label={`${dev.data?.label || dev.id} state in ${c.case_name || c.name || 'case'}`}
                                value={forcedState}
                                onChange={(e) => handleMatrixForcedStateChange(caseId, dev.id, e.target.value)}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: 'var(--fs-xs)',
                                  fontWeight: '700',
                                  borderRadius: '6px',
                                  border: `1px solid ${
                                    forcedState === 'forced_closed' ? 'var(--color-danger-border)' : (forcedState === 'forced_open' ? 'var(--color-warning-bg)' : 'var(--color-border)')
                                  }`,
                                  background: forcedState === 'forced_closed' ? 'var(--color-danger-tint)' : (forcedState === 'forced_open' ? 'var(--color-warning-bg)' : 'var(--color-surface)'),
                                  color: forcedState === 'forced_closed' ? 'var(--color-danger-text)' : (forcedState === 'forced_open' ? 'var(--color-warning-text)' : 'var(--color-text-primary)'),
                                  cursor: 'pointer',
                                  outline: 'none',
                                  width: '100%'
                                }}
                              >
                                <option value="auto">Auto (Normal Relief)</option>
                                <option value="forced_closed">Forced Closed</option>
                                <option value="forced_open">Forced Open</option>
                              </select>
                              <ReliefDeviceResult
                                result={c.telemetry?.relief?.devices?.[dev.id]}
                                hasResults={Boolean(c.telemetry?.relief)}
                                formatPressure={caseFormatPressure(c)}
                                unit={labels.pressureAbs}
                                formatPressureGauge={formatPressureGauge}
                                formatFlow={formatFlow}
                                flowUnit={labels.flow}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {/*
                    RELIEF CONTINGENCY PRESSURE METRICS (steady states, bar(a)):
                    1. Relieved: relief devices in their final state.
                    2. Peak: highest of the relief opening snapshots (each device exactly at its set pressure,
                       found on a ramp of the pumps and sources) and the relieved state.
                    3. Unmitigated: all relief devices held closed.
                  */}
                   {/* Relieved System Pressure */}
                   <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px', background: telemetryMode === 'mitigated' ? 'var(--color-success-tint)' : 'var(--color-surface)' }}>
                     <td colSpan={3} title="Steady-state maximum pressure with the relief devices in their final state" style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-success-text)', verticalAlign: 'middle' }}>
                       Relieved system pressure [{labels.pressureAbs}]
                     </td>
                     {displayCases.map(c => {
                       const pRelieved = c.kpis?.relieved_pressure_bara ?? c.kpis?.max_pressure_bar ?? calculateMaxPressureBar(c.telemetry);
                       return (
                         <td key={c.id || c.case_id} style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-success-text)', borderLeft: '1px solid var(--color-border)', verticalAlign: 'middle' }}>
                           {pRelieved !== undefined ? caseFormatPressure(c)(pRelieved) : '—'}
                         </td>
                       );
                     })}
                   </tr>

                   {/* Peak System Pressure */}
                   <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px', background: telemetryMode === 'peak' ? 'var(--color-warning-bg)' : 'var(--color-surface)' }}>
                     <td colSpan={3} title="Highest steady-state pressure at the moment a relief device reaches its set pressure (pumps and sources ramped up), or the relieved pressure if higher" style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-warning-text)', verticalAlign: 'middle' }}>
                       Peak system pressure [{labels.pressureAbs}]
                     </td>
                     {displayCases.map(c => {
                       const caseId = c.id || c.case_id;
                       const peak = c.telemetry?.relief?.peak;
                       let value = '—';
                       let note = c.telemetry ? 'Re-run the simulation' : null;
                       let title;
                       if (peak && !peak.available) {
                         note = 'Not available';
                         title = peak.reason;
                       } else if (peak) {
                         value = caseFormatPressure(c)(peak.pressure_bara);
                         note = peak.source === 'opening' ? null : 'Equals the relieved state';
                       }
                       return (
                         <td key={caseId} title={title} style={{ padding: '6px 12px', borderLeft: '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                           <div style={{ fontWeight: '700', color: 'var(--color-warning-text)' }}>{value}</div>
                           {note && <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>{note}</div>}
                         </td>
                       );
                     })}
                   </tr>

                   {/* Unmitigated Peak Pressure */}
                   <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px', background: telemetryMode === 'unmitigated_global' ? 'var(--color-danger-tint)' : 'var(--color-surface)' }}>
                     <td colSpan={3} title="Steady-state maximum pressure with all relief devices held closed" style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-danger-text)', verticalAlign: 'middle' }}>
                       Unmitigated peak pressure [{labels.pressureAbs}]
                     </td>
                     {displayCases.map(c => {
                       const caseId = c.id || c.case_id;
                       const unmit = caseId === activeCaseId ? (telemetryUnmitigated || c.telemetry_unmitigated) : c.telemetry_unmitigated;
                       const pMaxUnmit = c.kpis?.unmitigated_peak_pressure_bara ?? calculateMaxPressureBar(unmit);
                       return (
                         <td key={caseId} style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-danger-text)', borderLeft: '1px solid var(--color-border)', verticalAlign: 'middle' }}>
                           {pMaxUnmit !== undefined ? caseFormatPressure(c)(pMaxUnmit) : '—'}
                         </td>
                       );
                     })}
                   </tr>

                  {/* First Relief Opening */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', height: '36px' }}>
                    <td colSpan={3} title="Relief device that reaches its set pressure first, and the driver load (pumps and sources, % of their case value) at which it does" style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle' }}>
                      First relief opening
                    </td>
                    {displayCases.map(c => {
                      const devices = c.telemetry?.relief?.devices;
                      const first = devices ? Object.entries(devices).filter(([, d]) => d.opening_order === 1) : [];
                      let text = '—';
                      if (c.telemetry?.relief?.peak?.available === false) {
                        text = 'Not available';
                      } else if (devices) {
                        text = first.length
                          ? `${first.map(([id]) => reliefDeviceLabel(id)).join(', ')} · ${first[0][1].opening_ramp_pct} % load`
                          : 'None (no device reaches its set pressure)';
                      }
                      return (
                        <td key={c.id || c.case_id} style={{ padding: '6px 12px', fontWeight: '600', color: 'var(--color-text-primary)', borderLeft: '1px solid var(--color-border)', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          {text}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Total Relief Flow */}
                  <tr style={{ borderBottom: '1px solid var(--color-border-hover)', background: 'var(--color-surface-hover)', height: '36px' }}>
                    <td colSpan={3} style={{ padding: '6px 12px', fontWeight: '700', color: 'var(--color-text-primary)', verticalAlign: 'middle' }}>Total Relief Flow [{labels.flow}]</td>
                    {displayCases.map(c => {
                      const totalReliefFlow = reliefDevices.reduce((sum, dev) => {
                        const devTel = c.telemetry?.nodes?.[dev.id];
                        const qOut = devTel?.outlets?.[0]?.flow_rate || 0;
                        return sum + Math.abs(qOut);
                      }, 0) * 60000;
                      return (
                        <td key={c.id || c.case_id} style={{ padding: '6px 12px', fontWeight: '600', color: 'var(--color-text-primary)', borderLeft: '1px solid var(--color-border)', verticalAlign: 'middle' }}>
                          {c.telemetry ? formatFlow(totalReliefFlow) : '—'}
                        </td>
                      );
                    })}
                  </tr>

                </tbody>
              </table>
              </>
            )}
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--fs-xs)', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--color-surface-muted)', borderBottom: '2px solid var(--color-border)', color: 'var(--color-brand-ink)', fontWeight: '700', position: 'sticky', top: 0, zIndex: 1 }}>

              <th style={{ padding: '8px', width: '40px' }}></th>
              <SortHeader label="Type" sortKey="displayType" sortConfig={sortConfig} requestSort={requestSort} />
              <SortHeader label="Name" sortKey="label" sortConfig={sortConfig} requestSort={requestSort} />
              {activeTab === 'pipes' && <SortHeader label="From" sortKey="from" sortConfig={sortConfig} requestSort={requestSort} />}
              {activeTab === 'pipes' && <SortHeader label="To" sortKey="to" sortConfig={sortConfig} requestSort={requestSort} />}
              <SortHeader label={`Flow [${labels.flow}]`} sortKey="flow" align="right" sortConfig={sortConfig} requestSort={requestSort} />
              {activeTab !== 'pipes' && <SortHeader label={`Mass Flow [${labels.massFlow}]`} sortKey="massFlow" align="right" sortConfig={sortConfig} requestSort={requestSort} />}
              <SortHeader label={`Velocity [${labels.velocity}]`} sortKey="velocity" align="right" sortConfig={sortConfig} requestSort={requestSort} />

              <SortHeader label={`ΔP [${labels.pressureDiff}]`} sortKey="dp" align="right" sortConfig={sortConfig} requestSort={requestSort} />
              <SortHeader label={`P Start [${labels.pressureAbs}]`} sortKey="pStart" align="right" sortConfig={sortConfig} requestSort={requestSort} />
              <SortHeader label={`P End [${labels.pressureAbs}]`} sortKey="pEnd" align="right" sortConfig={sortConfig} requestSort={requestSort} />
              <SortHeader label={`Temp [${labels.temperature}]`} sortKey="temp" align="right" sortConfig={sortConfig} requestSort={requestSort} />
              {activeTab === 'pipes' && <th style={{ padding: '8px' }}>NPS / Size</th>}
              {activeTab === 'pipes' && <th style={{ padding: '8px' }}>Schedule</th>}
              {activeTab === 'pipes' && <th style={{ padding: '8px' }}>Pipe Class</th>}
              {activeTab === 'pipes' && <SortHeader label={`Length [${labels.length}]`} sortKey="length" align="right" sortConfig={sortConfig} requestSort={requestSort} />}
            </tr>
          </thead>
          <tbody>
            {processedItems.map((entry, idx) => (
              <DataListRow
                key={entry.item.id}
                entry={entry}
                idx={idx}
                activeTab={activeTab}
                isDragged={draggedIdx === entry.originalIndex}
                isDragOver={dragOverIdx === entry.originalIndex}
                sortActive={!!sortConfig.key}
                isEditing={isEditing}
                scheduleOptions={scheduleOptions}
                classList={classList}
                catalogPipeClasses={catalogPipeClasses}
                projectRulesLoaded={projectRulesLoaded}
                allowCustomPipes={allowCustomPipes}
                isImperial={isImperial}
                rowOptions={rowOptions}
                rowRefs={rowRefs}
                setIsEditing={setIsEditing}
                onDragStart={stableDragStart}
                onDragOver={stableDragOver}
                onDrop={stableDrop}
                handleRowClick={stableRowClick}
                onUpdateEdge={stableUpdateEdge}
                onUpdateNode={stableUpdateNode}
                formatFlowM3s={formatFlowM3s}
                formatMassFlow={formatMassFlow}
                formatVelocity={formatVelocity}
                formatDiffPressure={formatDiffPressure}
                formatPressure={formatPressure}
                formatTemperatureK={formatTemperatureK}
              />
            ))}
          </tbody>

        </table>
        )}
      </div>
    </section>
  );
}
