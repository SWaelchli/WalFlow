import { describe, it, expect } from 'vitest';
import { computeCaseInputHash, computeCaseInputHashes, isCaseResultStale } from './resultHash';

const base = () => ({
  nodes: [
    { id: 'p', type: 'valve', position: { x: 0, y: 0 }, data: { label: 'V1', opening: 50, rotation: 0 } },
    { id: 'n', type: 'text_bubble', position: { x: 5, y: 5 }, data: { text: 'note' } },
  ],
  edges: [{ id: 'e', source: 'p', target: 'p', data: { diameter: 0.05, length: 10, label: 'Pipe 1' } }],
  globalSettings: { fluid_type: 'water', unit_system: 'metric', tolerance: 1e-6 },
  cases: [
    { id: 'case_base', is_base: true, overrides: { nodes: {} } },
    { id: 'c2', is_base: false, overrides: { nodes: { p: { opening: 20 } } } },
  ],
});

describe('input hash of a case', () => {
  it('is stable and ignores appearance, notes, display units and runtime fields', () => {
    const h = computeCaseInputHash(base(), 'case_base');
    const g = base();
    g.nodes[0].position = { x: 99, y: 99 };
    g.nodes[0].data.label = 'Renamed';
    g.nodes[0].data.rotation = 90;
    g.nodes[0].data.telemetry = { a: 1 };
    g.nodes[1].data.text = 'other note';
    g.edges[0].data.label = 'Pipe 2';
    g.globalSettings.unit_system = 'imperial';
    expect(computeCaseInputHash(g, 'case_base')).toBe(h);
  });

  it('ignores instrument bubbles, their limits and the signal lines into them', () => {
    const h = computeCaseInputHash(base(), 'case_base');
    const g = base();
    g.nodes.push({ id: 'i', type: 'instrument', position: { x: 0, y: 0 }, data: { variable: 'P', alarm_h: 5 } });
    g.edges.push({ id: 's', source: 'p', target: 'i', sourceHandle: 'signal-inlet-0', targetHandle: 'signal-in', data: { type: 'SIGNAL' } });
    expect(computeCaseInputHash(g, 'case_base')).toBe(h);
    g.nodes[2].data.alarm_h = 6;
    expect(computeCaseInputHash(g, 'case_base')).toBe(h);
  });

  it('changes with any solver input', () => {
    const h = computeCaseInputHash(base(), 'case_base');
    const edits = [
      (g) => { g.nodes[0].data.opening = 51; },
      (g) => { g.edges[0].data.diameter = 0.06; },
      (g) => { g.globalSettings.fluid_type = 'oil'; },
      (g) => { g.edges.pop(); },
      (g) => { g.nodes.push({ id: 'x', type: 'valve', position: { x: 0, y: 0 }, data: {} }); },
    ];
    edits.forEach((edit) => {
      const g = base();
      edit(g);
      expect(computeCaseInputHash(g, 'case_base')).not.toBe(h);
    });
  });

  // The signature cache is keyed on the data object. A deep clone shares no data object, so it can never hit the cache.
  it('never returns a cached signature for a reused data object under other identity fields', () => {
    const mk = () => ({
      nodes: [
        { id: 'p', type: 'valve', data: { opening: 50 } },
        { id: 'q', type: 'pump', data: { speed: 1 } },
      ],
      edges: [{ id: 'e', source: 'p', target: 'q', sourceHandle: 'out', targetHandle: 'in', data: { diameter: 0.05 } }],
      globalSettings: { fluid_type: 'water' },
      cases: [{ id: 'case_base', is_base: true }],
    });
    const hash = (g) => computeCaseInputHash(g, 'case_base');
    const cases = [
      ['node id', (g) => { g.nodes[0].id = 'p2'; g.edges[0].source = 'p2'; }, true],
      ['node type', (g) => { g.nodes[0].type = 'tank'; }, true],
      ['edge id', (g) => { g.edges[0].id = 'e2'; }, true],
      ['edge source', (g) => { g.edges[0].source = 'q'; }, true],
      ['edge target', (g) => { g.edges[0].target = 'p'; }, true],
      ['edge source handle', (g) => { g.edges[0].sourceHandle = 'out2'; }, true],
      ['edge target handle', (g) => { g.edges[0].targetHandle = null; }, true],
      ['new wrapper objects, same data', (g) => {
        g.nodes = g.nodes.map(n => ({ ...n, selected: true }));
        g.edges = g.edges.map(e => ({ ...e, animated: true }));
      }, false],
    ];
    cases.forEach(([name, edit, changes]) => {
      const first = mk();
      const h0 = hash(first); // fills the cache for first's data objects
      const second = { ...first, nodes: first.nodes.map(n => ({ ...n })), edges: first.edges.map(e => ({ ...e })) };
      edit(second); // shares every data object with first
      expect(hash(second), name).toBe(hash(structuredClone(second)));
      if (changes) expect(hash(second), name).not.toBe(h0);
      else expect(hash(second), name).toBe(h0);
    });
  });

  it('hashes items without data consistently', () => {
    const g = () => ({
      nodes: [{ id: 'a', type: 'valve' }, { id: 'b', type: 'pump', data: null }],
      edges: [{ id: 'e', source: 'a', target: 'b' }],
    });
    const h = computeCaseInputHash(g(), 'x');
    expect(computeCaseInputHash(g(), 'x')).toBe(h);
    const moved = g();
    moved.edges[0].target = 'a';
    expect(computeCaseInputHash(moved, 'x')).not.toBe(h);
    moved.edges[0].target = 'b';
    expect(computeCaseInputHash(moved, 'x')).toBe(h);
  });

  it('depends on the overrides of that case only', () => {
    const hashes = computeCaseInputHashes(base());
    const g = base();
    g.cases[1].overrides.nodes.p.opening = 30;
    const after = computeCaseInputHashes(g);
    expect(after.case_base).toBe(hashes.case_base);
    expect(after.c2).not.toBe(hashes.c2);
  });

  it('marks results stale only when the hash differs', () => {
    const hashes = computeCaseInputHashes(base());
    const solved = { id: 'case_base', telemetry: { nodes: {} }, result_hash: hashes.case_base };
    expect(isCaseResultStale(solved, hashes)).toBe(false);
    expect(isCaseResultStale({ ...solved, result_hash: 'old' }, hashes)).toBe(true);
    expect(isCaseResultStale({ id: 'case_base' }, hashes)).toBe(false);
    expect(isCaseResultStale({ id: 'case_base', telemetry: {} }, hashes)).toBe(true); // results without a hash
  });
});
