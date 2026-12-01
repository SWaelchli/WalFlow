import { Handle, Position } from '@xyflow/react';
import { useMemo } from 'react';
import { getRotatedPosition } from '../components/canvas/NodeRotationHandle';
import { SensingPin } from '../components/canvas/SensingPin';
import BaseNode from './BaseNode';
import NodeReadout from './NodeReadout';
import { useUnits } from '../context/UnitContext';
import { neutralDrop } from '../utils/nodeReadouts';

/**
 * Strainer (ISA style)
 */
export default function FilterNode({ id, data, selected }) {
  const { formatDiffPressurePa, labels } = useUnits();
  const telemetry = data.telemetry;
  const rotation = data.rotation || 0;
  const sensing = useMemo(() => data.sensing || {}, [data.sensing]);
  const dP = neutralDrop(telemetry);
  const clogging = data.clogging_pct || 0;
  const dPFormatted = formatDiffPressurePa(dP);

  return (
    <BaseNode
      id={id}
      data={data}
      selected={selected}
      width={60}
      height={40}
      footer={
        <NodeReadout
          name={data.label || 'STRAINER'}
          rows={[
            { label: 'ΔP', value: dPFormatted, unit: labels.pressureDiff },
            { label: 'Clogging', value: `${clogging.toFixed(0)}%` },
          ]}
        />
      }
    >
      <svg width="60" height="40" viewBox="0 0 60 40">
        <rect x="5" y="5" width="50" height="30" fill="var(--color-surface)" stroke="var(--color-brand-dark)" strokeWidth="2.5" />
        <line x1="5" y1="35" x2="55" y2="5" stroke="var(--color-brand-dark)" strokeWidth="2.5" />
      </svg>

      <Handle 
        type="target" 
        position={getRotatedPosition(Position.Left, rotation)} 
        id="port-0" 
        className="handle-neutral"
        title="Port 1"
        style={{ 
          top: '20px', left: '5px', 
          marginTop: '-5px', marginLeft: '-5px',
          right: 'auto', bottom: 'auto', transform: 'none',
          width: '8px', height: '8px' 
        }} 
      />
      {sensing['port-0'] && <SensingPin portId="port-0" offset={{ x: -25, y: 0 }} />}

      <Handle 
        type="source" 
        position={getRotatedPosition(Position.Right, rotation)} 
        id="port-1" 
        className="handle-neutral"
        title="Port 2"
        style={{ 
          top: '20px', left: '55px', 
          marginTop: '-5px', marginLeft: '-5px',
          right: 'auto', bottom: 'auto', transform: 'none',
          width: '8px', height: '8px' 
        }} 
      />
      {sensing['port-1'] && <SensingPin portId="port-1" offset={{ x: 25, y: 0 }} />}
    </BaseNode>
  );
}
