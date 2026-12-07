import { describe, it, expect } from 'vitest';
import { isPortStagnant, isPipeStagnant, isNodeStagnant, isSideStagnant, allPorts, shutInCsvValue } from './stagnant';

const on = { stagnant: true };
const off = { stagnant: false };

describe('shut-in rules', () => {
  it.each([
    ['flagged port', on, true],
    ['unflagged port', off, false],
    ['port without the flag', {}, false],
    ['missing port', null, false],
  ])('port: %s', (_n, port, expected) => {
    expect(isPortStagnant(port)).toBe(expected);
  });

  it.each([
    ['one flagged end is enough', { inlets: [on], outlets: [off] }, true],
    ['other end flagged', { inlets: [off], outlets: [on] }, true],
    ['no end flagged', { inlets: [off], outlets: [off] }, false],
    ['no telemetry', undefined, false],
  ])('pipe: %s', (_n, tele, expected) => {
    expect(isPipeStagnant(tele)).toBe(expected);
  });

  it.each([
    ['all inlets and outlets flagged', { inlets: [on], outlets: [on, on] }, true],
    ['all ports of a {ports} node flagged', { ports: [on, on] }, true],
    ['partly flagged', { inlets: [on], outlets: [off] }, false],
    ['partly flagged {ports} node', { ports: [on, off] }, false],
    ['no ports', { inlets: [], outlets: [] }, false],
    ['empty telemetry', {}, false],
    ['null telemetry', null, false],
  ])('node: %s', (_n, tele, expected) => {
    expect(isNodeStagnant(tele)).toBe(expected);
  });

  it.each([
    ['inlet side flagged, outlet not', { inlets: [on], outlets: [off] }, 'in', true],
    ['inlet side flagged, outlet not: outlet', { inlets: [on], outlets: [off] }, 'out', false],
    ['every inlet must be flagged', { inlets: [on, off], outlets: [on] }, 'in', false],
    ['side without ports', { inlets: [on] }, 'out', false],
    ['unknown side', { inlets: [on], outlets: [on] }, 'both', false],
    ['null telemetry', null, 'in', false],
  ])('side: %s', (_n, tele, side, expected) => {
    expect(isSideStagnant(tele, side)).toBe(expected);
  });

  it.each([
    ['all ports flagged', { inlets: [on], outlets: [on, on] }, 'yes'],
    ['inlet only', { inlets: [on], outlets: [off] }, 'inlet'],
    ['outlet only', { inlets: [off], outlets: [on] }, 'outlet'],
    ['both sides partly (3-way valve)', { inlets: [on], outlets: [on, off] }, 'inlet, outlet'],
    ['{ports} node partly flagged', { ports: [on, off] }, 'partly'],
    ['{ports} node all flagged', { ports: [on, on] }, 'yes'],
    ['nothing flagged', { inlets: [off], outlets: [off] }, ''],
    ['null telemetry', null, ''],
  ])('CSV value: %s', (_n, tele, expected) => {
    expect(shutInCsvValue(tele)).toBe(expected);
  });

  it('allPorts joins inlets, outlets and ports', () => {
    expect(allPorts({ inlets: [1], outlets: [2], ports: [3] })).toEqual([1, 2, 3]);
    expect(allPorts(null)).toEqual([]);
  });
});
