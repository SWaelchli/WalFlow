import { describe, it, expect } from 'vitest';
import { pressureDrop, pressureRise, outletFlow, neutralPorts, neutralDrop, nodePressure, isNodeOff, heatExchangerReadout, junctionThroughflow, netMassFlow, flowBoundarySetpoint } from './nodeReadouts';
import { formatDiffPressureFromPa, formatFlowFromM3s } from './converters';

const solved = { inlets: [{ pressure: 500000 }], outlets: [{ pressure: 300000, flow_rate: 0.001 }] };

describe('readouts before a run', () => {
  it('are null, and format as a dash, without telemetry', () => {
    expect(pressureDrop(undefined)).toBeNull();
    expect(pressureRise({})).toBeNull();
    expect(outletFlow(null)).toBeNull();
    expect(neutralPorts({ ports: [] })).toBeNull();
    expect(neutralDrop(undefined)).toBeNull();
    expect(formatDiffPressureFromPa(pressureDrop(undefined))).toBe('—');
    expect(formatFlowFromM3s(outletFlow(undefined))).toBe('—');
  });

  it('give a positive drop and a positive rise once solved (no negative drops)', () => {
    expect(pressureDrop(solved)).toBe(200000);
    expect(pressureRise({ inlets: [{ pressure: 100000 }], outlets: [{ pressure: 700000 }] })).toBe(600000);
    expect(outletFlow(solved)).toBe(0.001);
  });

  it('treat a real zero as a value, not as missing', () => {
    expect(pressureDrop({ inlets: [{ pressure: 100000 }], outlets: [{ pressure: 100000 }] })).toBe(0);
  });

  it('reads the pressure of the first piped port when port 0 is free', () => {
    expect(nodePressure({ ports: [null, { pressure: 250000 }, { pressure: 1 }] })).toBe(250000);
    expect(nodePressure({ ports: [null, null] })).toBeNull();
  });

  it('takes the port with positive inflow as upstream of a neutral two-port component', () => {
    const ports = (q0, q1) => ({ ports: [{ pressure: 300000, flow_rate: q0 }, { pressure: 500000, flow_rate: q1 }] });
    expect(neutralDrop(ports(-0.001, 0.001))).toBe(200000);
    expect(neutralDrop(ports(0.001, -0.001))).toBe(-200000);
    expect(neutralPorts(ports(0, 0)).upIdx).toBe(0);
  });
});

describe('isNodeOff', () => {
  it.each([
    ['switched off', { active: false }, true],
    ['active', { active: true }, false],
    ['flag never set', {}, false],
    ['no data', undefined, false],
  ])('%s', (_n, data, expected) => {
    expect(isNodeOff(data)).toBe(expected);
  });
});

describe('heatExchangerReadout', () => {
  const ports = (tIn, tOut, q = 0.001, density = 1000) => ({ inlets: [{ temperature: tIn, flow_rate: q, density }], outlets: [{ temperature: tOut }] });

  it.each([
    ['solver duty wins over the estimate', { ...ports(350, 330), actual_duty_kw: 12.5 }, 12.5, -20],
    ['solver duty of zero is a value', { ...ports(350, 330), actual_duty_kw: 0 }, 0, -20],
    ['water estimate m*cp*dT, positive when cooled', ports(350, 330), 0.001 * 1000 * 4184 * 20 / 1000, -20],
    ['oil estimate uses the lower cp', ports(350, 330, 0.001, 850), 0.001 * 850 * 2000 * 20 / 1000, -20],
    ['reverse flow still gives a duty by magnitude', ports(350, 330, -0.001), 0.001 * 1000 * 4184 * 20 / 1000, -20],
    ['heating gives a negative duty', ports(300, 320), -0.001 * 1000 * 4184 * 20 / 1000, 20],
    ['no flow, no estimate', ports(350, 330, 0), 0, -20],
    ['no result', undefined, 0, 0],
  ])('%s', (_n, telemetry, duty, dT) => {
    const r = heatExchangerReadout(telemetry);
    expect(r.dutyKw).toBeCloseTo(duty, 9);
    expect(r.deltaTK).toBeCloseTo(dT, 9);
  });
});

describe('junctionThroughflow', () => {
  it.each([
    ['one inflow, two outflows', [{ flow_rate: 0.003 }, { flow_rate: -0.001 }, { flow_rate: -0.002 }], 0.003],
    ['two inflows, one outflow', [{ flow_rate: 0.001 }, { flow_rate: 0.002 }, { flow_rate: -0.003 }], 0.003],
    ['a free port is skipped', [{ flow_rate: 0.002 }, undefined, { flow_rate: -0.002 }], 0.002],
    ['standstill is a real zero', [{ flow_rate: 0 }, { flow_rate: 0 }], 0],
    ['no ports yet', [], null],
  ])('%s', (_n, ports, expected) => {
    expect(junctionThroughflow({ ports })).toBe(expected);
  });

  it('is null before a run, so the label stays empty instead of showing 0', () => {
    expect(junctionThroughflow(undefined)).toBeNull();
    expect(junctionThroughflow({})).toBeNull();
  });
});

describe('netMassFlow', () => {
  // Hot feed (980 kg/m3 at the tank, 1000 at the pipe start) in, a pipe at the tank's 990 kg/m3 out.
  // The tank stamps its own density on every port, so port flow x port density does not balance.
  const TANK_RHO = 990;
  const qIn = 0.001;
  const qOut = -(qIn * 980) / TANK_RHO;
  const tank = { ports: [{ flow_rate: qIn, density: TANK_RHO }, { flow_rate: qOut, density: TANK_RHO }] };
  const feed = { id: 'e1', source: 'src', target: 't', targetHandle: 'port-0', data: { telemetry: { inlets: [{ density: 1000 }], outlets: [{ density: 980 }] } } };
  const drain = { id: 'e2', source: 't', sourceHandle: 'port-1', target: 'snk', data: { telemetry: { inlets: [{ density: TANK_RHO }], outlets: [{ density: TANK_RHO }] } } };

  it('a balanced tank fed at another density nets zero, which the port densities would not', () => {
    const naive = tank.ports.reduce((sum, p) => sum + p.flow_rate * p.density, 0);
    expect(Math.abs(naive)).toBeGreaterThan(1e-3 * qIn * TANK_RHO);
    expect(netMassFlow('t', tank, [feed, drain])).toBe(0);
  });

  it('reports a real imbalance with its sign', () => {
    const filling = { ports: [{ flow_rate: qIn, density: TANK_RHO }, { flow_rate: qOut / 2, density: TANK_RHO }] };
    expect(netMassFlow('t', filling, [feed, drain])).toBeCloseTo(0.98 / 2, 9);
  });

  it('takes the density of the far end of the pipe for an outflow', () => {
    const lightDrain = { ...drain, data: { telemetry: { inlets: [{ density: TANK_RHO }], outlets: [{ density: 900 }] } } };
    const out = { ports: [{ flow_rate: -0.001, density: TANK_RHO }] };
    expect(netMassFlow('t', out, [{ ...lightDrain, sourceHandle: 'port-0' }])).toBeCloseTo(-0.9, 9);
  });

  it.each([
    ['a port pipe has no results', [feed, { ...drain, data: {} }]],
    ['a pipe has no density', [feed, { ...drain, data: { telemetry: { inlets: [{}], outlets: [{}] } } }]],
    ['a port has no pipe', [feed]],
  ])('is null when %s', (_n, edges) => {
    expect(netMassFlow('t', tank, edges)).toBeNull();
  });
});

describe('flowBoundarySetpoint', () => {
  const arriving = { ports: [{ temperature: 300 }] };
  it.each([
    ['supply uses the injected temperature', { flow_direction: 'supply', set_flow_lmin: 130, temperature_k: 293.15 }, undefined, { flowLmin: 130, isDraw: false, tempK: 293.15 }],
    ['supply without temperature uses 20 C', { set_flow_lmin: 130 }, undefined, { flowLmin: 130, isDraw: false, tempK: 293.15 }],
    ['draw uses the arriving temperature', { flow_direction: 'draw', set_flow_lmin: 40, temperature_k: 350 }, arriving, { flowLmin: 40, isDraw: true, tempK: 300 }],
    ['draw before a run has no temperature', { flow_direction: 'draw', set_flow_lmin: 40, temperature_k: 350 }, undefined, { flowLmin: 40, isDraw: true, tempK: null }],
    ['per-port flows are summed', { flow_split: 'per_port', port_flows_lmin: [10, 20, 30], set_flow_lmin: 5 }, undefined, { flowLmin: 60, isDraw: false, tempK: 293.15 }],
    ['no flow stored falls back to 50 L/min', {}, undefined, { flowLmin: 50, isDraw: false, tempK: 293.15 }],
  ])('%s', (_n, data, telemetry, expected) => {
    expect(flowBoundarySetpoint(data, telemetry)).toEqual(expected);
  });
});
