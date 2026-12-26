"""Simulation helpers shared by the HTTP and WebSocket routers: network build, telemetry, KPIs and result clean-up."""
from typing import List, Dict, Any, Tuple
import math

import numpy as np
from scipy.optimize import brentq

from simulation.schemas import ReactFlowGraph, HydraulicNetwork
from simulation.graph_parser import GraphParser, ModelInputError
from simulation.solver import NetworkSolver
from simulation.equipment.volumetric_pump import VolumetricPump
from simulation.equipment.centrifugal_pump import CentrifugalPump, GRAVITY
from simulation.equipment.base_node import InlineNode, NeutralPortNode, Q_DEAD_LEG, total_of
from simulation.equipment.flow_boundary import FlowBoundary
from simulation.equipment.component_link import ComponentLink, BoundaryLink, canvas_id
from simulation.fluid_utils import FluidProperties
from simulation.limits import max_nodes


def build_network(graph_data: Dict[str, Any]) -> Tuple[HydraulicNetwork, NetworkSolver]:
    """Parse a React Flow graph into a network and its solver. ModelInputError means a user input problem."""
    rf_graph = ReactFlowGraph(**graph_data)
    if len(rf_graph.nodes) > max_nodes():
        raise ModelInputError(f"Diagram too large: {len(rf_graph.nodes)} components (limit {max_nodes()}).")
    network = GraphParser.parse_graph(rf_graph)
    return network, NetworkSolver(network)


def numpy_json_default(obj):
    """json.dumps fallback: converts numpy scalars/arrays so a stray numpy value can't fail the response."""
    if isinstance(obj, np.generic):
        return obj.item()
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    raise TypeError(f"Object of type {obj.__class__.__name__} is not JSON serializable")

def sanitize_non_finite(obj, _path="", _found=None):
    """Replace NaN/Infinity with None so the reply is valid JSON.

    Returns (clean_copy, paths) where paths lists the first few fields that were not finite,
    e.g. "telemetry.HX-1.temperature_out". The caller reports them as a solver warning.
    """
    top = _found is None
    if top:
        _found = []
    if isinstance(obj, np.generic):
        obj = obj.item()
    if isinstance(obj, dict):
        out = {k: sanitize_non_finite(v, f"{_path}.{k}" if _path else str(k), _found)[0] for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        out = [sanitize_non_finite(v, f"{_path}[{i}]", _found)[0] for i, v in enumerate(obj)]
    elif isinstance(obj, np.ndarray):
        out = sanitize_non_finite(obj.tolist(), _path, _found)[0]
    elif isinstance(obj, float) and not math.isfinite(obj):
        _found.append(_path)
        out = None
    else:
        out = obj
    return out, _found


def sanitize_result(stats, **sections):
    """Sanitise stats and result sections; non-finite fields are listed in stats['non_finite_fields']."""
    clean_stats, found = sanitize_non_finite(stats, "stats")
    clean = {}
    for name, value in sections.items():
        clean[name], f = sanitize_non_finite(value, name)
        found += f
    if found:
        clean_stats = dict(clean_stats)
        clean_stats["non_finite_fields"] = found[:20]
        clean_stats["non_finite_count"] = len(found)
    return clean_stats, clean


THROTTLING_TYPES = {"linear_control_valve", "linear_regulator", "remote_control_valve", "orifice", "calibrated_restriction",
                    "check_valve", "check_valve_orifice", "three_way_tcv"}


def _outlet_below_vapor_pressure(network, node) -> bool:
    """A throttling device whose downstream pressure is below the vapour pressure flashes / cavitates."""
    fluid = getattr(getattr(network, 'global_settings', None), 'fluid_type', 'water')
    if isinstance(node, InlineNode):   # the port the flow leaves by (flow_rate positive into the component)
        port = node.downstream_port()
        return bool(port.flow_rate < 0.0 and port.pressure < FluidProperties.get_vapor_pressure(fluid, port.temperature))
    for port in node.outlets:
        if port.flow_rate > 0.0 and port.pressure < FluidProperties.get_vapor_pressure(fluid, port.temperature):
            return True
    return False


def calculate_case_kpis(network, telemetry: Dict[str, Any], stats: Dict[str, Any]) -> Dict[str, Any]:
    """
    Computes key performance indicators (KPIs) for an operating case simulation run.
    """
    max_p_pa = 0.0
    min_p_pa = 1e12
    total_pump_power_w = 0.0
    total_flow_m3s = 0.0
    has_cavitation = False
    
    node_telemetry = telemetry.get("nodes", {})
    
    # Iterate nodes to aggregate system parameters
    for node_id, node in [*network.nodes.items(), *network.inline_nodes.items()]:
        node_tel = node_telemetry.get(node_id, {})
        
        # Check port pressures (an in-line component reports neutral ports, a junction's ports may be None)
        for port in [*node_tel.get("inlets", []), *node_tel.get("outlets", []), *(node_tel.get("ports") or [])]:
            if not port:
                continue
            p = port.get("pressure", 101325.0)
            if p > max_p_pa: max_p_pa = p
            if p < min_p_pa: min_p_pa = p
            
        if node_tel.get("cavitation_warning", False) or node_tel.get("flashing_warning", False):
            has_cavitation = True

        # Aggregate pump power & flow: shaft power QÂ·Î”P/Î· at the actual operating point,
        # stopped pumps count 0
        if isinstance(node, (VolumetricPump, CentrifugalPump)):
            total_pump_power_w += node.shaft_power()
            for outlet in node.outlets:
                total_flow_m3s += abs(outlet.flow_rate)

    if min_p_pa > 1e11:
        min_p_pa = 101325.0

    kpi_res = {
        "max_pressure_bar": round(max_p_pa / 100000.0, 2),
        "min_pressure_bar": round(min_p_pa / 100000.0, 2),
        "total_flow_lmin": round(total_flow_m3s * 60000.0, 2),
        "total_pump_power_kw": round(total_pump_power_w / 1000.0, 2),
        "has_cavitation_warning": has_cavitation,
        "iterations": stats.get("outer_iterations", stats.get("iterations", 0)),
        "residual": stats.get("bottleneck", {}).get("magnitude", 0.0) if stats.get("bottleneck") else stats.get("residual", 0.0)
    }

    # Preserve relief contingency pressure metrics calculated by the solver in telemetry
    if telemetry and "kpis" in telemetry:
        for k in ["relieved_pressure_bara", "peak_pressure_bara", "unmitigated_peak_pressure_bara"]:
            if k in telemetry["kpis"]:
                kpi_res[k] = telemetry["kpis"][k]

    return kpi_res

VALVE_CURVE_TYPES = {"linear_control_valve", "linear_regulator", "remote_control_valve"}
CURVE_POINTS = 61
VALVE_CURVE_POINTS = CURVE_POINTS
PUMP_CURVE_FALLBACK_FLOW = 200.0 / 60000.0  # m^3/s (200 L/min), curve range of a pump without rated or solved flow
VALVE_CURVE_MIN_FLOW = 0.005  # m^3/s (300 L/min), zero-flow fallback range for valve curves
VALVE_BRACKET_DOUBLINGS = 200  # widening steps for the valve_flow_at_dp root bracket (2**200: far beyond any flow)


def _curve_flows(q_max: float, *exact_flows: float, points: int = CURVE_POINTS) -> List[float]:
    """Uniform 0..q_max flow grid with exact operating/knee flows snapped or inserted so
    piecewise-linear charts pass directly through the solved operating point. The first of several exact flows
    within the snap tolerance of each other is kept; no two grid points are closer than it."""
    q_end = max(1e-9, float(q_max))
    flows = [q_end * i / (points - 1) for i in range(points)]
    tol = 1e-12 * max(1.0, q_end)
    taken = set()  # grid points already replaced by an exact flow: never overwrite one
    for q_ex in exact_flows:
        if q_ex is not None and 0.0 <= q_ex <= q_end:
            q_val = float(q_ex)
            nearest = min(range(points), key=lambda idx: abs(flows[idx] - q_val))
            if flows[nearest] == q_val:
                taken.add(nearest)
            elif (nearest not in taken and abs(flows[nearest] - q_val) <= tol
                  and all(abs(f - q_val) > tol for f in flows[points:])):   # nor onto an inserted flow
                flows[nearest] = q_val
                taken.add(nearest)
            elif all(abs(f - q_val) > tol for f in flows):
                # Flows equal up to rounding (q_op and q_full of a fully open valve) share one point
                flows.append(q_val)
    flows.sort()
    return flows


def orifice_curves(node) -> Dict[str, List[float]]:
    """Permanent total-pressure loss over flow from Orifice.calculate_delta_p at the solved upstream fluid."""
    inlet = node.upstream_port()
    q_op = abs(inlet.flow_rate)
    if q_op > Q_DEAD_LEG:
        q_max = 2.0 * q_op
    else:
        area_o = math.pi * (max(1e-4, node.orifice_diameter) / 2.0) ** 2
        q_max = max(1e-5, area_o * 0.6 * math.sqrt(2e5 / max(1.0, inlet.density)))
    flows = _curve_flows(q_max, q_op)
    return {
        "flow_m3s": flows,
        "dp_pa": [node.calculate_delta_p(q, inlet.density, inlet.viscosity) for q in flows],
    }


def filter_curves(node) -> Dict[str, List[float]]:
    """Clean, current and terminal Δp over flow from Filter.calculate_delta_p at the solved upstream fluid."""
    inlet = node.upstream_port()
    q_op = abs(inlet.flow_rate)
    q_max = 2.0 * q_op if q_op > Q_DEAD_LEG else max(1e-4, 2.0 * node.flow_ref)
    flows = _curve_flows(q_max, q_op)
    return {
        "flow_m3s": flows,
        "dp_clean_pa": [node.calculate_delta_p(q, inlet.density, inlet.viscosity, clogging_pct=0.0) for q in flows],
        "dp_current_pa": [node.calculate_delta_p(q, inlet.density, inlet.viscosity) for q in flows],
        "dp_terminal_pa": [node.calculate_delta_p(q, inlet.density, inlet.viscosity, clogging_pct=100.0) for q in flows],
    }


def pump_curves(node) -> Dict[str, List[float]]:
    """Total-pressure rise over flow from the pump's own calculate_delta_p at the solved upstream fluid."""
    inlet = node.inlets[0]
    q_in = inlet.flow_rate
    q_op = abs(q_in)
    rho, mu = node.upstream_fluid()
    q_rated = max(0.0, getattr(node, "flow_rated", 0.0))
    is_datasheet = isinstance(node, CentrifugalPump) and node.curve_points is not None

    if is_datasheet:
        q_table_max = node.curve_flows[-1]
        q_zero = node.zero_head_flow()
        q_end = min(q_zero, 1.5 * q_table_max) if (q_zero and q_zero > q_table_max) else 1.15 * q_table_max
        q_max = max(q_end, 1.15 * q_table_max, 1.2 * q_op)
        knees = [q_op, q_rated, *node.curve_flows]
    else:
        # The usable range around the rated point: a centrifugal curve beyond ~130 % of rated flow heads for zero head
        q_max = max((1.3 if isinstance(node, CentrifugalPump) else 1.5) * q_rated, 1.2 * q_op)
        knees = [q_op, q_rated]

    if q_max <= 0.0:
        q_max = PUMP_CURVE_FALLBACK_FLOW

    p_in_total = total_of(inlet)
    if isinstance(node, VolumetricPump) and getattr(node, "active", True):
        knees.append(node.limit_onset_flow(p_in_total))

    flows = _curve_flows(q_max, *knees)
    sign = -1.0 if (isinstance(node, CentrifugalPump) and q_in < -Q_DEAD_LEG) else 1.0
    if isinstance(node, VolumetricPump):
        # When downstream head exceeds max_discharge_pressure (q_in < 0), the internal check-valve spring
        # holds at q_op while the forward curve still displays the pump's forward characteristic.
        dps = [
            node.calculate_delta_p(q_in if (q_in < 0 and q == q_op) else q, rho, mu, p_in_pa=p_in_total)
            for q in flows
        ]
    else:
        dps = [node.calculate_delta_p(sign * q, rho, mu) for q in flows]
    curves: Dict[str, Any] = {"flow_m3s": flows, "dp_pa": dps}
    if is_datasheet and getattr(node, "active", True) and sign > 0.0:
        curves["datasheet_points"] = [
            {"flow_m3s": q, "head_m": h, "dp_pa": rho * GRAVITY * h}
            for q, h in node.curve_points
        ]
    system = _system_curve(node, flows, dps, q_in)
    if system is not None:
        curves["system_dp_pa"] = system
    return curves


def _system_curve(node, flows, dps, q_in) -> List[float] | None:
    """System curve estimate ΔP_static + K·Q² through the operating point with the solved system slope there
    (node.system_slope, NetworkSolver._update_pump_system_slopes): K = slope / (2 Q_op). A falling slope (pumps in
    parallel) clamps K to 0. None without forward flow or without a slope."""
    slope = getattr(node, "system_slope", None)
    if slope is None or q_in <= Q_DEAD_LEG:
        return None
    q_op = abs(q_in)
    # _curve_flows keeps q_op exactly in the grid; the nearest-index lookup also covers callers passing their own grid
    dp_op = dps[min(range(len(flows)), key=lambda i: abs(flows[i] - q_op))]
    k = max(0.0, slope / (2.0 * q_op))
    dp_static = dp_op - k * q_op * q_op
    return [dp_static + k * q * q for q in flows]


def valve_flow_at_dp(node, dp_pa: float, rho: float, mu: float, opening_pct: float) -> float:
    """Flow (m³/s, >= 0) at which the valve's own calculate_delta_p at `opening_pct` equals `dp_pa`.

    The inverse of the Cv equation with the same F_R, F_L, F_d and valve size as the solve; Δp rises
    strictly with flow, so the root is unique. 0 for a closed valve or no pressure drop. Raises
    ValueError for a non-finite Δp or when no root can be bracketed.
    """
    if not math.isfinite(dp_pa):
        raise ValueError("pressure drop is not finite")
    if dp_pa <= 0.0 or opening_pct <= 0.0:
        return 0.0
    def mismatch(q):
        return node.calculate_delta_p(q, rho, mu, opening_pct=opening_pct) - dp_pa
    # F_R <= 1, so the flow without the viscosity correction is an upper bound; widen it if not
    cv_eff = node.max_cv * max(0.001, min(100.0, opening_pct)) / 100.0
    hi = max(1e-12, cv_eff * math.sqrt(dp_pa / (1.732e9 * rho)))
    for _ in range(VALVE_BRACKET_DOUBLINGS):
        m = mismatch(hi)
        if not math.isfinite(m):
            raise ValueError("valve pressure drop is not finite")
        if m >= 0.0:
            # Relative tolerance only: viscous roots reach 1e-16 m³/s (laminar Δp ∝ Q), where any absolute flow
            # tolerance would be a large share of the root. The iteration limit covers bisection from hi down
            # to such a root; a miss is a ValueError, so a chart problem never fails the run
            try:
                return float(brentq(mismatch, 0.0, hi, xtol=1e-300, rtol=1e-12, maxiter=200))
            except RuntimeError as exc:
                raise ValueError(f"valve flow at Δp did not converge: {exc}") from exc
        hi *= 2.0
    raise ValueError("no flow reaches the pressure drop")


def valve_curves(node) -> Dict[str, Any]:
    """Valve chart data from the valve's own calculate_delta_p at the solved upstream fluid, so F_R, F_L,
    F_d and the valve size match the solve.

    - Δp over flow at the current and the full opening; range 0 to max(2 × Q_op, 1.25 × Q_full_open)
      when flowing (300 L/min without flow), with Q_op and Q_full_open on grid points.
    - Flow over Cv (0 to Cv_max, linear trim) at the operating Δp, with the operating opening on a grid
      point. Without flow, or locked up, there is no operating Δp: the Cv curve is empty and the Δp-related
      values are None. The same applies when the inverse fails, so a chart problem never fails the run.
    """
    inlet = node.inlets[0]
    q_op = abs(inlet.flow_rate)
    rho, mu = node.upstream_fluid()
    # A locked-up regulator holds its setpoint, not the Cv equation: no operating point on these curves
    flowing = q_op > Q_DEAD_LEG and not getattr(node, "locked_up", False)
    dp_op = q_full = None
    if flowing:
        try:
            dp_op = node.calculate_delta_p(q_op, rho, mu)
            q_full = valve_flow_at_dp(node, dp_op, rho, mu, 100.0)
        except ValueError:
            flowing, dp_op, q_full = False, None, None

    q_max = max(2.0 * q_op, 1.25 * q_full) if flowing else VALVE_CURVE_MIN_FLOW
    flows = _curve_flows(q_max, q_op, q_full)
    curves = {
        "flow_m3s": flows,
        "dp_current_pa": [node.calculate_delta_p(q, rho, mu) for q in flows],
        "dp_full_open_pa": [node.calculate_delta_p(q, rho, mu, opening_pct=100.0) for q in flows],
        "cv_max": node.max_cv,
        "dp_op_pa": dp_op,
        "flow_full_open_m3s": q_full,
        "opening_pct": [],
        "cv": [],
        "flow_at_dp_op_m3s": [],
    }
    if flowing:
        opening_op = max(0.0, min(100.0, node.opening_pct))
        openings = [100.0 * i / (CURVE_POINTS - 1) for i in range(CURVE_POINTS)]
        if not any(abs(o - opening_op) <= 1e-9 for o in openings):
            openings = sorted(openings + [opening_op])
        try:
            # The operating opening gives back Q_op exactly (it is the root of the same equation)
            flows_cv = [q_op if abs(o - opening_op) <= 1e-9 else valve_flow_at_dp(node, dp_op, rho, mu, o)
                        for o in openings]
        except ValueError:
            flows_cv = None
        if flows_cv is not None:
            curves["opening_pct"] = openings
            curves["cv"] = [node.max_cv * o / 100.0 for o in openings]
            curves["flow_at_dp_op_m3s"] = flows_cv
    return curves


def extract_telemetry(network) -> Dict[str, Any]:
    """Canonical telemetry extraction function for both REST and WebSocket simulation runs."""
    telemetry = {"nodes": {}, "edges": {}}
    for node_id, node in [*network.nodes.items(), *network.inline_nodes.items()]:
        if getattr(node, 'hidden', False):
            continue
        if isinstance(node, InlineNode):
            # Neutral ports in port order, flow_rate positive into the component
            node_tel = {"ports": [p.model_dump() for p in node.ports]}
        else:
            node_tel = {
                "inlets": [p.model_dump() for p in node.inlets],
                "outlets": [p.model_dump() for p in node.outlets]
            }
        if isinstance(node, (NeutralPortNode, FlowBoundary)):
            # Per port-k in port order: the port with flow_rate positive into the node; None without a pipe
            node_tel["ports"] = [
                {**node.port(k).model_dump(), "flow_rate": float(node.port_flow_into(k))} if node.port(k) is not None else None
                for k in range(node.num_ports)
            ]
        if hasattr(node, 'opening_pct'):
            node_tel["opening_pct"] = node.opening_pct
        if hasattr(node, 'port_openings_pct'):
            node_tel["port_openings_pct"] = node.port_openings_pct
        if hasattr(node, 'mix_ratio'):
            node_tel["mix_ratio"] = node.mix_ratio
        if hasattr(node, 'sensed_pressure'):
            node_tel["sensed_pressure"] = node.sensed_pressure
        if hasattr(node, 'cavitation_warning'):
            node_tel["cavitation_warning"] = node.cavitation_warning
        if isinstance(node, (VolumetricPump, CentrifugalPump)):
            node_tel["shaft_power_kw"] = node.shaft_power() / 1000.0
            node_tel["npsha_m"] = node.npsha_m
            node_tel["npshr_m"] = node.npshr_m
            node_tel["npsh_margin_m"] = node.npsh_margin_m
        if node.node_type == "orifice" and getattr(node, 'standard', None) == 'iso_5167':
            inlet = node.upstream_port()
            re_pipe = node._pipe_reynolds(inlet.flow_rate, inlet.density, inlet.viscosity, node.pipe_diameter)
            issues = node.iso_validity_issues(re_pipe if abs(inlet.flow_rate) > 0 else None)
            node_tel["iso_validity"] = {"valid": not issues, "issues": issues}
        if node.node_type in THROTTLING_TYPES and not isinstance(node, (VolumetricPump, CentrifugalPump)):
            node_tel["flashing_warning"] = _outlet_below_vapor_pressure(network, node)
        if isinstance(node, VolumetricPump):
            node.refresh_warnings()
            node_tel["drive_type"] = node.drive_type
            node_tel["motor_load_pct"] = node.motor_load_pct
            node_tel["motor_overload"] = node.motor_overload
            node_tel["power_limited"] = node.power_limited
            node_tel["pressure_cap_reached"] = node.pressure_cap_reached
        if isinstance(node, FlowBoundary):
            node.refresh_warnings()
            node_tel["pressure_cap_reached"] = node.pressure_cap_reached
            node_tel["suction_limit_reached"] = node.suction_limit_reached
            node_tel["max_discharge_pressure_bara"] = node.max_discharge_pressure / 100000.0
            node_tel["min_suction_pressure_bara"] = node.min_suction_pressure / 100000.0
        if node.node_type == "heat_exchanger":
            node_tel["rating_status"] = node.rating_status
            node_tel["design_effectiveness"] = node.design_effectiveness
        if hasattr(node, 'actual_duty_kw'):
            node_tel["actual_duty_kw"] = node.actual_duty_kw
        if hasattr(node, 'status'):
            node_tel["status"] = node.status
        if hasattr(node, 'capacity_utilization_pct'):
            node_tel["capacity_utilization_pct"] = node.capacity_utilization_pct
        if hasattr(node, 'action_mode'):
            node_tel["action_mode"] = node.action_mode
        if hasattr(node, 'set_pressure_barg'):
            # Relief devices: set pressure in bar(g), plus bar(a) to compare with port pressures
            node_tel["set_pressure_barg"] = node.set_pressure_barg
            node_tel["set_pressure_bara"] = node.set_pressure_bara
            node_tel["rated_flow_lmin"] = node.rated_flow_lmin
            node_tel["lift_pct"] = node.lift_pct
            if hasattr(node, 'reseat_pressure_barg'):
                node_tel["reseat_pressure_barg"] = node.reseat_pressure_barg
            if hasattr(node, 'opening_pressure_barg'):
                # Inlet gauge pressure at which the device opens, at the current outlet (and pilot) pressure
                node_tel["opening_pressure_barg"] = node.opening_pressure_barg
            if hasattr(node, 'valve_type'):
                # PSV type, conventional spring setting, pilot sensing point and the cycling inlet range
                node_tel["valve_type"] = node.valve_type
                node_tel["cdtp_barg"] = node.cdtp_barg
                node_tel["pilot_sensing_node_id"] = canvas_id(node.remote_sensing_config["node_id"]) if node.has_remote_pilot and node.remote_sensing_config else None
                node_tel["cycle_low_barg"] = node.cycle_low_barg
                node_tel["cycle_high_barg"] = node.cycle_high_barg
                issues = node.blowdown_issues()
                node_tel["blowdown_check"] = {"valid": not issues, "issues": issues,
                                              "range_pct": list(node.iso_blowdown_range_pct())}
        if hasattr(node, 'forced_state'):
            node_tel["forced_state"] = node.forced_state
        if hasattr(node, 'cv'):
            node_tel["cv"] = node.cv
        # Effective geometry as used by the solver (graph_parser overrides pipe_diameter
        # from the connected pipe), so the frontend chart uses the same values as the solve.
        if hasattr(node, 'pipe_diameter'):
            node_tel["pipe_diameter"] = node.pipe_diameter
        if hasattr(node, 'standard'):
            node_tel["standard"] = node.standard
        if node.node_type in VALVE_CURVE_TYPES:
            node_tel["valve_curves"] = valve_curves(node)
        if node.node_type == "orifice":
            node_tel["orifice_curves"] = orifice_curves(node)
        if node.node_type == "filter":
            node_tel["filter_curves"] = filter_curves(node)
        if isinstance(node, (VolumetricPump, CentrifugalPump)):
            node_tel["pump_curves"] = pump_curves(node)
            if isinstance(node, CentrifugalPump) and node.curve_points is not None:
                node_tel["curve_extrapolated"] = bool(
                    getattr(node, "active", True) and node.is_extrapolated(node.inlets[0].flow_rate)
                )
        telemetry["nodes"][node_id] = node_tel

    for edge in network.edges:
        if isinstance(edge["pipe"], (ComponentLink, BoundaryLink)):   # reported on the component's ports
            continue
        telemetry["edges"][edge["id"]] = {
            "inlets": [p.model_dump() for p in edge["pipe"].inlets],
            "outlets": [p.model_dump() for p in edge["pipe"].outlets]
        }
    return telemetry
