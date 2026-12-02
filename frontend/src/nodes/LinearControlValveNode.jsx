import { Handle, Position } from '@xyflow/react';
import { useMemo } from 'react';
import { getRotatedPosition } from '../components/canvas/NodeRotationHandle';
import { SensingPin } from '../components/canvas/SensingPin';
import BaseNode from './BaseNode';
import NodeReadout from './NodeReadout';
import { useUnits } from '../context/UnitContext';

/**
 * Linear Control Valve (ISA / PFD style)
 */
export default function LinearControlValveNode({ id, data, selected }) {
  const { formatFlowM3s, labels } = useUnits();
  const telemetry = data.telemetry;
  const rotation = data.rotation || 0;
  const sensing = useMemo(() => data.sensing || {}, [data.sensing]);
  const opening = data.opening_pct ?? 50;
  const flow = telemetry?.outlets?.[0]?.flow_rate || 0;
  const flowFormatted = formatFlowM3s(flow);

  return (
    <BaseNode
      id={id}
      data={data}
      selected={selected}
      width={60}
      height={60}
      footer={
        <>
          <div className="nodrag nopan" style={{ padding: '2px 0' }}>
            <input 
              type="range" 
              min="0" 
              max="100" 
              step="1" 
              value={opening} 
              onChange={(e) => data.onChange && data.onChange(parseFloat(e.target.value), id)}
              onPointerUp={() => data.onChangeEnd && data.onChangeEnd(id)}
              onKeyUp={() => data.onChangeEnd && data.onChangeEnd(id)}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              style={{ width: '60px', cursor: 'pointer', display: 'block', margin: '0 auto' }} 
            />
          </div>
          <NodeReadout
            name={data.label || 'LIN VALVE'}
            rows={[
              { value: opening.toFixed(1), unit: '%' },
              { value: flowFormatted, unit: labels.flow },
            ]}
          />
        </>
      }
    >
      <svg width="60" height="60" viewBox="0 0 60 60">
        <line x1="30" y1="35" x2="30" y2="15" stroke="var(--color-brand-ink)" strokeWidth="1.5" />
        <path d="M 20 15 Q 30 5 40 15 Z" fill="var(--color-surface)" stroke="var(--color-brand-ink)" strokeWidth="1.5" />
        <path d="M 10 20 L 30 35 L 10 50 Z" fill="var(--color-surface)" stroke="var(--color-brand-ink)" strokeWidth="2.5" />
        <path d="M 50 20 L 30 35 L 50 50 Z" fill="var(--color-surface)" stroke="var(--color-brand-ink)" strokeWidth="2.5" />
      </svg>

      <Handle 
        type="target" 
        position={getRotatedPosition(Position.Left, rotation)} 
        id="inlet-0" 
        className="handle-inlet"
        title="Inlet"
        style={{ 
          top: '35px', left: '10px', 
          marginTop: '-5px', marginLeft: '-5px',
          right: 'auto', bottom: 'auto', transform: 'none',
          background: 'var(--color-inlet)', width: '8px', height: '8px' 
        }} 
      />
      {sensing['inlet-0'] && <SensingPin portId="inlet-0" offset={{ x: -20, y: 5 }} />}

      <Handle 
        type="source" 
        position={getRotatedPosition(Position.Right, rotation)} 
        id="outlet-0" 
        className="handle-outlet"
        title="Outlet"
        style={{ 
          top: '35px', left: '50px', 
          marginTop: '-5px', marginLeft: '-5px',
          right: 'auto', bottom: 'auto', transform: 'none',
          background: 'var(--color-outlet)', width: '8px', height: '8px' 
        }} 
      />
      {sensing['outlet-0'] && <SensingPin portId="outlet-0" offset={{ x: 20, y: 5 }} />}
    </BaseNode>
  );
}
