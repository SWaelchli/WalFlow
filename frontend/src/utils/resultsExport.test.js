import { describe, it, expect } from 'vitest';
import {
  buildRowsTable, buildCasesTable, buildReliefTable, buildMeasurementsTable, buildResultsTables, buildCsvZip, buildExportFileName,
} from './resultsExport';
import { readZip, zipText } from '../test/zipRead';

const show = (v) => (v == null ? '—' : String(v));
const labels = { flow: 'L/min', massFlow: 'kg/s', velocity: 'm/s', pressureDiff: 'bar', pressureAbs: 'bar(a)', temperature: '°C', length: 'm', power: 'kW' };
const fmt = {
  formatFlowM3s: show, formatMassFlow: show, formatVelocity: show, formatDiffPressure: show, formatTemperatureK: show,
  formatFlow: show, formatPower: show, lminToDisplay: (v) => v, formatPressureGauge: show,
  formatPressureFor: () => show, displayPressureFor: (c, bar) => bar,
};

const tank = (id, label) => ({ id, type: 'tank', position: { x: 0, y: 0 }, data: { label } });
const pipe = (id, label, source, target) => ({ id, source, target, data: { type: 'PIPE', label, length_m: 25, diameter_m: 0.1 } });
const port = (pressure, flow_rate) => ({ pressure, flow_rate, temperature: 300 });
const pipeResult = (p0, p1, q) => ({ inlets: [port(p0, q)], outlets: [port(p1, q)] });

const nodes = [tank('n1', 'T-1'), tank('n2', 'T-2')];
const edges = [pipe('e1', 'Pipe A', 'n1', 'n2'), pipe('e2', 'Pipe B', 'n1', 'n2')];
const solved = (id, name, extra) => ({ id, name, overrides: { nodes: {} }, kpis: {}, telemetry: { nodes: {}, edges: {} }, ...extra });
// Pipe B comes before Pipe A in the list; Beta has results for Pipe A only
const cases = [
  solved('c1', 'Alpha', { is_base: true, telemetry: { nodes: {}, edges: { e1: pipeResult(3e5, 2e5, 0.01), e2: pipeResult(5e5, 4e5, 0.02) } } }),
  solved('c2', 'Beta', { telemetry: { nodes: {}, edges: { e1: pipeResult(7e5, 6e5, 0.03) } } }),
];
const manualOrder = [{ type: 'edge', id: 'e2' }, { type: 'edge', id: 'e1' }, { type: 'node', id: 'n1' }, { type: 'node', id: 'n2' }];

const base = {
  cases, nodes, edges, manualOrder, labels, fmt: { ...fmt, labels, isImperial: false }, isImperial: false, activeCaseId: 'c1',
  telemetryMode: 'mitigated', globalSettings: {}, pressureBasis: 'absolute', atmosphericPa: 101325, flowUnit: 'lmin',
  pipeSummary: () => ({ size: '4"', schedule: 'STD', pipeClass: 'CS' }),
};
const col = (table, header) => table.headers.findIndex((h) => h.startsWith(header));

describe('Pipes and Equipment tables', () => {
  it('Pipes: the case first, then every case in case order with its rows in list order, each read from that case', () => {
    const t = buildRowsTable('pipes', base);
    expect(t.name).toBe('Pipes');
    expect(t.headers.slice(0, 5)).toEqual(['Case', 'Type', 'Name', 'From', 'To']);
    expect(t.rows.map((r) => [r[0], r[col(t, 'Name')]])).toEqual([['Alpha', 'Pipe B'], ['Alpha', 'Pipe A'], ['Beta', 'Pipe B'], ['Beta', 'Pipe A']]);
    const p = col(t, 'P Start');
    expect(t.rows.map((r) => r[p])).toEqual(['5', '3', '', '7']);
    t.rows.forEach((r) => expect(r).toHaveLength(t.headers.length));
  });

  it('missing values are blank cells, never a dash, and the length stays a number', () => {
    const t = buildRowsTable('pipes', base);
    const betaB = t.rows[2];
    [col(t, 'Flow'), col(t, 'Velocity'), col(t, 'ΔP'), col(t, 'P Start'), col(t, 'P End'), col(t, 'Temp')].forEach((i) => expect(betaB[i]).toBe(''));
    expect(betaB[col(t, 'Length')]).toBe(25);
    t.rows.forEach((r) => expect(r).not.toContain('—'));
  });

  it('Equipment: components only, with a Mass Flow column and no From and To', () => {
    const t = buildRowsTable('equipment', base);
    expect(t.name).toBe('Equipment');
    expect(t.headers.slice(0, 3)).toEqual(['Case', 'Type', 'Name']);
    expect(t.headers).toContain('Mass Flow [kg/s]');
    expect(t.headers).not.toContain('From');
    expect(t.rows.map((r) => [r[0], r[2]])).toEqual([['Alpha', 'T-1'], ['Alpha', 'T-2'], ['Beta', 'T-1'], ['Beta', 'T-2']]);
  });
});

describe('tank mass flow per case', () => {
  it('uses the pipe densities of its own case, not those the pipe carries for the active case', () => {
    const feed = { ...pipe('feed', 'Feed', 'n2', 'n1'), targetHandle: 'port-0', data: { ...pipe('feed', 'Feed', 'n2', 'n1').data, telemetry: { inlets: [{ density: 100 }], outlets: [{ density: 100 }] } } };
    const rho = (d) => ({ inlets: [{ density: d }], outlets: [{ density: d }] });
    const tankAt = { ports: [{ flow_rate: 0.001 }] };
    const perCase = (id, name, d) => solved(id, name, { telemetry: { nodes: { n1: tankAt }, edges: { feed: rho(d) } } });
    const t = buildRowsTable('equipment', { ...base, edges: [feed], manualOrder: [{ type: 'node', id: 'n1' }], cases: [perCase('c1', 'Alpha', 1000), perCase('c2', 'Beta', 500)] });
    expect(t.rows.map((r) => [r[0], r[col(t, 'Mass Flow')]])).toEqual([['Alpha', '1'], ['Beta', '0.5']]);
  });
});

describe('matrix tables', () => {
  const relief = (state) => ({ peak: { available: true, pressure_bara: 4, source: 'opening' }, devices: { psv: { status: state, forced_state: 'auto', opening_order: 1, opening_ramp_pct: 50, inlet_at_opening_bara: 4, inlet_relieved_bara: 3 } } });
  const psv = { id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_barg: 5 } };
  const mp = { id: 'mp', type: 'measure_point', position: { x: 0, y: 0 }, data: { label: 'TAP-1' } };
  const pit = { id: 'pit', type: 'instrument', position: { x: 0, y: 80 }, data: { label: 'PIT 1', variable: 'P', pressure_basis: 'gauge', pressure_basis_explicit: true, alarm_h: 2 } };
  const signal = { id: 's', source: 'mp', sourceHandle: 'signal-inlet-0', target: 'pit', targetHandle: 'signal-in', data: { type: 'SIGNAL' } };
  const withKpis = (c, kpis, telemetry = {}) => ({ ...c, kpis, telemetry: { nodes: {}, edges: {}, ...telemetry } });
  const matrixCases = [
    withKpis(cases[0], { max_pressure_bar: 5, total_flow_lmin: 100 }, { relief: relief('open'), nodes: { mp: { inlets: [{ pressure: 101325 + 2.5e5 }] } } }),
    withKpis(cases[1], { max_pressure_bar: 6.5, total_flow_lmin: 120, has_cavitation_warning: true }, { relief: relief('closed') }),
    { ...cases[1], id: 'c3', name: 'Gamma', kpis: undefined, telemetry: undefined },
  ];
  const input = { ...base, cases: matrixCases, nodes: [psv, mp, pit], edges: [signal] };

  it('Cases: one column per case, base case marked, values without the delta text, no result as blank', () => {
    const t = buildCasesTable(input);
    expect(t.headers).toEqual(['Performance Metric', 'Alpha (Base)', 'Beta', 'Gamma']);
    const row = (label) => t.rows.find((r) => r[0].startsWith(label));
    expect(row('System Max Pressure').slice(1)).toEqual(['5', '6.5', '']);
    expect(row('Sum of Pump Flows').slice(1)).toEqual(['100', '120', '']);
    expect(row('Cavitation Risk Status').slice(1)).toEqual(['Normal', 'Cavitation risk', '']);
    t.rows.forEach((r) => r.slice(1).forEach((cell) => expect(cell).not.toMatch(/\(\+|%\)/)));
  });

  it('Relief: device rows then the summary rows, one column per case, the result of each case in its cell', () => {
    const t = buildReliefTable(input);
    expect(t.headers).toEqual(['Relief Equipment Tag', 'Equipment Type', 'Set / Burst Rating', 'Alpha (Base)', 'Beta', 'Gamma']);
    expect(t.rows).toHaveLength(1 + 5);
    expect(t.rows[0].slice(0, 3)).toEqual(['PSV-1', 'PSV (Pop Action)', '5']);
    expect(t.rows[0][3]).toBe('Auto (Normal Relief) | Open #1; Opens 4 · Final 3 bar(a)');
    expect(t.rows[0][4]).toContain('Closed');
    expect(t.rows[0][5]).toBe('Auto (Normal Relief)');
    t.rows.forEach((r) => expect(r).toHaveLength(t.headers.length));
    expect(t.rows.slice(1).map((r) => r[0])).toEqual([
      'Relieved system pressure [bar(a)]', 'Peak system pressure [bar(a)]', 'Unmitigated peak pressure [bar(a)]', 'First relief opening', 'Total Relief Flow [L/min]',
    ]);
  });

  it('Relief without any relief device has the headers and no rows', () => {
    expect(buildReliefTable({ ...input, nodes: [mp, pit] }).rows).toEqual([]);
  });

  it('Measurements: one row per instrument with its limits and one reading per case, blank where there is no result', () => {
    const t = buildMeasurementsTable(input);
    expect(t.headers).toEqual(['Instrument Tag', 'Variable', 'Location', 'LL', 'L', 'H', 'HH', 'Alpha (Base)', 'Beta', 'Gamma']);
    expect(t.rows).toHaveLength(1);
    const [tag, variable, location, , , high, , alpha, beta, gamma] = t.rows[0];
    expect([tag, variable.startsWith('Pressure'), location.includes('TAP-1')]).toEqual(['PIT 1', true, true]);
    expect(Number(high)).toBe(2);
    expect(alpha).toMatch(/^H 2\.5/);
    expect([beta, gamma]).toEqual(['', '']);
  });

  it('every table is rectangular: each row has as many cells as there are headers', () => {
    buildResultsTables(input).forEach((t) => t.rows.forEach((r) => expect(r, t.name).toHaveLength(t.headers.length)));
    expect(buildResultsTables(input).map((t) => t.name)).toEqual(['Pipes', 'Equipment', 'Cases', 'Relief', 'Measurements']);
  });
});

describe('buildCsvZip', () => {
  const tables = buildResultsTables({ ...base, nodes: [...nodes], edges });

  it('holds one CSV per table with BOM, CRLF line ends and the formula guard', () => {
    const zip = buildCsvZip([...tables.slice(0, 4), { name: 'Measurements', headers: ['Tag', 'Note'], rows: [['=1+1', 'a,b']] }]);
    expect(readZip(zip).map((e) => e.name)).toEqual(['pipes.csv', 'equipment.csv', 'cases.csv', 'relief.csv', 'measurements.csv']);
    const text = zipText(zip, 'measurements.csv');
    expect(text).toBe("\uFEFFTag,Note\r\n'=1+1,\"a,b\"");
    expect(zipText(zip, 'pipes.csv').startsWith('\uFEFFCase,Type,Name,From,To,')).toBe(true);
    expect(zipText(zip, 'pipes.csv').split('\r\n')).toHaveLength(1 + 4);
  });
});

describe('buildExportFileName', () => {
  it.each([
    ['Plant A / Unit 2', 'zip', 'walflow_export_Plant-A-Unit-2.zip'],
    ['  ', 'xlsx', 'walflow_export.xlsx'],
    ['', 'zip', 'walflow_export.zip'],
    [undefined, 'xlsx', 'walflow_export.xlsx'],
    ['a:b*c?"d"', 'zip', 'walflow_export_a-b-c-d.zip'],
    ['///', 'zip', 'walflow_export.zip'],
  ])('%j as .%s gives %s', (project, ext, expected) => {
    expect(buildExportFileName(project, ext)).toBe(expected);
  });
});
