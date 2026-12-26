import { describe, it, expect } from 'vitest';
import { defaultNodeData } from './nodeDefaults';

const ctx = { label: 'X', ambientTemperature: 300, onRotate: () => {}, onChange: () => {} };

describe('defaultNodeData', () => {
  it('gives every new component its label, rotation and handlers', () => {
    const d = defaultNodeData('filter', ctx);
    expect(d).toMatchObject({ label: 'X', rotation: 0, dp_clean_bar: 0.2, dp_terminal_bar: 1.0 });
    expect(d.onRotate).toBe(ctx.onRotate);
    expect(d.onChange).toBeUndefined();               // only control valves get the slider handler
    expect(defaultNodeData('linear_control_valve', ctx).onChange).toBe(ctx.onChange);
  });

  it.each([['absolute'], ['gauge']])('gives a new instrument the %s pressure basis of the session', (basis) => {
    expect(defaultNodeData('instrument', { ...ctx, pressureBasis: basis }).pressure_basis).toBe(basis);
  });

  it('starts a tank at the ambient temperature of the drawing and the parser default level of 1 m', () => {
    expect(defaultNodeData('tank', ctx)).toMatchObject({ level_m: 1.0, elevation_m: 0.0, temperature_k: 300 });
  });

  it('keeps the note text and the pump defaults the parser needs', () => {
    expect(defaultNodeData('text_bubble', ctx)).toMatchObject({ label: 'Note', title: 'NOTE', fontSize: 'md' });
    expect(defaultNodeData('centrifugal_pump', ctx)).toMatchObject({ flow_rated_lmin: 100, head_rated_m: 50, efficiency_pct: 75, active: true });
    expect(defaultNodeData('psv', ctx).set_pressure_barg).toBe(20);
    expect(defaultNodeData('pressure_safety_valve', ctx)).toMatchObject({ valve_type: 'conventional', design_superimposed_bp_barg: 0, action_mode: 'pop_action' });
  });

  it('gives every IEC control valve and the linear regulator the backend valve style defaults (F_L 0.9, F_d 0.46)', () => {
    for (const type of ['linear_control_valve', 'linear_regulator', 'remote_control_valve', 'three_way_tcv']) {
      expect(defaultNodeData(type, ctx)).toMatchObject({
        valve_style_id: 'IEC_60534_2_1_TABLE_D2:globe_single_contoured_open', fl: 0.9, fd: 0.46
      });
    }
  });

  it.each(['linear_control_valve', 'linear_regulator', 'remote_control_valve', 'three_way_tcv'])('sizes a new %s with a Cv of 50', (type) => {
    expect(defaultNodeData(type, ctx).max_cv).toBe(50.0);
  });

  it('gives a new heat exchanger a design air inlet temperature of 20 degC', () => {
    expect(defaultNodeData('heat_exchanger', ctx).design_air_temp_c).toBe(20);
  });

  it('leaves the heat exchanger tube-side share unset so the backend default of the cooler type applies', () => {
    expect(defaultNodeData('heat_exchanger', ctx)).not.toHaveProperty('tube_side_share_pct');
  });

  it('leaves the flow boundary minimum suction pressure unset so the backend vapour-pressure default applies', () => {
    expect(defaultNodeData('flow_boundary', ctx)).not.toHaveProperty('min_suction_pressure_bara');
  });

  it('only sets fields the backend reads (Data Fields tables in backend/simulation/equipment/*.md)', () => {
    expect(defaultNodeData('junction', ctx)).toEqual({ label: 'X', rotation: 0, onRotate: ctx.onRotate, onChange: undefined, num_ports: 3 });
  });
});
