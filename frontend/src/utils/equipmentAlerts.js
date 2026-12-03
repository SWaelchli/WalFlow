// Equipment alerts of a solved case: flags the solver sets in node telemetry (pump at a limit, cavitation, ...).
// Pure functions; the run status lists them with the solver's own warnings.

// Order is the order the warnings are listed in
const ALERT_KINDS = [
  {
    kind: 'pump_pressure_cap',
    message: 'Pump at its discharge pressure limit',
    // The pump and the flow boundary both report pressure_cap_reached; the boundary also reports its limit
    test: (t) => t.pressure_cap_reached === true && t.max_discharge_pressure_bara === undefined,
  },
  { kind: 'motor_overload', message: 'Pump motor overloaded', test: (t) => t.motor_overload === true },
  { kind: 'power_limited', message: 'Pump flow reduced by its motor power limit', test: (t) => t.power_limited === true },
  {
    kind: 'boundary_pressure_cap',
    message: 'Flow boundary at its maximum discharge pressure',
    test: (t) => t.pressure_cap_reached === true && t.max_discharge_pressure_bara !== undefined,
  },
  { kind: 'boundary_suction_limit', message: 'Flow boundary at its minimum suction pressure', test: (t) => t.suction_limit_reached === true },
  { kind: 'cavitation', message: 'Cavitation risk', test: (t) => t.cavitation_warning === true },
  { kind: 'flashing', message: 'Flashing risk (outlet below the vapour pressure)', test: (t) => t.flashing_warning === true },
  { kind: 'psv_cycling', message: 'Relief valve cycling (oversized for the load)', test: (t) => t.status === 'cycling' },
];

// Telemetry belongs to the canvas component; an in-line component's hidden port node (`<id>#port-k`) is its owner
const ownerId = (id) => String(id).split('#')[0];

const displayName = (node, id) => String(node?.data?.label || node?.data?.tag || id);

/**
 * All equipment alerts in the telemetry of one case.
 * @param {{nodes?: Object<string, Object>}|null} telemetry  case telemetry (`telemetry.nodes[id]`)
 * @param {Array<{id: string, data?: Object}>} nodes  canvas nodes, for the display names
 * @returns {Array<{nodeId: string, name: string, kind: string, message: string}>} in kind order, then node order
 */
export function collectEquipmentAlerts(telemetry, nodes = []) {
  const entries = Object.entries(telemetry?.nodes || {});
  if (!entries.length) return [];
  const byId = new Map((nodes || []).map((n) => [n.id, n]));
  const alerts = [];
  ALERT_KINDS.forEach(({ kind, message, test }) => {
    const seen = new Set();
    entries.forEach(([rawId, tel]) => {
      if (!tel || !test(tel)) return;
      const nodeId = ownerId(rawId);
      if (seen.has(nodeId)) return;
      seen.add(nodeId);
      alerts.push({ nodeId, name: displayName(byId.get(nodeId), nodeId), kind, message });
    });
  });
  return alerts;
}

/**
 * The alerts as run-status notes, one per kind: "<message>: A, B, C and N more".
 * @returns {Array<{severity: 'warning', text: string, nodeId: string}>}
 */
export function equipmentAlertNotes(alerts) {
  const groups = new Map();
  (alerts || []).forEach((a) => {
    if (!groups.has(a.kind)) groups.set(a.kind, []);
    groups.get(a.kind).push(a);
  });
  return [...groups.values()].map((list) => {
    const more = list.length > 3 ? ` and ${list.length - 3} more` : '';
    return {
      severity: 'warning',
      text: `${list[0].message}: ${list.slice(0, 3).map((a) => a.name).join(', ')}${more}`,
      nodeId: list[0].nodeId,
    };
  });
}
