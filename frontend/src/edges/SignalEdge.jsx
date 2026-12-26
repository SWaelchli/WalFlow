import React from 'react';
import { getBezierPath } from '@xyflow/react';

export default function SignalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  data = {},
  selected
}) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  // Old saved files carry a yellow stroke/dash in style; ignore it so every signal line renders the same way.
  // eslint-disable-next-line no-unused-vars
  const { stroke, strokeWidth, strokeDasharray, ...restStyle } = style;

  return (
    <>
      {!selected && data?.isInspected && (
        <path
          d={edgePath}
          fill="none"
          stroke="var(--color-brand-ink)"
          strokeWidth={7}
          strokeOpacity={0.22}
          strokeLinecap="round"
          style={{ pointerEvents: 'none' }}
        />
      )}
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={selected ? 'var(--color-primary)' : 'var(--color-signal)'}
        strokeWidth={selected ? 2.8 : 2.0}
        strokeDasharray="5 5"
        style={{
          transition: 'stroke 0.2s ease',
          ...restStyle
        }}
      />
      <path
        d={edgePath}
        fill="none"
        stroke="var(--color-surface)"
        strokeOpacity={0}
        strokeWidth={16}
        className="react-flow__edge-interaction"
      />
    </>
  );
}
