"""Pump regressions: head-based curve and efficiency, reverse flow, pushed PD pump, shaft power KPI,
rated head required."""
from networks import neutral_graph
import pytest


import io
import contextlib

import pytest

from physics_refs import solve
from simulation.schemas import HydraulicNetwork
from simulation.equipment.tank import Tank
from simulation.equipment.pipe import Pipe
from simulation.equipment.pressure_boundary import PressureBoundary
from simulation.equipment.centrifugal_pump import CentrifugalPump
from simulation.equipment.volumetric_pump import VolumetricPump
from simulation.fluid_utils import FluidProperties
from simulation.graph_parser import GraphParser, ModelInputError
from simulation.schemas import ReactFlowGraph
from services.simulation_service import calculate_case_kpis, extract_telemetry

G = 9.81
Q_R = 100.0 / 60000.0


@pytest.mark.parametrize("fluid,temp_c", [("water", 20.0), ("iso_vg_46", 20.0), ("iso_vg_46", 80.0)])
def test_pump_pressure_rise_follows_density(fluid, temp_c):
    pump = CentrifugalPump("P", flow_rated=Q_R, head_rated=50.0, rise_to_shutoff_pct=20.0)
    rho = FluidProperties.get_density(fluid, temp_c + 273.15)
    assert pump.calculate_delta_p(Q_R, rho) == pytest.approx(rho * G * 50.0, rel=1e-9)
    assert pump.calculate_delta_p(0.0, rho) == pytest.approx(rho * G * 60.0, rel=1e-9)


def test_operating_point_in_oil_system():
    # Pump lifts VG46 between two open tanks 30 m apart through a short, wide pipe
    fluid, t_k = "iso_vg_46", 40 + 273.15
    nodes = {
        "t1": Tank("Low", fluid_level=1.0, temperature=t_k, fluid_type=fluid),
        "p": CentrifugalPump("P", flow_rated=Q_R, head_rated=50.0, rise_to_shutoff_pct=20.0),
        "t2": Tank("High", elevation=30.0, fluid_level=1.0, temperature=t_k, fluid_type=fluid),
    }
    edges = [
        {"source": "t1", "target": "p", "pipe": Pipe("s", 0.5, 0.1)},
        {"source": "p", "target": "t2", "pipe": Pipe("d", 0.5, 0.1)},
    ]
    assert solve(nodes, edges, fluid=fluid)["success"]
    pump = nodes["p"]
    q = pump.inlets[0].flow_rate
    rho = pump.inlets[0].density
    # Pipes are negligible: pump head equals the static lift of 30 m (in head, independent of ρ)
    head = (pump.outlets[0].pressure - pump.inlets[0].pressure) / (rho * G)
    assert head == pytest.approx(30.0, abs=0.3)
    # Independent curve: H = 60 − 10·(Q/Q_R)² → Q = Q_R·√3
    assert q == pytest.approx(Q_R * 3 ** 0.5, rel=0.01)


def test_running_pump_resists_reverse_flow():
    pump = CentrifugalPump("P", flow_rated=Q_R, head_rated=50.0, rise_to_shutoff_pct=20.0)
    rho = 998.0
    assert pump.calculate_delta_p(-Q_R, rho) == pytest.approx(rho * G * 70.0, rel=1e-9)
    # Derivative is continuous through zero flow
    assert pump.calculate_dp_derivative(0.0, rho) == 0.0
    assert pump.calculate_dp_derivative(-Q_R, rho) == pytest.approx(pump.calculate_dp_derivative(Q_R, rho))


def test_stopped_pump_loses_rated_head_at_rated_flow():
    pump = CentrifugalPump("P", flow_rated=Q_R, head_rated=50.0)
    pump.active = False
    for q in (Q_R, -Q_R):
        assert pump.calculate_delta_p(q, 1000.0) == pytest.approx(-1000.0 * G * 50.0 * (1 if q > 0 else -1), rel=1e-9)


def test_pushed_pd_pump_passes_its_displacement():
    # 10 bar(a) header feeds a 100 L/min PD pump discharging to an open tank
    nodes = {
        "src": PressureBoundary("Header", set_pressure=10.0e5),
        "p": VolumetricPump("PD", flow_rated=Q_R, motor_power=5000.0, efficiency=0.85),
        "t": Tank("Sink", fluid_level=1.0),
    }
    edges = [
        {"source": "src", "target": "p", "pipe": Pipe("s", 1.0, 0.05)},
        {"source": "p", "target": "t", "pipe": Pipe("d", 1.0, 0.05)},
    ]
    assert solve(nodes, edges)["success"]
    pump = nodes["p"]
    assert pump.inlets[0].flow_rate == pytest.approx(Q_R, rel=0.01)   # was 1918 L/min
    assert pump.outlets[0].pressure < pump.inlets[0].pressure          # pump brakes


def _pd_network(drive):
    nodes = {
        "t1": Tank("Source", fluid_level=1.0),
        "p": VolumetricPump("PD", flow_rated=Q_R, motor_power=5000.0, efficiency=0.85, drive_type=drive),
        "t2": Tank("Sink", elevation=400.0, fluid_level=1.0),  # ~39 bar lift
    }
    edges = [
        {"source": "t1", "target": "p", "pipe": Pipe("s", 1.0, 0.05)},
        {"source": "p", "target": "t2", "pipe": Pipe("d", 1.0, 0.05)},
    ]
    with contextlib.redirect_stdout(io.StringIO()):
        stats = solve(nodes, edges)
    return nodes, stats


def test_fixed_speed_keeps_flow_and_flags_overload():
    nodes, stats = _pd_network("fixed_speed")
    pump = nodes["p"]
    tel = extract_telemetry(HydraulicNetwork(nodes=nodes, edges=[]))["nodes"]["p"]
    assert pump.inlets[0].flow_rate == pytest.approx(Q_R, rel=0.01)
    assert tel["motor_overload"] and not tel["power_limited"]
    dp = pump.outlets[0].pressure - pump.inlets[0].pressure
    assert tel["shaft_power_kw"] == pytest.approx(pump.inlets[0].flow_rate * dp / 0.85 / 1000.0, rel=1e-6)
    assert tel["motor_load_pct"] > 100.0


def test_vfd_power_limit_reduces_flow_and_flags_it():
    nodes, stats = _pd_network("vfd_power_limit")
    pump = nodes["p"]
    tel = extract_telemetry(HydraulicNetwork(nodes=nodes, edges=[]))["nodes"]["p"]
    assert pump.inlets[0].flow_rate < 0.8 * Q_R
    assert tel["power_limited"] and not tel["motor_overload"]
    assert tel["shaft_power_kw"] == pytest.approx(5.0, rel=0.02)


def test_kpi_power_is_shaft_power_and_stopped_pump_counts_zero():
    nodes, stats = _pd_network("fixed_speed")
    net = HydraulicNetwork(nodes=nodes, edges=[])
    kpi = calculate_case_kpis(net, extract_telemetry(net), stats)
    assert kpi["total_pump_power_kw"] == pytest.approx(round(nodes["p"].shaft_power() / 1000.0, 2), abs=0.01)
    nodes["p"].active = False
    assert calculate_case_kpis(net, extract_telemetry(net), stats)["total_pump_power_kw"] == 0.0


def _pump_graph(pump_data, pump_type="centrifugal_pump"):
    return neutral_graph(**{
        "nodes": [
            {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 1.0}},
            {"id": "p1", "type": pump_type, "position": {"x": 1, "y": 0}, "data": {"label": "P-101", "flow_rated_lmin": 100.0, **pump_data}},
            {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 1.0}},
        ],
        "edges": [
            {"id": "e1", "source": "t1", "target": "p1", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"length_m": 1.0, "diameter_m": 0.05}},
            {"id": "e2", "source": "p1", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"length_m": 1.0, "diameter_m": 0.05}},
        ],
    })


def test_old_file_with_rated_pressure_only_is_blocked():
    with pytest.raises(ModelInputError, match="P-101.*rated head missing"):
        GraphParser.parse_graph(_pump_graph({"pressure_rated_bar": 5.0}))


def test_efficiency_is_read_from_the_file():
    net = GraphParser.parse_graph(_pump_graph({"head_rated_m": 50.0, "efficiency_pct": 62.0}))
    assert net.nodes["p1"].efficiency == pytest.approx(0.62)
    assert GraphParser.parse_graph(_pump_graph({"head_rated_m": 50.0})).nodes["p1"].efficiency == pytest.approx(0.75)


@pytest.mark.parametrize("pump_type,data", [
    ("centrifugal_pump", {"head_rated_m": 50.0}),
    ("volumetric_pump", {"motor_power_kw": 5.0}),
])
@pytest.mark.parametrize("eff_pct", [0.0, 0.5, 101.0])
def test_efficiency_outside_1_to_100_pct_is_rejected(pump_type, data, eff_pct):
    with pytest.raises(ModelInputError, match="P-101.*efficiency must be between 1 and 100"):
        GraphParser.parse_graph(_pump_graph({**data, "efficiency_pct": eff_pct}, pump_type))


# --- datasheet pump curves -----------------------------------------------------------------------

CFS_TO_M3S = 0.028316846592
FT_TO_M = 0.3048
M3H_TO_LMIN = 1000.0 / 60.0
M3H_TO_M3S = 1.0 / 3600.0

CR32_4_M3H_M = [(0.0, 77.8), (10.0, 74.5), (20.0, 68.0), (30.0, 59.1), (35.0, 53.0), (40.0, 45.0)]
CR32_4_SI = [(q * M3H_TO_M3S, h) for q, h in CR32_4_M3H_M]
CR32_4_DATA = [{"flow_lmin": q * M3H_TO_LMIN, "head_m": h} for q, h in CR32_4_M3H_M]

CR10_4_M3H_M = [(0.0, 38.0), (4.0, 36.5), (6.0, 35.0), (10.0, 31.9), (12.0, 28.5), (14.0, 23.5)]
CR10_4_SI = [(q * M3H_TO_M3S, h) for q, h in CR10_4_M3H_M]

OMITTED_SHUTOFF_SI = [(100.0 / 60000.0, 48.0), (200.0 / 60000.0, 44.0), (300.0 / 60000.0, 36.0), (400.0 / 60000.0, 24.0)]
FLAT_END_SI = [(0.0, 50.0), (100.0 / 60000.0, 42.0), (200.0 / 60000.0, 30.0), (300.0 / 60000.0, 30.0)]

# Jeppson (1976) Example 1 drooping curve: H = 4 + 70*Q - 24*Q^2 (ft, cfs) — keep Q <= 2.8 cfs so H >= 0
JEPPSON_SI = [(q * CFS_TO_M3S, (4.0 + 70.0 * q - 24.0 * q * q) * FT_TO_M) for q in (0.0, 1.45, 2.0, 2.5, 2.8)]


@pytest.mark.parametrize("fluid,temp_c", [("water", 20.0), ("iso_vg_46", 40.0)])
@pytest.mark.parametrize("pts", [
    pytest.param(CR32_4_SI, id="cr32_4_with_shutoff"),
    pytest.param(OMITTED_SHUTOFF_SI, id="omitted_shutoff"),
    pytest.param(JEPPSON_SI, id="jeppson_drooping"),
])
def test_datasheet_curve_passes_every_knot_and_scales_with_density(fluid, temp_c, pts):
    pump = CentrifugalPump("DS", curve_points=pts)
    rho = FluidProperties.get_density(fluid, temp_c + 273.15)
    for q, h in pts:
        assert pump.calculate_delta_p(q, rho) == pytest.approx(rho * G * h, rel=1e-9, abs=1e-9)


def test_datasheet_curve_extrapolation_and_flat_end_braking():
    rho = 998.2
    # Omitted shutoff: smooth C1 extension below Q_min has zero slope at Q = 0 and rises above H(Q_min)
    omitted = CentrifugalPump("O", curve_points=OMITTED_SHUTOFF_SI)
    q_min = OMITTED_SHUTOFF_SI[0][0]
    assert omitted.calculate_delta_p(0.0, rho) > omitted.calculate_delta_p(q_min, rho)
    assert omitted.calculate_dp_derivative(0.0, rho) == pytest.approx(0.0, abs=1e-9)
    assert omitted.calculate_delta_p(-0.5 * q_min, rho) > omitted.calculate_delta_p(0.0, rho)

    # Flat end (s_max == 0): bends smoothly downward above Q_max and crosses zero into braking
    flat = CentrifugalPump("F", curve_points=FLAT_END_SI)
    q_zero = flat.zero_head_flow()
    assert q_zero is not None and q_zero > FLAT_END_SI[-1][0]
    assert flat.calculate_delta_p(q_zero, rho) == pytest.approx(0.0, abs=1e-6)
    assert flat.calculate_delta_p(1.2 * q_zero, rho) < 0.0


@pytest.mark.parametrize("pts,lam", [
    pytest.param(CR32_4_SI, 1.0, id="cr32_4_nominal"),
    pytest.param(OMITTED_SHUTOFF_SI, 1.0, id="omitted_shutoff_nominal"),
    pytest.param(FLAT_END_SI, 1.0, id="flat_end_nominal"),
    pytest.param(JEPPSON_SI, 1.0, id="jeppson_drooping_nominal"),
    pytest.param(CR32_4_SI, 0.7, id="cr32_4_ramp_down"),
    pytest.param(CR32_4_SI, 1.2, id="cr32_4_ramp_up"),
    pytest.param(OMITTED_SHUTOFF_SI, 0.7, id="omitted_shutoff_ramp_down"),
])
def test_datasheet_curve_derivative_matches_finite_difference_across_all_regions(pts, lam):
    pump = CentrifugalPump("DS", curve_points=pts)
    if lam != 1.0:
        pump.apply_relief_ramp(lam)
    rho = 998.2
    q_max = pts[-1][0] * lam
    sample_qs = sorted({
        -0.3 * q_max, -1e-5, 0.0, 1e-5,
        *( [0.5 * pts[0][0] * lam] if pts[0][0] > 0 else [] ),
        *[q * lam for q, _ in pts],
        *[0.5 * (pts[i][0] + pts[i + 1][0]) * lam for i in range(len(pts) - 1)],
        1.15 * q_max, 1.5 * q_max,
    })
    # Scale absolute tolerance by characteristic curve slope (ρ·g·H_peak / Q_max) to accommodate C² jumps at knots where dP/dQ = 0
    dp_slope_scale = (rho * G * max(1.0, pump._h_peak) * lam) / q_max
    for q in sample_qs:
        h = max(1e-9, 1e-6 * abs(q))
        fd = (pump.calculate_delta_p(q + h, rho) - pump.calculate_delta_p(q - h, rho)) / (2.0 * h)
        analytic = pump.calculate_dp_derivative(q, rho)
        assert analytic == pytest.approx(fd, rel=1e-4, abs=1e-5 * dp_slope_scale)


@pytest.mark.parametrize("lam", [0.7, 1.2])
def test_datasheet_relief_ramp_scales_by_affinity_laws_forward_and_reverse(lam):
    pump = CentrifugalPump("DS", curve_points=CR32_4_SI)
    rho = 998.2
    q_max = CR32_4_SI[-1][0]
    probe_qs = [-0.4 * q_max, -0.1 * q_max, 0.0, 0.25 * q_max, 0.75 * q_max, 1.2 * q_max]
    nom_dps = [pump.calculate_delta_p(q, rho) for q in probe_qs]

    pump.apply_relief_ramp(lam)
    for q, dp_nom in zip(probe_qs, nom_dps):
        assert pump.calculate_delta_p(lam * q, rho) == pytest.approx(lam * lam * dp_nom, rel=1e-9, abs=1e-9)

    pump.reset_relief_ramp()
    for q, dp_nom in zip(probe_qs, nom_dps):
        assert pump.calculate_delta_p(q, rho) == pytest.approx(dp_nom, rel=1e-12, abs=1e-12)


def test_drooping_curve_solves_steady_state_in_pipe_network():
    nodes = {
        "t1": Tank("Low", fluid_level=2.0),
        "p": CentrifugalPump("Jeppson", curve_points=JEPPSON_SI),
        "t2": Tank("High", elevation=12.0, fluid_level=2.0),
    }
    edges = [
        {"source": "t1", "target": "p", "pipe": Pipe("s", 5.0, 0.2)},
        {"source": "p", "target": "t2", "pipe": Pipe("d", 30.0, 0.2)},
    ]
    assert solve(nodes, edges)["success"]
    pump = nodes["p"]
    q = pump.inlets[0].flow_rate
    rho = pump.inlets[0].density
    assert 0.0 < q < JEPPSON_SI[-1][0]
    head = (pump.outlets[0].pressure - pump.inlets[0].pressure) / (rho * G)
    assert head == pytest.approx(pump.calculate_delta_p(q, rho) / (rho * G), rel=1e-6)
    assert head > 12.0


@pytest.mark.parametrize("overrides,match", [
    pytest.param({"curve_mode": "cubic_magic"}, "unknown curve mode", id="unknown_curve_mode"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": CR32_4_DATA[:2]}, "between 3 and 50", id="too_few_points"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": float(i * 10), "head_m": 100.0 - i} for i in range(51)
    ]}, "between 3 and 50", id="too_many_points"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": 0.0, "head_m": 50.0}, {"flow_lmin": 100.0, "head_m": 45.0}, {"flow_lmin": 100.0, "head_m": 30.0}
    ]}, "duplicate flow", id="duplicate_flows"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": -5.0, "head_m": 50.0}, {"flow_lmin": 100.0, "head_m": 45.0}, {"flow_lmin": 200.0, "head_m": 30.0}
    ]}, "not be negative", id="negative_flow"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": 0.0, "head_m": 50.0}, {"flow_lmin": 100.0, "head_m": 45.0}, {"flow_lmin": 200.0, "head_m": -1.0}
    ]}, "not be negative", id="negative_head"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": 0.0, "head_m": 50.0}, {"flow_lmin": 100.0, "head_m": 35.0}, {"flow_lmin": 200.0, "head_m": 40.0}
    ]}, "must fall toward the highest flow", id="rising_tail"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": 0.0, "head_m": 0.0}, {"flow_lmin": 100.0, "head_m": 0.0}, {"flow_lmin": 200.0, "head_m": 0.0}
    ]}, "above 0 m", id="all_zero_head"),
    pytest.param({"curve_mode": "datasheet_points", "curve_points": [
        {"flow_lmin": 100.0, "head_m": 20.0}, {"flow_lmin": 120.0, "head_m": 40.0}, {"flow_lmin": 200.0, "head_m": 10.0}
    ]}, "extrapolated shut-off head is not positive", id="omitted_shutoff_negative_extrap"),
])
def test_datasheet_parser_validation_errors(overrides, match):
    with pytest.raises(ModelInputError, match=f"P-101.*{match}"):
        GraphParser.parse_graph(_pump_graph(overrides))


# --- Grundfos CR 32-4 & CR 10-4 real-life validation ---------------------------------------------

def _build_cr32_4_network(target_m3h=30.0, target_head_m=59.1, fluid="water", temp_c=20.0):
    t_k = temp_c + 273.15
    rho = FluidProperties.get_density(fluid, t_k)
    mu = FluidProperties.get_viscosity(fluid, t_k)
    q_target = target_m3h * M3H_TO_M3S

    s_pipe = Pipe("suction", length=5.0, diameter=0.0779, roughness=0.000045)
    d_pipe = Pipe("discharge", length=50.0, diameter=0.0779, roughness=0.000045)
    dp_suction_total = s_pipe._friction_dp(q_target, rho, mu) + 0.5 * s_pipe.velocity_head(q_target, rho)
    dp_discharge_total = d_pipe._friction_dp(q_target, rho, mu) + d_pipe.velocity_head(q_target, rho)
    elev_2 = (rho * G * target_head_m - dp_suction_total - dp_discharge_total) / (rho * G)

    nodes = {
        "t1": Tank("Suction", elevation=0.0, fluid_level=2.0, temperature=t_k, fluid_type=fluid),
        "p": CentrifugalPump("CR 32-4", efficiency=0.76, npshr_m=2.8, npsh_margin_m=0.5, curve_points=CR32_4_SI),
        "t2": Tank("Discharge", elevation=elev_2, fluid_level=2.0, temperature=t_k, fluid_type=fluid),
    }
    edges = [
        {"source": "t1", "target": "p", "pipe": s_pipe},
        {"source": "p", "target": "t2", "pipe": d_pipe},
    ]
    return nodes, edges, elev_2, dp_suction_total


def test_grundfos_cr32_4_bep_water_20c_matches_published_datasheet():
    nodes, edges, _, dp_suction_total = _build_cr32_4_network(target_m3h=30.0, target_head_m=59.1, fluid="water", temp_c=20.0)
    assert solve(nodes, edges, fluid="water")["success"]
    pump = nodes["p"]
    inlet, outlet = pump.inlets[0], pump.outlets[0]
    q = inlet.flow_rate
    rho = inlet.density
    dp_total = (outlet.pressure + 0.5 * rho * (q / edges[1]["pipe"].area) ** 2) - (
        inlet.pressure + 0.5 * rho * (q / edges[0]["pipe"].area) ** 2
    )
    head = dp_total / (rho * G)

    assert q == pytest.approx(30.0 * M3H_TO_M3S, rel=0.005)
    assert head == pytest.approx(59.1, abs=0.1)
    assert dp_total == pytest.approx(rho * G * 59.1, rel=0.002)

    p_hyd_kw = q * dp_total / 1000.0
    p_shaft_kw = pump.shaft_power() / 1000.0
    assert p_hyd_kw == pytest.approx(4.82, rel=0.01)
    assert p_shaft_kw == pytest.approx(6.34, rel=0.01)

    t_k = 20.0 + 273.15
    rho_in = FluidProperties.get_density("water", t_k)
    pv = FluidProperties.get_vapor_pressure("water", t_k)
    p_suction_total_hand = 101325.0 + rho_in * G * 2.0 - dp_suction_total
    npsha_hand = (p_suction_total_hand - pv) / (rho_in * G)
    assert pump.npsha_m == pytest.approx(npsha_hand, abs=0.05)


def test_grundfos_cr32_4_mid_curve_hits_68m_at_20m3h():
    nodes, edges, _, _ = _build_cr32_4_network(target_m3h=20.0, target_head_m=68.0, fluid="water", temp_c=20.0)
    assert solve(nodes, edges, fluid="water")["success"]
    pump = nodes["p"]
    inlet, outlet = pump.inlets[0], pump.outlets[0]
    rho = inlet.density
    head = (outlet.pressure - inlet.pressure) / (rho * G)
    assert inlet.flow_rate == pytest.approx(20.0 * M3H_TO_M3S, rel=0.005)
    assert head == pytest.approx(68.0, abs=0.05)


def test_grundfos_cr32_4_oil_40c_scales_dp_by_density_and_shifts_flow_left():
    nodes_w, edges_w, elev_2, _ = _build_cr32_4_network(target_m3h=30.0, target_head_m=59.1, fluid="water", temp_c=20.0)
    assert solve(nodes_w, edges_w, fluid="water")["success"]
    q_water = nodes_w["p"].inlets[0].flow_rate
    rho_water = nodes_w["p"].inlets[0].density
    dp_water = nodes_w["p"].outlets[0].pressure - nodes_w["p"].inlets[0].pressure

    t_oil = 40.0 + 273.15
    nodes_o = {
        "t1": Tank("Suction", elevation=0.0, fluid_level=2.0, temperature=t_oil, fluid_type="iso_vg_46"),
        "p": CentrifugalPump("CR 32-4", efficiency=0.76, curve_points=CR32_4_SI),
        "t2": Tank("Discharge", elevation=elev_2, fluid_level=2.0, temperature=t_oil, fluid_type="iso_vg_46"),
    }
    edges_o = [
        {"source": "t1", "target": "p", "pipe": Pipe("suction", length=5.0, diameter=0.0779, roughness=0.000045)},
        {"source": "p", "target": "t2", "pipe": Pipe("discharge", length=50.0, diameter=0.0779, roughness=0.000045)},
    ]
    assert solve(nodes_o, edges_o, fluid="iso_vg_46")["success"]
    q_oil = nodes_o["p"].inlets[0].flow_rate
    rho_oil = nodes_o["p"].inlets[0].density
    dp_oil = nodes_o["p"].outlets[0].pressure - nodes_o["p"].inlets[0].pressure

    # Higher oil viscosity increases friction loss, shifting operating flow left
    assert q_oil < q_water
    # At the same flow, ΔP scales exactly by ρ_oil / ρ_water
    assert nodes_o["p"].calculate_delta_p(q_water, rho_oil) == pytest.approx(
        nodes_w["p"].calculate_delta_p(q_water, rho_water) * (rho_oil / rho_water), rel=1e-9
    )
    # Oil operating point lies directly on the CR 32-4 head curve
    assert dp_oil == pytest.approx(nodes_o["p"].calculate_delta_p(q_oil, rho_oil), rel=1e-6)


def test_grundfos_cr32_4_parallel_identical_pumps_double_flow_at_same_head():
    t_k = 20.0 + 273.15
    elev_2 = 59.1
    nodes_single = {
        "t1": Tank("Suction", elevation=0.0, fluid_level=2.0, temperature=t_k),
        "p": CentrifugalPump("CR 32-4", efficiency=0.76, curve_points=CR32_4_SI),
        "t2": Tank("Discharge", elevation=elev_2, fluid_level=2.0, temperature=t_k),
    }
    edges_single = [
        {"source": "t1", "target": "p", "pipe": Pipe("s", 1.0, 0.15)},
        {"source": "p", "target": "t2", "pipe": Pipe("d", 1.0, 0.15)},
    ]
    assert solve(nodes_single, edges_single)["success"]
    q_single = nodes_single["p"].inlets[0].flow_rate
    h_single = (nodes_single["p"].outlets[0].pressure - nodes_single["p"].inlets[0].pressure) / (nodes_single["p"].inlets[0].density * G)

    par_graph = neutral_graph(
        nodes=[
            {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "Suction", "elevation_m": 0.0, "level_m": 2.0, "temperature_k": t_k}},
            {"id": "js", "type": "junction", "position": {"x": 1, "y": 0}, "data": {"label": "Split", "num_ports": 3}},
            {"id": "p1", "type": "centrifugal_pump", "position": {"x": 2, "y": -1}, "data": {"label": "CR 32-4 A", "curve_mode": "datasheet_points", "curve_points": CR32_4_DATA, "efficiency_pct": 76.0}},
            {"id": "p2", "type": "centrifugal_pump", "position": {"x": 2, "y": 1}, "data": {"label": "CR 32-4 B", "curve_mode": "datasheet_points", "curve_points": CR32_4_DATA, "efficiency_pct": 76.0}},
            {"id": "jm", "type": "junction", "position": {"x": 3, "y": 0}, "data": {"label": "Merge", "num_ports": 3}},
            {"id": "t2", "type": "tank", "position": {"x": 4, "y": 0}, "data": {"label": "Discharge", "elevation_m": elev_2, "level_m": 2.0, "temperature_k": t_k}},
        ],
        edges=[
            {"id": "e0", "source": "t1", "target": "js", "sourceHandle": "outlet-0", "targetHandle": "port-0", "data": {"length_m": 0.5, "diameter_m": 0.3}},
            {"id": "e1", "source": "js", "target": "p1", "sourceHandle": "port-1", "targetHandle": "inlet-0", "data": {"length_m": 0.5, "diameter_m": 0.15}},
            {"id": "e2", "source": "js", "target": "p2", "sourceHandle": "port-2", "targetHandle": "inlet-0", "data": {"length_m": 0.5, "diameter_m": 0.15}},
            {"id": "e3", "source": "p1", "target": "jm", "sourceHandle": "outlet-0", "targetHandle": "port-0", "data": {"length_m": 0.5, "diameter_m": 0.15}},
            {"id": "e4", "source": "p2", "target": "jm", "sourceHandle": "outlet-0", "targetHandle": "port-1", "data": {"length_m": 0.5, "diameter_m": 0.15}},
            {"id": "e5", "source": "jm", "target": "t2", "sourceHandle": "port-2", "targetHandle": "inlet-0", "data": {"length_m": 0.5, "diameter_m": 0.3}},
        ],
    )
    from simulation.solver import NetworkSolver
    net_par = GraphParser.parse_graph(par_graph)
    assert NetworkSolver(net_par).solve()["success"]
    p1, p2 = net_par.nodes["p1"], net_par.nodes["p2"]
    q_total = p1.inlets[0].flow_rate + p2.inlets[0].flow_rate
    h_par = (p1.outlets[0].pressure - p1.inlets[0].pressure) / (p1.inlets[0].density * G)
    assert h_par == pytest.approx(h_single, abs=0.5)
    assert q_total == pytest.approx(2.0 * q_single, rel=0.02)


def test_grundfos_parallel_cr32_4_and_cr10_4_without_check_valve_resists_reverse_flow():
    t_k = 20.0 + 273.15
    cr10_4_data = [{"flow_lmin": q * M3H_TO_LMIN, "head_m": h} for q, h in CR10_4_M3H_M]
    par_graph = neutral_graph(
        nodes=[
            {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "Suction", "elevation_m": 0.0, "level_m": 2.0, "temperature_k": t_k}},
            {"id": "js", "type": "junction", "position": {"x": 1, "y": 0}, "data": {"label": "Split", "num_ports": 3}},
            {"id": "p_big", "type": "centrifugal_pump", "position": {"x": 2, "y": -1}, "data": {"label": "CR 32-4", "curve_mode": "datasheet_points", "curve_points": CR32_4_DATA, "efficiency_pct": 76.0}},
            {"id": "p_small", "type": "centrifugal_pump", "position": {"x": 2, "y": 1}, "data": {"label": "CR 10-4", "curve_mode": "datasheet_points", "curve_points": cr10_4_data, "efficiency_pct": 70.0}},
            {"id": "jm", "type": "junction", "position": {"x": 3, "y": 0}, "data": {"label": "Merge", "num_ports": 3}},
            {"id": "t2", "type": "tank", "position": {"x": 4, "y": 0}, "data": {"label": "Discharge", "elevation_m": 55.0, "level_m": 2.0, "temperature_k": t_k}},
        ],
        edges=[
            {"id": "e0", "source": "t1", "target": "js", "sourceHandle": "outlet-0", "targetHandle": "port-0", "data": {"length_m": 1.0, "diameter_m": 0.15}},
            {"id": "e1", "source": "js", "target": "p_big", "sourceHandle": "port-1", "targetHandle": "inlet-0", "data": {"length_m": 1.0, "diameter_m": 0.08}},
            {"id": "e2", "source": "js", "target": "p_small", "sourceHandle": "port-2", "targetHandle": "inlet-0", "data": {"length_m": 1.0, "diameter_m": 0.05}},
            {"id": "e3", "source": "p_big", "target": "jm", "sourceHandle": "outlet-0", "targetHandle": "port-0", "data": {"length_m": 1.0, "diameter_m": 0.08}},
            {"id": "e4", "source": "p_small", "target": "jm", "sourceHandle": "outlet-0", "targetHandle": "port-1", "data": {"length_m": 1.0, "diameter_m": 0.05}},
            {"id": "e5", "source": "jm", "target": "t2", "sourceHandle": "port-2", "targetHandle": "inlet-0", "data": {"length_m": 2.0, "diameter_m": 0.15}},
        ],
    )
    from simulation.solver import NetworkSolver
    net = GraphParser.parse_graph(par_graph)
    assert NetworkSolver(net).solve()["success"]
    p_big, p_small = net.nodes["p_big"], net.nodes["p_small"]
    q_big = p_big.inlets[0].flow_rate
    q_small = p_small.inlets[0].flow_rate
    assert q_big > 0.0
    # Discharge head (~55 m) exceeds CR 10-4 shutoff (38 m): CR 10-4 runs in reverse resistance
    assert q_small < 0.0
    head_small = (p_small.outlets[0].pressure - p_small.inlets[0].pressure) / (p_small.inlets[0].density * G)
    assert head_small > 38.0
