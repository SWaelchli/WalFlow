import { describe, it, expect } from 'vitest';
import { summarizeStats, deriveRunState } from './runStatus';

const okStats = (extra = {}) => ({
  success: true, num_edges: 3, system_size: 5, controls_converged: true, properties_converged: true,
  saturated_controllers: [], physical_validity: { valid: true, issues: [] }, ...extra,
});
const base = { isConnected: true, loginRequired: false, isSimulating: false, stats: null, runError: null, resultsStale: false };

describe('summarizeStats', () => {
  it('returns null without stats', () => {
    expect(summarizeStats(null)).toBeNull();
  });

  it('a clean run is ok', () => {
    expect(summarizeStats(okStats())).toMatchObject({ level: 'ok', headline: 'Converged', notes: [] });
  });

  it('a successful run whose reply has no statistics counts as solved, with equipment alerts as warnings', () => {
    expect(summarizeStats({})).toMatchObject({ level: 'ok', headline: 'Converged', notes: [] });
    const note = { severity: 'warning', text: 'Cavitation risk: Pump 1' };
    expect(summarizeStats({}, [note])).toMatchObject({ level: 'warning', notes: [note] });
  });

  it('a failed run carries the solver message', () => {
    const s = summarizeStats({ success: false, error: 'No pressure reference: ...' });
    expect(s.level).toBe('failed');
    expect(s.detail).toMatch(/No pressure reference/);
  });

  it('zero equations is not reported as converged', () => {
    const s = summarizeStats(okStats({ num_edges: 0, system_size: 0 }));
    expect(s.level).toBe('nothing');
    expect(s.headline).toBe('Nothing to solve');
  });

  it('physical validity issues become warnings naming the component', () => {
    const s = summarizeStats(okStats({
      physical_validity: { valid: false, issues: [
        { node_id: 'p1', node: 'Pump 1', port: 'inlet-0', reason: 'below_vapor_pressure', pressure_bara: 0.01 },
        { node_id: 'p2', node: 'Pump 2', port: 'inlet-0', reason: 'below_vapor_pressure', pressure_bara: 0.01 },
        { node_id: 'o1', node: 'Orifice 1', port: 'port-1', reason: 'below_vapor_pressure', pressure_bara: 0.01 },
      ] },
    }));
    expect(s.level).toBe('warning');
    expect(s.notes).toHaveLength(1);
    expect(s.notes[0].text).toMatch(/Pump 1 inlet 0, Pump 2 inlet 0, Orifice 1 Port 2/);
    expect(s.notes[0].nodeId).toBe('p1');
  });

  const withIssues = (issues) => summarizeStats(okStats({ physical_validity: { valid: false, issues } }));
  const hot = (id, name, extra = {}) => ({ node_id: id, node: name, port: '-', reason: 'temperature_out_of_range', temperature_c: 190, ...extra });

  it.each([
    ['fluid and range', { fluid: 'ISO VG 220 Oil', range_c: [-9, 120] }, 'Temperature outside the valid range of ISO VG 220 Oil (−9 to 120 °C) at: Pump 1, Valve 2.'],
    ['no fluid', { range_c: [0, 150] }, 'Temperature outside the valid range (0 to 150 °C) at: Pump 1, Valve 2.'],
    ['no range', { fluid: 'Water' }, 'Temperature outside the valid range of Water at: Pump 1, Valve 2.'],
    ['neither', {}, 'Temperature outside the valid range at: Pump 1, Valve 2.'],
  ])('temperature out of range names each component once, capitalised (%s)', (_name, extra, start) => {
    const s = withIssues([hot('p1', 'Pump 1', extra), hot('p1', 'Pump 1', extra), hot('v2', 'Valve 2', extra)]);
    expect(s.notes).toHaveLength(1);
    expect(s.notes[0].text.startsWith(start)).toBe(true);
    expect(s.notes[0].nodeId).toBe('p1');
  });

  it.each([
    [3, 'Pump 1, Valve 2, Pipe 3.'],
    [5, 'Pump 1, Valve 2, Pipe 3 and 2 more.'],
  ])('temperature out of range with %i components names at most three', (count, tail) => {
    const names = ['Pump 1', 'Valve 2', 'Pipe 3', 'Tank 4', 'Heater 5'];
    const list = names.slice(0, count).map((n, i) => hot(`n${i}`, n));
    const text = withIssues([...list, list[0]]).notes[0].text;
    expect(text).toContain(`at: ${tail}`);
    if (count <= 3) expect(text).not.toMatch(/more/);
  });

  it('other reasons list a component once per port', () => {
    const issue = (port) => ({ node_id: 'o1', node: 'Orifice 1', port, reason: 'below_vapor_pressure' });
    const s = withIssues([issue('port-0'), issue('port-0'), issue('port-1')]);
    expect(s.notes[0].text).toMatch(/: Orifice 1 Port 1, Orifice 1 Port 2\./);
  });

  it('flags unsettled loops, saturated regulators and non-finite values', () => {
    const s = summarizeStats(okStats({
      controls_converged: false, properties_converged: false, non_finite_count: 2,
      saturated_controllers: [
        { id: 'r1', name: 'PRV 1', state: 'wide_open' },
        { id: 'r2', name: 'BPR 2', state: 'lock_up' },
      ],
    }));
    expect(s.notes.map(n => n.text).join('|')).toMatch(/Control loops did not settle/);
    expect(s.notes.map(n => n.text).join('|')).toMatch(/PRV 1 is wide open/);
    expect(s.notes.map(n => n.text).join('|')).not.toMatch(/BPR 2/);
    expect(s.notes.map(n => n.text).join('|')).toMatch(/2 value\(s\)/);
  });

  const alertNote = { severity: 'warning', text: 'Cavitation risk: Pump 1', nodeId: 'p1' };

  it('equipment alerts turn a clean run into a warning and follow the solver notes', () => {
    const s = summarizeStats(okStats({ properties_converged: false }), [alertNote]);
    expect(s.level).toBe('warning');
    expect(s.notes.map((n) => n.text)).toEqual([expect.stringMatching(/Fluid properties/), alertNote.text]);
    expect(summarizeStats(okStats(), [alertNote]).notes).toEqual([alertNote]);
  });

  it('equipment alerts are not added to a failed run or a run without equations', () => {
    expect(summarizeStats({ success: false, error: 'x' }, [alertNote]).notes).toHaveLength(1);
    expect(summarizeStats(okStats({ num_edges: 0, system_size: 0 }), [alertNote]).level).toBe('nothing');
  });
});

describe('deriveRunState', () => {
  it('prefers connection problems over results', () => {
    expect(deriveRunState({ ...base, isConnected: false, stats: okStats() }).state).toBe('offline');
    expect(deriveRunState({ ...base, isConnected: false, loginRequired: true }).state).toBe('signin');
  });

  it('shows running before anything else once connected', () => {
    expect(deriveRunState({ ...base, isSimulating: true, stats: okStats() }).state).toBe('running');
  });

  it('walks through idle, converged, warning, stale, failed, nothing', () => {
    expect(deriveRunState(base).state).toBe('idle');
    expect(deriveRunState({ ...base, stats: okStats() }).state).toBe('converged');
    expect(deriveRunState({ ...base, stats: okStats({ properties_converged: false }) }).state).toBe('warning');
    expect(deriveRunState({ ...base, stats: okStats(), resultsStale: true }).state).toBe('stale');
    expect(deriveRunState({ ...base, stats: { success: false, error: 'x' } }).state).toBe('failed');
    expect(deriveRunState({ ...base, runError: 'boom' }).state).toBe('failed');
    expect(deriveRunState({ ...base, stats: okStats({ system_size: 0, num_edges: 0 }) }).state).toBe('nothing');
  });

  it('empty stats are a converged run, neither nothing to solve nor failed', () => {
    expect(deriveRunState({ ...base, stats: {} })).toMatchObject({ state: 'converged', label: 'Converged' });
  });

  it('counts equipment alerts in the warning label, but not for a case that has not run', () => {
    const notes = [{ severity: 'warning', text: 'a' }, { severity: 'warning', text: 'b' }];
    expect(deriveRunState({ ...base, stats: okStats(), equipmentNotes: notes })).toMatchObject({ state: 'warning', label: 'Converged, 2 warnings' });
    expect(deriveRunState({ ...base, stats: okStats(), equipmentNotes: notes.slice(0, 1) }).label).toBe('Converged, 1 warning');
    expect(deriveRunState({ ...base, equipmentNotes: notes })).toMatchObject({ state: 'idle', label: 'Not run yet' });
  });
});
