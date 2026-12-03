// Canvas readouts are "not calculated" (null -> "—") until a run has produced telemetry,
// never 0 bar or 0 L/min. A pressure drop is shown as a positive "ΔP" in the neutral text colour.

const portValue = (telemetry, side, field) => {
  const v = telemetry?.[side]?.[0]?.[field];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** Pressure difference in Pa (inlet minus outlet, so a drop is positive), or null. */
export const pressureDrop = (telemetry) => {
  const pIn = portValue(telemetry, 'inlets', 'pressure');
  const pOut = portValue(telemetry, 'outlets', 'pressure');
  return pIn !== null && pOut !== null ? pIn - pOut : null;
};

/** Pressure gain across a pump in Pa, or null. */
export const pressureRise = (telemetry) => {
  const d = pressureDrop(telemetry);
  return d === null ? null : -d;
};

export const outletFlow = (telemetry) => portValue(telemetry, 'outlets', 'flow_rate');

// Components with two neutral ports (orifice, calibrated restriction, filter, measure point) have them in
// telemetry.ports; flow_rate is positive into the component through that port.
export const NO_FLOW_M3S = 1e-9;

/**
 * Upstream and downstream port of a two-port component: the upstream one has the positive flow_rate
 * (port 0 when there is no flow). Null when there is no result.
 * @returns {{up: object, down: object, upIdx: number, downIdx: number, flow: number} | null} flow is |Q| in m3/s
 */
export const neutralPorts = (telemetry) => {
  const [p0, p1] = telemetry?.ports || [];
  if (!p0 || !p1) return null;
  const upIdx = (p1.flow_rate ?? 0) - (p0.flow_rate ?? 0) > 2 * NO_FLOW_M3S ? 1 : 0;
  const up = upIdx === 0 ? p0 : p1;
  return { up, down: upIdx === 0 ? p1 : p0, upIdx, downIdx: 1 - upIdx, flow: Math.abs(up.flow_rate ?? 0) };
};

/** Pressure difference in Pa across a two-port component (upstream minus downstream), or null. */
export const neutralDrop = (telemetry) => {
  const s = neutralPorts(telemetry);
  const [pUp, pDown] = [s?.up.pressure, s?.down.pressure];
  return Number.isFinite(pUp) && Number.isFinite(pDown) ? pUp - pDown : null;
};

/** Pressure in Pa at port 0 of a two-port component (a measure point senses its node pressure), or null. */
export const nodePressure = (telemetry) => {
  const p = telemetry?.ports?.find(Boolean)?.pressure;   // the first piped port (a free port reports null)
  return Number.isFinite(p) ? p : null;
};

/** First piped port object of a multi-port boundary (tank, boundaries, junction), or null when it has no result. */
export const firstPiped = (telemetry) => telemetry?.ports?.find(Boolean) ?? null;

/** Net flow in m3/s into a multi-port component through all its piped ports (negative = it delivers), or null. */
export const netPortFlow = (telemetry) => {
  const piped = (telemetry?.ports || []).filter(Boolean);
  return piped.length ? piped.reduce((s, p) => s + (p.flow_rate ?? 0), 0) : null;
};

/** True for a component the user switched off; the canvas OFF badge and the Results OFF badge both use it. */
export const isNodeOff = (data) => data?.active === false;

/**
 * Heat duty (kW, positive when the fluid is cooled) and temperature change (K, outlet minus inlet) of a heat exchanger.
 * The duty is the solver's `actual_duty_kw`; without it, m_dot * cp * dT from the port values.
 */
export const heatExchangerReadout = (telemetry) => {
  const tIn = telemetry?.inlets?.[0]?.temperature || 293.15;
  const tOut = telemetry?.outlets?.[0]?.temperature || 293.15;
  const flowRate = telemetry?.inlets?.[0]?.flow_rate || 0;
  const density = telemetry?.inlets?.[0]?.density || 1000;
  let dutyKw = 0;
  if (telemetry?.actual_duty_kw !== undefined && telemetry?.actual_duty_kw !== null) {
    dutyKw = telemetry.actual_duty_kw;
  } else if (Math.abs(flowRate) > 1e-9) {
    const cp = (density < 900) ? 2000 : 4184; // Approx Cp for oil vs water
    dutyKw = (Math.abs(flowRate) * density * cp * (tIn - tOut)) / 1000.0;
  }
  return { dutyKw, deltaTK: tOut - tIn };
};

/**
 * Throughflow in m3/s of a junction: the sum of its positive (inflowing) port flows, which equals the sum of the
 * outflows. Null before a run. The canvas label and the Equipment table both show it.
 */
export const junctionThroughflow = (telemetry) => {
  const piped = (telemetry?.ports || []).filter(Boolean);
  return piped.length ? piped.reduce((s, p) => s + Math.max(0, p.flow_rate ?? 0), 0) : null;
};

/** Canvas node an id belongs to: a hidden solver sub-node id (`<node>#port-k`) resolves to its owner. */
export const ownerNodeId = (id) => String(id ?? '').split('#')[0];

const finiteDensity = (port) => (Number.isFinite(port?.density) && port.density > 0 ? port.density : null);

/**
 * Net mass flow in kg/s into a multi-port node (a tank), or null when a port's pipe has no result.
 * The tank stamps its own density on all its ports, so the density of each port is taken from the pipe: for an
 * inflow the pipe end at the node, for an outflow the far end of the pipe (the solver's rule). A balanced tank gives ~0.
 */
export const netMassFlow = (nodeId, telemetry, edges = []) => {
  const ports = telemetry?.ports || [];
  let total = 0;
  let gross = 0;
  let any = false;
  for (let k = 0; k < ports.length; k += 1) {
    const port = ports[k];
    if (!port) continue;
    const handle = `port-${k}`;
    const edge = edges.find((e) => e.data?.type !== 'SIGNAL' && (
      (ownerNodeId(e.target) === nodeId && (e.targetHandle || '') === handle)
      || (ownerNodeId(e.source) === nodeId && (e.sourceHandle || '') === handle)));
    const et = edge?.data?.telemetry;
    if (!et) return null;
    const atNode = ownerNodeId(edge.target) === nodeId ? et.outlets?.[0] : et.inlets?.[0];
    const far = ownerNodeId(edge.target) === nodeId ? et.inlets?.[0] : et.outlets?.[0];
    const q = port.flow_rate ?? 0;
    const rho = finiteDensity(q >= 0 ? atNode : far);
    if (rho === null) return null;
    total += q * rho;
    gross += Math.abs(q * rho);
    any = true;
  }
  if (!any) return null;
  // Solver tolerance (about 0.03 %) is not an imbalance: a balanced tank reads 0
  return Math.abs(total) < 1e-3 * gross ? 0 : total;
};

/**
 * Set point of a flow boundary: the set flow in L/min (the sum of the per-port flows when set per port) and the
 * temperature in K it applies at. A supply injects at its Injected Temp; a draw has no injection temperature, so
 * the temperature is that of the fluid arriving at the first piped port (null before a run).
 * The set flow is a volume at that temperature; the reported flow can differ slightly (density at the pipe's own temperature).
 */
export const flowBoundarySetpoint = (data, telemetry) => {
  const flowLmin = data?.flow_split === 'per_port' && Array.isArray(data.port_flows_lmin)
    ? data.port_flows_lmin.reduce((sum, q) => sum + (Number(q) || 0), 0)
    : Number(data?.set_flow_lmin ?? 50.0);
  const isDraw = data?.flow_direction === 'draw';
  const arriving = firstPiped(telemetry)?.temperature;
  const injected = Number.isFinite(Number(data?.temperature_k)) ? Number(data.temperature_k) : 293.15;
  return { flowLmin, isDraw, tempK: isDraw ? (Number.isFinite(arriving) ? arriving : null) : injected };
};
