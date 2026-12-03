import { describe, it, expect } from 'vitest';
import { inToM, mToIn, psiToPa, gpmToLmin, fToK, cToK, paToBar, m3sToLmin, kwToBtuh, btuhToKw,
  pressureBasisLabel, flowUnitLabel, absPaToDisplayPressure, diffPaToDisplayPressure, displayPressureToAbsPa, formatAbsPressureFromPa,
  formatDiffPressureFromPa, lminToDisplayFlow, displayFlowToLmin, formatFlowFromLmin,
  formatDimensionless, formatGaugeBar, formatLengthFromM, formatDiameterFromM, formatPressureGradientFromPa, formatDensityFromKgm3, formatDynamicViscosityFromPas, formatKinematicViscosityFromM2s, formatMassFlowFromKgs, UNIT_SYSTEMS } from './converters';

describe('unit converters', () => {
  it('round-trips DN50 STD inner diameter (52.48 mm = 2.067 in)', () => {
    expect(Number(mToIn(0.05248))).toBeCloseTo(2.066, 3);
    expect(inToM(2.067)).toBeCloseTo(0.0525, 4);
  });

  it('uses exact reference factors', () => {
    expect(psiToPa(1)).toBeCloseTo(6894.757, 3);
    expect(gpmToLmin(1)).toBeCloseTo(3.785411784, 9);
    expect(fToK(32)).toBeCloseTo(273.15, 9);
    expect(cToK(25.5)).toBeCloseTo(298.65, 9);
  });
});

describe('missing values and heat duty', () => {
  it('shows a dash instead of 0 for missing values', () => {
    expect(paToBar(undefined)).toBe('—');
    expect(paToBar(null)).toBe('—');
    expect(m3sToLmin(NaN)).toBe('—');
    expect(paToBar(200000)).toBe('2.00');
  });

  it('converts heat duty between kW and BTU/h', () => {
    expect(Number(kwToBtuh(1, 0))).toBe(3412);
    expect(btuhToKw(kwToBtuh(300, 6))).toBeCloseTo(300, 4);
  });
});

const M = 'metric';
const I = 'imperial';

describe('pressure basis (absolute / gauge) and flow unit', () => {
  it.each([
    ['metric absolute', 600000, M, 'absolute', 101325, 6],
    ['metric gauge', 601325, M, 'gauge', 101325, 5],
    ['metric gauge, site at altitude', 601325, M, 'gauge', 90000, 5.11325],
    ['imperial absolute', 601325, I, 'absolute', 101325, 601325 / 6894.757293],
    ['imperial gauge', 601325, I, 'gauge', 101325, 500000 / 6894.757293],
    ['gauge below atmosphere is negative', 51325, M, 'gauge', 101325, -0.5],
  ])('shows absolute pressure in the basis: %s', (_n, pa, unitSystem, basis, atmPa, expected) => {
    const opts = { unitSystem, basis, atmPa };
    expect(absPaToDisplayPressure(pa, opts)).toBeCloseTo(expected, 6);
    expect(displayPressureToAbsPa(absPaToDisplayPressure(pa, opts), opts)).toBeCloseTo(pa, 3);
  });

  it.each([null, undefined])('shows a missing absolute pressure (%s) as null and a dash', (v) => {
    expect(absPaToDisplayPressure(v, { basis: 'gauge' })).toBeNull();
    expect(formatAbsPressureFromPa(v, M, 'gauge')).toBe('—');
  });

  it('never offsets a pressure difference, while the absolute readout does', () => {
    expect(formatDiffPressureFromPa(500000, M)).toBe('5.00');
    expect(formatAbsPressureFromPa(500000, M, 'gauge', 101325)).toBe('3.99');
    expect(formatAbsPressureFromPa(500000, M, 'absolute', 101325)).toBe('5.00');
  });

  it.each([
    ['metric bar', 500000, M, 5],
    ['imperial psi', 6894.757293, I, 1],
    ['negative difference', -100000, M, -1],
    ['missing', null, M, null],
  ])('converts a pressure difference without offset: %s', (_n, pa, unitSystem, expected) => {
    const out = diffPaToDisplayPressure(pa, unitSystem);
    if (expected === null) expect(out).toBeNull();
    else expect(out).toBeCloseTo(expected, 6);
  });

  it.each([
    [M, 'absolute', 'bar(a)'], [M, 'gauge', 'bar(g)'], [I, 'absolute', 'psia'], [I, 'gauge', 'psig'],
  ])('labels the pressure basis %s %s as %s', (unitSystem, basis, label) => {
    expect(pressureBasisLabel(unitSystem, basis)).toBe(label);
  });

  it.each([
    [M, 'lmin', 'L/min'], [M, 'm3h', 'm³/h'], [I, 'lmin', 'gpm'], [I, 'm3h', 'gpm'],
  ])('labels the flow unit %s %s as %s', (unitSystem, flowUnit, label) => {
    expect(flowUnitLabel(unitSystem, flowUnit)).toBe(label);
  });

  it.each([
    ['1000 L/min is 60 m3/h', 1000, M, 'm3h', 60],
    ['L/min stays', 1000, M, 'lmin', 1000],
    ['imperial ignores the flow unit', 3.785411784, I, 'm3h', 1],
  ])('converts flow: %s', (_n, lmin, unitSystem, flowUnit, expected) => {
    expect(lminToDisplayFlow(lmin, unitSystem, flowUnit)).toBeCloseTo(expected, 6);
    expect(displayFlowToLmin(expected, unitSystem, flowUnit)).toBeCloseTo(lmin, 6);
  });

  it('formats a flow in m3/h with the units and imperial ignoring it', () => {
    expect(formatFlowFromLmin(1000, M, undefined, 'm3h')).toBe('60.0');
    expect(formatFlowFromLmin(10, M, 2, 'm3h')).toBe('0.60');
    expect(formatFlowFromLmin(10, I, 1, 'm3h')).toBe('2.6');
  });
});

describe('number-only result formatters', () => {
  it.each([
    [12.345, 'percent', '12.3'],
    [12.5, 'percentWhole', '13'],
    [0.4567, 'ratio', '0.457'],
    [2300.6, 'reynolds', '2301'],
    [10, 'cv', '10.00'],
    [7, undefined, '7.0'],
    [0, 'percent', '0.0'],
    [null, 'percent', '—'],
    [undefined, 'cv', '—'],
    [NaN, 'ratio', '—'],
  ])('formatDimensionless(%s, %s) = %s', (value, quantity, expected) => {
    expect(formatDimensionless(value, quantity)).toBe(expected);
  });

  const { METRIC, IMPERIAL } = UNIT_SYSTEMS;
  it.each([
    ['gauge bar', () => formatGaugeBar(2.994, METRIC), '2.99'],
    ['gauge psi', () => formatGaugeBar(1, IMPERIAL), '14.5'],
    ['gauge missing', () => formatGaugeBar(null, METRIC), '—'],
    ['length m', () => formatLengthFromM(3.04, METRIC), '3.0'],
    ['length ft', () => formatLengthFromM(1, IMPERIAL), '3.3'],
    ['length missing', () => formatLengthFromM(undefined, METRIC), '—'],
    ['diameter mm', () => formatDiameterFromM(0.0525, METRIC), '52.5'],
    ['diameter in', () => formatDiameterFromM(0.0254, IMPERIAL), '1.00'],
    ['diameter missing', () => formatDiameterFromM(NaN, METRIC), '—'],
    ['gradient mbar/m', () => formatPressureGradientFromPa(10000, 100, METRIC), '1.00'],
    ['gradient psi/ft', () => formatPressureGradientFromPa(6894.757, 0.3048, IMPERIAL), '1.0000'],
    ['gradient zero length', () => formatPressureGradientFromPa(10000, 0, METRIC), '0.00'],
    ['gradient missing', () => formatPressureGradientFromPa(null, 10, METRIC), '—'],
    ['gradient missing length', () => formatPressureGradientFromPa(100, undefined, METRIC), '—'],
    ['density kg/m3', () => formatDensityFromKgm3(998.2, METRIC), '998.2'],
    ['density lb/ft3', () => formatDensityFromKgm3(1000, IMPERIAL), '62.4'],
    ['density missing', () => formatDensityFromKgm3(null, METRIC), '—'],
    ['dynamic viscosity Pa.s to mPa.s', () => formatDynamicViscosityFromPas(0.001), '1.000'],
    ['dynamic viscosity missing', () => formatDynamicViscosityFromPas(undefined), '—'],
    ['kinematic viscosity m2/s to mm2/s', () => formatKinematicViscosityFromM2s(1e-6), '1.000'],
    ['kinematic viscosity missing', () => formatKinematicViscosityFromM2s(NaN), '—'],
    ['mass flow kg/s', () => formatMassFlowFromKgs(2, METRIC), '2.000'],
    ['mass flow lb/s', () => formatMassFlowFromKgs(1, IMPERIAL), '2.205'],
    ['mass flow zero is a value', () => formatMassFlowFromKgs(0, METRIC), '0.000'],
    ['mass flow missing', () => formatMassFlowFromKgs(null, IMPERIAL), '—'],
  ])('%s', (_name, run, expected) => {
    expect(run()).toBe(expected);
  });
});
