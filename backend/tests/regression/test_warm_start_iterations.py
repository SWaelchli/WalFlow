"""Both solver methods find the same solution, and a warm start needs far fewer iterations than a cold one."""
import json
import os

import numpy as np
import pytest

from walflow_paths import EXAMPLES_DIR
from simulation.schemas import ReactFlowGraph
from simulation.graph_parser import GraphParser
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


@pytest.mark.parametrize("example, case_name", [
    pytest.param("Example_Jeppson_48Pipe_Network", "Problem 3", id="jeppson_48_pipes_draw_boundaries"),
    pytest.param("Example_Jeppson_7Pipe_Network", "Problem 2", id="jeppson_7_pipes_draw_boundaries"),
    pytest.param("Example_Jeppson_7Pipe_Network", "Problem 3", id="jeppson_7_pipes_draw_boundaries_second_case"),
])
def test_flow_boundary_networks_converge_in_few_cold_iterations(example, case_name):
    """A cold start begins every flow boundary edge at its set flow. Starting at the common guess put every draw
    spring on its pressure clamp with zero slope: Newton crawled for up to ~2000 iterations or fell back to LM."""
    data = json.load(open(os.path.join(EXAMPLES_DIR, example + ".wlf"), encoding="utf-8"))
    case = next(c for c in data["cases"] if c["name"] == case_name)
    NetworkSolver._warm_start_cache.clear()
    network = GraphParser.parse_graph(ReactFlowGraph(**data), case_id=case["id"])
    stats = NetworkSolver(network).solve()
    assert stats["success"] and not stats["fallback_used"]
    assert stats["total_inner_iterations"] <= 30, f"cold start took {stats['total_inner_iterations']} iterations"
