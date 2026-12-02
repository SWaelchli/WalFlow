import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import LinearControlValveNode from './LinearControlValveNode';
import { UnitProvider } from '../context/UnitContext';
import { UNIT_SYSTEMS } from '../utils/converters';

afterEach(cleanup);

const renderValve = (data) => {
  const { container } = render(
    <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
      <ReactFlowProvider>
        <LinearControlValveNode id="v1" selected={false} data={{ label: 'V1', opening_pct: 50, ...data }} />
      </ReactFlowProvider>
    </UnitProvider>
  );
  return container.querySelector('input[type="range"]');
};

describe('linear control valve opening slider', () => {
  it('reports every tick through onChange but the end of a drag once, on pointer up or key up', () => {
    const onChange = vi.fn();
    const onChangeEnd = vi.fn();
    const slider = renderValve({ onChange, onChangeEnd });

    fireEvent.change(slider, { target: { value: '60' } });
    fireEvent.change(slider, { target: { value: '70' } });
    fireEvent.change(slider, { target: { value: '80' } });
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChangeEnd).not.toHaveBeenCalled();

    fireEvent.pointerUp(slider);
    expect(onChangeEnd).toHaveBeenCalledTimes(1);
    expect(onChangeEnd).toHaveBeenCalledWith('v1');

    fireEvent.keyUp(slider, { key: 'ArrowRight' });
    expect(onChangeEnd).toHaveBeenCalledTimes(2);
  });
});
