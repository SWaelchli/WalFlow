import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import DataList from './DataList';
import { UnitProvider } from '../../context/UnitContext';
import { UNIT_SYSTEMS, FT_TO_M } from '../../utils/converters';
import { notify } from '../../utils/dialogs';
import { blobBytes, zipText } from '../../test/zipRead';

// The schedule catalogue request has no server in jsdom; the bundled datasets are used instead
vi.mock('../../utils/dialogs', async (importOriginal) => ({ ...(await importOriginal()), notify: vi.fn() }));
vi.mock('axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })) } }));

afterEach(() => { cleanup(); localStorage.clear(); });

const nodes = [
  { id: 'n1', type: 'tank', position: { x: 0, y: 0 }, data: { label: 'T-1' } },
  { id: 'n2', type: 'tank', position: { x: 0, y: 100 }, data: { label: 'T-2' } },
];
const edges = [
  { id: 'e1', source: 'n1', target: 'n2', data: { type: 'PIPE', label: 'Pipe 1', length_m: 25, diameter_m: 0.1 } },
];

const renderList = (onUpdateEdge = vi.fn(), unitSystem = UNIT_SYSTEMS.METRIC) => {
  render(
    <UnitProvider initialUnitSystem={unitSystem}>
      <DataList nodes={nodes} edges={edges} rawNodes={nodes} rawEdges={edges} onUpdateEdge={onUpdateEdge} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
    </UnitProvider>
  );
  return onUpdateEdge;
};

const headerAndCellCounts = () => {
  const table = document.querySelector('table');
  return [table.querySelectorAll('thead th').length, table.querySelectorAll('tbody tr')[0].querySelectorAll('td').length];
};

describe('results table headers line up with the cells', () => {
  it('pipe list has a Name header and one header per cell', () => {
    renderList();
    expect(screen.getByText(/^Name/)).toBeTruthy();
    const [th, td] = headerAndCellCounts();
    expect(th).toBe(td);
  });

  it('full equipment list has one header per cell and no pipe rows', () => {
    renderList();
    const equipmentTab = screen.getByRole('button', { name: 'Equipment' });
    expect(equipmentTab.title).toBe('Full Equipment Data');
    fireEvent.click(equipmentTab);
    const [th, td] = headerAndCellCounts();
    expect(th).toBe(td);
    expect(screen.queryByDisplayValue('Pipe 1')).toBeNull();
    expect(screen.queryByText('Pipe', { selector: 'td' })).toBeNull();
  });
});

describe('mass flow column and node names in the lists', () => {
  const tank = (id, label, y) => ({ id, type: 'tank', position: { x: 0, y }, data: { label, ...(id === 'n1' ? { telemetry: { ports: [{ flow_rate: 0.002 }] } } : {}) } });
  const listNodes = [tank('n1', 'T-1', 0), tank('n2', 'Buffer', 100)];
  const listEdges = [{ id: 'e1', source: 'n2', target: 'n1', targetHandle: 'port-0', data: { type: 'PIPE', label: 'Pipe 1', length_m: 25, diameter_m: 0.1, telemetry: { inlets: [{ density: 1000 }], outlets: [{ density: 1000 }] } } }];
  const mount = (tab) => {
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={listNodes} edges={listEdges} rawNodes={listNodes} rawEdges={listEdges} onUpdateEdge={vi.fn()} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    if (tab === 'Equipment') fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
  };
  const headers = () => [...document.querySelectorAll('thead th')].map((th) => th.textContent);

  it('Equipment tab: a sortable Mass Flow column holds the net mass flow of a tank and leaves its Flow cell empty', () => {
    mount('Equipment');
    const col = headers().findIndex((h) => h.startsWith('Mass Flow [kg/s]'));
    expect(col).toBeGreaterThan(headers().findIndex((h) => h.startsWith('Flow [')));
    const cells = [...screen.getByDisplayValue('T-1').closest('tr').querySelectorAll('td')].map((td) => td.textContent);
    expect(cells[col]).toBe('2.000');
    expect(cells[col - 1]).toBe('');
    // The column sorts: a tank without a result stays last in either direction
    const names = () => [...document.querySelectorAll('tbody tr input')].map((i) => i.value).filter((v) => v === 'T-1' || v === 'Buffer');
    fireEvent.click(screen.getByText(/^Mass Flow/));
    expect(names()).toEqual(['T-1', 'Buffer']);
    fireEvent.click(screen.getByText(/^Mass Flow/));
    expect(names()).toEqual(['T-1', 'Buffer']);
  });

  it('Pipes tab: no Mass Flow column, but From and To columns that the filter box searches', () => {
    mount('Pipes');
    expect(headers().some((h) => h.startsWith('Mass Flow'))).toBe(false);
    expect(headers().filter((h) => /^(From|To)/.test(h))).toHaveLength(2);
    const filter = screen.getByLabelText('Filter list');
    fireEvent.change(filter, { target: { value: 'buffer' } });
    expect(screen.getByDisplayValue('Pipe 1')).toBeTruthy();
    fireEvent.change(filter, { target: { value: 't-1' } });
    expect(screen.getByDisplayValue('Pipe 1')).toBeTruthy();
    fireEvent.change(filter, { target: { value: 'nothing' } });
    expect(screen.queryByDisplayValue('Pipe 1')).toBeNull();
  });
});

describe('results export', () => {
  const rho = 990;
  const qIn = 0.001;
  const qOut = -(qIn * 980) / rho;
  const csvNodes = [
    { id: 'j', type: 'junction', position: { x: 0, y: 0 }, data: { label: 'J-1', num_ports: 3, telemetry: { ports: [{ flow_rate: 0.003 }, { flow_rate: -0.001 }, { flow_rate: -0.002 }] } } },
    { id: 't', type: 'tank', position: { x: 0, y: 100 }, data: { label: 'T-1', telemetry: { ports: [{ flow_rate: qIn, density: rho }, { flow_rate: qOut, density: rho }] } } },
    { id: 's', type: 'tank', position: { x: 0, y: 200 }, data: { label: 'T-2' } },
  ];
  const pipeData = (extra) => ({ type: 'PIPE', label: 'Pipe 1', length_m: 25, diameter_m: 0.05248, ...extra });
  const csvEdges = [
    { id: 'feed', source: 'j', target: 't', targetHandle: 'port-0', data: pipeData({ telemetry: { inlets: [{ density: 1000 }], outlets: [{ density: 980 }] } }) },
    { id: 'drain', source: 't', sourceHandle: 'port-1', target: 's', data: pipeData({ label: 'Pipe 2', telemetry: { inlets: [{ density: rho }], outlets: [{ density: rho }] } }) },
  ];
  // The solved case holds the results; here they are taken from the telemetry the fixtures carry
  const solvedCase = (ns, es) => ({
    id: 'case_base', name: 'Case 1', is_base: true, overrides: { nodes: {} }, kpis: {}, result_hash: 'h',
    telemetry: { nodes: Object.fromEntries(ns.map((n) => [n.id, n.data.telemetry])), edges: Object.fromEntries(es.map((e) => [e.id, e.data.telemetry])) },
  });

  const splitCsv = (text) => text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.split(','));
  // Mounts the panel and runs an export command; the downloaded zip bytes, or null when nothing was downloaded
  const runExport = async ({ nodes: ns = csvNodes, edges: es = csvEdges, cases = [solvedCase(ns, es)], action = 'exportCsvZip' } = {}) => {
    let blob = null;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blob = b; return 'blob:x'; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const commandsRef = { current: null };
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={ns} edges={es} rawNodes={ns} rawEdges={es} cases={cases} activeCaseId="case_base" caseInputHashes={{ case_base: 'h' }}
          commandsRef={commandsRef} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    await act(async () => { await commandsRef.current[action](); });
    return blob ? blobBytes(blob) : null;
  };
  const exportedRows = async (file, opts) => splitCsv(zipText(await runExport(opts), file));

  afterEach(() => vi.restoreAllMocks());

  it('pipes.csv has the case first, the size, schedule and class columns, and a row per cell', async () => {
    const [header, row] = await exportedRows('pipes.csv');
    expect(header.slice(0, 5)).toEqual(['Case', 'Type', 'Name', 'From', 'To']);
    expect(row).toHaveLength(header.length);
    const cell = (name) => row[header.indexOf(name)];
    expect(cell('Case')).toBe('Case 1');
    expect(header).toContain('Shut in');
    expect([cell('NPS / Size'), cell('Schedule'), cell('Pipe Class'), cell('Length [m]')]).toEqual(['"2"""', 'STD', 'Custom / Manual', '25']);
    expect(cell('Shut in')).toBe('');
  });

  it('the Shut in column says yes for a shut-in pipe or component, names the flagged side of a partial one, else blank', async () => {
    const on = { stagnant: true };
    const unit = (id, label, y, telemetry) => ({ id, type: 'heat_exchanger', position: { x: 0, y }, data: { label, telemetry } });
    const shutNodes = [
      unit('full', 'HX-full', 0, { inlets: [on], outlets: [on] }),
      unit('inlet', 'HX-in', 100, { inlets: [on], outlets: [{}] }),
      unit('outlet', 'HX-out', 200, { inlets: [{}], outlets: [on] }),
      unit('none', 'HX-none', 300, { inlets: [{}], outlets: [{}] }),
      unit('both', 'TCV-both', 400, { inlets: [on], outlets: [on, {}] }),
    ];
    const shutEdges = [{ id: 'p', source: 'full', target: 'none', data: pipeData({ telemetry: { inlets: [on], outlets: [{}] } }) }];
    const shutIn = async (file, nodesIn, edgesIn) => {
      const [header, ...rows] = await exportedRows(file, { nodes: nodesIn, edges: edgesIn });
      // The last column holds a comma for a two-sided value, so join what is left of the row
      return Object.fromEntries(rows.map((r) => [r[2], r.slice(header.indexOf('Shut in')).join(',').replace(/^"|"$/g, '')]));
    };
    expect(await shutIn('equipment.csv', shutNodes, [])).toMatchObject({ 'HX-full': 'yes', 'HX-in': 'inlet', 'HX-out': 'outlet', 'HX-none': '', 'TCV-both': 'inlet, outlet' });
    cleanup();
    expect(await shutIn('pipes.csv', shutNodes, shutEdges)).toEqual({ 'Pipe 1': 'yes' });
  });

  it('equipment.csv has a Mass Flow column with a unit in the header; a tank has a bare number there and an empty Flow cell', async () => {
    const [header, ...rows] = await exportedRows('equipment.csv');
    expect(header.slice(0, 5)).toEqual(['Case', 'Type', 'Name', 'Flow [L/min]', 'Mass Flow [kg/s]']);
    const cells = (name) => rows.find((r) => r[2] === name);
    expect(Number(cells('J-1')[3])).toBeCloseTo(180, 6);
    expect(cells('J-1')[4]).toBe('');
    // A balanced tank reads 0 net mass flow, as a number without unit text
    expect(cells('T-1')[3]).toBe('');
    expect(cells('T-1')[4]).toBe('0.000');
  });

  it('the Excel export is a workbook with the five sheets', async () => {
    const bytes = await runExport({ action: 'exportXlsx' });
    expect(zipText(bytes, 'xl/workbook.xml').match(/<sheet name="([^"]+)"/g).map((s) => s.slice(13, -1))).toEqual(['Pipes', 'Equipment', 'Cases', 'Relief', 'Measurements']);
  });

  describe('cases without results or out of date', () => {
    const results = (...list) => ({ ok: true, json: () => Promise.resolve({ results: list }) });
    const batchOf = (id, name, status) => ({ case_id: id, case_name: name, status, telemetry: status === 'error' ? undefined : { nodes: {}, edges: { feed: { inlets: [{ pressure: 3e5 }], outlets: [{ pressure: 2e5, flow_rate: 0.001 }] } } } });
    const unsolved = { id: 'case_2', name: 'Case 2', overrides: { nodes: {} } };
    const twoCases = [solvedCase(csvNodes, csvEdges), unsolved];
    const pStartOf = (rows, header, caseName) => rows.find((r) => r[0] === caseName && r[2] === 'Pipe 1')[header.indexOf('P Start [bar(a)]')];
    afterEach(() => { vi.unstubAllGlobals(); notify.mockClear(); });

    it('are solved by one batch before the export, and the export holds the new results', async () => {
      const fetchMock = vi.fn(() => Promise.resolve(results(batchOf('case_base', 'Case 1', 'ok'), batchOf('case_2', 'Case 2', 'ok'))));
      vi.stubGlobal('fetch', fetchMock);
      const [header, ...rows] = await exportedRows('pipes.csv', { cases: twoCases });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe('/api/simulation/batch');
      expect(rows.map((r) => r[0])).toEqual(['Case 1', 'Case 1', 'Case 2', 'Case 2']);
      expect(pStartOf(rows, header, 'Case 2')).toBe('3.00');
      expect(notify).not.toHaveBeenCalled();
    });

    it('a case that is up to date alone does not start a batch', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await exportedRows('pipes.csv');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('a case the batch failed on is named in a toast and exported blank', async () => {
      vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(results(batchOf('case_base', 'Case 1', 'ok'), batchOf('case_2', 'Case 2', 'error')))));
      const [header, ...rows] = await exportedRows('pipes.csv', { cases: twoCases });
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify.mock.calls[0][0]).toMatch(/Case 2/);
      expect(notify.mock.calls[0][0]).not.toMatch(/Case 1/);
      expect(pStartOf(rows, header, 'Case 1')).toBe('3.00');
      expect(pStartOf(rows, header, 'Case 2')).toBe('');
    });

    it('exports nothing and says so when the whole batch fails', async () => {
      vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 500 })));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(await runExport({ cases: twoCases })).toBeNull();
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify.mock.calls[0][1]).toBe('error');
    });
  });
});

describe('results toolbar and case columns', () => {
  const psvNodes = [{ id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_barg: 5 } }];
  const stale = { id: 'case_2', name: 'Case 2', overrides: { nodes: {} }, kpis: {}, telemetry: { nodes: {}, edges: {}, relief: {} } };
  const base = { id: 'case_base', name: 'Case 1', is_base: true, overrides: { nodes: {} }, kpis: {}, telemetry: { nodes: {}, edges: {}, relief: {} } };

  it.each([
    ['Pipes', true], ['Equipment', true], ['Cases', false], ['Relief', false], ['Measurements', false],
  ])('%s tab: filter and auto sort only where the table is a list', (tab, hasControls) => {
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={psvNodes} edges={[]} rawNodes={psvNodes} rawEdges={[]} cases={[base, stale]} activeCaseId="case_2" onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: tab }));
    const toolbar = document.querySelector('.datalist-toolbar');
    expect(!!screen.queryByLabelText('Filter list')).toBe(hasControls);
    expect(!!screen.queryByRole('button', { name: 'Auto sort' })).toBe(hasControls);
    // Auto sort on the list tabs, Solve all cases on the case tabs: one toolbar button either way
    expect(!!screen.queryByRole('button', { name: 'Solve all cases' })).toBe(!hasControls);
    expect(toolbar.querySelectorAll('button').length).toBe(1);
    expect(screen.queryByRole('button', { name: /New case|Case manager|Export CSV|Switch/i })).toBeNull();
  });

  it.each(['Cases', 'Relief'])('%s tab marks the active case column with aria-current and has no Switch button or Active badge', (tab) => {
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={psvNodes} edges={[]} rawNodes={psvNodes} rawEdges={[]} cases={[base, stale]} activeCaseId="case_2" onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: tab }));
    const current = document.querySelectorAll('th[aria-current="true"]');
    expect(current.length).toBe(1);
    expect(current[0].textContent + (current[0].querySelector('input')?.value ?? '')).toMatch(/Case 2/);
    expect(screen.queryByRole('button', { name: /Switch/ })).toBeNull();
    expect(screen.queryByText('Active')).toBeNull();
  });
});

describe('case column headers and Solve all cases', () => {
  const instrumentNodes = [
    { id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_barg: 5 } },
    { id: 'mp', type: 'measure_point', position: { x: 0, y: 0 }, data: { label: 'TAP-1' } },
    { id: 'i', type: 'instrument', position: { x: 0, y: 80 }, data: { label: 'PIT 1', variable: 'P', pressure_basis: 'gauge' } },
  ];
  const signal = [{ id: 's', source: 'mp', sourceHandle: 'signal-inlet-0', target: 'i', targetHandle: 'signal-in', data: { type: 'SIGNAL' } }];
  const mkCase = (id, name, extra = {}) => ({ id, name, overrides: { nodes: {} }, kpis: {}, telemetry: { nodes: {}, edges: {}, relief: {} }, ...extra });
  const caseList = [mkCase('case_base', 'Case 1', { is_base: true }), mkCase('case_2', 'Case 2'), mkCase('case_3', 'Case 3')];

  const mount = (tab, props = {}) => {
    const handlers = { onSelectCase: vi.fn(), onSolveAll: vi.fn(), onDeleteCase: vi.fn() };
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={instrumentNodes} edges={signal} rawNodes={instrumentNodes} rawEdges={signal} cases={caseList} activeCaseId="case_2"
          onSelectNode={vi.fn()} onSelectEdge={vi.fn()} {...handlers} {...props} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: tab }));
    return handlers;
  };
  const header = (name) => screen.getByTitle(`Switch to case "${name}"`);

  describe.each(['Cases', 'Relief', 'Measurements'])('%s tab', (tab) => {
    it('a header of another case selects it by click, Enter and Space', () => {
      const { onSelectCase } = mount(tab);
      fireEvent.click(header('Case 1'));
      expect(onSelectCase).toHaveBeenLastCalledWith('case_base');
      header('Case 3').focus();
      fireEvent.keyDown(header('Case 3'), { key: 'Enter' });
      expect(onSelectCase).toHaveBeenLastCalledWith('case_3');
      fireEvent.keyDown(header('Case 1'), { key: ' ' });
      expect(onSelectCase).toHaveBeenLastCalledWith('case_base');
      expect(onSelectCase).toHaveBeenCalledTimes(3);
    });

    it('the header of the active case is inert: not focusable, no switch tooltip, selects nothing', () => {
      const { onSelectCase } = mount(tab);
      const active = document.querySelector('th[aria-current="true"]');
      expect(active.textContent + (active.querySelector('input')?.value ?? '')).toMatch(/Case 2/);
      expect(active.hasAttribute('tabindex')).toBe(false);
      expect(active.title).not.toMatch(/Switch to case/);
      fireEvent.click(active);
      fireEvent.keyDown(active, { key: 'Enter' });
      expect(onSelectCase).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['Cases', 'case_base', 'active', 'default'],   // the base case cannot be dragged
    ['Cases', 'case_2', 'active', 'grab'],         // a draggable case keeps its grab cursor even when active
    ['Cases', 'case_2', 'Case 3', 'pointer'],
    ['Relief', 'case_2', 'active', 'default'],
    ['Measurements', 'case_2', 'Case 1', 'pointer'],
  ])('%s tab, active %s: the %s header has cursor %s', (tab, activeCaseId, which, cursor) => {
    mount(tab, { activeCaseId });
    const th = which === 'active' ? document.querySelector('th[aria-current="true"]') : header(which);
    expect(th.style.cursor).toBe(cursor);
  });

  describe('batch feedback', () => {
    const solved = (id, name, extra = {}) => mkCase(id, name, {
      ...extra,
      telemetry: { nodes: { mp: { inlets: [{ pressure: 201325 }] } }, edges: {}, relief: {} },
    });
    const solvedCases = [solved('case_base', 'Case 1', { is_base: true }), solved('case_2', 'Case 2')];
    const noRelief = instrumentNodes.slice(1);
    afterEach(() => vi.unstubAllGlobals());

    // Starts a batch through the command list, the path that still starts one, and leaves the fetch pending or failed
    const startBatch = async (tab, fetchMock, props = {}) => {
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const commandsRef = { current: null };
      mount(tab, { commandsRef, cases: solvedCases, ...props });
      await act(async () => { commandsRef.current.solveAll(); });
    };
    const failing = () => vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
    const pending = () => vi.fn(() => new Promise(() => {}));

    it.each([
      ['Cases', {}],
      ['Relief', {}],
      ['Relief', { nodes: noRelief, rawNodes: noRelief }],
      ['Measurements', {}],
    ])('a failed batch shows its error on the %s tab %j', async (tab, props) => {
      await startBatch(tab, failing(), props);
      expect(screen.getByRole('alert').textContent).toMatch(/Batch server error \(500\)/);
      expect(screen.queryByRole('status')).toBeNull();
    });

    it.each(['Cases', 'Relief', 'Measurements'])('a running batch shows the solving status on the %s tab', async (tab) => {
      await startBatch(tab, pending());
      expect(screen.getByRole('status').textContent).toMatch(/Running batch simulations/);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it.each([['Relief', 'PSV-1'], ['Measurements', 'PIT 1']])('the %s tab keeps its existing results visible while a batch runs', async (tab, text) => {
      await startBatch(tab, pending());
      expect(screen.getByRole('status')).toBeTruthy();
      expect(screen.getByText(text)).toBeTruthy();
    });
  });

  it('Cases tab: the name input switches case but keeps its element and focus; keys typed in it do not switch', () => {
    const { onSelectCase } = mount('Cases');
    const input = screen.getAllByLabelText('Case name')[0];
    input.focus();
    fireEvent.click(input);
    expect(onSelectCase).toHaveBeenCalledWith('case_base');
    expect(screen.getAllByLabelText('Case name')[0]).toBe(input);
    expect(document.body.contains(input)).toBe(true);
    expect(document.activeElement).toBe(input);

    onSelectCase.mockClear();
    fireEvent.keyDown(input, { key: ' ' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelectCase).not.toHaveBeenCalled();
  });

  it('Cases tab: the delete button in a header does not switch case', () => {
    const { onSelectCase } = mount('Cases');
    fireEvent.click(screen.getAllByLabelText('Delete this operating case')[0]);
    expect(onSelectCase).not.toHaveBeenCalled();
  });

  it('Solve all cases calls onSolveAll and uses the same button style as Auto sort', () => {
    const { onSolveAll } = mount('Cases');
    const button = screen.getByRole('button', { name: 'Solve all cases' });
    expect(button.classList.contains('btn-secondary')).toBe(true);
    expect(button.classList.contains('btn-compact')).toBe(true);
    fireEvent.click(button);
    expect(onSolveAll).toHaveBeenCalledTimes(1);
  });

  it('Solve all cases is disabled while a batch solve is running', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    try {
      // The button only calls onSolveAll; a batch started through the command list is what the button reflects
      const commandsRef = { current: null };
      mount('Cases', { commandsRef });
      expect(screen.getByRole('button', { name: 'Solve all cases' }).disabled).toBe(false);
      act(() => { commandsRef.current.solveAll(); });
      expect(screen.getByRole('button', { name: 'Solve all cases' }).disabled).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('scroll to the selected row', () => {
  // jsdom has no layout: the box spans y 100..300 (200 px high), the thead is 40 px, so rows show between 140 and 300
  const ROW_TOP = { A: 200, B: 400, C: 110 };
  const ROW_H = 30;
  const scrollTops = new WeakMap();
  const saved = {};
  const emptyRect = { top: 0, bottom: 0, height: 0, left: 0, right: 0, width: 0 };

  beforeEach(() => {
    saved.rect = Element.prototype.getBoundingClientRect;
    saved.scrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
    saved.clientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');
    saved.offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Element.prototype.getBoundingClientRect = function rect() {
      if (this.classList?.contains('matrix-scroll-container')) return { ...emptyRect, top: 100, bottom: 300, height: 200 };
      const name = this.tagName === 'TR' ? this.querySelector('input')?.value : null;
      const top = name ? ROW_TOP[name.slice(-1)] : undefined;
      return top === undefined ? emptyRect : { ...emptyRect, top, bottom: top + ROW_H, height: ROW_H };
    };
    Object.defineProperty(Element.prototype, 'scrollTop', { configurable: true, get() { return scrollTops.get(this) ?? 0; }, set(v) { scrollTops.set(this, v); } });
    Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, get() { return 200; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return 40; } });
  });
  afterEach(() => {
    Element.prototype.getBoundingClientRect = saved.rect;
    Object.defineProperty(Element.prototype, 'scrollTop', saved.scrollTop);
    Object.defineProperty(Element.prototype, 'clientHeight', saved.clientHeight);
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', saved.offsetHeight);
    localStorage.clear();
  });

  const box = () => document.querySelector('.matrix-scroll-container');
  // Three rows per tab: row-A is in view, row-B is below the box, row-C is hidden under the thead
  const build = (tab, selected, data = {}, reversed = false) => {
    const ids = reversed ? ['C', 'B', 'A'] : ['A', 'B', 'C'];
    if (tab === 'Pipes') {
      return {
        nodes,
        edges: ids.map((x) => ({ id: `e${x}`, source: 'n1', target: 'n2', selected: selected.includes(x), data: { type: 'PIPE', label: `row-${x}`, length_m: 25, diameter_m: 0.1, ...data } })),
      };
    }
    return {
      nodes: ids.map((x) => ({ id: `n${x}`, type: 'tank', position: { x: 0, y: 0 }, selected: selected.includes(x), data: { label: `row-${x}`, ...data } })),
      edges: [],
    };
  };
  const tree = (tab, selected, data, reversed, isBoxSelecting = false) => {
    const g = build(tab, selected, data, reversed);
    return (
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={g.nodes} edges={g.edges} rawNodes={g.nodes} rawEdges={g.edges} onUpdateEdge={vi.fn()} onUpdateNode={vi.fn()} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} isBoxSelecting={isBoxSelecting} />
      </UnitProvider>
    );
  };
  // Opens the tab with a scrolled list; the selection changes afterwards through rerender
  const open = (tab, selected = [], reversed = false) => {
    const view = render(tree(tab, selected, undefined, reversed));
    if (tab === 'Equipment') fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    box().scrollTop = 100;
    return view;
  };

  it.each([
    ['Pipes', 'A', 100],  // fully visible: untouched
    ['Pipes', 'B', 230],  // below: its bottom edge (430) is brought to the box bottom (300)
    ['Pipes', 'C', 70],   // under the thead: its top (110) is brought to the thead bottom (140)
    ['Equipment', 'A', 100],
    ['Equipment', 'B', 230],
    ['Equipment', 'C', 70],
  ])('%s tab: selecting row-%s leaves scrollTop at %i', (tab, row, expected) => {
    const { rerender } = open(tab);
    rerender(tree(tab, [row]));
    expect(box().scrollTop).toBe(expected);
  });

  it('a selection hidden by the filter does not scroll and leaves the filter alone', () => {
    const { rerender } = open('Pipes');
    fireEvent.change(screen.getByLabelText('Filter list'), { target: { value: 'row-a' } });
    rerender(tree('Pipes', ['B']));
    expect(screen.queryByDisplayValue('row-B')).toBeNull();
    expect(box().scrollTop).toBe(100);
    expect(screen.getByLabelText('Filter list').value).toBe('row-a');
  });

  it('with several selected, the newly added one is the target', () => {
    const { rerender } = open('Pipes', ['A']);
    rerender(tree('Pipes', ['A', 'B']));
    expect(box().scrollTop).toBe(230);
  });

  it('the same selection in a reordered nodes/edges array does not scroll', () => {
    const { rerender } = open('Pipes', ['B']);
    expect(box().scrollTop).toBe(100);
    rerender(tree('Pipes', ['B'], undefined, true));
    expect(box().scrollTop).toBe(100);
  });

  it('removing one id from a multi-selection does not scroll', () => {
    const { rerender } = open('Pipes', ['A', 'B']);
    rerender(tree('Pipes', ['A']));
    expect(box().scrollTop).toBe(100);
  });

  it('several ids added at once target the first of them in list order', () => {
    // list order is C, B, A: C (under the thead, 70) wins over B (below, 230)
    const { rerender } = open('Pipes', [], true);
    rerender(tree('Pipes', ['B', 'C'], undefined, true));
    expect(box().scrollTop).toBe(70);
  });

  it('when the first added row is hidden by the filter, the next visible one is the target', () => {
    const { rerender } = open('Pipes');
    fireEvent.change(screen.getByLabelText('Filter list'), { target: { value: 'row-b' } });
    rerender(tree('Pipes', ['A', 'B']));
    expect(box().scrollTop).toBe(230);
  });

  it('opening the Equipment tab with a row selected scrolls to it', () => {
    render(tree('Equipment', ['B']));
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    expect(box().scrollTop).toBe(130);
  });

  it('a list mounted with a row already selected scrolls to it', () => {
    render(tree('Pipes', ['B']));
    expect(box().scrollTop).toBe(130);
  });

  it('a re-render with the same selection but new data does not scroll again', () => {
    const { rerender } = open('Pipes');
    rerender(tree('Pipes', ['B']));
    expect(box().scrollTop).toBe(230);
    box().scrollTop = 0; // the user scrolled away
    rerender(tree('Pipes', ['B'], { length_m: 40 }));
    expect(box().scrollTop).toBe(0);
  });

  describe('while a box selection is dragged', () => {
    it('the list stays put, and on release scrolls once to the first added row in list order', () => {
      // list order is C, B, A: after release C (under the thead, 70) wins over B (below, 230) and A (visible, 100)
      const { rerender } = open('Pipes', [], true);
      rerender(tree('Pipes', ['B'], undefined, true, true));
      rerender(tree('Pipes', ['B', 'C'], undefined, true, true));
      rerender(tree('Pipes', ['A', 'B', 'C'], undefined, true, true));
      expect(box().scrollTop).toBe(100);
      rerender(tree('Pipes', ['A', 'B', 'C'], undefined, true, false));
      expect(box().scrollTop).toBe(70);
    });

    it('a gesture that ends with nothing added relative to before it does not scroll', () => {
      const { rerender } = open('Pipes', ['A']);
      rerender(tree('Pipes', ['A', 'B', 'C'], undefined, false, true));
      rerender(tree('Pipes', ['A'], undefined, false, true));
      rerender(tree('Pipes', ['A'], undefined, false, false));
      expect(box().scrollTop).toBe(100);
    });

    it('after release, a re-render with the same selection and new data does not scroll again', () => {
      const { rerender } = open('Pipes');
      rerender(tree('Pipes', ['B'], undefined, false, true));
      rerender(tree('Pipes', ['B'], undefined, false, false));
      expect(box().scrollTop).toBe(230);
      box().scrollTop = 0;
      rerender(tree('Pipes', ['B'], { length_m: 40 }, false, false));
      expect(box().scrollTop).toBe(0);
    });
  });

  it('a collapsed panel does not scroll', () => {
    localStorage.setItem('walflow_datalist_panel', JSON.stringify({ collapsed: true }));
    const { rerender } = render(tree('Pipes', []));
    rerender(tree('Pipes', ['B']));
    expect(box()?.scrollTop ?? 0).toBe(0);
  });
});

describe('relief analysis matrix', () => {
  const psvNodes = [{ id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_barg: 2.98675 } }];
  const reliefCase = (relief) => ({
    id: 'case_base', name: 'Case 1', is_base: true, overrides: { nodes: {} },
    telemetry: { nodes: {}, edges: {}, relief }, kpis: { relieved_pressure_bara: 2.55 },
  });
  const renderRelief = (cases) => {
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={psvNodes} edges={[]} rawNodes={psvNodes} rawEdges={[]} cases={cases} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Relief' }));
  };

  it('shows the peak at the governing opening and the device result', () => {
    renderRelief([reliefCase({
      peak: { available: true, pressure_bara: 4.0, source: 'opening', device_ids: ['psv'], ramp_pct: 62.3 },
      devices: { psv: { status: 'overcapacity', forced_state: 'auto', opening_order: 1, opening_ramp_pct: 62.3, inlet_at_opening_bara: 4.0, inlet_relieved_bara: 2.548 } },
    })]);
    // The opening is stated once, in the First relief opening row, not under the peak value
    expect(screen.getAllByText(/62\.3 % load/).length).toBe(1);
    expect(screen.getByText('PSV-1 · 62.3 % load').closest('tr').textContent).toMatch(/^First relief opening/);
    expect(screen.queryByText(/At opening of/)).toBeNull();
    expect(screen.getByText('Overcapacity #1')).toBeTruthy();
    // One header row: no second row repeating the case names
    expect(document.querySelectorAll('thead tr').length).toBe(1);
    expect(screen.queryByText('Run the simulation for results.')).toBeNull();
  });

  it('says why the peak is not available', () => {
    renderRelief([reliefCase({ peak: { available: false, reason: 'No ramped driver.', pressure_bara: null }, devices: {} })]);
    expect(screen.getAllByText('Not available').length).toBe(2);
    expect(screen.getAllByText('Not available')[0].closest('td').title).toBe('No ramped driver.');
  });

  it('says once that there are no results, not in every device cell', () => {
    renderRelief([reliefCase(undefined), { ...reliefCase(undefined), id: 'case_2', name: 'Case 2', is_base: false }]);
    expect(screen.getAllByText('Run the simulation for results.').length).toBe(1);
  });

  it('asks for a re-run on results from before the relief analysis', () => {
    renderRelief([reliefCase(undefined)]);
    expect(screen.getByText('Re-run the simulation')).toBeTruthy();
  });

  it('Shows the set pressure in bar(g) and a cycling result as text', () => {
    renderRelief([reliefCase({
      peak: { available: true, pressure_bara: 4.2, source: 'relieved', device_ids: [] },
      devices: { psv: { status: 'cycling', forced_state: 'auto', opening_order: 1, opening_ramp_pct: 62.3, inlet_at_opening_bara: 4.0, inlet_relieved_bara: 4.21,
        cycle_low_barg: 2.78, cycle_high_barg: 2.99, relief_flow_lmin: 12.0, lift_pct: null } },
    })]);
    expect(screen.getByText('2.99 bar(g)')).toBeTruthy();
    const badge = screen.getByText('Cycling #1');
    expect(badge.closest('div[title]').title).toMatch(/cycles between reseat and set pressure/);
    expect(screen.getByText('Cycles 2.78 bar(g)–2.99 bar(g) · avg 12.0 L/min')).toBeTruthy();
  });

  it('shows the lift of a modulating valve and a backpressure limit breach', () => {
    renderRelief([reliefCase({
      peak: { available: true, pressure_bara: 4.2, source: 'relieved', device_ids: [] },
      devices: { psv: { status: 'modulating', lift_pct: 67.6, forced_state: 'auto', opening_order: 1, opening_ramp_pct: 62.3, inlet_at_opening_bara: 4.0, inlet_relieved_bara: 4.21,
        bp_exceeded: true, bp_basis: 'built_up', bp_pct_of_set: 13.9, bp_limit_pct: 10.0 } },
    })]);
    expect(screen.getByText('Modulating 68 % #1')).toBeTruthy();
    expect(screen.getByText(/BP 14 % > 10 %/)).toBeTruthy();
  });

  it.each([
    ['outside the ISO range', { valid: false, issues: ['X'] }, true],
    ['inside the ISO range', { valid: true, issues: [] }, false],
  ])('blowdown check %s', (_n, blowdown_check, shown) => {
    renderRelief([reliefCase({
      peak: { available: true, pressure_bara: 4.2, source: 'relieved', device_ids: [] },
      devices: { psv: { status: 'open', forced_state: 'auto', opening_order: 1, opening_ramp_pct: 62.3, inlet_at_opening_bara: 4.0, inlet_relieved_bara: 4.21, blowdown_check } },
    })]);
    expect(screen.queryByText('Blowdown outside ISO range') !== null).toBe(shown);
  });

  it('shows "missing" for a device from an older file without a gauge set pressure', () => {
    const oldNodes = [{ id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_bar: 20.0 } }];
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={oldNodes} edges={[]} rawNodes={oldNodes} rawEdges={[]} cases={[reliefCase(undefined)]} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Relief' }));
    expect(screen.getByText('missing')).toBeTruthy();
  });
});

describe('operating cases matrix without results', () => {
  const psvNodes = [{ id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_barg: 5 } }];
  const rowCell = (label) => screen.getByText(new RegExp(`^${label}`)).closest('tr').querySelectorAll('td')[1].textContent;

  const base = { id: 'case_base', name: 'Case 1', is_base: true, overrides: { nodes: {} } };
  const telemetry = { nodes: { psv: { outlets: [{ flow_rate: 0 }] } }, edges: {} };

  it.each([
    ['never run', base, '—', /^—$/],
    ['run with zero relief', { ...base, kpis: {}, telemetry }, 'Normal', /^0(\.0+)?$/],
    ['kpis but no telemetry', { ...base, kpis: {} }, 'Normal', /^—$/],
    ['telemetry but no kpis', { ...base, telemetry }, '—', /^0(\.0+)?$/],
  ])('%s: cavitation and total relief flow cells', (_, c, cavitation, relief) => {
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={psvNodes} edges={[]} rawNodes={psvNodes} rawEdges={[]} cases={[c]} activeCaseId="case_base" onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cases' }));
    expect(rowCell('Cavitation Risk Status')).toBe(cavitation);
    fireEvent.click(screen.getByRole('button', { name: 'Relief' }));
    expect(rowCell('Total Relief Flow')).toMatch(relief);
    // The unit sits in the row label only
    expect(screen.getByText(/^Total Relief Flow \[L\/min\]$/)).toBeTruthy();
  });
});

describe('operating cases matrix in gauge basis', () => {
  const caseList = [
    { id: 'case_base', name: 'Case 1', is_base: true, overrides: { nodes: {} }, kpis: { max_pressure_bar: 5 } },
    { id: 'case_2', name: 'Case 2', overrides: { nodes: {}, global_settings: { atmospheric_pressure: 85000 } }, kpis: { max_pressure_bar: 5 } },
  ];
  const maxPressureRow = (activeCaseId) => {
    localStorage.setItem('walflow_pressure_basis', 'gauge');
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={[]} edges={[]} rawNodes={[]} rawEdges={[]} cases={caseList} activeCaseId={activeCaseId}
          globalSettings={{ atmospheric_pressure: 101325 }} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cases' }));
    return [...screen.getByText(/^System Max Pressure/).closest('tr').querySelectorAll('td')].slice(1).map(td => td.textContent);
  };

  it.each([['case_base'], ['case_2']])('converts each case with its own atmospheric pressure, active case %s', (active) => {
    const [base, other] = maxPressureRow(active);
    expect(screen.getByText(/^System Max Pressure \[bar\(g\)\]$/)).toBeTruthy();
    expect(base).toMatch(/^3\.99$/);        // 5 bar(a) - 1.01325
    expect(other).toMatch(/^4\.15\s*\+0\.16 bar/);   // 5 bar(a) - 0.85, delta is the atmospheric difference
  });
});

describe('collapsed data panel', () => {
  afterEach(() => localStorage.clear());
  const mount = () => render(
    <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
      <DataList nodes={nodes} edges={edges} rawNodes={nodes} rawEdges={edges} onUpdateEdge={vi.fn()} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
    </UnitProvider>
  );

  it.each([
    ['collapsed', true],
    ['expanded', false],
  ])('a tab click when %s switches the tab and leaves the panel expanded', (_, collapsed) => {
    localStorage.setItem('walflow_datalist_panel', JSON.stringify({ collapsed }));
    mount();
    expect(screen.getByLabelText(collapsed ? 'Expand data panel' : 'Collapse data panel')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Measurements' }));
    expect(screen.getByLabelText('Collapse data panel').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Measurements' }).className).toContain('active');
  });

  it('hides the filter toolbar while collapsed and shows it again on expand', () => {
    localStorage.setItem('walflow_datalist_panel', JSON.stringify({ collapsed: true }));
    mount();
    expect(screen.queryByLabelText('Filter list')).toBeNull();
    fireEvent.click(screen.getByLabelText('Expand data panel'));
    expect(screen.getByLabelText('Filter list')).toBeTruthy();
  });
});

describe('changing a forced state in the relief matrix', () => {
  const baseCase = { id: 'case_base', name: 'Case 1', is_base: true, overrides: { nodes: {} } };
  const psvAt = (forced_state) => [{ id: 'psv', type: 'pressure_safety_valve', position: { x: 0, y: 0 }, data: { label: 'PSV-1', set_pressure_barg: 5.0, forced_state } }];
  const tree = (nodesList, props) => (
    <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
      <DataList nodes={nodesList} edges={[]} rawNodes={nodesList} rawEdges={[]} cases={[baseCase]} activeCaseId="case_base" onSelectNode={vi.fn()} onSelectEdge={vi.fn()} {...props} />
    </UnitProvider>
  );

  afterEach(() => vi.unstubAllGlobals());

  it('solves the batch with the new state and re-runs the active case once the state has arrived', () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ results: [] }) }));
    vi.stubGlobal('fetch', fetchMock);
    const runSimulation = vi.fn();
    const onUpdateNode = vi.fn();
    const props = { runSimulation, onUpdateNode };
    const { rerender } = render(tree(psvAt('auto'), props));
    fireEvent.click(screen.getByRole('button', { name: 'Relief' }));

    fireEvent.change(screen.getByDisplayValue('Auto (Normal Relief)'), { target: { value: 'forced_open' } });

    expect(onUpdateNode).toHaveBeenCalledWith('psv', { forced_state: 'forced_open' }, 'case_base');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.nodes[0].data.forced_state).toBe('forced_open');
    // runSimulation still holds the old graph until the parent re-renders with the new state
    expect(runSimulation).not.toHaveBeenCalled();

    rerender(tree(psvAt('forced_open'), props));
    expect(runSimulation).toHaveBeenCalledTimes(1);
  });
});

describe('Measurements tab', () => {
  const instNodes = (data = {}) => [
    { id: 'mp', type: 'measure_point', position: { x: 0, y: 0 }, data: { label: 'TAP-1' } },
    { id: 'i', type: 'instrument', position: { x: 0, y: 80 }, data: { label: 'PIT 1', variable: 'P', pressure_basis: 'gauge', pressure_basis_explicit: true, alarm_h: 2, ...data } },
  ];
  const signal = [{ id: 's', source: 'mp', sourceHandle: 'signal-inlet-0', target: 'i', targetHandle: 'signal-in', data: { type: 'SIGNAL' } }];
  const solvedCase = (id, name, barg, extra = {}) => ({
    id, name, overrides: { nodes: {} }, ...extra,
    telemetry: { nodes: { mp: { inlets: [{ pressure: 101325 + barg * 1e5 }] } }, edges: {} },
  });
  const cases = [solvedCase('case_base', 'Case 1', 2.5, { is_base: true }), solvedCase('case_2', 'Case 2', 1.5)];
  const renderMeasurements = (onUpdateNode = vi.fn(), nodesList = instNodes()) => {
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={nodesList} edges={signal} rawNodes={nodesList} rawEdges={signal} cases={cases} activeCaseId="case_base" onUpdateNode={onUpdateNode} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Measurements' }));
    return onUpdateNode;
  };

  it('shows one row per instrument with its location and one reading per case, flagged by alarm', () => {
    renderMeasurements();
    expect(screen.getByText('PIT 1')).toBeTruthy();
    expect(screen.getByText('TAP-1')).toBeTruthy();
    expect(screen.getByText('2.50').closest('td').textContent).toMatch(/^H2\.50bar\(g\)$/);
    expect(screen.getByText('1.50').closest('td').textContent).toBe('1.50bar(g)');
    // The active case is marked for assistive tech; there is no Switch button or Active badge
    expect(document.querySelectorAll('th[aria-current="true"]').length).toBe(1);
    expect(screen.queryByRole('button', { name: /Switch/ })).toBeNull();
    expect(screen.queryByText('Active')).toBeNull();
  });

  it('commits an edited limit to the instrument and rejects limits out of order', () => {
    const onUpdateNode = renderMeasurements();
    const hh = screen.getByLabelText('HH limit of PIT 1 [bar(g)]');

    fireEvent.change(hh, { target: { value: '1' } });
    fireEvent.blur(hh);
    expect(onUpdateNode).not.toHaveBeenCalled();

    fireEvent.change(hh, { target: { value: '3' } });
    fireEvent.blur(hh);
    expect(onUpdateNode).toHaveBeenCalledWith('i', { alarm_hh: 3 });
  });

  it('says so when there are no instruments', () => {
    renderMeasurements(vi.fn(), [instNodes()[0]]);
    expect(screen.getByText(/No instruments in the current diagram/)).toBeTruthy();
  });
});

describe('pipe rows', () => {
  it('shows an older non-standard pipe as Manual with its custom inner diameter', () => {
    renderList();
    expect(screen.getByText('Custom ID 100.00 mm')).toBeTruthy();
    expect(screen.getByDisplayValue('Custom / Manual')).toBeTruthy();
  });

  it('commits the length on blur and rejects an empty length', () => {
    const onUpdateEdge = renderList();
    const input = screen.getByDisplayValue('25');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(onUpdateEdge).not.toHaveBeenCalled();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '40' } });
    fireEvent.blur(input);
    expect(onUpdateEdge).toHaveBeenCalledWith('e1', { length_m: 40 });
  });

  it.each([
    ['metric', UNIT_SYSTEMS.METRIC, '40', 40],
    ['imperial converts feet to metres', UNIT_SYSTEMS.IMPERIAL, '100', 100 * FT_TO_M],
  ])('a committed length calls the edge updater once in metres (%s)', (_name, system, typed, metres) => {
    const onUpdateEdge = renderList(vi.fn(), system);
    const input = document.querySelector('input[aria-label="Pipe 1 length"]');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: typed } });
    fireEvent.blur(input);
    expect(onUpdateEdge).toHaveBeenCalledTimes(1);
    expect(onUpdateEdge.mock.calls[0][0]).toBe('e1');
    expect(onUpdateEdge.mock.calls[0][1].length_m).toBeCloseTo(metres, 9);
  });

  it.each([['zero', '0'], ['negative', '-5']])('a %s length does not call the edge updater', (_name, typed) => {
    const onUpdateEdge = renderList();
    const input = document.querySelector('input[aria-label="Pipe 1 length"]');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: typed } });
    fireEvent.blur(input);
    expect(onUpdateEdge).not.toHaveBeenCalled();
  });
});

describe('pipe class label and project rules', () => {
  const CLASS = { id: 7, code: 'CS01', name: 'Carbon', roughness_mm: 0.045, sizes: [
    { dn: 50, nps: '2', sch: 'STD', od_mm: 60.3, wt_mm: 3.91 }, { dn: 80, nps: '3', sch: 'STD', od_mm: 88.9, wt_mm: 5.49 },
  ] };
  const classPipe = { id: 'e1', source: 'n1', target: 'n2', data: { type: 'PIPE', label: 'Pipe 1', length_m: 25, pipe_class_id: 7, pipe_class_code: 'CS01', standardDn: 50, standardSch: 'STD', diameter_m: 0.0525 } };
  const manualPipe = { ...classPipe, data: { ...classPipe.data, pipe_class_id: 'manual', pipe_class_code: 'CUSTOM' } };
  const renderPipe = (edge, props) => render(
    <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
      <DataList nodes={nodes} edges={[edge]} rawNodes={nodes} rawEdges={[edge]} onUpdateEdge={vi.fn()} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} {...props} />
    </UnitProvider>
  );

  it.each([
    ['in the catalogue but not allowed in the project', [CLASS], '[CS01] not allowed in this project'],
    ['not in a loaded catalogue', [{ ...CLASS, id: 8, code: 'OTHER' }], '[CS01] not in catalogue'],
    ['catalogue not loaded', [], '[CS01]'],
  ])('a pipe whose class is %s keeps its value as a disabled option with the right text', (_n, catalog, text) => {
    renderPipe(classPipe, { catalogPipeClasses: catalog, availablePipeClasses: [] });
    const option = screen.getByRole('option', { name: text });
    expect(option.disabled).toBe(true);
    expect(screen.getByRole('combobox', { name: 'Pipe 1 pipe class' }).value).toBe(option.value);
  });

  it.each([
    ['class pipe, rules not loaded', classPipe, false, true, true],
    ['manual pipe, rules not loaded', manualPipe, false, true, true],
    ['class pipe, rules loaded', classPipe, true, false, true],
    ['manual pipe, rules loaded', manualPipe, true, false, false],
  ])('class, size and schedule selects: %s', (_n, edge, loaded, disabled, scheduleDisabled) => {
    renderPipe(edge, { catalogPipeClasses: [CLASS], availablePipeClasses: [CLASS], projectRulesLoaded: loaded });
    expect(screen.getByRole('combobox', { name: 'Pipe 1 pipe class' }).disabled).toBe(disabled);
    expect(screen.getByRole('combobox', { name: 'Pipe 1 nominal size' }).disabled).toBe(disabled);
    expect(screen.getByRole('combobox', { name: 'Pipe 1 nominal size' }).value).toBe('50');
    const schedule = screen.getByRole('combobox', { name: 'Pipe 1 schedule' });
    expect(schedule.disabled).toBe(scheduleDisabled || disabled);
    expect(schedule.value).toBe('STD');
  });
});

describe('two-port neutral component row', () => {
  const rowCells = (p0Flow) => {
    const port = (flow_rate, pressure, temperature) => ({ flow_rate, pressure, temperature });
    const orifice = [{
      id: 'o1', type: 'orifice', position: { x: 0, y: 0 },
      data: { label: 'FO-1', telemetry: { ports: [port(p0Flow, 300000, 350), port(-p0Flow, 200000, 300)] } },
    }];
    render(
      <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
        <DataList nodes={orifice} edges={[]} rawNodes={orifice} rawEdges={[]} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
      </UnitProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    return [...screen.getByText('Orifice', { selector: 'td' }).closest('tr').querySelectorAll('td')].map((td) => td.textContent);
  };

  it('shows the temperature of the downstream port, which is port 0 for reverse flow', () => {
    const forward = rowCells(0.01);
    cleanup();
    const reverse = rowCells(-0.01);
    expect(forward.at(-1)).toBe('26.9');
    expect(reverse.at(-1)).toBe('76.9');
  });
});

describe('shut-in rows', () => {
  const on = { stagnant: true };
  const unit = (id, label, y, telemetry) => ({
    id, type: 'heat_exchanger', position: { x: 0, y },
    data: { label, telemetry: { ...telemetry, inlets: telemetry.inlets.map((p) => ({ pressure: 3e5, temperature: 300, ...p })), outlets: telemetry.outlets.map((p) => ({ pressure: 2e5, temperature: 310, ...p })) } },
  });
  const rowOf = (name, tab) => {
    if (tab === 'Equipment') fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    return screen.getByDisplayValue(name).closest('tr');
  };
  const muted = (tr) => [...tr.querySelectorAll('td.result-value')].map((td) => td.classList.contains('result-value-assumed'));
  const mount = (ns, es) => render(
    <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
      <DataList nodes={ns} edges={es} rawNodes={ns} rawEdges={es} onUpdateEdge={vi.fn()} onUpdateNode={vi.fn()} onSelectNode={vi.fn()} onSelectEdge={vi.fn()} />
    </UnitProvider>
  );

  it('a shut-in pipe shows the badge and mutes its pressure and temperature cells', () => {
    const pipe = { id: 'e1', source: 'n1', target: 'n2', data: { type: 'PIPE', label: 'Pipe 1', length_m: 25, diameter_m: 0.1, telemetry: { inlets: [{ ...on, pressure: 3e5, temperature: 300 }], outlets: [{ pressure: 3e5, temperature: 300 }] } } };
    mount(nodes, [pipe]);
    const tr = rowOf('Pipe 1');
    expect(tr.textContent).toContain('Shut in');
    expect(muted(tr).filter(Boolean)).toHaveLength(3);
  });

  it('a pipe at flow has no badge and no muted cells', () => {
    const pipe = { id: 'e1', source: 'n1', target: 'n2', data: { type: 'PIPE', label: 'Pipe 1', length_m: 25, diameter_m: 0.1, telemetry: { inlets: [{ pressure: 3e5, temperature: 300 }], outlets: [{ pressure: 2e5, temperature: 300 }] } } };
    mount(nodes, [pipe]);
    expect(rowOf('Pipe 1').textContent).not.toContain('Shut in');
    expect(muted(rowOf('Pipe 1')).some(Boolean)).toBe(false);
  });

  it('a component shut in on one side mutes only that side, with no badge', () => {
    const ns = [unit('a', 'HX-A', 0, { inlets: [on], outlets: [{}] })];
    mount(ns, []);
    const tr = rowOf('HX-A', 'Equipment');
    expect(tr.textContent).not.toContain('Shut in');
    const cells = [...tr.querySelectorAll('td')];
    const assumed = cells.filter((td) => td.classList.contains('result-value-assumed')).map((td) => td.textContent);
    // P Start (inlet pressure) is muted; P End is not. The temperature comes from the outlet, which is not flagged.
    expect(assumed).toEqual(['3.00']);
  });

  it('a component with every port flagged shows the badge and mutes all three cells', () => {
    mount([unit('a', 'HX-A', 0, { inlets: [on], outlets: [on] })], []);
    const tr = rowOf('HX-A', 'Equipment');
    expect(tr.textContent).toContain('Shut in');
    expect(muted(tr).filter(Boolean)).toHaveLength(3);
  });
});
