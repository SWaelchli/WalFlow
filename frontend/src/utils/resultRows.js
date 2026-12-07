// Row and cell computation of the results panel, shared by the tabs and by the results export
// (utils/resultsExport.js) so the two cannot drift. Pure functions: inputs in, plain values out.
import { componentLabel } from '../constants/componentLabels';
import { NEUTRAL_TYPES } from './networkValidation';
import { BOUNDARY_PORT_TYPES } from './boundaryLayout';
import { neutralPorts, firstPiped, netPortFlow, junctionThroughflow, netMassFlow, ownerNodeId } from './nodeReadouts';
import { isPortStagnant, isNodeStagnant, isPipeStagnant } from './stagnant';
import { getCaseTelemetrySet } from './case_resolver';
import {
  instrumentInput, describeInstrumentInput, effectiveBasis, convertBasis, readInstrument, alarmState, formatReading,
} from './instrumentReadings';

const DASH = '—';

/** Fields of a component row from its telemetry (null telemetry gives empty cells). */
export function nodeRowFields(node, telemetry, edges) {
  // Missing results stay null and show as "—", never as 0 bar / 20 °C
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
    label: node.data.label || node.id,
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
    velocity: null,
  };
}

/** Fields of a pipe row from its telemetry. */
export function edgeRowFields(edge, telemetry, nodeById) {
  const pStart = telemetry?.inlets?.[0]?.pressure ?? null;
  const pEnd = telemetry?.outlets?.[0]?.pressure ?? null;
  const flow = telemetry?.outlets?.[0]?.flow_rate ?? null;
  const nameOfNode = (id) => { const n = nodeById.get(ownerNodeId(id)); return n ? (n.data?.label || n.id) : ownerNodeId(id); };
  const diaValue = edge.data.diameter_m || 0.1;
  const area = Math.PI * Math.pow(diaValue, 2) / 4;
  return {
    label: edge.data.label || edge.id, displayType: 'Pipe', from: nameOfNode(edge.source), to: nameOfNode(edge.target), massFlow: null,
    flow, dp: pStart != null && pEnd != null ? Math.abs(pStart - pEnd) / 100000 : null,
    pStart: pStart != null ? pStart / 100000 : null, pEnd: pEnd != null ? pEnd / 100000 : null,
    temp: telemetry?.outlets?.[0]?.temperature ?? telemetry?.inlets?.[0]?.temperature ?? null,
    velocity: flow != null && area > 0 ? flow / area : null,
    shutIn: isPipeStagnant(telemetry),
    stagStart: false, stagEnd: false, stagTemp: false,
    length: edge.data.length_m || 0,
  };
}

/**
 * Rows of one list in list order (`manualOrder` entries { type, id }): the pipes (kind 'edge') or the components
 * (kind 'node'). `telemetryOf(type, item)` gives the results to read; it defaults to the item's own telemetry.
 */
export function buildResultRows({ manualOrder, nodes, edges, kind, telemetryOf }) {
  const nodeById = new Map(nodes.map(n => [n.id, n]));
  const edgeById = new Map(edges.map(e => [e.id, e]));
  const telemetryFor = telemetryOf || ((type, item) => item.data?.telemetry);
  // A tank's mass flow reads densities from its pipes: they must carry the same case's results as the tank
  const caseEdges = telemetryOf ? edges.map(e => ({ ...e, data: { ...e.data, telemetry: telemetryOf('edge', e) } })) : edges;
  return manualOrder.map((ref, index) => {
    if (ref.type === 'node') {
      const node = nodeById.get(ref.id);
      if (!node || node.type === 'text_bubble' || node.type === 'note') return null;
      return { ...ref, originalIndex: index, item: node, ...nodeRowFields(node, telemetryFor('node', node), caseEdges) };
    }
    const edge = edgeById.get(ref.id);
    if (!edge) return null;
    // EXCLUDE SIGNALS
    if (edge.data?.type === 'SIGNAL') return null;
    return { ...ref, originalIndex: index, item: edge, ...edgeRowFields(edge, telemetryFor('edge', edge), nodeById) };
  }).filter(i => i !== null && i.type === kind);
}

// ---- Cases matrix -------------------------------------------------------------------------------------------

export const formatDelta = (val, baseVal, unit = '') => {
  if (val === undefined || baseVal === undefined || val === null || baseVal === null) return null;
  const delta = val - baseVal;
  if (Math.abs(delta) < 1e-4) return null;
  const pct = baseVal !== 0 ? (delta / baseVal) * 100 : 0;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(2)} ${unit} (${sign}${pct.toFixed(1)}%)`;
};

export const calculateMaxPressureBar = (telemetry) => {
  if (!telemetry) return undefined;
  if (telemetry.kpis?.max_pressure_bar !== undefined) return telemetry.kpis.max_pressure_bar;
  let maxPa = 0;
  const scan = (ports) => (ports || []).forEach(port => {
    if (typeof port?.pressure === 'number' && port.pressure > maxPa) maxPa = port.pressure;
  });
  if (telemetry.nodes) {
    Object.values(telemetry.nodes).forEach(node => { scan(node.inlets); scan(node.outlets); scan(node.ports); });
  }
  if (telemetry.edges) {
    Object.values(telemetry.edges).forEach(edge => { scan(edge.inlets); scan(edge.outlets); });
  }
  return maxPa > 0 ? maxPa / 100000.0 : undefined;
};

/**
 * Rows of the Cases matrix. `cases` carry their kpis; `fmt` = { labels, isImperial, formatFlow, formatPower,
 * lminToDisplay, formatPressureFor(c) -> (bar) => text, displayPressureFor(c, bar) -> number }.
 * A row is { key, label, kind: 'metric' | 'cavitation', cells } with a cell { text, delta } for a metric
 * (delta against the base case, null when none) and { status: 'none' | 'risk' | 'normal' } for cavitation.
 */
export function casesMatrixRows(cases, fmt) {
  const { labels, isImperial } = fmt;
  const base = cases.find(b => b.is_base);
  const baseKpis = base?.kpis;
  const metric = (key, label, valueOf, textOf, deltaOf) => ({
    key, label, kind: 'metric',
    cells: cases.map(c => {
      const val = valueOf(c.kpis || {});
      return { text: val !== undefined ? textOf(c, val) : DASH, delta: !c.is_base && baseKpis ? deltaOf(c, val, baseKpis) : null };
    }),
  });
  return [
    metric('max-pressure', `System Max Pressure [${labels.pressureAbs}]`, k => k.max_pressure_bar,
      (c, v) => fmt.formatPressureFor(c)(v),
      (c, v, bk) => formatDelta(fmt.displayPressureFor(c, v), fmt.displayPressureFor(base, bk.max_pressure_bar), labels.pressureDiff)),
    metric('min-pressure', `System Min Pressure [${labels.pressureAbs}]`, k => k.min_pressure_bar,
      (c, v) => fmt.formatPressureFor(c)(v),
      (c, v, bk) => formatDelta(fmt.displayPressureFor(c, v), fmt.displayPressureFor(base, bk.min_pressure_bar), labels.pressureDiff)),
    metric('pump-flow', `Sum of Pump Flows [${labels.flow}]`, k => k.total_flow_lmin,
      (c, v) => fmt.formatFlow(v),
      (c, v, bk) => formatDelta(fmt.lminToDisplay(v), fmt.lminToDisplay(bk.total_flow_lmin), labels.flow)),
    metric('pump-power', `Total Pump Power [${labels.power}]`, k => k.total_pump_power_kw,
      (c, v) => fmt.formatPower(v),
      (c, v, bk) => formatDelta(isImperial ? v * 1.34102209 : v, isImperial ? bk.total_pump_power_kw * 1.34102209 : bk.total_pump_power_kw, labels.power)),
    {
      key: 'cavitation', label: 'Cavitation Risk Status', kind: 'cavitation',
      cells: cases.map(c => ({ status: !c.kpis ? 'none' : c.kpis.has_cavitation_warning ? 'risk' : 'normal' })),
    },
  ];
}

/** Text of a cavitation cell as the tab shows it. */
export const CAVITATION_TEXT = { none: DASH, risk: 'Cavitation risk', normal: 'Normal' };

// ---- Relief matrix ------------------------------------------------------------------------------------------

export const RELIEF_BADGES = {
  open: { color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)', border: 'var(--color-warning-border)' },
  overcapacity: { color: 'var(--color-danger-text)', bg: 'var(--color-danger-tint)', border: 'var(--color-danger-border)' },
  closed: { color: 'var(--color-text-secondary)', bg: 'var(--color-surface-muted)', border: 'var(--color-border)' },
};

export const reliefBadge = (result) => {
  if (result.forced_state === 'forced_closed') return { label: 'Forced closed', ...RELIEF_BADGES.closed };
  if (result.status === 'overcapacity') return { label: 'Overcapacity', ...RELIEF_BADGES.overcapacity };
  if (result.status === 'burst') return { label: 'Burst', ...RELIEF_BADGES.open };
  if (result.status === 'cycling') return { label: 'Cycling', ...RELIEF_BADGES.open, title: 'Pop valve oversized for this load: the inlet cycles between reseat and set pressure. The flow is the average relief load.' };
  if (result.status === 'modulating') return { label: result.lift_pct != null ? `Modulating ${Math.round(result.lift_pct)} %` : 'Modulating', ...RELIEF_BADGES.open };
  if (result.status === 'open' || result.status === 'cracked') return { label: result.forced_state === 'forced_open' ? 'Forced open' : 'Open', ...RELIEF_BADGES.open };
  return { label: 'Closed', ...RELIEF_BADGES.closed };
};

export const FORCED_STATE_LABELS = {
  auto: 'Auto (Normal Relief)',
  forced_closed: 'Forced Closed',
  forced_open: 'Forced Open',
};

export const reliefTypeLabel = (dev) => (dev.type === 'rupture_disc'
  ? 'Rupture Disc'
  : (dev.data?.action_mode === 'modulating' ? 'PSV (Modulating)' : 'PSV (Pop Action)'));

/** Set / burst pressure in gauge; older files without it show "missing". */
export const reliefRatingLabel = (dev, formatPressureGauge) => {
  const ratingBarg = dev.type === 'rupture_disc' ? dev.data?.burst_pressure_barg : dev.data?.set_pressure_barg;
  return ratingBarg ? formatPressureGauge(Number(ratingBarg)) : 'missing';
};

/** The result lines of one device in one case, as text (the same facts the cell shows under the state selector). */
export function reliefResultText(result, { formatPressure, unit }) {
  if (!result) return '';
  const badge = reliefBadge(result);
  const opens = result.inlet_at_opening_bara != null;
  const head = `${badge.label}${result.opening_order ? ` #${result.opening_order}` : ''}`;
  const final = `${opens ? `Opens ${formatPressure(result.inlet_at_opening_bara)} · ` : ''}Final ${result.inlet_relieved_bara != null ? formatPressure(result.inlet_relieved_bara) : DASH} ${unit}`;
  return `${head}; ${final}`;
}

/**
 * The summary rows of the Relief matrix for one case: { relieved, peak: { value, note, title }, unmitigated,
 * firstOpening, totalFlow } as text. `unmitigatedTelemetry` is the case's unmitigated results.
 */
export function reliefSummaryCells(c, { devices, formatPressureFor, formatFlow, deviceLabel, unmitigatedTelemetry }) {
  const fp = formatPressureFor(c);
  const pRelieved = c.kpis?.relieved_pressure_bara ?? c.kpis?.max_pressure_bar ?? calculateMaxPressureBar(c.telemetry);

  const peak = c.telemetry?.relief?.peak;
  let peakValue = DASH;
  let peakNote = c.telemetry ? 'Re-run the simulation' : null;
  let peakTitle;
  if (peak && !peak.available) {
    peakNote = 'Not available';
    peakTitle = peak.reason;
  } else if (peak) {
    peakValue = fp(peak.pressure_bara);
    peakNote = peak.source === 'opening' ? null : 'Equals the relieved state';
  }

  const pMaxUnmit = c.kpis?.unmitigated_peak_pressure_bara ?? calculateMaxPressureBar(unmitigatedTelemetry);

  const reliefDevices = c.telemetry?.relief?.devices;
  const first = reliefDevices ? Object.entries(reliefDevices).filter(([, d]) => d.opening_order === 1) : [];
  let firstOpening = DASH;
  if (c.telemetry?.relief?.peak?.available === false) {
    firstOpening = 'Not available';
  } else if (reliefDevices) {
    firstOpening = first.length
      ? `${first.map(([id]) => deviceLabel(id)).join(', ')} · ${first[0][1].opening_ramp_pct} % load`
      : 'None (no device reaches its set pressure)';
  }

  const totalReliefFlow = devices.reduce((sum, dev) => {
    const qOut = c.telemetry?.nodes?.[dev.id]?.outlets?.[0]?.flow_rate || 0;
    return sum + Math.abs(qOut);
  }, 0) * 60000;

  return {
    relieved: pRelieved !== undefined ? fp(pRelieved) : DASH,
    peak: { value: peakValue, note: peakNote, title: peakTitle },
    unmitigated: pMaxUnmit !== undefined ? fp(pMaxUnmit) : DASH,
    firstOpening,
    totalFlow: c.telemetry ? formatFlow(totalReliefFlow) : DASH,
  };
}

// ---- Measurements matrix ------------------------------------------------------------------------------------

export const storedBasisOf = (data) => (data?.pressure_basis === 'absolute' ? 'absolute' : 'gauge');

/** Where the instrument senses: "PIT tap 1", or "+ FT-1 inlet 0 / − FT-1 outlet 0" for a ΔP. */
export const locationText = (inst, nodes, edges) => {
  const plus = describeInstrumentInput(instrumentInput(inst.id, edges), nodes);
  if (inst.data?.variable !== 'dP') return plus;
  const minus = describeInstrumentInput(instrumentInput(inst.id, edges, 'signal-in-ref'), nodes);
  return plus || minus ? `+ ${plus || '?'}  /  − ${minus || '?'}` : null;
};

/**
 * Reading of one instrument in one case: { value, state, text, unit }. Pressure is read with the case's atmospheric
 * pressure (the drawing's when the case sets none) and shown in the instrument's own basis.
 */
export function measurementReading({ inst, c, nodes, edges, telemetryMode, globalSettings, pressureBasis, atmosphericPa, isImperial, flowUnit }) {
  const data = inst.data || {};
  const variable = data.variable || 'P';
  const basis = effectiveBasis(data, pressureBasis);
  const atmPa = c.overrides?.global_settings?.atmospheric_pressure ?? globalSettings?.atmospheric_pressure;
  const set = getCaseTelemetrySet(c, telemetryMode);
  const value = set ? readInstrument(inst, edges, set, atmPa, nodes) : null;
  const state = alarmState(value, data);
  const { text, unit } = formatReading(
    variable,
    variable === 'P' ? convertBasis(value, storedBasisOf(data), basis, atmPa ?? atmosphericPa) : value,
    basis, isImperial, flowUnit);
  return { value, state, text, unit };
}

// ---- Batch results ------------------------------------------------------------------------------------------

/** Cases with the results of a batch solve laid over them; a case the batch failed on has no results. */
export const casesWithFreshResults = (cases, batchResults) => cases.map((c) => {
  const m = (batchResults || []).find(b => b.case_id === c.id);
  if (!m) return c;
  if (m.status === 'error') return { ...c, telemetry: null, telemetry_unmitigated: null, telemetry_peak: null, kpis: null };
  return {
    ...c,
    telemetry: m.telemetry || c.telemetry,
    telemetry_unmitigated: m.telemetry_unmitigated || c.telemetry_unmitigated,
    telemetry_peak: m.telemetry ? (m.telemetry_peak ?? null) : (c.telemetry_peak ?? null),
    kpis: m.kpis || c.kpis,
  };
});

/** Names of the cases the batch solve failed on. */
export const failedCaseNames = (cases, batchResults) => (batchResults || [])
  .filter(b => b.status === 'error')
  .map(b => cases.find(c => c.id === b.case_id)?.name || b.case_name || b.case_id);
