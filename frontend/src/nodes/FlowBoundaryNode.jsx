import { useMemo } from 'react';
import BaseNode from './BaseNode';
import NodeReadout from './NodeReadout';
import BoundaryPorts from './BoundaryPorts';
import { useUnits } from '../context/UnitContext';
import { boundaryLayout, boundaryPortCount, boundaryFooterOffset } from '../utils/boundaryLayout';
import { firstPiped, netPortFlow, flowBoundarySetpoint } from '../utils/nodeReadouts';
import { flowBoundaryGlyphPath } from '../utils/flowBoundaryGlyph';

/**
 * Flow Boundary Node — constant flow (circle with four radial arrows), 1 to 8 neutral ports.
 * The arrows point out for a supply and in for a draw. The footer pressure is that of the first piped port.
 */
export default function FlowBoundaryNode({ id, data, selected }) {
  const { formatFlow, formatFlowM3s, formatPressurePa, formatTemperatureK, labels } = useUnits();
  const rotation = data.rotation || 0;
  const sensing = useMemo(() => data.sensing || {}, [data.sensing]);
  const numPorts = boundaryPortCount(data);
  const layout = useMemo(() => boundaryLayout('circle', numPorts), [numPorts]);

  const footerOffset = boundaryFooterOffset(layout, rotation, sensing);

  // A set flow per port supplies the sum of its port flows
  const telemetry = data.telemetry;
  const { flowLmin, isDraw, tempK } = flowBoundarySetpoint(data, telemetry);

  // Live telemetry (post-simulation): net flow through all ports is positive into the boundary
  const net = netPortFlow(telemetry);
  const liveFlowFormatted = net != null ? formatFlowM3s(Math.abs(net)) : formatFlow(Math.abs(Number(flowLmin)));
  const port = firstPiped(telemetry);

  // After a run the set flow is shown next to the reported one: it is a volume at its own temperature, so the two can differ slightly
  const setLine = `Set ${formatFlow(Math.abs(flowLmin))} ${labels.flow}${tempK !== null ? ` at ${formatTemperatureK(tempK)} ${labels.temperature}` : ''}`;

  const limitMessage = !isDraw && telemetry?.pressure_cap_reached ? 'Discharge pressure limit reached'
    : isDraw && telemetry?.suction_limit_reached ? 'Suction limit reached' : null;

  return (
    <BaseNode
      id={id}
      data={data}
      selected={selected}
      width={60}
      height={60}
      warningMessage={limitMessage}
      footerOffset={footerOffset}
      footer={
        <NodeReadout
          name={data.label || 'FLOW BOUNDARY'}
          rows={[
            { label: isDraw ? 'Draw' : 'Supply', value: liveFlowFormatted, unit: labels.flow },
            { value: port?.pressure != null ? formatPressurePa(port.pressure) : null, unit: labels.pressureAbs },
          ]}
          meta={net != null ? [setLine] : []}
        />
      }
    >
      <svg width="60" height="60" viewBox="0 0 60 60">
        {/* Outer circle */}
        <circle
          cx="30" cy="30" r="20"
          fill="var(--color-surface)"
          stroke="var(--color-brand-ink)"
          strokeWidth="2.5"
        />

        {/* Four radial arrows: pointing out for a supply, in for a draw */}
        <path
          d={flowBoundaryGlyphPath(isDraw)}
          fill="none"
          stroke="var(--color-brand-ink)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <BoundaryPorts id={id} layout={layout} numPorts={numPorts} rotation={rotation} sensing={sensing} />
    </BaseNode>
  );
}
