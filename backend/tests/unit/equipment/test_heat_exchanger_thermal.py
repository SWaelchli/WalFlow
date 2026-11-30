import math

import pytest

from simulation.fluid_utils import FluidProperties
from simulation.schemas import GlobalSettings
from simulation.equipment.heat_exchanger import HeatExchanger


def test_water_and_air_coolers():
    
    # 1. Water-cooled: cooling process fluid (65C inlet, 40C water medium)
    hx_water = HeatExchanger(
        "Water Cooler", 
        rated_cooling_kw=260.0, 
        rated_flow_lmin=387.0, 
        design_inlet_temp_c=65.0, 
        medium_temp_c=40.0, 
        cooler_type="water_cooled"
    )
    hx_water.global_settings = GlobalSettings(fluid_type="iso_vg_46")
    hx_water.inlets[0].flow_rate = 344.0 / 60000.0
    hx_water.inlets[0].density = 878.0
    hx_water.inlets[0].temperature = 65.0 + 273.15
    hx_water.calculate_temperature()
    
    t_out_water_cooling = hx_water.outlets[0].temperature - 273.15
    assert 40.0 < t_out_water_cooling < 65.0
    
    # 2. Water-cooled: heating process fluid (10C inlet, 40C water medium)
    hx_water_heating = HeatExchanger(
        "Water Heater", 
        rated_cooling_kw=260.0, 
        rated_flow_lmin=387.0, 
        design_inlet_temp_c=65.0, 
        medium_temp_c=40.0, 
        cooler_type="water_cooled"
    )
    hx_water_heating.global_settings = GlobalSettings(fluid_type="iso_vg_46")
    hx_water_heating.inlets[0].flow_rate = 344.0 / 60000.0
    hx_water_heating.inlets[0].density = 878.0
    hx_water_heating.inlets[0].temperature = 10.0 + 273.15
    hx_water_heating.calculate_temperature()
    
    t_out_water_heating = hx_water_heating.outlets[0].temperature - 273.15
    assert 10.0 < t_out_water_heating < 40.0

    # 3. Air-cooled: cooling process fluid (65C inlet, 15C ambient medium)
    hx_air = HeatExchanger(
        "Air Cooler", 
        rated_cooling_kw=260.0, 
        rated_flow_lmin=387.0, 
        design_inlet_temp_c=65.0, 
        cooler_type="air_cooled"
    )
    # Air-cooled should track globalsettings ambient temperature (15C = 288.15K)
    hx_air.global_settings = GlobalSettings(fluid_type="iso_vg_46", ambient_temperature=15.0+273.15)
    hx_air.inlets[0].flow_rate = 344.0 / 60000.0
    hx_air.inlets[0].density = 878.0
    hx_air.inlets[0].temperature = 65.0 + 273.15
    hx_air.calculate_temperature()
    
    t_out_air_cooling = hx_air.outlets[0].temperature - 273.15
    assert 15.0 < t_out_air_cooling < 65.0

    # 4. Air-cooled: heating process fluid (10C inlet, 25C ambient medium)
    hx_air_heating = HeatExchanger(
        "Air Heater", 
        rated_cooling_kw=260.0, 
        rated_flow_lmin=387.0, 
        design_inlet_temp_c=65.0, 
        cooler_type="air_cooled"
    )
    # Ambient = 25C = 298.15K
    hx_air_heating.global_settings = GlobalSettings(fluid_type="iso_vg_46", ambient_temperature=25.0+273.15)
    hx_air_heating.inlets[0].flow_rate = 344.0 / 60000.0
    hx_air_heating.inlets[0].density = 878.0
    hx_air_heating.inlets[0].temperature = 10.0 + 273.15
    hx_air_heating.calculate_temperature()
    
    t_out_air_heating = hx_air_heating.outlets[0].temperature - 273.15
    assert 10.0 < t_out_air_heating < 25.0

@pytest.mark.parametrize("cooler_type, method_kw, design_air_c, ambient_c, expected", [
    pytest.param("air_cooled", {"rating_method": "rated_duty", "rated_cooling_kw": 300.0}, 35.0, 35.0,
                 ("duty_kw", 300.0), id="air_rated_duty_at_site_design_air_temperature"),
    pytest.param("air_cooled", {"rating_method": "design_temps", "design_outlet_temp_c": 40.0}, 35.0, 35.0,
                 ("outlet_c", 40.0), id="air_design_temps_at_site_design_air_temperature"),
    pytest.param("air_cooled", {"rating_method": "rated_duty", "rated_cooling_kw": 300.0}, None, 20.0,
                 ("duty_kw", 300.0), id="air_default_design_air_is_20c"),
    pytest.param("water_cooled", {"rating_method": "rated_duty", "rated_cooling_kw": 300.0, "medium_temp_c": 30.0},
                 35.0, 35.0, ("duty_kw", 300.0), id="water_cooled_ignores_design_air_temperature"),
])
def test_rating_is_reproduced_at_rated_flow_and_design_air_temperature(
        cooler_type, method_kw, design_air_c, ambient_c, expected):
    hx = HeatExchanger("hx", rated_flow_lmin=500.0, design_inlet_temp_c=50.0,
                       cooler_type=cooler_type, **{"medium_temp_c": 10.0, **method_kw})
    if design_air_c is not None:
        hx.design_air_temp_c = design_air_c
    hx.global_settings = GlobalSettings(fluid_type="water", ambient_temperature=ambient_c + 273.15)
    hx.inlets[0].flow_rate = 500.0 / 60000.0
    hx.inlets[0].density = FluidProperties.get_density("water", 323.15)
    hx.inlets[0].temperature = 323.15
    hx.calculate_temperature()

    key, target = expected
    if key == "duty_kw":
        assert hx.actual_duty_kw == pytest.approx(target, rel=1e-3)
    else:
        assert hx.outlets[0].temperature - 273.15 == pytest.approx(target, abs=1e-5)


def test_cooler_sizing_modes():
    
    # 1. Specify Design Temperatures Mode
    # Design: Inlet 65C, target outlet 40C, rated flow 387 L/min, medium water at 10C.
    # At exact design flow rate, the outlet temperature should hit exactly the target (40C)!
    hx_temps = HeatExchanger(
        "Design Temps Cooler",
        rated_flow_lmin=387.0,
        design_inlet_temp_c=65.0,
        design_outlet_temp_c=40.0,
        medium_temp_c=10.0,
        rating_method="design_temps"
    )
    hx_temps.global_settings = GlobalSettings(fluid_type="iso_vg_46")
    hx_temps.inlets[0].flow_rate = 387.0 / 60000.0
    from simulation.fluid_utils import FluidProperties
    hx_temps.inlets[0].density = FluidProperties.get_density("iso_vg_46", 65.0 + 273.15)
    hx_temps.inlets[0].temperature = 65.0 + 273.15
    hx_temps.calculate_temperature()
    
    t_out_actual = hx_temps.outlets[0].temperature - 273.15
    assert abs(t_out_actual - 40.0) < 1e-5
    
    # 2. Specify UA Mode
    # Directly set UA = 2000.0 W/K
    hx_ua = HeatExchanger(
        "UA Direct Cooler",
        rated_flow_lmin=387.0,
        rating_method="ua_direct",
        ua_direct_w_k=2000.0,
        medium_temp_c=10.0
    )
    hx_ua.global_settings = GlobalSettings(fluid_type="iso_vg_46")
    hx_ua.inlets[0].flow_rate = 387.0 / 60000.0
    hx_ua.inlets[0].density = FluidProperties.get_density("iso_vg_46", 65.0 + 273.15)
    hx_ua.inlets[0].temperature = 65.0 + 273.15
    hx_ua.calculate_temperature()
    
    t_out_ua = hx_ua.outlets[0].temperature - 273.15
    assert 10.0 < t_out_ua < 65.0


def _operate(hx, fluid, ratio, t_in_c):
    hx.global_settings = GlobalSettings(fluid_type=fluid, ambient_temperature=293.15)
    q = ratio * hx.rated_flow_lmin / 60000.0
    hx.inlets[0].flow_rate = q
    hx.outlets[0].flow_rate = q
    hx.inlets[0].temperature = t_in_c + 273.15
    hx.inlets[0].density = FluidProperties.get_density(fluid, t_in_c + 273.15)
    hx.calculate_temperature()
    return hx


@pytest.mark.parametrize("cooler_type, share_pct, ratio", [
    pytest.param("air_cooled", 20.0, 0.5, id="air_share_20_half_rated_flow"),
    pytest.param("air_cooled", 20.0, 1.5, id="air_share_20_one_and_half_rated_flow"),
    pytest.param("water_cooled", 80.0, 0.5, id="water_share_80_half_rated_flow"),
])
def test_ua_follows_flow_through_the_tube_side_share_only(cooler_type, share_pct, ratio):
    # Series resistances: 1/UA = (1/UA_r) (x (Q_r/Q)^0.8 + 1 - x), written out here
    fluid, t_d, tm_c, q_kw, rated_lmin = "water", 50.0, 20.0, 100.0, 400.0
    hx = HeatExchanger("hx", rated_cooling_kw=q_kw, rated_flow_lmin=rated_lmin, design_inlet_temp_c=t_d,
                       medium_temp_c=tm_c, cooler_type=cooler_type, design_air_temp_c=tm_c,
                       tube_side_share_pct=share_pct)
    _operate(hx, fluid, ratio, t_d)

    td = t_d + 273.15
    cp = FluidProperties.get_specific_heat(fluid, td)
    m_r = rated_lmin / 60000.0 * FluidProperties.get_density(fluid, td)
    eps_r = q_kw * 1e3 / (m_r * cp * (t_d - tm_c))
    ua_r = -math.log(1.0 - eps_r) * m_r * cp
    x = share_pct / 100.0
    ua = 1.0 / ((1.0 / ua_r) * (x * (1.0 / ratio) ** 0.8 + 1.0 - x))
    eps = 1.0 - math.exp(-ua / (m_r * ratio * cp))
    expected = td - eps * (t_d - tm_c)
    assert hx.outlets[0].temperature == pytest.approx(expected, abs=0.01)


@pytest.mark.parametrize("cooler_type", ["air_cooled", "water_cooled"])
@pytest.mark.parametrize("share_pct", [0.0, 25.0, 100.0])
def test_rated_duty_is_reproduced_for_any_tube_side_share(cooler_type, share_pct):
    hx = HeatExchanger("hx", rated_cooling_kw=100.0, rated_flow_lmin=400.0, design_inlet_temp_c=50.0,
                       medium_temp_c=20.0, cooler_type=cooler_type, design_air_temp_c=20.0,
                       tube_side_share_pct=share_pct)
    _operate(hx, "water", 1.0, 50.0)
    assert hx.actual_duty_kw == pytest.approx(100.0, rel=1e-3)
