import pytest
from networks import neutral_graph
from simulation.schemas import ReactFlowGraph, ReactFlowNode, GlobalSettings, OperatingCase, OperatingCaseOverrides
from simulation.graph_parser import GraphParser, ModelInputError

def test_resolve_graph_for_case_overrides():
    """
    Tests that GraphParser.resolve_graph_for_case correctly applies node and global overrides
    when resolving an operating case.
    """
    # 1. Setup Base ReactFlowGraph
    node_valve = ReactFlowNode(
        id="valve_1",
        type="linear_control_valve",
        position={"x": 0, "y": 0},
        data={"label": "Control Valve", "opening_pct": 50.0, "max_cv": 0.05}
    )
    
    global_settings = GlobalSettings(ambient_temperature=293.15)
    
    # 2. Setup Operating Cases
    base_case = OperatingCase(
        id="case_base",
        name="Base Case",
        is_base=True,
        overrides=OperatingCaseOverrides()
    )
    
    cold_start_case = OperatingCase(
        id="case_cold_start",
        name="Cold Start Case",
        is_base=False,
        overrides=OperatingCaseOverrides(
            global_settings={"ambient_temperature": 283.15},
            nodes={"valve_1": {"opening_pct": 100.0}}
        )
    )
    
    graph = neutral_graph(
        nodes=[node_valve],
        edges=[],
        global_settings=global_settings,
        cases=[base_case, cold_start_case],
        active_case_id="case_cold_start"
    )
    
    # 3. Resolve graph for cold start case
    resolved = GraphParser.resolve_graph_for_case(graph, "case_cold_start")
    
    # Assert global setting was overridden (283.15 K)
    assert resolved.global_settings.ambient_temperature == 283.15
    
    # Assert node opening was overridden (100.0)
    target_node = next(n for n in resolved.nodes if n.id == "valve_1")
    assert target_node.data["opening_pct"] == 100.0
    # Global property max_cv remains untouched
    assert target_node.data["max_cv"] == 0.05

def _graph_with_global_override(overrides):
    case = OperatingCase(id="c1", name="Winter", is_base=False,
                         overrides=OperatingCaseOverrides(global_settings=overrides))
    return neutral_graph(nodes=[], edges=[], global_settings=GlobalSettings(), cases=[case], active_case_id="c1")


@pytest.mark.parametrize("overrides, field, expected", [
    pytest.param({"atmospheric_pressure": 90000.0}, "atmospheric_pressure", 90000.0, id="valid_override_applied"),
    pytest.param({"property_iterations": "8"}, "property_iterations", 8, id="string_coerced_to_declared_type"),
    pytest.param({"atmospheric_pressure": None}, "atmospheric_pressure", 101325.0, id="none_ignored"),
    pytest.param({"foo": 1, "__class__": "x"}, "atmospheric_pressure", 101325.0, id="unknown_keys_ignored"),
])
def test_case_global_overrides_are_filtered_and_validated(overrides, field, expected):
    graph = _graph_with_global_override(overrides)
    resolved = GraphParser.resolve_graph_for_case(graph, "c1")
    assert getattr(resolved.global_settings, field) == expected
    assert type(resolved.global_settings) is GlobalSettings
    assert not hasattr(resolved.global_settings, "foo")
    assert graph.global_settings.atmospheric_pressure == 101325.0     # baseline untouched


def test_case_global_override_of_wrong_type_names_case_and_field():
    graph = _graph_with_global_override({"atmospheric_pressure": "abc"})
    with pytest.raises(ModelInputError) as exc:
        GraphParser.resolve_graph_for_case(graph, "c1")
    assert "Winter" in str(exc.value) and "atmospheric_pressure" in str(exc.value)


def test_case_global_override_error_without_field_names_the_overridden_keys(monkeypatch):
    from pydantic import ValidationError
    error = ValidationError.from_exception_data(
        "GlobalSettings", [{"type": "value_error", "loc": (), "input": {}, "ctx": {"error": ValueError("inconsistent")}}])

    def reject(cls, *args, **kwargs):
        raise error
    monkeypatch.setattr(GlobalSettings, "model_validate", classmethod(reject))
    graph = _graph_with_global_override({"tolerance": 1e-3})
    with pytest.raises(ModelInputError) as exc:
        GraphParser.resolve_graph_for_case(graph, "c1")
    assert "Winter" in str(exc.value) and "tolerance" in str(exc.value) and "()" not in str(exc.value)


def test_parse_graph_with_operating_cases():
    """
    Tests that GraphParser.parse_graph instantiates equipment nodes using resolved case values.
    """
    tank_node = ReactFlowNode(
        id="tank_1",
        type="tank",
        position={"x": 0, "y": 0},
        data={"label": "Main Tank", "temperature_k": 293.15, "level_m": 1.0}
    )
    
    hot_case = OperatingCase(
        id="case_hot",
        name="Hot Case",
        is_base=False,
        overrides=OperatingCaseOverrides(
            nodes={"tank_1": {"temperature_k": 348.15}}
        )
    )
    
    graph = neutral_graph(
        nodes=[tank_node],
        edges=[],
        cases=[hot_case],
        active_case_id="case_hot"
    )
    
    network = GraphParser.parse_graph(graph, "case_hot")
    parsed_tank = network.nodes["tank_1"]
    
    assert parsed_tank.temperature == 348.15
