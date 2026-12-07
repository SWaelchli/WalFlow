import React, { useEffect, useMemo } from 'react';
import { useStore, useUpdateNodeInternals } from '@xyflow/react';
import { RotateButton } from '../components/canvas/NodeRotationHandle';
import StatusBadge from '../components/common/StatusBadge';
import { WarningIcon } from '../components/symbols/IconLibrary';
import { isNodeOff } from '../utils/nodeReadouts';
import { isNodeStagnant, SHUT_IN_LABEL, SHUT_IN_TITLE } from '../utils/stagnant';
import { readoutSide, sideReadoutStyle } from '../utils/readoutPlacement';

/**
 * BaseNode component wrapper
 * Shared wrapper handling selection box, rotation handle, node internals updates,
 * rotation container, and label/stat displays.
 */
export default function BaseNode({
  id,
  data,
  selected,
  width = 60,
  height = 60,
  warningMessage,
  warningTitle,
  children,
  footer,
  footerStyle,
  footerOffset = 0
}) {
  const updateNodeInternals = useUpdateNodeInternals();
  const rotation = data.rotation || 0;
  const sensing = useMemo(() => data.sensing || {}, [data.sensing]);
  const off = isNodeOff(data);
  const shutIn = isNodeStagnant(data.telemetry);
  const sideways = Math.abs(rotation % 180) === 90;
  // Sides that a port or signal pin faces on screen, as measured by React Flow (only needed for the sideways readout)
  const facing = useStore((s) => {
    if (!sideways) return '';
    const bounds = s.nodeLookup.get(id)?.internals.handleBounds;
    const sides = [...(bounds?.source || []), ...(bounds?.target || [])].map((h) => h.position);
    return ['left', 'right'].filter((side) => sides.includes(side)).join(',');
  });
  const side = readoutSide(rotation, facing ? facing.split(',') : []);

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, rotation, sensing, updateNodeInternals]);

  return (
    <div style={{ position: 'relative', cursor: selected ? 'move' : 'pointer' }}>

      <RotateButton visible={selected} onClick={() => data.onRotate && data.onRotate(id)} />

      <div style={{ 
        width, height, background: 'transparent', position: 'relative',
        transform: `rotate(${rotation}deg)`
      }}>
        {children}
      </div>

      {/* Centred under the symbol and kept out of the node box, so a long readout neither shifts the text nor moves the pins.
          On a node turned 90 or 270 degrees it sits beside the symbol, clear of the vertical pipe runs. */}
      {(footer || off || shutIn || data.hasCaseOverrides || warningMessage) && (
        <div style={footerStyle || (side !== 'below' ? sideReadoutStyle(side, height) : { position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', width: 'max-content', textAlign: 'center', marginTop: `${5 + footerOffset}px` })}>
          {(off || shutIn || data.hasCaseOverrides || warningMessage) && (
            <div className="node-off-badge">
              {data.hasCaseOverrides && (
                <span
                  className="node-case-badge"
                  role="img"
                  title="Values overridden by the active case"
                  aria-label="Values overridden by the active case"
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                </span>
              )}
              {warningMessage && (
                <span
                  className="animate-pulse node-warning-icon"
                  title={warningTitle || 'Warning'}
                  role="img"
                  aria-label={warningTitle || 'Warning'}
                >
                  <WarningIcon size={18} weight="fill" />
                </span>
              )}
              {off && <StatusBadge kind="danger" title="Component is currently inactive (Off)">OFF</StatusBadge>}
              {shutIn && <StatusBadge kind="neutral" title={SHUT_IN_TITLE}>{SHUT_IN_LABEL.toUpperCase()}</StatusBadge>}
            </div>
          )}
          {footer}
        </div>
      )}
    </div>
  );
}
