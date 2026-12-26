import { describe, it, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SetupPanel from './SetupPanel';
import PumpDetails from '../details/PumpDetails';
import { UnitProvider } from '../../context/UnitContext';
import { UNIT_SYSTEMS } from '../../utils/converters';

vi.mock('axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })) } }));
// recharts needs a measured container; the chart itself is not under test here
vi.mock('recharts', () => {
  const Stub = ({ children }) => <div>{children}</div>;
  return { ComposedChart: Stub, Line: Stub, XAxis: Stub, YAxis: Stub, CartesianGrid: Stub, ResponsiveContainer: Stub, Scatter: Stub, Legend: Stub, Tooltip: Stub };
});

afterEach(cleanup);

const pumpNode = (data, type = 'centrifugal_pump') => ({ id: 'p1', type, position: { x: 0, y: 0 }, data: { label: 'P-101', flow_rated_lmin: 100, ...data } });

const renderStatefulInspector = (initialNode, unitSystem = UNIT_SYSTEMS.METRIC) => {
  const onUpdate = vi.fn();
  function Wrapper() {
    const [node, setNode] = useState(initialNode);
    const handleUpdate = (id, patch) => {
      onUpdate(id, patch);
      setNode((prev) => ({ ...prev, data: { ...prev.data, ...patch } }));
    };
    return (
      <UnitProvider initialUnitSystem={unitSystem}>
        <SetupPanel node={node} onUpdate={handleUpdate} />
      </UnitProvider>
    );
  }
  render(<Wrapper />);
  return onUpdate;
};

const renderInspector = (node, unitSystem = UNIT_SYSTEMS.METRIC) => {
  const onUpdate = vi.fn();
  render(
    <UnitProvider initialUnitSystem={unitSystem}>
      <SetupPanel node={node} onUpdate={onUpdate} />
    </UnitProvider>
  );
  return onUpdate;
};

describe('centrifugal pump rated in head', () => {
  it('warns when an older pump only has a rated pressure', () => {
    renderInspector(pumpNode({ pressure_rated_bar: 6 }));
    expect(screen.getByRole('alert').textContent).toMatch(/Rated head missing.*6 bar/);
  });

  it('stores a head typed in feet as metres', () => {
    const onUpdate = renderInspector(pumpNode({ head_rated_m: 50 }), UNIT_SYSTEMS.IMPERIAL);
    const input = screen.getByDisplayValue('164.0');
    fireEvent.change(input, { target: { value: '100' } });
    fireEvent.blur(input);
    expect(onUpdate.mock.calls.at(-1)[1].head_rated_m).toBeCloseTo(30.48, 2);
  });
});

describe('efficiency and stopped pump notes', () => {
  it('shows the efficiency with default 75 % and explains it excludes the motor', () => {
    renderInspector(pumpNode({ head_rated_m: 50 }));
    expect(screen.getByDisplayValue('75')).toBeTruthy();
    expect(screen.getByText(/excluding the motor/)).toBeTruthy();
  });

  it('explains the locked-rotor model when the pump is off', () => {
    renderInspector(pumpNode({ head_rated_m: 50, active: false }));
    expect(screen.getByText(/Stopped pump: modelled as a flow resistance/)).toBeTruthy();
  });
});

describe('PD pump drive and warnings', () => {
  it('offers the drive type, defaulting to fixed speed', () => {
    renderInspector(pumpNode({ flow_rated_lmin: 100, motor_power_kw: 5, efficiency_pct: 85 }, 'volumetric_pump'));
    expect(screen.getByDisplayValue('Fixed speed (motor overload flagged)')).toBeTruthy();
  });

  it('shows a motor overload warning from the results', () => {
    const node = pumpNode({ flow_rated_lmin: 100, motor_power_kw: 5, efficiency_pct: 85, telemetry: {
      inlets: [{ flow_rate: 0.00166, pressure: 1e5, density: 1000 }], outlets: [{ pressure: 40e5 }],
      motor_overload: true, motor_load_pct: 154, shaft_power_kw: 7.7,
    } }, 'volumetric_pump');
    render(<UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}><PumpDetails node={node} /></UnitProvider>);
    expect(screen.getByText('MOTOR OVERLOADED (154 % OF RATING)')).toBeTruthy();
  });
});

describe('datasheet pump curve mode', () => {
  const samplePoints = [
    { flow_lmin: 0, head_m: 77.8 },
    { flow_lmin: 200, head_m: 72.0 },
    { flow_lmin: 400, head_m: 64.0 },
    { flow_lmin: 600, head_m: 50.0 },
  ];

  it('seeds 4 starter rows when switching to datasheet mode and preserves them when switching back', () => {
    const onUpdate = renderInspector(pumpNode({ head_rated_m: 50, flow_rated_lmin: 100, rise_to_shutoff_pct: 20 }));
    fireEvent.click(screen.getByText('Datasheet points'));
    const patch = onUpdate.mock.calls.at(-1)[1];
    expect(patch.curve_mode).toBe('datasheet_points');
    expect(patch.curve_points).toHaveLength(4);
    expect(patch.curve_points[0]).toEqual({ flow_lmin: 0, head_m: 60 });

    // Switching back to duty point must not erase stored curve_points
    cleanup();
    const onBack = renderInspector(pumpNode({ curve_mode: 'datasheet_points', curve_points: patch.curve_points, head_rated_m: 50 }));
    fireEvent.click(screen.getByText('Duty point'));
    expect(onBack.mock.calls.at(-1)[1]).toEqual({ curve_mode: 'duty_point' });
  });

  it('switches display units to m³/h and ft without mutating canonical flow_lmin/head_m', () => {
    const onUpdate = renderInspector({ ...pumpNode({ curve_mode: 'datasheet_points', curve_points: samplePoints }), id: 'p_units' });
    fireEvent.change(screen.getByLabelText('Flow unit'), { target: { value: 'm3h' } });
    fireEvent.change(screen.getByLabelText('Head unit'), { target: { value: 'ft' } });
    // 200 L/min = 12 m³/h; 77.8 m = 255.249 ft
    expect(Number(screen.getByLabelText('Flow point 2').value)).toBeCloseTo(12, 4);
    expect(Number(screen.getByLabelText('Head point 1').value)).toBeCloseTo(77.8 * 3.28084, 2);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('pastes a European-formatted table with header and extra column and detects units', () => {
    const onUpdate = renderInspector({ ...pumpNode({ curve_mode: 'datasheet_points', curve_points: samplePoints }), id: 'p_paste' });
    const pasted = [
      'Flow [m³/h]; Head [m]; Eff [%]',
      '0,0; 77,8; 0,0',
      '10,5; 74,2; 58,0',
      '30,0; 59,1; 76,0',
    ].join('\n');
    const firstInput = screen.getByLabelText('Flow point 1');
    fireEvent.paste(firstInput, { clipboardData: { getData: () => pasted } });

    const patch = onUpdate.mock.calls.at(-1)[1];
    expect(patch.curve_points).toHaveLength(3);
    expect(patch.curve_points[1].flow_lmin).toBeCloseTo(10.5 * (1000 / 60), 4);
    expect(patch.curve_points[1].head_m).toBeCloseTo(74.2, 4);
    expect(screen.getByRole('status').textContent).toMatch(/Pasted 3 points.*1 header line skipped.*1 extra column ignored.*m³\/h/i);
  });

  it('shows validation errors for a rising tail and a warning for a drooping curve', () => {
    renderInspector(pumpNode({
      curve_mode: 'datasheet_points',
      curve_points: [
        { flow_lmin: 0, head_m: 50 },
        { flow_lmin: 100, head_m: 35 },
        { flow_lmin: 200, head_m: 40 },
      ],
    }));
    expect(screen.getByRole('alert').textContent).toMatch(/trend downward/i);

    cleanup();
    renderInspector(pumpNode({
      curve_mode: 'datasheet_points',
      curve_points: [
        { flow_lmin: 0, head_m: 40 },
        { flow_lmin: 100, head_m: 44 },
        { flow_lmin: 200, head_m: 36 },
        { flow_lmin: 300, head_m: 20 },
      ],
    }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/drooping curve/i);
  });

  it('persists selected table units per node across unmount and remount without affecting other pumps', () => {
    const persistPoints = [
      { flow_lmin: 0, head_m: 77.8 },
      { flow_lmin: 500, head_m: 59.1 },
      { flow_lmin: 600, head_m: 50.0 },
    ];
    const pumpA = { ...pumpNode({ curve_mode: 'datasheet_points', curve_points: persistPoints }), id: 'p_persist_a' };
    const pumpB = { ...pumpNode({ curve_mode: 'datasheet_points', curve_points: persistPoints }), id: 'p_persist_b' };

    renderInspector(pumpA);
    expect(screen.getByLabelText('Flow unit').value).toBe('lmin');
    fireEvent.change(screen.getByLabelText('Flow unit'), { target: { value: 'm3h' } });
    expect(Number(screen.getByLabelText('Flow point 2').value)).toBeCloseTo(30, 4);

    // Simulate switching Inspector Setup -> Results -> Setup for the same pump
    cleanup();
    renderInspector(pumpA);
    expect(screen.getByLabelText('Flow unit').value).toBe('m3h');
    expect(Number(screen.getByLabelText('Flow point 2').value)).toBeCloseTo(30, 4);

    // A different pump still defaults to the global unit (L/min)
    cleanup();
    renderInspector(pumpB);
    expect(screen.getByLabelText('Flow unit').value).toBe('lmin');
    expect(Number(screen.getByLabelText('Flow point 2').value)).toBeCloseTo(500, 4);
  });

  it('keeps cleared cells empty and commits dot/comma decimals cleanly on blur', () => {
    const pts = [
      { flow_lmin: 0, head_m: 77.8 },
      { flow_lmin: 200, head_m: 60.0 },
      { flow_lmin: 400, head_m: 40.0 },
    ];
    const onUpdate = renderStatefulInspector({ ...pumpNode({ curve_mode: 'datasheet_points', curve_points: pts }), id: 'p_decimals' });

    const q1 = screen.getByLabelText('Flow point 1');
    fireEvent.change(q1, { target: { value: '' } });
    fireEvent.blur(q1);
    expect(q1.value).toBe('');
    expect(onUpdate.mock.calls.at(-1)[1].curve_points[0].flow_lmin).toBe('');

    const q2 = screen.getByLabelText('Flow point 2');
    const h1 = screen.getByLabelText('Head point 1');
    fireEvent.change(q2, { target: { value: '10.05' } });
    fireEvent.blur(q2);
    fireEvent.change(h1, { target: { value: '77,8' } });
    fireEvent.blur(h1);

    const committed = onUpdate.mock.calls.at(-1)[1].curve_points;
    expect(committed[1].flow_lmin).toBeCloseTo(10.05, 6);
    expect(committed[0].head_m).toBeCloseTo(77.8, 6);
  });

  it('navigates across cells with Enter, appends a row on last Head, and excludes remove buttons from Tab order', () => {
    const pts = [
      { flow_lmin: 0, head_m: 60.0 },
      { flow_lmin: 100, head_m: 50.0 },
      { flow_lmin: 200, head_m: 35.0 },
    ];
    const onUpdate = renderStatefulInspector({ ...pumpNode({ curve_mode: 'datasheet_points', curve_points: pts }), id: 'p_enter_nav' });

    expect(screen.getByLabelText('Remove point 1').tabIndex).toBe(-1);

    const q1 = screen.getByLabelText('Flow point 1');
    const h1 = screen.getByLabelText('Head point 1');
    const q2 = screen.getByLabelText('Flow point 2');
    q1.focus();
    fireEvent.keyDown(q1, { key: 'Enter' });
    expect(document.activeElement).toBe(h1);
    fireEvent.keyDown(h1, { key: 'Enter' });
    expect(document.activeElement).toBe(q2);

    const h3 = screen.getByLabelText('Head point 3');
    h3.focus();
    fireEvent.keyDown(h3, { key: 'Enter' });
    const q4 = screen.getByLabelText('Flow point 4');
    expect(document.activeElement).toBe(q4);
    expect(onUpdate.mock.calls.at(-1)[1].curve_points).toHaveLength(4);
  });

  it('shows out-of-order hint and clears back to 3 blank rows with fixed preview placeholder', () => {
    const unsortedPts = [
      { flow_lmin: 200, head_m: 50.0 },
      { flow_lmin: 0, head_m: 60.0 },
      { flow_lmin: 300, head_m: 35.0 },
    ];
    const onUpdate = renderStatefulInspector({ ...pumpNode({ curve_mode: 'datasheet_points', curve_points: unsortedPts }), id: 'p_clear' });
    expect(screen.getByRole('status').textContent).toMatch(/out of order/i);

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    const cleared = onUpdate.mock.calls.at(-1)[1].curve_points;
    expect(cleared).toEqual([
      { flow_lmin: '', head_m: '' },
      { flow_lmin: '', head_m: '' },
      { flow_lmin: '', head_m: '' },
    ]);
    expect(screen.getByText('Enter at least 3 valid points to preview the curve')).toBeTruthy();
  });
});
