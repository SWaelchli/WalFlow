"""A heat exchanger without an explicit rated ΔP uses the 0.5 bar default the inspector shows."""
from networks import neutral_graph
import pytest


from simulation.graph_parser import GraphParser, ModelInputError


def _hx(data):
    graph = neutral_graph(nodes=[{"id": "hx", "type": "heat_exchanger", "position": {"x": 0, "y": 0}, "data": data}], edges=[])
    return GraphParser.parse_graph(graph).nodes["hx"]


def test_missing_rated_dp_is_half_a_bar_at_rated_flow():
    hx = _hx({"rated_flow_lmin": 500.0})
    assert hx.rated_dp_bar == 0.5
    q_rated = 500.0 / 60000.0
    # Reference state: water at the 50 °C default design inlet temperature
    rho, mu = FluidProperties.get_density("water", 323.15), FluidProperties.get_viscosity("water", 323.15)
    assert hx.calculate_delta_p(q_rated, rho, mu) == pytest.approx(0.5e5, rel=1e-3)  # Pa at rated flow


def test_explicit_rated_dp_is_kept():
    assert _hx({"rated_dp_bar": 1.2}).rated_dp_bar == 1.2


@pytest.mark.parametrize("data, expected", [
    pytest.param({"design_air_temp_c": 35}, 35.0, id="stored_value_is_read"),
    pytest.param({"design_air_temp_c": 0}, 0.0, id="stored_zero_is_kept"),
    pytest.param({"rated_flow_lmin": 500.0}, 20.0, id="missing_defaults_to_20c"),
])
def test_design_air_temperature_is_read_from_node_data_and_defaults_to_20c(data, expected):
    assert _hx(data).design_air_temp_c == expected


# The rated ΔP is reproduced in the system fluid at the design inlet temperature,
# and the rated UA does not drift with the operating temperature.
import math

from simulation.equipment.heat_exchanger import HeatExchanger
from simulation.fluid_utils import FluidProperties
from simulation.schemas import GlobalSettings


def _hx_in(fluid, **kw):
    hx = HeatExchanger("hx", **kw)
    hx.global_settings = GlobalSettings(fluid_type=fluid)
    return hx


@pytest.mark.parametrize("fluid", ["water", "iso_vg_46"])
def test_rated_dp_is_reproduced_at_the_design_inlet_temperature(fluid):
    hx = _hx_in(fluid, rated_flow_lmin=500.0, rated_dp_bar=0.5, design_inlet_temp_c=50.0)
    t = 323.15
    rho, mu = FluidProperties.get_density(fluid, t), FluidProperties.get_viscosity(fluid, t)
    assert hx.calculate_delta_p(500.0 / 60000.0, rho, mu) == pytest.approx(0.5e5, rel=1e-3)


def test_rated_ua_uses_the_design_inlet_state_not_the_operating_temperature():
    fluid = "iso_vg_46"
    hx = _hx_in(fluid, rated_cooling_kw=30.0, rated_flow_lmin=100.0, design_inlet_temp_c=50.0, medium_temp_c=10.0)
    # Operate at rated flow but 80 °C inlet
    t_op = 353.15
    q = 100.0 / 60000.0
    rho_op, cp_op = FluidProperties.get_density(fluid, t_op), FluidProperties.get_specific_heat(fluid, t_op)
    hx.inlets[0].flow_rate = q
    hx.outlets[0].flow_rate = q
    hx.inlets[0].temperature = t_op
    hx.inlets[0].density = rho_op
    hx.calculate_temperature()

    # Independent rating at the design inlet state
    t_d, tm = 323.15, 283.15
    m_r = q * FluidProperties.get_density(fluid, t_d)
    cp_d = FluidProperties.get_specific_heat(fluid, t_d)
    t_out_d = t_d - 30e3 / (m_r * cp_d)
    ua = -math.log(1.0 - (t_d - t_out_d) / (t_d - tm)) * m_r * cp_d
    ntu = ua / (q * rho_op * cp_op)
    expected = t_op - (1.0 - math.exp(-ntu)) * (t_op - tm)
    assert hx.outlets[0].temperature == pytest.approx(expected, abs=0.01)


@pytest.mark.parametrize("data, expected", [
    pytest.param({"cooler_type": "air_cooled"}, 25.0, id="air_cooled_default_is_25_pct"),
    pytest.param({"cooler_type": "water_cooled"}, 50.0, id="water_cooled_default_is_50_pct"),
    pytest.param({"cooler_type": "air_cooled", "tube_side_share_pct": 60}, 60.0, id="stored_value_is_read"),
    pytest.param({"cooler_type": "air_cooled", "tube_side_share_pct": 0}, 0.0, id="stored_zero_is_kept"),
    pytest.param({"cooler_type": "air_cooled", "tube_side_share_pct": None}, 25.0, id="null_uses_the_default"),
    pytest.param({"cooler_type": "water_cooled", "tube_side_share_pct": ""}, 50.0, id="empty_uses_the_default"),
])
def test_tube_side_share_is_read_from_node_data_and_defaults_by_cooler_type(data, expected):
    assert _hx(data).tube_side_share() * 100.0 == pytest.approx(expected)


@pytest.mark.parametrize("value", [-1, 101])
def test_tube_side_share_outside_0_to_100_is_rejected(value):
    with pytest.raises(ModelInputError):
        _hx({"tube_side_share_pct": value})


def test_all_tube_side_resistance_gives_ua_proportional_to_flow_to_the_0_8():
    hx = _hx({"tube_side_share_pct": 100})
    assert hx.ua_flow_factor(2.0) == pytest.approx(2.0 ** 0.8, rel=1e-12)
    assert hx.ua_flow_factor(0.5) == pytest.approx(0.5 ** 0.8, rel=1e-12)
