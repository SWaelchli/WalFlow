import { describe, it, expect } from 'vitest';
import { areValuesEquivalent, getCaseTelemetrySet, getEffectiveNodeData, getEffectiveEdgeData, updateCaseTelemetry, clearCaseTelemetry } from './case_resolver';

const tel = (p) => ({ nodes: { psv: { inlets: [{ pressure: p }], outlets: [] } }, edges: {} });

describe('relief case views', () => {
  const relieved = tel(250000);
  const unmitigated = tel(840000);
  const peak = tel(400000);
  const caseWithPeak = { id: 'case_base', is_base: true, telemetry: relieved, telemetry_unmitigated: unmitigated, telemetry_peak: peak };

  it('shows the solved peak snapshot, not a scaled unmitigated state', () => {
    expect(getCaseTelemetrySet(caseWithPeak, 'peak')).toBe(peak);
    const data = getEffectiveNodeData({ id: 'psv', data: {} }, [caseWithPeak], 'case_base', 'peak');
    expect(data.telemetry.inlets[0].pressure).toBe(400000);
  });

  it('falls back to the relieved state when the peak is the relieved state', () => {
    expect(getCaseTelemetrySet({ ...caseWithPeak, telemetry_peak: null }, 'peak')).toBe(relieved);
  });

  it('selects relieved and unmitigated sets', () => {
    expect(getCaseTelemetrySet(caseWithPeak, 'mitigated')).toBe(relieved);
    expect(getCaseTelemetrySet(caseWithPeak, 'unmitigated_global')).toBe(unmitigated);
  });

  it('replaces a stale peak snapshot on a new run', () => {
    const [updated] = updateCaseTelemetry([caseWithPeak], 'case_base', relieved, {}, unmitigated, null);
    expect(updated.telemetry_peak).toBeNull();
  });
});

describe('results come from the case only', () => {
  const solved = { id: 'case_base', is_base: true, telemetry: tel(250000) };
  const unsolved = { id: 'case_2', is_base: false, overrides: { nodes: {} } };

  it('does not show another case results (or old node telemetry) under an unsolved case', () => {
    const node = { id: 'psv', data: { telemetry: tel(999).nodes.psv } };
    expect(getEffectiveNodeData(node, [solved, unsolved], 'case_2').telemetry).toBeUndefined();
    const edge = { id: 'e1', data: { telemetry: { inlets: [] } } };
    expect(getEffectiveEdgeData(edge, [solved, unsolved], 'case_2').telemetry).toBeUndefined();
  });

  it('stores the input hash with the results', () => {
    const [updated] = updateCaseTelemetry([solved], 'case_base', tel(1), { k: 1 }, null, null, 'h1');
    expect(updated.result_hash).toBe('h1');
  });
});

describe('clearCaseTelemetry', () => {
  const full = (id) => ({ id, telemetry: tel(1), telemetry_unmitigated: tel(2), telemetry_peak: tel(3), kpis: { k: 1 }, result_hash: 'h' });

  it('drops every result of the failed case only; an unknown id changes nothing', () => {
    const cases = [full('case_base'), full('case_2')];
    const [base, other] = clearCaseTelemetry(cases, 'case_base');
    expect(base).toMatchObject({ id: 'case_base', telemetry: null, telemetry_unmitigated: null, telemetry_peak: null, kpis: null });
    expect(base.result_hash).toBeNull();
    expect(other).toBe(cases[1]);
    expect(clearCaseTelemetry(cases, 'nope')).toEqual(cases);
  });
});

describe('areValuesEquivalent fallbacks', () => {
  it('uses the parser defaults for a missing tank level and source temperature', () => {
    // graph_parser.py: level_m defaults to 1.0 m, temperature_k to 293.15 K
    expect(areValuesEquivalent(undefined, 1.0, 'level_m')).toBe(true);
    expect(areValuesEquivalent(undefined, 0.0, 'level_m')).toBe(false);
    expect(areValuesEquivalent(null, 293.15, 'temperature_k')).toBe(true);
    expect(areValuesEquivalent(null, 313.15, 'temperature_k')).toBe(false);
  });

  it('uses duty_point fallback for curve_mode and compares curve_points structurally', () => {
    expect(areValuesEquivalent(undefined, 'duty_point', 'curve_mode')).toBe(true);
    expect(areValuesEquivalent(null, 'datasheet_points', 'curve_mode')).toBe(false);
    const a = [{ flow_lmin: 0, head_m: 50 }, { flow_lmin: 100, head_m: 45 }];
    const b = [{ head_m: 50, flow_lmin: 0 }, { flow_lmin: 100 + 1e-11, head_m: 45 }];
    const c = [{ flow_lmin: 0, head_m: 50 }, { flow_lmin: 100, head_m: 44 }];
    expect(areValuesEquivalent(a, b, 'curve_points')).toBe(true);
    expect(areValuesEquivalent(a, c, 'curve_points')).toBe(false);
  });
});
