"""
Independent reference calculations for the physics tests.

These are written from the textbook formulas, not imported from the
simulation package, so a test fails when the code's physics is wrong.
Fluid properties are taken from FluidProperties (checked separately in B1d).
"""
import math
import os

from walflow_paths import EXAMPLES_DIR
from simulation.schemas import HydraulicNetwork, GlobalSettings
from simulation.solver import NetworkSolver

G = 9.80665  # standard gravity, m/s²


def darcy_friction(re: float, rel_rough: float) -> float:
    """Darcy friction factor: 64/Re (laminar), Colebrook-White (turbulent), linear blend 2000–4000."""
    def colebrook(r):
        f = 0.02
        for _ in range(100):
            f = (-2.0 * math.log10(rel_rough / 3.7 + 2.51 / (r * math.sqrt(f)))) ** -2
        return f
    if re < 2000.0:
        return 64.0 / re
    if re > 4000.0:
        return colebrook(re)
    w = (re - 2000.0) / 2000.0
    return (1 - w) * 64.0 / 2000.0 + w * colebrook(4000.0)


def pipe_dp(q: float, length: float, d: float, rough: float, rho: float, mu: float) -> float:
    """Darcy–Weisbach pressure loss (Pa) for volumetric flow q (m³/s)."""
    area = math.pi * d ** 2 / 4.0
    v = abs(q) / area
    re = rho * v * d / mu
    return darcy_friction(re, rough / d) * length / d * rho * v ** 2 / 2.0


def bisect_flow(total_dp, dp: float, hi: float = 10.0) -> float:
    """Flow (m³/s) in [0, hi] at which the rising function total_dp(q) equals dp (bisection)."""
    lo = 0.0
    for _ in range(200):
        mid = (lo + hi) / 2.0
        if total_dp(mid) < dp:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2.0


def reservoir_entry_dp(q: float, d: float, rho: float, k_entry: float = 0.5) -> float:
    """Static pressure drop (Pa) where fluid leaves a reservoir into a pipe: acceleration from rest
    plus the entrance loss, (1 + K) rho v² / 2 (Crane TP 410, sharp-edged entrance K = 0.5)."""
    v = abs(q) / (math.pi * d ** 2 / 4.0)
    return (1.0 + k_entry) * rho * v ** 2 / 2.0


def reservoir_pipe_flow(dp: float, length: float, d: float, rough: float, rho: float, mu: float) -> float:
    """Flow (m³/s) from one reservoir to another through one pipe: entry + friction equal dp (bisection)."""
    return bisect_flow(lambda q: reservoir_entry_dp(q, d, rho) + pipe_dp(q, length, d, rough, rho, mu), dp)


def throttling_dt(dp: float, rho: float, cp: float) -> float:
    """Adiabatic throttling of an incompressible liquid: all lost pressure becomes heat."""
    return dp / (rho * cp)


def attach_ports(nodes: dict, edges: list) -> None:
    """Give a hand-built network the port slots the parser makes: every hand-built edge end on a tank or pressure
    boundary gets its own slot (outlet for a pipe drawn out of the node, inlet for one drawn into it), and the edge
    names it. A flow boundary gets an outlet per pipe (a draw too: its flow there is negative). Done once per edge."""
    from simulation.equipment.flow_boundary import FlowBoundary
    from simulation.equipment.pressure_boundary import PressureBoundary
    from simulation.equipment.tank import Tank
    for e in edges:
        if e.get("_ports_attached"):
            continue
        for end, as_inlet in (("source", False), ("target", True)):
            node = nodes.get(e[end])
            if isinstance(node, (Tank, PressureBoundary)):
                e[f"{end}_port"] = node.assign_port(len(node.port_slots), as_inlet)
            elif isinstance(node, FlowBoundary) and not as_inlet:   # a pipe on a flow boundary leaves an outlet
                node.add_outlet()
                e["source_port"] = f"outlet-{len(node.outlets) - 1}"
        e["_ports_attached"] = True


def build_network(nodes: dict, edges: list, **kwargs) -> HydraulicNetwork:
    """HydraulicNetwork of a hand-built network, with the port slots of its tanks and pressure boundaries."""
    attach_ports(nodes, edges)
    return HydraulicNetwork(nodes=nodes, edges=edges, **kwargs)


def link_inline(nodes: dict, edges: list, gs):
    """Solver nodes and edges of a hand-built network that holds in-line components (orifice, restriction, filter),
    turned into component links between hidden junctions as the parser does. An edge without ports leaves a
    component by port-1 and arrives at port-0. The caller's dict keeps the components, so a test reads their ports
    after the solve."""
    from simulation.equipment.base_node import InlineNode
    from simulation.graph_parser import GraphParser
    inline = {k: n for k, n in nodes.items() if isinstance(n, InlineNode)}
    if not inline:
        return nodes, edges, {}
    solver_nodes = dict(nodes)
    parsed = []
    for i, e in enumerate(edges):
        parsed.append({"id": f"e{i}", "label": e["pipe"].name,
                       "source_port": "port-1" if e["source"] in inline else "outlet-0",
                       "target_port": "port-0" if e["target"] in inline else "inlet-0", **e})
    parsed = GraphParser._build_component_links(solver_nodes, inline, parsed, gs)
    for e in parsed:   # the pipe ends and the link end on a hidden port junction take their slots
        for end, as_inlet in (("source", False), ("target", True)):
            if getattr(solver_nodes[e[end]], "hidden", False):
                e[f"{end}_port"] = solver_nodes[e[end]].assign_port(int(e[f"{end}_port"].split("-")[1]), as_inlet)
    return solver_nodes, parsed, inline


def solve(nodes: dict, edges: list, fluid: str = "water", **settings):
    """Build and solve a network; the system fluid is set in GlobalSettings like the app does."""
    attach_ports(nodes, edges)
    gs = GlobalSettings(fluid_type=fluid, **settings)
    for n in nodes.values():
        n.global_settings = gs
    for e in edges:
        e["pipe"].global_settings = gs
    solver_nodes, solver_edges, inline = link_inline(nodes, edges, gs)
    network = HydraulicNetwork(nodes=solver_nodes, edges=solver_edges, inline_nodes=inline, global_settings=gs)
    stats = NetworkSolver(network).solve()
    return stats


def water_head(dp_pa: float, temp_k: float = 293.15) -> float:
    """Head (m) that gives dp_pa with water at temp_k (pumps are rated in head since B1a, D1)."""
    from simulation.fluid_utils import FluidProperties
    return dp_pa / (FluidProperties.get_density("water", temp_k) * 9.81)


def solve_example(name: str, case_prefix: str = None, **settings):
    """Solve a shipped example diagram (optionally one operating case) with extra global settings; returns (network, stats)."""
    import contextlib
    import io
    import json
    from simulation.schemas import ReactFlowGraph
    from simulation.graph_parser import GraphParser

    path = os.path.join(EXAMPLES_DIR, f"{name}.wlf")
    data = json.load(open(path, encoding="utf-8"))
    data["globalSettings"] = {**data.get("globalSettings", {}), **settings}
    if case_prefix:
        data["active_case_id"] = next(c["id"] for c in data["cases"] if c["name"].startswith(case_prefix))
    with contextlib.redirect_stdout(io.StringIO()):
        network = GraphParser.parse_graph(ReactFlowGraph(**data))
        stats = NetworkSolver(network).solve()
    return network, stats


def node_named(network, name: str):
    return next(n for n in network.nodes.values() if n.name == name)


def iec_flow_for_reynolds(re_v: float, nu: float, cv: float, fl: float, fd: float, d_m: float) -> float:
    """Flow (m³/s) at which the IEC 60534-2-1:2011 valve Reynolds number (Eq. 23, Cv constants of Table 1:
    N2 = 2.14e-3, N4 = 7.60e-2) equals re_v: the equation solved for Q. nu in m²/s, d_m = line size in m."""
    n2, n4 = 2.14e-3, 7.60e-2
    d_mm = d_m * 1000.0
    shape = ((fl * cv) ** 2 / (n2 * d_mm ** 4) + 1.0) ** 0.25
    return re_v * nu * math.sqrt(cv * fl) / (n4 * fd * shape) / 3600.0


def velocity_head(q: float, d: float, rho: float) -> float:
    """Dynamic pressure rho v² / 2 (Pa) of flow q in a bore d."""
    return rho * (q / (math.pi * d ** 2 / 4.0)) ** 2 / 2.0


def pipe_end_total(pipe, pipe_port, node) -> float:
    """Total pressure the solve holds at the node end of a pipe: the pipe end's static pressure plus its dynamic
    pressure, except on a tank or pressure boundary, whose pipe ends report the reservoir pressure itself. As in the pipe's drop, the dynamic pressure is taken at the properties of the pipe's upstream end."""
    if node.is_pressure_boundary:
        return pipe_port.pressure
    return pipe_port.pressure + velocity_head(pipe.inlets[0].flow_rate, pipe.diameter, pipe.upstream_port().density)
