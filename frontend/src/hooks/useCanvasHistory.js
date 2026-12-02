import { useRef, useCallback, useEffect } from 'react';

const MAX_HISTORY = 50;

// Strips runtime-only data (results, handlers) and deep-copies the canvas state.
// Cases contribute only their overrides (what the user edits); results and the case list itself are not undone.
const toSnapshot = (nodesState, edgesState, casesState) => {
  const cleanNodes = (nodesState || []).map(({ data, ...rest }) => {
    const { telemetry: _telemetry, onRotate: _onRotate, onChange: _onChange, ...restData } = data || {};
    return { ...rest, data: restData };
  });
  const cleanEdges = (edgesState || []).map(({ data, ...rest }) => {
    const { telemetry: _telemetry, ...restData } = data || {};
    return { ...rest, data: restData };
  });
  const caseOverrides = {};
  (casesState || []).forEach((c) => {
    if (c?.id !== undefined) caseOverrides[c.id] = c.overrides ?? null;
  });
  return {
    nodes: JSON.parse(JSON.stringify(cleanNodes)),
    edges: JSON.parse(JSON.stringify(cleanEdges)),
    caseOverrides: JSON.parse(JSON.stringify(caseOverrides)),
  };
};

/**
 * Custom hook for canvas undo/redo stack management.
 *
 * - `resetHistory(nodes, edges, cases)`: start a new history with the given state as its base
 *   (call after loading a diagram or clearing the canvas).
 * - `requestSnapshot()`: record the canvas (nodes, edges and case overrides) once the pending update has been
 *   applied. A request that leaves the state unchanged adds no step.
 * - `hasEdits()`: true when the canvas was edited since the last load or clear (the undo step is not the base)
 * - `undo` / `redo` do nothing while `isReadOnly` is true.
 */
export function useCanvasHistory({
  nodes,
  edges,
  cases = [],
  setNodes,
  setEdges,
  setCases,
  setSelectedNode,
  setSelectedEdge,
  handleRotation,
  handleValveChange,
  isReadOnly = false,
}) {
  const historyStack = useRef([]);
  const historyIndex = useRef(-1);
  const isRestoringHistory = useRef(false);
  const snapshotPending = useRef(false);

  const pushHistorySnapshot = useCallback((nodesState, edgesState, casesState) => {
    if (isRestoringHistory.current) return;
    const newStack = historyStack.current.slice(0, historyIndex.current + 1);
    const snapshot = toSnapshot(nodesState, edgesState, casesState);
    const top = newStack[newStack.length - 1];
    if (top && JSON.stringify(top) === JSON.stringify(snapshot)) return;
    newStack.push(snapshot);
    if (newStack.length > MAX_HISTORY) newStack.shift();

    historyStack.current = newStack;
    historyIndex.current = newStack.length - 1;
  }, []);

  const resetHistory = useCallback((nodesState, edgesState, casesState) => {
    snapshotPending.current = false;
    historyStack.current = [toSnapshot(nodesState, edgesState, casesState)];
    historyIndex.current = 0;
  }, []);

  const requestSnapshot = useCallback(() => {
    snapshotPending.current = true;
  }, []);

  useEffect(() => {
    if (!snapshotPending.current) return;
    snapshotPending.current = false;
    pushHistorySnapshot(nodes, edges, cases);
  }, [nodes, edges, cases, pushHistorySnapshot]);

  const restoreSnapshot = useCallback((snapshot) => {
    isRestoringHistory.current = true;
    const restoredNodes = snapshot.nodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        rotation: node.data.rotation || 0,
        onRotate: handleRotation,
        onChange: (node.type === 'linear_control_valve' || node.type === 'remote_control_valve') ? handleValveChange : undefined,
      },
    }));
    setNodes(restoredNodes);
    setEdges(snapshot.edges);
    if (snapshot.caseOverrides && setCases) {
      setCases((prev) => prev.map((c) => (
        Object.prototype.hasOwnProperty.call(snapshot.caseOverrides, c.id)
          ? {
            ...c,
            overrides: snapshot.caseOverrides[c.id]
              ? JSON.parse(JSON.stringify(snapshot.caseOverrides[c.id]))
              : snapshot.caseOverrides[c.id],
          }
          : c
      )));
    }
    setSelectedNode(null);
    setSelectedEdge(null);
    setTimeout(() => {
      isRestoringHistory.current = false;
    }, 50);
  }, [handleRotation, handleValveChange, setNodes, setEdges, setCases, setSelectedNode, setSelectedEdge]);

  const undo = useCallback(() => {
    if (isReadOnly || historyIndex.current <= 0) return;
    historyIndex.current -= 1;
    const snapshot = historyStack.current[historyIndex.current];
    if (snapshot) restoreSnapshot(snapshot);
  }, [isReadOnly, restoreSnapshot]);

  const redo = useCallback(() => {
    if (isReadOnly || historyIndex.current >= historyStack.current.length - 1) return;
    historyIndex.current += 1;
    const snapshot = historyStack.current[historyIndex.current];
    if (snapshot) restoreSnapshot(snapshot);
  }, [isReadOnly, restoreSnapshot]);

  const hasEdits = useCallback(() => historyIndex.current > 0, []);

  return {
    pushHistorySnapshot,
    requestSnapshot,
    resetHistory,
    hasEdits,
    undo,
    redo,
  };
}
