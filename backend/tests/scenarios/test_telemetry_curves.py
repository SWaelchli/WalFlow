"""Telemetry equipment restriction and performance curves (Orifice, Filter, Valve, Pump).

Ensures telemetry provides full curves that include the exact solved operating point,
scaling to local flow conditions, using upstream fluid properties in both flow directions,
and matching the total (stagnation) pressure difference across unequal pipe diameters.
"""
import math
import pytest

from networks import neutral_graph
from services.simulation_service import extract_telemetry, pump_curves
from simulation.equipment.volumetric_pump import VolumetricPump
from simulation.graph_parser import GraphParser
from simulation.schemas import GlobalSettings
from simulation.solver import NetworkSolver


def test_orifice_curves_include_operating_point_and_match_total_pressure():
    """Low-beta viscous oil case: orifice curves include q_op and match total dP."""
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 10.0, "temperature_k": 293.15}},
        {"id": "ori", "type": "orifice", "position": {"x": 1, "y": 0}, "data": {"label": "ORI", "orifice_diameter_m": 0.003}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 1.0, "temperature_k": 293.15}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "ori", "sourceHandle": "outlet-0", "targetHandle": "port-0", "data": {"diameter_m": 0.0315, "length_m": 2.0}},
        {"id": "e2", "source": "ori", "target": "t2", "sourceHandle": "port-1", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05248, "length_m": 2.0}},
    ]
    graph = neutral_graph(nodes=nodes, edges=edges, global_settings=GlobalSettings(fluid_type="iso_vg_46"))
    net = GraphParser.parse_graph(graph)
    stats = NetworkSolver(net).solve()
    assert stats["success"], stats.get("error")

    tel = extract_telemetry(net)
    ori_tel = tel["nodes"]["ori"]
    assert "orifice_curves" in ori_tel, "telemetry must include orifice_curves"
    curves = ori_tel["orifice_curves"]

    flows = curves["flow_m3s"]
    dps = curves["dp_pa"]
    assert flows[0] == 0.0
    assert all(flows[i] < flows[i + 1] for i in range(len(flows) - 1))

    ports = ori_tel["ports"]
    up_port = ports[1] if ports[1]["flow_rate"] > 0 else ports[0]
    down_port = ports[0] if ports[1]["flow_rate"] > 0 else ports[1]
    q_op = abs(up_port["flow_rate"])
    assert q_op > 0.0

    # Unequal pipe bores mean static dP != total dP
    dp_static = abs(up_port["pressure"] - down_port["pressure"])
    dp_total = up_port["total_pressure"] - down_port["total_pressure"]
    assert abs(dp_static - dp_total) > 0.1, "Test setup must have unequal static vs total dP"

    assert q_op in flows, "flow_m3s must contain exact operating point q_op"
    idx = flows.index(q_op)
    assert math.isclose(dps[idx], dp_total, rel_tol=1e-4, abs_tol=1.0)


def test_filter_curves_include_operating_point_and_laminar_scaling():
    """Viscous oil case with 50% clogging: curves include q_op, match total dP, and scale laminarly."""
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 10.0, "temperature_k": 293.15}},
        {"id": "flt", "type": "filter", "position": {"x": 1, "y": 0}, "data": {"label": "FLT", "dp_clean_bar": 0.2, "dp_terminal_bar": 1.0, "flow_ref_lmin": 100.0, "clogging_pct": 50.0}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 1.0, "temperature_k": 293.15}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "flt", "sourceHandle": "outlet-0", "targetHandle": "port-0", "data": {"diameter_m": 0.0315, "length_m": 2.0}},
        {"id": "e2", "source": "flt", "target": "t2", "sourceHandle": "port-1", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05248, "length_m": 2.0}},
    ]
    graph = neutral_graph(nodes=nodes, edges=edges, global_settings=GlobalSettings(fluid_type="iso_vg_46"))
    net = GraphParser.parse_graph(graph)
    stats = NetworkSolver(net).solve()
    assert stats["success"], stats.get("error")

    tel = extract_telemetry(net)
    flt_tel = tel["nodes"]["flt"]
    assert "filter_curves" in flt_tel, "telemetry must include filter_curves"
    curves = flt_tel["filter_curves"]

    flows = curves["flow_m3s"]
    dp_clean = curves["dp_clean_pa"]
    dp_curr = curves["dp_current_pa"]
    dp_term = curves["dp_terminal_pa"]

    ports = flt_tel["ports"]
    up_port = ports[1] if ports[1]["flow_rate"] > 0 else ports[0]
    down_port = ports[0] if ports[1]["flow_rate"] > 0 else ports[1]
    q_op = abs(up_port["flow_rate"])
    assert q_op in flows, "flow_m3s must contain exact operating point q_op"

    idx = flows.index(q_op)
    dp_total = up_port["total_pressure"] - down_port["total_pressure"]
    assert math.isclose(dp_curr[idx], dp_total, rel_tol=1e-4, abs_tol=1.0)

    # Clean < current < terminal for all q > 0
    assert all(dp_clean[i] < dp_curr[i] < dp_term[i] for i in range(1, len(flows)))

    # Laminar non-parabolic scaling: dp(q_max) / dp(q_max/2) < 3.9
    q_max = flows[-1]
    q_half = q_max / 2.0
    if q_half in flows:
        dp_half = dp_curr[flows.index(q_half)]
    else:
        j = max(k for k, f in enumerate(flows) if f <= q_half)
        dp_half = dp_curr[j] + (dp_curr[j + 1] - dp_curr[j]) * (q_half - flows[j]) / (flows[j + 1] - flows[j])
    assert dp_curr[-1] / dp_half < 3.9


VALVE_TYPES = ["linear_control_valve", "linear_regulator", "remote_control_valve"]


@pytest.mark.parametrize("valve_type", VALVE_TYPES)
def test_valve_curves_small_forward_flow(valve_type):
    """Small forward flow (< 5 L/min): flow_m3s spans max(2 * q_op, 1.25 * q_full_open) and includes q_op."""
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 3.0}},
        {"id": "v", "type": valve_type, "position": {"x": 1, "y": 0}, "data": {"label": "V", "max_cv": 2.0, "opening_pct": 50.0, "set_pressure_pa": 120000.0}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 1.0}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "v", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 5.0}},
        {"id": "e2", "source": "v", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.01, "length_m": 20.0}},
    ]
    graph = neutral_graph(nodes=nodes, edges=edges)
    net = GraphParser.parse_graph(graph)
    stats = NetworkSolver(net).solve()
    assert stats["success"], stats.get("error")

    tel = extract_telemetry(net)
    v_tel = tel["nodes"]["v"]
    assert "valve_curves" in v_tel
    curves = v_tel["valve_curves"]

    inlet = v_tel["inlets"][0]
    q_op = abs(inlet["flow_rate"])
    assert q_op < 5.0 / 60000.0, f"Flow {q_op * 60000} L/min must be under 5 L/min"

    flows = curves["flow_m3s"]
    assert math.isclose(flows[-1], max(2.0 * q_op, 1.25 * curves["flow_full_open_m3s"]), rel_tol=1e-6)
    assert q_op in flows
    assert curves["flow_full_open_m3s"] in flows


@pytest.mark.parametrize("valve_type", VALVE_TYPES)
def test_valve_curves_reverse_flow_uses_upstream_fluid(valve_type):
    """Reverse flow: flow_m3s includes q_op and dp_current_pa matches total dP using outlet fluid."""
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 1.0, "temperature_k": 293.15}},
        {"id": "v", "type": valve_type, "position": {"x": 1, "y": 0}, "data": {"label": "V", "max_cv": 2.0, "opening_pct": 50.0, "set_pressure_pa": 120000.0}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 10.0, "temperature_k": 330.0}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "v", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 5.0}},
        {"id": "e2", "source": "v", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 5.0}},
    ]
    graph = neutral_graph(nodes=nodes, edges=edges, global_settings=GlobalSettings(fluid_type="iso_vg_46"))
    net = GraphParser.parse_graph(graph)
    stats = NetworkSolver(net).solve()
    assert stats["success"], stats.get("error")

    tel = extract_telemetry(net)
    v_tel = tel["nodes"]["v"]
    inlet = v_tel["inlets"][0]
    outlet = v_tel["outlets"][0]
    assert outlet["total_pressure"] > inlet["total_pressure"]
    assert outlet["temperature"] != inlet["temperature"]

    q_op = abs(inlet["flow_rate"])
    curves = v_tel["valve_curves"]
    flows = curves["flow_m3s"]
    assert q_op in flows

    idx = flows.index(q_op)
    dp_total = abs(outlet["total_pressure"] - inlet["total_pressure"])
    assert math.isclose(curves["dp_current_pa"][idx], dp_total, rel_tol=1e-4, abs_tol=1.0)


def _build_centrifugal_running():
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 2.0}},
        {"id": "p", "type": "centrifugal_pump", "position": {"x": 1, "y": 0}, "data": {"label": "P", "flow_rated_lmin": 100.0, "head_rated_m": 30.0, "active": True}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 10.0}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "p", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.1, "length_m": 5.0}},
        {"id": "e2", "source": "p", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.04, "length_m": 5.0}},
    ]
    return neutral_graph(nodes=nodes, edges=edges)


def _build_centrifugal_stopped():
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 20.0}},
        {"id": "p", "type": "centrifugal_pump", "position": {"x": 1, "y": 0}, "data": {"label": "P", "flow_rated_lmin": 100.0, "head_rated_m": 30.0, "active": False}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 1.0}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "p", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.1, "length_m": 5.0}},
        {"id": "e2", "source": "p", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.04, "length_m": 5.0}},
    ]
    return neutral_graph(nodes=nodes, edges=edges)


def _build_centrifugal_reverse():
    graph = _build_centrifugal_running()
    for n in graph.nodes:
        if n.id == "p":
            n.data["head_rated_m"] = 3.0
        elif n.id == "t2":
            n.data["level_m"] = 40.0
    return graph


def _build_volumetric_capped():
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 2.0}},
        {"id": "p", "type": "volumetric_pump", "position": {"x": 1, "y": 0}, "data": {"label": "P", "flow_rated_lmin": 100.0, "max_discharge_pressure_bara": 5.0}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 60.0}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "p", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 5.0}},
        {"id": "e2", "source": "p", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 50.0}},
    ]
    return neutral_graph(nodes=nodes, edges=edges)


@pytest.mark.parametrize("case_name, build_fn, expect_negative, expect_cap, range_factor, expect_system", [
    ("running_unequal_pipes", _build_centrifugal_running, False, False, 1.3, True),
    ("stopped_pump", _build_centrifugal_stopped, True, False, 1.3, False),
    ("running_reverse_flow", _build_centrifugal_reverse, False, False, 1.3, False),
    ("pressure_capped_volumetric", _build_volumetric_capped, False, True, 1.5, None),
])
def test_pump_curves_contain_operating_point_and_match_total_pressure_rise(
        case_name, build_fn, expect_negative, expect_cap, range_factor, expect_system):
    graph = build_fn()
    net = GraphParser.parse_graph(graph)
    stats = NetworkSolver(net).solve()
    assert stats["success"], stats.get("error")

    tel = extract_telemetry(net)
    p_tel = tel["nodes"]["p"]
    if expect_cap:
        assert p_tel.get("pressure_cap_reached") is True

    assert "pump_curves" in p_tel, "telemetry must include pump_curves"
    curves = p_tel["pump_curves"]
    flows = curves["flow_m3s"]
    dps = curves["dp_pa"]

    inlet = p_tel["inlets"][0]
    outlet = p_tel["outlets"][0]
    q_op = abs(inlet["flow_rate"])
    assert q_op in flows, "flow_m3s must contain exact operating point q_op"

    idx = flows.index(q_op)
    dp_total = outlet["total_pressure"] - inlet["total_pressure"]
    assert math.isclose(dps[idx], dp_total, rel_tol=1e-4, abs_tol=1.0)
    if expect_negative:
        assert dps[idx] < 0.0

    # Range follows the rated flow, with no fixed 200 L/min floor for a 100 L/min pump
    assert flows[-1] == pytest.approx(max(range_factor * 100.0 / 60000.0, 1.2 * q_op), rel=1e-9)

    if expect_system is not None:
        assert ("system_dp_pa" in curves) is expect_system
    if "system_dp_pa" in curves:
        system = curves["system_dp_pa"]
        assert len(system) == len(flows)
        assert system[idx] == pytest.approx(dps[idx], rel=1e-9, abs=1e-6)
        assert all(system[i] <= system[i + 1] for i in range(len(system) - 1))


def _lift_graph(head_rated_m):
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 2.0}},
        {"id": "p", "type": "centrifugal_pump", "position": {"x": 1, "y": 0}, "data": {"label": "P", "flow_rated_lmin": 300.0, "head_rated_m": head_rated_m, "active": True}},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": 21.0}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "p", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 5.0}},
        {"id": "e2", "source": "p", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.05, "length_m": 200.0}},
    ]
    return neutral_graph(nodes=nodes, edges=edges)


def test_pump_system_curve_slope_matches_the_slope_of_the_solved_system():
    """Raising the pump head slightly moves the operating point along the real system curve; the secant of the
    two solved (flow, rise) points equals the slope of the reported system curve at the operating point."""
    results = []
    for head in (40.0, 40.4):
        net = GraphParser.parse_graph(_lift_graph(head))
        assert NetworkSolver(net).solve()["success"]
        p_tel = extract_telemetry(net)["nodes"]["p"]
        inlet, outlet = p_tel["inlets"][0], p_tel["outlets"][0]
        q = abs(inlet["flow_rate"])
        rise = outlet["total_pressure"] - inlet["total_pressure"]
        results.append((q, rise, p_tel["pump_curves"]))
    (q1, r1, curves), (q2, r2, _) = results
    assert q2 > q1
    secant = (r2 - r1) / (q2 - q1)

    flows, system = curves["flow_m3s"], curves["system_dp_pa"]
    i = flows.index(q1)
    k = (system[i] - system[0]) / q1 ** 2
    assert 2.0 * k * q1 == pytest.approx(secant, rel=0.03)


PD_Q_RATED = 100.0 / 60000.0


@pytest.mark.parametrize("drive_kwargs, power_governs", [
    pytest.param(dict(), False, id="fixed_speed_ignores_motor_rating"),
    pytest.param(dict(drive_type="vfd_power_limit", motor_power=1e6), False, id="vfd_displacement_governs"),
    pytest.param(dict(drive_type="vfd_power_limit", motor_power=5000.0), True, id="vfd_power_curve_governs"),
])
@pytest.mark.parametrize("p_in", [1e5, 20e5, 49e5, 60e5])
def test_volumetric_pump_curve_kink_sits_where_unlimited_rise_meets_the_limit(drive_kwargs, power_governs, p_in):
    """The curve's kink is where the rise (displacement line, or the power curve on a power-limited drive) falls to
    the pressure limit at this inlet pressure, and the pump_curves flow grid holds that flow as a vertex."""
    pump = VolumetricPump("PD", flow_rated=PD_Q_RATED, efficiency=0.8, **{"motor_power": 5000.0, **drive_kwargs})
    pump.inlets[0].pressure = p_in
    pump.inlets[0].flow_rate = 0.0
    rise_limit = pump.max_discharge_pressure - p_in

    q_onset = pump.limit_onset_flow(p_in)
    displacement_q = PD_Q_RATED - rise_limit / pump._stiffness()
    assert q_onset > 0.0
    assert pump._unlimited_dp(q_onset) == pytest.approx(rise_limit, rel=1e-6, abs=1.0)
    # Usable power 4000 W beats the displacement line only above a 24 bar rise (4000 / Q_rated = 24 bar)
    if power_governs and rise_limit > 24e5:
        # Closed form of P_usable / sqrt(q^2 + 1e-10) = rise, below the displacement-line value
        assert q_onset == pytest.approx(math.sqrt((4000.0 / rise_limit) ** 2 - 1e-10), rel=1e-9)
        assert q_onset < displacement_q
    else:
        assert q_onset == pytest.approx(displacement_q, rel=1e-9)

    assert q_onset in pump_curves(pump)["flow_m3s"]


DS_POINTS = [
    {"flow_lmin": 100.0, "head_m": 60.0},
    {"flow_lmin": 250.0, "head_m": 52.0},
    {"flow_lmin": 400.0, "head_m": 40.0},
    {"flow_lmin": 500.0, "head_m": 28.0},
]


@pytest.mark.parametrize("active,t2_level,expect_pts,expect_extrap", [
    pytest.param(True, 45.0, True, False, id="running_inside_range"),
    pytest.param(True, 63.0, True, True, id="running_below_q_min_extrapolated"),
    pytest.param(True, 5.0, True, True, id="running_above_q_max_extrapolated"),
    pytest.param(False, 1.0, False, False, id="stopped_omits_datasheet_points"),
    pytest.param(True, 120.0, False, False, id="reverse_flow_omits_datasheet_points"),
])
def test_datasheet_pump_telemetry_curves_and_extrapolation_flag(active, t2_level, expect_pts, expect_extrap):
    nodes = [
        {"id": "t1", "type": "tank", "position": {"x": 0, "y": 0}, "data": {"label": "T1", "level_m": 20.0 if not active else 2.0}},
        {"id": "p", "type": "centrifugal_pump", "position": {"x": 1, "y": 0}, "data": {
            "label": "P-DS", "curve_mode": "datasheet_points", "curve_points": DS_POINTS, "active": active,
        }},
        {"id": "t2", "type": "tank", "position": {"x": 2, "y": 0}, "data": {"label": "T2", "level_m": t2_level}},
    ]
    edges = [
        {"id": "e1", "source": "t1", "target": "p", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.08, "length_m": 2.0}},
        {"id": "e2", "source": "p", "target": "t2", "sourceHandle": "outlet-0", "targetHandle": "inlet-0", "data": {"diameter_m": 0.08, "length_m": 2.0}},
    ]
    net = GraphParser.parse_graph(neutral_graph(nodes=nodes, edges=edges))
    stats = NetworkSolver(net).solve()
    assert stats["success"], stats.get("error")

    p_tel = extract_telemetry(net)["nodes"]["p"]
    curves = p_tel["pump_curves"]
    inlet, outlet = p_tel["inlets"][0], p_tel["outlets"][0]
    q_op = abs(inlet["flow_rate"])
    flows = curves["flow_m3s"]

    assert q_op in flows
    idx = flows.index(q_op)
    assert math.isclose(curves["dp_pa"][idx], outlet["total_pressure"] - inlet["total_pressure"], rel_tol=1e-4, abs_tol=1.0)

    for pt in DS_POINTS:
        assert any(math.isclose(f, pt["flow_lmin"] / 60000.0, rel_tol=1e-9, abs_tol=1e-12) for f in flows)

    assert ("datasheet_points" in curves) is expect_pts
    if expect_pts:
        assert len(curves["datasheet_points"]) == len(DS_POINTS)
    assert bool(p_tel.get("curve_extrapolated", False)) is expect_extrap
