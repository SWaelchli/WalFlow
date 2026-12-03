import { describe, it, expect } from 'vitest';
import { collectEquipmentAlerts, equipmentAlertNotes } from './equipmentAlerts';

const nodes = [
  { id: 'p1', data: { label: 'Pump 1' } },
  { id: 'p2', data: { tag: 'P-2' } },
  { id: 'b1', data: { label: 'Feed' } },
  { id: 'v1', data: { label: 'PSV 1' } },
];
const tel = (map) => ({ nodes: map });
const kinds = (map) => collectEquipmentAlerts(tel(map), nodes).map((a) => `${a.nodeId}:${a.kind}`);

describe('collectEquipmentAlerts', () => {
  it.each([
    ['pump at its pressure limit', { p1: { pressure_cap_reached: true } }, ['p1:pump_pressure_cap']],
    ['flow boundary at its pressure limit is not a pump', { b1: { pressure_cap_reached: true, max_discharge_pressure_bara: 10 } }, ['b1:boundary_pressure_cap']],
    ['flow boundary suction limit', { b1: { suction_limit_reached: true } }, ['b1:boundary_suction_limit']],
    ['motor overload and power limit', { p1: { motor_overload: true, power_limited: true } }, ['p1:motor_overload', 'p1:power_limited']],
    ['cavitation and flashing', { p1: { cavitation_warning: true }, v1: { flashing_warning: true } }, ['p1:cavitation', 'v1:flashing']],
    ['cycling relief valve only', { v1: { status: 'cycling' }, p1: { status: 'open' } }, ['v1:psv_cycling']],
    ['false flags are no alert', { p1: { pressure_cap_reached: false, cavitation_warning: false } }, []],
  ])('%s', (_name, map, expected) => {
    expect(kinds(map)).toEqual(expected);
  });

  it('resolves a hidden port node to its owner, once, and names it by label, tag, then id', () => {
    const alerts = collectEquipmentAlerts(tel({ 'p2#port-0': { cavitation_warning: true }, 'p2#port-1': { cavitation_warning: true }, zz: { cavitation_warning: true } }), nodes);
    expect(alerts.map((a) => [a.nodeId, a.name])).toEqual([['p2', 'P-2'], ['zz', 'zz']]);
  });

  it('is empty without telemetry', () => {
    expect(collectEquipmentAlerts(null, nodes)).toEqual([]);
    expect(collectEquipmentAlerts({}, nodes)).toEqual([]);
  });
});

describe('equipmentAlertNotes', () => {
  it('writes one warning per kind and names the first three components', () => {
    const alert = (id, kind = 'cavitation') => ({ nodeId: id, name: id.toUpperCase(), kind, message: 'Cavitation risk' });
    const notes = equipmentAlertNotes([alert('a'), alert('b'), alert('c'), alert('d'), alert('e'), alert('x', 'flashing')]);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toEqual({ severity: 'warning', text: 'Cavitation risk: A, B, C and 2 more', nodeId: 'a' });
    expect(notes[1].text).toMatch(/: X$/);
    expect(equipmentAlertNotes([])).toEqual([]);
  });
});
