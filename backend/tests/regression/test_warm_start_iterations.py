"""Both solver methods find the same solution, and a warm start needs far fewer iterations than a cold one."""
import copy
import json
import os

import numpy as np
import pytest

from walflow_paths import EXAMPLES_DIR
from simulation.schemas import ReactFlowGraph
from simulation.graph_parser import GraphParser
from simulation.equipment.base_node import total_of
from simulation.equipment.component_link import canvas_id
from simulation.equipment.pipe import Pipe
from simulation.solver import NetworkSolver
from networks import neutral_graph, generate_stress_network


@pytest.mark.parametrize("complexity", [5, 15, 30])
def test_newton_and_lm_agree(complexity):
    """The two solver methods are independent algorithms; they must land on the same pressures."""
    graph = neutral_graph(**generate_stress_network(complexity))
    results = {}
    for method in ("sparse_newton", "lm"):
        NetworkSolver._warm_start_cache.clear()
        network = GraphParser.parse_graph(graph)
        assert NetworkSolver(network).solve(method=method)["success"], method
        results[method] = np.array([n.inlets[0].pressure for n in network.nodes.values() if n.inlets])
    assert np.allclose(results["sparse_newton"], results["lm"], rtol=1e-3, atol=500.0)


def test_warm_start_needs_few_iterations():
    graph = neutral_graph(**generate_stress_network(30))
    NetworkSolver._warm_start_cache.clear()
    iters_cold = NetworkSolver(GraphParser.parse_graph(graph)).solve(method="sparse_newton").get("total_inner_iterations", 0)

    for node in graph.nodes:
        if node.type in ("centrifugal_pump", "pump"):
            node.data["flow_rated_lmin"] = node.data.get("flow_rated_lmin", 100.0) * 1.01

    iters_adj = NetworkSolver(GraphParser.parse_graph(graph)).solve(method="sparse_newton").get("total_inner_iterations", 0)
    # Convergence also needs a small Newton step, which costs ~2 more evaluations than a residual-only test
    assert iters_adj <= 8 and iters_adj < iters_cold, f"warm start took {iters_adj} iterations (cold {iters_cold})"


EXAMPLE_CASES = [
    pytest.param("Example_Jeppson_48Pipe_Network", "Problem 3", id="jeppson_48_pipes_draw_boundaries"),
    pytest.param("Example_Jeppson_7Pipe_Network", "Problem 2", id="jeppson_7_pipes_draw_boundaries"),
    pytest.param("Example_Jeppson_7Pipe_Network", "Problem 3", id="jeppson_7_pipes_draw_boundaries_second_case"),
]


@pytest.fixture
def clean_warm_start_cache():
    """Solutions of these large examples must not leak into other tests through the warm-start cache."""
    NetworkSolver.clear_warm_start_cache()
    yield
    NetworkSolver.clear_warm_start_cache()


def _load_example(example, case_name):
    with open(os.path.join(EXAMPLES_DIR, example + ".wlf"), encoding="utf-8") as f:
        data = json.load(f)
    return data, next(c for c in data["cases"] if c["name"] == case_name)


@pytest.mark.parametrize("example, case_name", EXAMPLE_CASES)
def test_flow_boundary_networks_converge_in_few_cold_iterations(example, case_name, clean_warm_start_cache):
    """A cold start begins every flow boundary edge at its set flow. Starting at the common guess put every draw
    spring on its pressure clamp with zero slope: Newton crawled for up to ~2000 iterations or fell back to LM."""
    data, case = _load_example(example, case_name)
    network = GraphParser.parse_graph(ReactFlowGraph(**data), case_id=case["id"])
    stats = NetworkSolver(network).solve()
    assert stats["success"] and not stats["fallback_used"]
    assert stats["total_inner_iterations"] <= 30, f"cold start took {stats['total_inner_iterations']} iterations"


@pytest.mark.parametrize("factor", [0.5, 0.9])
@pytest.mark.parametrize("example, case_name", EXAMPLE_CASES)
def test_edited_flow_boundaries_converge_in_few_warm_iterations(example, case_name, factor, clean_warm_start_cache):
    """A warm start (same topology and case) after the user edited the draw flows restarts each flow boundary edge
    at its new set flow. Reusing the cached flows left the draw springs on their clamp: up to ~2000 iterations."""
    data, case = _load_example(example, case_name)
    first = NetworkSolver(GraphParser.parse_graph(ReactFlowGraph(**data), case_id=case["id"]))
    assert first.solve()["success"]

    edited = copy.deepcopy(data)
    scaled = [n for n in edited["nodes"] if n["type"] == "flow_boundary"]
    assert scaled
    for node in scaled:
        node["data"]["set_flow_lmin"] *= factor
    solver = NetworkSolver(GraphParser.parse_graph(ReactFlowGraph(**edited), case_id=case["id"]))
    stats = solver.solve()
    assert solver.warm_start_status == "Exact Hit"
    assert stats["success"] and not stats["fallback_used"]
    assert stats["total_inner_iterations"] <= 30, f"warm start took {stats['total_inner_iterations']} iterations"


@pytest.mark.parametrize("factor, example, case_name", [
    pytest.param(1.5, "Example_Jeppson_48Pipe_Network", "Problem 3", id="jeppson_48_pipes_draws_1.5x"),
    pytest.param(2.0, "Example_Jeppson_48Pipe_Network", "Problem 3", id="jeppson_48_pipes_draws_2x"),
    pytest.param(3.0, "Example_Jeppson_7Pipe_Network", "Problem 2", id="jeppson_7_pipes_draws_3x"),
    pytest.param(3.0, "Example_Jeppson_7Pipe_Network", "Problem 3", id="jeppson_7_pipes_draws_3x_second_case"),
])
def test_draws_beyond_the_supply_are_limited_by_newton(factor, example, case_name, clean_warm_start_cache):
    """Draws set above what the network can supply pull their ports down to the suction limit. The limit used to have
    zero slope, so Newton failed and fell back to Levenberg-Marquardt. It must now converge by Newton, deliver less than
    the set flow, and keep every draw at or above its minimum suction pressure. A starved draw can leave static pressure
    below vacuum in fast pipes nearby; the physical validity check must then flag that node as negative absolute pressure."""
    data, case = _load_example(example, case_name)
    for node in data["nodes"]:
        if node["type"] == "flow_boundary":
            node["data"]["set_flow_lmin"] *= factor
    network = GraphParser.parse_graph(ReactFlowGraph(**data), case_id=case["id"])
    stats = NetworkSolver(network).solve()
    assert stats["success"] and not stats["fallback_used"]
    assert stats["total_inner_iterations"] <= 400, f"took {stats['total_inner_iterations']} iterations"

    draws = [n for n in network.nodes.values() if n.node_type == "flow_boundary" and n.is_draw]
    assert draws
    delivered = sum(n.port_flow_into(i) for n in draws for i in n.port_hubs)
    assert delivered < sum(n.set_flow for n in draws) * (1 - 1e-3)
    for node in draws:
        assert min(total_of(p) for p in node.outlets) >= node.min_suction_pressure - 1.0

    for node in draws:
        node.refresh_warnings()   # the service does this after each solve
    if any(n.suction_limit_reached for n in draws):
        below_vacuum = {canvas_id(nid) for nid, node in network.nodes.items()
                        if not isinstance(node, Pipe) and not getattr(node, "port_hubs", None)
                        and any(p.pressure < 0.0 for p in (*node.inlets, *node.outlets))}
        if below_vacuum:
            validity = stats["physical_validity"]
            assert not validity["valid"]
            flagged = {i["node_id"] for i in validity["issues"] if i["reason"] == "negative_absolute_pressure"}
            assert below_vacuum <= flagged
