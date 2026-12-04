"""NPSHa is reported at every pump, compared with NPSHr + margin; throttling devices are flagged below Pv."""
from networks import neutral_graph
import pytest


import math

import pytest

from physics_refs import solve, water_head
from services.simulation_service import extract_telemetry
from simulation.equipment.base_node import total_of
from simulation.equipment.centrifugal_pump import CentrifugalPump
from simulation.equipment.linear_control_valve import LinearControlValve
from simulation.equipment.pipe import Pipe
from simulation.equipment.pressure_boundary import PressureBoundary
from simulation.equipment.tank import Tank
from simulation.fluid_utils import FluidProperties as FP
from simulation.graph_parser import GraphParser, ModelInputError
from simulation.schemas import HydraulicNetwork, ReactFlowGraph


def _pump_circuit(level, **pump_kw):
    pump = CentrifugalPump("P", flow_rated=100.0 / 60000.0, head_rated=water_head(3e5), **pump_kw)
    nodes = {"t1": Tank("Supply", fluid_level=level), "pump": pump, "t2": Tank("Sink", fluid_level=1.0)}
    edges = [{"source": "t1", "target": "pump", "pipe": Pipe("s", 3.0, 0.05)},
             {"source": "pump", "target": "t2", "pipe": Pipe("d", 5.0, 0.05)}]
    return pump, solve(nodes, edges)


def test_npsha_matches_hand_calculation():
    pump, stats = _pump_circuit(level=3.0)
    assert stats["success"]
    inlet = pump.inlets[0]
    pv = FP.get_vapor_pressure("water", inlet.temperature)
    # The suction head counts the velocity head: total pressure, the static port pressure plus rho v² / 2 of the pipe
    v = inlet.flow_rate / (math.pi * 0.05 ** 2 / 4.0)
    assert inlet.pressure + 0.5 * inlet.density * v * v == pytest.approx(total_of(inlet), rel=1e-6)
    assert pump.npsha_m == pytest.approx((total_of(inlet) - pv) / (inlet.density * 9.81), rel=1e-6)
    assert pump.npsha_m > (inlet.pressure - pv) / (inlet.density * 9.81)
    assert 9.0 < pump.npsha_m < 13.0       # ~ 10 m atmospheric + 3 m static - friction - Pv


def test_warns_when_npsha_below_npshr_plus_margin():
    pump, _ = _pump_circuit(level=3.0, npshr_m=20.0)
    assert pump.cavitation_warning is True
    pump, _ = _pump_circuit(level=3.0, npshr_m=3.0, npsh_margin_m=0.5)
    assert pump.cavitation_warning is False


def test_margin_is_editable():
    pump, _ = _pump_circuit(level=3.0, npshr_m=3.0, npsh_margin_m=0.5)
    na = pump.npsha_m
    pump, _ = _pump_circuit(level=3.0, npshr_m=3.0, npsh_margin_m=na)   # margin pushes NPSHr + margin above NPSHa
    assert pump.cavitation_warning is True


def test_telemetry_reports_npsh():
    pump, _ = _pump_circuit(level=3.0, npshr_m=3.0)
    tel = extract_telemetry(HydraulicNetwork(nodes={pump.id: pump}, edges=[]))
    node = tel["nodes"][pump.id]
    assert node["npsha_m"] == pytest.approx(pump.npsha_m)
    assert node["npshr_m"] == 3.0


def test_negative_npshr_is_an_input_error():
    graph = neutral_graph(nodes=[{"id": "p", "type": "centrifugal_pump", "position": {"x": 0, "y": 0},
                                   "data": {"label": "P1", "head": 30, "npshr_m": -1}}], edges=[])
    with pytest.raises(ModelInputError):
        GraphParser.parse_graph(graph)


def _valve_circuit(temp_c):
    t = temp_c + 273.15
    valve = LinearControlValve("V", max_cv=5.0, opening_pct=50.0)
    nodes = {"t1": Tank("Supply", fluid_level=5.0, temperature=t), "v": valve,
             "t2": Tank("Sink", fluid_level=0.0, temperature=t)}
    edges = [{"source": "t1", "target": "v", "pipe": Pipe("a", 3.0, 0.05)},
             {"source": "v", "target": "t2", "pipe": Pipe("b", 3.0, 0.05)}]
    solve(nodes, edges)
    network = HydraulicNetwork(nodes=nodes, edges=[])
    network.global_settings = valve.global_settings
    return extract_telemetry(network)["nodes"]["v"]


@pytest.mark.parametrize("temp_c, flagged", [
    pytest.param(120.0, True, id="valve-outlet-below-vapor-pressure"),
    pytest.param(20.0, False, id="cold-valve"),
])
def test_valve_flashing_flag(temp_c, flagged):
    assert _valve_circuit(temp_c)["flashing_warning"] is flagged


CAMERON = "Ingersoll-Dresser Pumps, Cameron Hydraulic Data, 18th ed. (1996 printing), pp. 1-13 to 1-16"
FT, ATM_PA = 0.3048, 101325.0
G = 9.81                      # WalFlow's gravity; Cameron uses 32.174 ft/s2 (0.03 % apart)
STATIC_FT, SUCTION_LOSS_FT = 10.00, 2.92      # common to all examples: surface to pump inlet, friction + entrance
SUCTION_D, SUCTION_Q = 0.05, 1.0e-3


def _suction_circuit(length, temp_k, static_m, surface_pa, open_tank):
    """Source (surface `static_m` above the pump inlet) -> suction pipe -> pump -> pipe -> sink tank."""
    pump = CentrifugalPump("P", flow_rated=SUCTION_Q, head_rated=20.0)
    # Neither pipes nor pumps have an elevation: the source port sits at the pump inlet level, so it carries the
    # surface pressure plus the hydrostatic pressure of the liquid column above (below, when negative) the inlet.
    if open_tank:
        source = Tank("Supply", elevation=static_m, fluid_level=0.0, temperature=temp_k)
    else:
        rho = FP.get_density("water", temp_k)
        source = PressureBoundary("Hotwell", set_pressure=surface_pa + rho * G * static_m, temperature=temp_k)
    suction = Pipe("s", length, SUCTION_D)
    nodes = {"src": source, "pump": pump, "t2": Tank("Sink", fluid_level=1.0, temperature=temp_k)}
    edges = [{"source": "src", "target": "pump", "pipe": suction},
             {"source": "pump", "target": "t2", "pipe": Pipe("d", 5.0, 0.05)}]
    stats = solve(nodes, edges)
    assert stats["success"]
    return pump, suction


@pytest.mark.parametrize("temp_c, static_ft, surface_pa, expected_ft", [
    # CAMERON Ex. 1, p. 1-13: open tank, surface 10 ft below the pump, water 68 F. 33.96 - 0.783 - 10.00 - 2.92
    pytest.param(20.0, -STATIC_FT, ATM_PA, 20.26, id="cameron_1_open_tank_suction_lift"),
    # CAMERON Ex. 2, p. 1-13: surface 10 ft above the pump, water 68 F
    pytest.param(20.0, STATIC_FT, ATM_PA, 40.26, id="cameron_2_open_tank_flooded"),
    # CAMERON Ex. 3, p. 1-14: water at 212 F boiling (Pv = atmospheric), surface 10 ft above
    pytest.param(100.0, STATIC_FT, ATM_PA, 7.08, id="cameron_3_boiling_water"),
    # CAMERON Ex. 5, pp. 1-15/1-16: condenser hotwell at 1.50 in Hg abs (5079.6 Pa) = Pv at 91.72 F (33.18 C),
    # surface 10 ft above. (Ex. 4, 350 F, is outside WalFlow's water range.)
    pytest.param(33.18, STATIC_FT, 5079.6, 7.08, id="cameron_5_vacuum_hotwell"),
])
def test_npsha_matches_cameron_examples(temp_c, static_ft, surface_pa, expected_ft):
    """NPSHa of Cameron's worked examples (source: CAMERON), with the suction pipe sized for a 2.92 ft total loss."""
    temp_k = temp_c + 273.15
    rho, mu = FP.get_density("water", temp_k), FP.get_viscosity("water", temp_k)
    static_m, loss_pa = static_ft * FT, SUCTION_LOSS_FT * FT * rho * G
    open_tank = surface_pa == ATM_PA
    length = 50.0
    for _ in range(8):      # the pump curve sets the flow: size the pipe at the flow it gives until both settle
        pump, suction = _suction_circuit(length, temp_k, static_m, surface_pa, open_tank)
        q = suction.inlets[0].flow_rate
        v = q / (math.pi * SUCTION_D ** 2 / 4.0)
        length = (loss_pa - Pipe.RESERVOIR_ENTRY_K * rho * v * v / 2.0) / Pipe("u", 1.0, SUCTION_D)._friction_dp(q, rho, mu)

    # The suction loss really is 2.92 ft: source pressure at the pump level less the total pressure at the inlet
    inlet = pump.inlets[0]
    loss_ft = (surface_pa + rho * G * static_m - total_of(inlet)) / (rho * G) / FT
    assert loss_ft == pytest.approx(SUCTION_LOSS_FT, abs=0.005)
    assert pump.npsha_m / FT == pytest.approx(expected_ft, abs=0.05)
