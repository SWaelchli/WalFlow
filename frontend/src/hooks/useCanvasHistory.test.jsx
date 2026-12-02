import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { renderHook, act } from '@testing-library/react';
import { useCanvasHistory } from './useCanvasHistory';

const node = (id, x = 0) => ({ id, type: 'tank', position: { x, y: 0 }, data: { label: id } });

function setup({ isReadOnly = false } = {}) {
  return renderHook(({ readOnly }) => {
    const [nodes, setNodes] = useState([]);
    const [edges, setEdges] = useState([]);
    const [cases, setCases] = useState([{ id: 'c1', name: 'Case 1', overrides: { nodes: {} } }, { id: 'c2', name: 'Case 2', overrides: null }]);
    const history = useCanvasHistory({
      nodes, edges, cases, setNodes, setEdges, setCases,
      setSelectedNode: vi.fn(), setSelectedEdge: vi.fn(),
      handleRotation: vi.fn(), handleValveChange: vi.fn(),
      isReadOnly: readOnly,
    });
    return { nodes, cases, setNodes, setEdges, setCases, ...history };
  }, { initialProps: { readOnly: isReadOnly } });
}

// Simulates loadData: set the loaded state and start a new history with it
const load = (result, nodes) => act(() => {
  result.current.setNodes(nodes);
  result.current.setEdges([]);
  result.current.resetHistory(nodes, [], result.current.cases);
});

describe('undo history', () => {
  it('hasEdits is false after a load, true after an edit, false again after the next load', () => {
    const { result } = setup();
    load(result, [node('a1')]);
    expect(result.current.hasEdits()).toBe(false);
    act(() => { result.current.setNodes([node('a1', 100)]); result.current.requestSnapshot(); });
    expect(result.current.hasEdits()).toBe(true);
    load(result, []);
    expect(result.current.hasEdits()).toBe(false);
  });

  it('undo right after loading a diagram does nothing', () => {
    const { result } = setup();
    load(result, [node('a1')]);
    act(() => { result.current.setNodes([node('a1', 100)]); result.current.requestSnapshot(); });

    load(result, [node('b1')]);
    act(() => result.current.undo());
    expect(result.current.nodes.map(n => n.id)).toEqual(['b1']);
  });

  it('the first change after loading can be undone and redone', () => {
    const { result } = setup();
    load(result, [node('b1')]);
    act(() => { result.current.setNodes([node('b1'), node('b2')]); result.current.requestSnapshot(); });

    act(() => result.current.undo());
    expect(result.current.nodes.map(n => n.id)).toEqual(['b1']);
    act(() => result.current.redo());
    expect(result.current.nodes.map(n => n.id)).toEqual(['b1', 'b2']);
  });

  it('records the state after the change was applied (e.g. rotation)', () => {
    const { result } = setup();
    load(result, [node('p1')]);
    act(() => {
      result.current.setNodes(nds => nds.map(n => ({ ...n, data: { ...n.data, rotation: 90 } })));
      result.current.requestSnapshot();
    });
    act(() => { result.current.setNodes(nds => nds.map(n => ({ ...n, position: { x: 50, y: 0 } }))); result.current.requestSnapshot(); });

    act(() => result.current.undo());
    expect(result.current.nodes[0].data.rotation).toBe(90);
    expect(result.current.nodes[0].position.x).toBe(0);
  });

  it('undo and redo do nothing on a read-only diagram', () => {
    const { result, rerender } = setup();
    load(result, [node('c1')]);
    act(() => { result.current.setNodes([node('c1'), node('c2')]); result.current.requestSnapshot(); });

    rerender({ readOnly: true });
    act(() => result.current.undo());
    expect(result.current.nodes.map(n => n.id)).toEqual(['c1', 'c2']);
  });

  const overridesOf = (result, id) => result.current.cases.find(c => c.id === id).overrides;
  const setOverride = (result, value) => act(() => {
    result.current.setCases(cs => cs.map(c => (c.id === 'c1' ? { ...c, overrides: { nodes: { a1: { label: value } } } } : c)));
    result.current.requestSnapshot();
  });

  it('a change only to case overrides adds an undo step, and undo and redo restore the overrides', () => {
    const { result } = setup();
    load(result, [node('a1')]);
    setOverride(result, 'one');
    expect(result.current.hasEdits()).toBe(true);
    setOverride(result, 'two');

    act(() => result.current.undo());
    expect(overridesOf(result, 'c1').nodes.a1.label).toBe('one');
    act(() => result.current.undo());
    expect(overridesOf(result, 'c1')).toEqual({ nodes: {} });
    act(() => result.current.redo());
    act(() => result.current.redo());
    expect(overridesOf(result, 'c1').nodes.a1.label).toBe('two');
  });

  it('undo restores a case that had no overrides to null, and a restored override is a copy', () => {
    const { result } = setup();
    load(result, [node('a1')]);
    act(() => {
      result.current.setCases(cs => cs.map(c => (c.id === 'c2' ? { ...c, overrides: { nodes: { a1: { label: 'x' } } } } : c)));
      result.current.requestSnapshot();
    });
    act(() => {
      result.current.setCases(cs => cs.map(c => (c.id === 'c2' ? { ...c, overrides: { nodes: { a1: { label: 'y' } } } } : c)));
      result.current.requestSnapshot();
    });

    act(() => result.current.undo());
    // mutate the restored object in place; the stack entry must not change
    overridesOf(result, 'c2').nodes.a1.label = 'mutated';
    act(() => result.current.redo());
    act(() => result.current.undo());
    expect(overridesOf(result, 'c2').nodes.a1.label).toBe('x');

    act(() => result.current.undo());
    expect(overridesOf(result, 'c2')).toBeNull();
  });

  it('a snapshot request that changes nothing adds no step', () => {
    const { result } = setup();
    load(result, [node('a1')]);
    act(() => { result.current.requestSnapshot(); });
    expect(result.current.hasEdits()).toBe(false);

    act(() => { result.current.setNodes([node('a1', 100)]); result.current.requestSnapshot(); });
    act(() => { result.current.setNodes([node('a1', 100)]); result.current.requestSnapshot(); });
    act(() => result.current.undo());
    // one undo step reaches the loaded state: the repeated request did not add a second one
    expect(result.current.nodes[0].position.x).toBe(0);
    expect(result.current.hasEdits()).toBe(false);
  });

  it('undo after a field commit restores the previous value', () => {
    const { result } = setup();
    load(result, [{ ...node('a1'), data: { label: 'a1', level_m: 1 } }]);
    act(() => {
      result.current.setNodes(nds => nds.map(n => ({ ...n, data: { ...n.data, level_m: 3 } })));
      result.current.requestSnapshot();
    });
    act(() => result.current.undo());
    expect(result.current.nodes[0].data.level_m).toBe(1);
  });
});
