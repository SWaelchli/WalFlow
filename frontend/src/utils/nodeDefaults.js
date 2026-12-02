export const HEAT_EXCHANGER_DEFAULTS = {
  active: true,
  cooler_type: 'water_cooled',
  rating_method: 'rated_duty',
  rated_cooling_kw: 300.0,
  rated_flow_lmin: 500.0,
  design_inlet_temp_c: 50.0,
  design_outlet_temp_c: 40.0,
  medium_temp_c: 10.0,
  design_air_temp_c: 20.0,
  ua_direct_w_k: 1000.0,
  rated_dp_bar: 0.5,
};

const PUMP_DEFAULTS = { flow_rated_lmin: 100.0, head_rated_m: 50.0, rise_to_shutoff_pct: 20.0, efficiency_pct: 75.0, active: true };

/** IEC 60534-2-1 valve style of a new control valve (globe, single seat, contoured plug, flow to open). */
export const DEFAULT_VALVE_STYLE_ID = 'IEC_60534_2_1_TABLE_D2:globe_single_contoured_open';
export const CONTROL_VALVE_STYLE_DEFAULTS = { valve_style_id: DEFAULT_VALVE_STYLE_ID, fl: 0.9, fd: 0.46 };

// Inputs of a component dropped on the canvas, by type. Units as in the file (see the "Data Fields" table in
// backend/simulation/equipment/<type>.md).
const DEFAULTS_BY_TYPE = {
  centrifugal_pump: PUMP_DEFAULTS,
  pump: PUMP_DEFAULTS,
  volumetric_pump: { flow_rated_lmin: 100.0, motor_power_kw: 5.0, efficiency_pct: 85.0, drive_type: 'fixed_speed', max_discharge_pressure_bara: 50.0, active: true },
  linear_control_valve: { max_cv: 50.0, opening_pct: 50.0, ...CONTROL_VALVE_STYLE_DEFAULTS },
  linear_regulator: { max_cv: 50.0, set_pressure_pa: 500000.0, backpressure: false, ...CONTROL_VALVE_STYLE_DEFAULTS },
  orifice: { pipe_diameter_m: 0.05248, orifice_diameter_m: 0.02, standard: 'iso_5167', standardDn: 50, standardSch: '40' },
  calibrated_restriction: { flow_base_lmin: 10.0, inlet_pressure_base_bara: 3.5, outlet_pressure_base_bara: 1.0, temp_base_c: 45.0, restriction_model: 'orifice', fluid_type: 'system' },
  reducer: {
    standard: 'ASME_B16_9', reducer_type: 'concentric', dn_large: 80, nps_large: '3', dn_small: 50, nps_small: '2',
    sch_large: 'STD', sch_small: 'STD', length_m: 0.089, cone_angle_deg: 18.2,
    diameter_in_m: 0.07792, diameter_out_m: 0.05248, orientation: 'reducing',
  },
  pressure_boundary: { set_pressure_bara: 6.0, temperature_k: 293.15, num_ports: 1 },
  flow_boundary: { set_flow_lmin: 50.0, flow_direction: 'supply', flow_split: 'common_pressure', temperature_k: 293.15, max_discharge_pressure_bara: 50.0, min_suction_pressure_bara: 0.0, num_ports: 1 },
  filter: { dp_clean_bar: 0.2, dp_terminal_bar: 1.0, flow_ref_lmin: 100.0, clogging_pct: 0.0 },
  heat_exchanger: HEAT_EXCHANGER_DEFAULTS,
  remote_control_valve: { max_cv: 50.0, set_pressure_pa: 500000.0, ...CONTROL_VALVE_STYLE_DEFAULTS },
  junction: { num_ports: 3 },
  three_way_tcv: { max_cv: 50.0, set_temperature_c: 40.0, hot_port_idx: 0, ...CONTROL_VALVE_STYLE_DEFAULTS },
  check_valve: { cv: 10.0, cracking_pressure_bar: 0.05 },
  pressure_safety_valve: { set_pressure_barg: 20.0, cv: 10.0, valve_type: 'conventional', design_superimposed_bp_barg: 0.0, action_mode: 'pop_action', blowdown_pct: 7.0, forced_state: 'auto' },
  psv: { set_pressure_barg: 20.0, cv: 10.0, valve_type: 'conventional', design_superimposed_bp_barg: 0.0, action_mode: 'pop_action', blowdown_pct: 7.0, forced_state: 'auto' },
  rupture_disc: { burst_pressure_barg: 25.0, bore_type: 'full_bore', cv: 10.0, forced_state: 'auto' },
  check_valve_orifice: { cv: 10.0, cracking_pressure_bar: 0.05, pipe_diameter_m: 0.05248, orifice_diameter_m: 0.01, standardDn: 50, standardSch: '40' },
  instrument: { variable: 'P', pressure_basis: 'gauge', alarm_ll: null, alarm_l: null, alarm_h: null, alarm_hh: null },
  text_bubble: { label: 'Note', title: 'NOTE', text: 'Double-click to edit note...', fontSize: 'md' },
};

/**
 * Data of a new component of `type`.
 * @param {string} type
 * @param {{label: string, ambientTemperature: number, onRotate: Function, onChange: Function, pressureBasis?: string}} ctx
 * A new instrument starts on `pressureBasis` (the global setting, default gauge).
 */
export function defaultNodeData(type, { label, ambientTemperature, onRotate, onChange, pressureBasis }) {
  return {
    label,
    rotation: 0,
    onRotate,
    onChange: type === 'linear_control_valve' ? onChange : undefined,
    // a new tank starts at the drawing's ambient temperature
    ...(type === 'tank' && { level_m: 1.0, elevation_m: 0.0, temperature_k: ambientTemperature, num_ports: 1 }),
    ...DEFAULTS_BY_TYPE[type],
    ...(type === 'instrument' && { pressure_basis: pressureBasis === 'absolute' ? 'absolute' : 'gauge' }),
  };
}
