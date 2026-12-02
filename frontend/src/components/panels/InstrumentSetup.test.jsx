import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import InstrumentSetup from './InstrumentSetup';

const units = vi.hoisted(() => ({ value: { flowUnit: 'L/min', pressureBasis: 'gauge', atmosphericPa: 101325 } }));
vi.mock('../../context/UnitContext', () => ({ useUnits: () => units.value }));

afterEach(cleanup);

const ATM_BAR = 1.01325;
const following = { variable: 'P', label: 'PIT 1', pressure_basis: 'absolute', alarm_h: 5 };
const pinned = { ...following, pressure_basis_explicit: true };

const setup = (data) => {
  const onUpdate = vi.fn();
  render(<InstrumentSetup id="i1" data={data} isImperial={false} onUpdate={onUpdate} />);
  return onUpdate;
};

describe('pressure instrument basis', () => {
  it('follows the global basis: label, limit, pressed button and hint are gauge', () => {
    setup(following);
    expect(screen.getByText(/Alarm limits \[bar\(g\)\]/)).toBeTruthy();
    expect(Number(screen.getByLabelText('H').value)).toBeCloseTo(5 - ATM_BAR, 5);
    expect(screen.getByRole('button', { name: 'Gauge' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Absolute' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('Follows the global setting')).toBeTruthy();
  });

  it('a limit typed in the shown basis is stored in the stored basis without pinning', () => {
    const onUpdate = setup(following);
    const input = screen.getByLabelText('H');
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.blur(input);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const [id, patch] = onUpdate.mock.calls[0];
    expect(id).toBe('i1');
    expect(patch.alarm_h).toBeCloseTo(2 + ATM_BAR, 9);
    expect(patch).not.toHaveProperty('pressure_basis_explicit');
    expect(patch).not.toHaveProperty('pressure_basis');
  });

  it('choosing Absolute pins the basis and converts the limits', () => {
    const onUpdate = setup(following);
    fireEvent.click(screen.getByRole('button', { name: 'Absolute' }));
    const patch = onUpdate.mock.calls[0][1];
    expect(patch).toMatchObject({ pressure_basis: 'absolute', pressure_basis_explicit: true, alarm_h: 5 });
    expect(patch.alarm_ll).toBeNull();
  });

  it('a pinned instrument shows its own basis and Follow global releases it', () => {
    const onUpdate = setup(pinned);
    expect(screen.getByText('Set on this instrument')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Absolute' }).getAttribute('aria-pressed')).toBe('true');
    expect(Number(screen.getByLabelText('H').value)).toBe(5);
    fireEvent.click(screen.getByRole('button', { name: 'Follow global' }));
    expect(onUpdate).toHaveBeenCalledWith('i1', { pressure_basis_explicit: false });
  });
});
