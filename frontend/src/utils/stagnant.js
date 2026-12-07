// Shut-in sections: the solver flags ports that sit in a section at zero flow (stopped positive-displacement pump,
// seated check valve, closed relief device). Their pressure and temperature are assumed, not calculated.
// This module is the single source of the rule; every view uses it.

export const SHUT_IN_LABEL = 'Shut in';
export const SHUT_IN_TITLE = 'No flow: pressure and temperature are assumed, not calculated.';

export const isPortStagnant = (port) => !!port?.stagnant;

const sidePorts = (tele, side) => {
  if (!tele) return [];
  if (side === 'in') return tele.inlets || [];
  if (side === 'out') return tele.outlets || [];
  return [];
};

/** All ports of a node, whichever telemetry shape it has ({inlets, outlets} or {ports}). */
export const allPorts = (tele) => {
  if (!tele) return [];
  return [...(tele.inlets || []), ...(tele.outlets || []), ...(tele.ports || [])];
};

/** A pipe is shut in when any of its end ports is flagged (pipes carry no flag of their own). */
export const isPipeStagnant = (edgeTelemetry) => allPorts(edgeTelemetry).some(isPortStagnant);

/** A node is shut in only when it has ports and every one is flagged. */
export const isNodeStagnant = (nodeTelemetry) => {
  const ports = allPorts(nodeTelemetry);
  return ports.length > 0 && ports.every(isPortStagnant);
};

/** One side ('in' or 'out') is shut in when it has ports and all of them are flagged. */
export const isSideStagnant = (nodeTelemetry, side) => {
  const ports = sidePorts(nodeTelemetry, side);
  return ports.length > 0 && ports.every(isPortStagnant);
};

/** CSV "Shut in" value: 'yes' (whole node), 'inlet' / 'outlet' / 'inlet, outlet' (sides of a node with an inlet/outlet split, from the actual telemetry sides), 'partly' (some ports of a {ports} node), else ''. */
export const shutInCsvValue = (nodeTelemetry) => {
  if (isNodeStagnant(nodeTelemetry)) return 'yes';
  if (nodeTelemetry?.inlets || nodeTelemetry?.outlets) {
    const sides = [];
    if ((nodeTelemetry.inlets || []).some(isPortStagnant)) sides.push('inlet');
    if ((nodeTelemetry.outlets || []).some(isPortStagnant)) sides.push('outlet');
    return sides.join(', ');
  }
  return (nodeTelemetry?.ports || []).some(isPortStagnant) ? 'partly' : '';
};
