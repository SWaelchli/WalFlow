import { describe, it, expect } from 'vitest';
import { centrifugalDpBar, volumetricDpBar, centrifugalCurveDpBar, validatePumpCurvePoints } from './pumpCurves';
import fixtures from './pumpCurves.fixtures.json';

// Fixture values come from the backend pump models (backend/tests/regression/test_pump_curve_fixtures.py)
describe('pump chart curves match the backend pump models', () => {
  it.each(fixtures.centrifugal.map((c, i) => [i, c]))('centrifugal pump %i', (_i, c) => {
    c.points.forEach(([q, bar]) => {
      expect(centrifugalDpBar(c, q, c.rho)).toBeCloseTo(bar, 6);
    });
  });

  it.each(fixtures.centrifugal_datasheet.map((c) => [c.label, c]))('datasheet centrifugal pump %s', (_label, c) => {
    c.points.forEach(([q, bar]) => {
      expect(centrifugalCurveDpBar(c.curvePoints, q, c.rho)).toBeCloseTo(bar, 6);
    });
  });

  it.each(fixtures.volumetric.map((c, i) => [i, c]))('volumetric pump %i (no discharge limit)', (_i, c) => {
    c.points.forEach(([q, bar]) => {
      const pump = { ...c, maxDischargeBara: 1e6, suctionPa: 101325 };
      expect(volumetricDpBar(pump, q)).toBeCloseTo(bar, 4);
    });
  });

  it('caps the volumetric rise at the discharge limit minus suction pressure', () => {
    const pump = { flowRatedLmin: 100, motorPowerKw: 5, efficiencyPct: 85, fixedSpeed: true, maxDischargeBara: 10, suctionPa: 2e5 };
    expect(volumetricDpBar(pump, 0)).toBeCloseTo(8.09992, 5);
  });
});

describe('validatePumpCurvePoints', () => {
  it.each([
    ['fewer than 3 points', [{ flow_lmin: 0, head_m: 50 }, { flow_lmin: 100, head_m: 40 }], /At least 3/],
    ['more than 50 points', Array.from({ length: 51 }, (_, i) => ({ flow_lmin: i * 10, head_m: 100 - i })), /At most 50/],
    ['duplicate flows', [{ flow_lmin: 0, head_m: 50 }, { flow_lmin: 100, head_m: 45 }, { flow_lmin: 100, head_m: 35 }], /Duplicate flow/],
    ['negative value', [{ flow_lmin: -1, head_m: 50 }, { flow_lmin: 100, head_m: 45 }, { flow_lmin: 200, head_m: 30 }], /not be negative/],
    ['all-zero head', [{ flow_lmin: 0, head_m: 0 }, { flow_lmin: 100, head_m: 0 }, { flow_lmin: 200, head_m: 0 }], /positive head/],
    ['rising tail', [{ flow_lmin: 0, head_m: 50 }, { flow_lmin: 100, head_m: 35 }, { flow_lmin: 200, head_m: 40 }], /trend downward/],
    ['negative extrapolated shutoff', [{ flow_lmin: 100, head_m: 20 }, { flow_lmin: 120, head_m: 40 }, { flow_lmin: 200, head_m: 10 }], /shutoff head/],
  ])('rejects %s', (_name, pts, pattern) => {
    const { errors } = validatePumpCurvePoints(pts);
    expect(errors.some((e) => pattern.test(e))).toBe(true);
  });

  it('reports rising-tail error without a shutoff-droop warning', () => {
    const { errors, warnings } = validatePumpCurvePoints([
      { flow_lmin: 0, head_m: 50 },
      { flow_lmin: 50, head_m: 45 },
      { flow_lmin: 100, head_m: 48 },
    ]);
    expect(errors.some((e) => /trend downward/i.test(e))).toBe(true);
    expect(warnings).toEqual([]);
  });

  it('warns on a valid drooping curve without blocking it', () => {
    const { errors, warnings } = validatePumpCurvePoints([
      { flow_lmin: 0, head_m: 40 },
      { flow_lmin: 100, head_m: 44 },
      { flow_lmin: 200, head_m: 38 },
      { flow_lmin: 300, head_m: 25 },
    ]);
    expect(errors).toEqual([]);
    expect(warnings.some((w) => /drooping curve/i.test(w))).toBe(true);
  });
});
