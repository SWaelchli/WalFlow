import { useUnits } from '../../context/UnitContext';
import { junctionPortCount } from '../../utils/junctionLayout';
import { boundaryPortCount, BOUNDARY_PORT_TYPES } from '../../utils/boundaryLayout';
import { NO_FLOW_M3S, netMassFlow, flowBoundarySetpoint } from '../../utils/nodeReadouts';
import { isPortStagnant, SHUT_IN_LABEL, SHUT_IN_TITLE } from '../../utils/stagnant';
import { ResultSection, ResultTable, ResultRow } from './ResultBlocks';

// Flow is positive into the component; a port without a pipe has no result
function directionOf(flow) {
  if (Math.abs(flow) < NO_FLOW_M3S) return 'No flow';
  return flow > 0 ? 'In' : 'Out';
}

/** Per-port results of a junction, tank or boundary: flow magnitude and direction, static pressure and temperature. */
export default function JunctionPortsDetails({ node, allEdges = [] }) {
  const { labels, formatFlow, formatFlowM3s, formatPressurePa, formatTemperatureK, formatMassFlow } = useUnits();
  const isBoundary = BOUNDARY_PORT_TYPES.has(node.type);
  const count = isBoundary ? boundaryPortCount(node.data) : junctionPortCount(node.data);
  const telemetryPorts = node.data?.telemetry?.ports;
  const ports = telemetryPorts || [];
  const indices = Array.from({ length: count }, (_, k) => k);
  // `absent` is shown for a port without a result: after a run that is a port with no pipe, before a run nothing yet
  const perPort = (fn, absent = null) => indices.map((k) => (ports[k] ? fn(ports[k]) : absent));

  const isTank = node.type === 'tank';
  const massNet = isTank ? netMassFlow(node.id, node.data?.telemetry, allEdges) : null;
  const setpoint = node.type === 'flow_boundary' ? flowBoundarySetpoint(node.data, node.data?.telemetry) : null;

  return (
    <>
      {setpoint && (
        <ResultSection title="Set Point">
          <ResultTable>
            <ResultRow label={setpoint.isDraw ? 'Set Draw' : 'Set Supply'} title="A volume flow at the temperature below; the reported flow uses the density at the pipe's own temperature, so it can differ slightly"
              value={formatFlow(Math.abs(setpoint.flowLmin))} unit={labels.flow} />
            <ResultRow label={setpoint.isDraw ? 'At Arriving Temperature' : 'At Injected Temperature'} value={setpoint.tempK !== null ? formatTemperatureK(setpoint.tempK) : null} unit={labels.temperature} />
          </ResultTable>
        </ResultSection>
      )}
    <ResultSection title="Port Results">
      <ResultTable columns={indices.map((k) => `Port ${k + 1}`)}>
        <ResultRow label="Direction" text title="In: flow enters this component; Out: flow leaves it; Not connected: no pipe on this port"
          values={perPort((p) => directionOf(p.flow_rate || 0), telemetryPorts ? 'Not connected' : null)} />
        <ResultRow label="Flow" labelUnit={labels.flow} values={perPort((p) => formatFlowM3s(Math.abs(p.flow_rate || 0)))} />
        {indices.some((k) => isPortStagnant(ports[k])) && (
          <ResultRow label="State" text title={SHUT_IN_TITLE} values={perPort((p) => (isPortStagnant(p) ? SHUT_IN_LABEL : '—'))} />
        )}
        <ResultRow label="Pressure" labelUnit={labels.pressureAbs} values={perPort((p) => ({ value: formatPressurePa(p.pressure), assumed: isPortStagnant(p) }))} />
        <ResultRow label="Temperature" labelUnit={labels.temperature} values={perPort((p) => ({ value: formatTemperatureK(p.temperature), assumed: isPortStagnant(p) }))} />
      </ResultTable>
    </ResultSection>
      {isTank && (
        <ResultSection title="Mass Balance">
          <ResultTable>
            <ResultRow label="Net Mass Flow" title="Mass flow in minus out through all ports; a balanced tank shows 0. Density comes from the connected pipes."
              value={massNet !== null ? formatMassFlow(massNet) : null} unit={labels.massFlow} />
          </ResultTable>
        </ResultSection>
      )}
    </>
  );
}
