"""Pipe friction against an independent Darcy–Weisbach / Colebrook calculation, for oil at two temperatures."""
import math

import pytest

from physics_refs import pipe_dp, reservoir_entry_dp, reservoir_pipe_flow, solve
from simulation.equipment.tank import Tank
from simulation.equipment.pipe import Pipe
from simulation.fluid_utils import FluidProperties

FLUID = "iso_vg_46"
D, L, ROUGH = 0.05, 100.0, 0.000045


def _gravity_flow(temp_c):
    t_k = temp_c + 273.15
    nodes = {
        "t1": Tank("Oil Tank", fluid_level=12.0, temperature=t_k, fluid_type=FLUID),
        "t2": Tank("Return Tank", fluid_level=2.0, temperature=t_k, fluid_type=FLUID),
    }
    pipe = Pipe("Long Pipe", length=L, diameter=D, roughness=ROUGH)
    stats = solve(nodes, [{"source": "t1", "target": "t2", "pipe": pipe}], fluid=FLUID)
    assert stats["success"]
    return pipe, t_k


@pytest.mark.parametrize("temp_c", [20.0, 60.0])
def test_pipe_flow_matches_darcy_colebrook(temp_c):
    pipe, t_k = _gravity_flow(temp_c)
    rho = FluidProperties.get_density(FLUID, t_k)
    mu = FluidProperties.get_viscosity(FLUID, t_k)
    # Oil properties must reach the pipe (the old test silently ran with water)
    assert pipe.inlets[0].viscosity == pytest.approx(mu, rel=1e-3)

    dp_static = rho * 9.81 * (12.0 - 2.0)
    q_ref = reservoir_pipe_flow(dp_static, L, D, ROUGH, rho, mu)
    q = pipe.inlets[0].flow_rate
    # The reference switches abruptly from 64/Re to Colebrook; WalFlow uses the continuous Churchill,
    # which differs by a few percent in the transition band (Re 2000-4000, the 60 °C case)
    tol = 0.01 if temp_c < 40.0 else 0.10
    assert q == pytest.approx(q_ref, rel=tol)
    assert pipe.inlets[0].pressure - pipe.outlets[0].pressure == pytest.approx(reservoir_entry_dp(q, D, rho) + pipe_dp(q, L, D, ROUGH, rho, mu), rel=tol)


def test_warm_oil_flows_more():
    q_cold = _gravity_flow(20.0)[0].inlets[0].flow_rate
    q_warm = _gravity_flow(60.0)[0].inlets[0].flow_rate
    assert q_warm > 1.5 * q_cold  # VG46: ~6.6x lower viscosity at 60 °C, laminar regime


BAR, PSI, FT, INCH = 1.0e5, 6894.757, 0.3048, 0.0254
BBL, GPM = 0.158987, 3.785412e-3 / 60.0  # US oil barrel in m3; US gallon per minute in m3/s
CRANE = "Crane TP-410M, Flow of Fluids, Metric Edition (1999)"
CHOPEY = "Hicks & Chopey (eds.), Handbook of Chemical Engineering Calculations, 4th ed. (2012), Section 6"
_A = lambda d: math.pi * d ** 2 / 4.0  # noqa: E731


@pytest.mark.parametrize("d_m, length_m, q_m3s, rho, mu_pas, expected_pa, tol", [
    # CRANE Ex. 4-7, p. 4-4 (laminar), at the trial v = 1.5 m/s. Crane: Re 1020, f 0.063, pipe K 48.5
    pytest.param(0.0779, 60.0, 1.5 * _A(0.0779), 875.2, 0.100, 48.5 * 875.2 * 1.5 ** 2 / 2.0, 0.01, id="crane_4_7"),
    # CRANE Ex. 4-8, p. 4-4 (laminar). Crane total 0.188 bar with total K 61.89; pipe share K 57.13 / 61.89
    pytest.param(0.2027, 60.0, 600 * BBL / 3600.0, 899.0, 0.450, 0.188 * BAR * 57.13 / 61.89, 0.01, id="crane_4_8"),
    # CRANE Ex. 4-9 (on the Ex. 4-5 page, laminar), 50 + 20 + 15 m. Crane total 3.64 bar includes the 15 m
    # elevation 15 * 899 / 10200 bar; flow part times pipe K / total K 58.54, pipe K = 0.084 * 85 * 1000 / 128.2
    pytest.param(0.1282, 85.0, 2300e-3 / 60.0, 899.0, 0.450,
                 (3.64 - 15 * 899 / 10200.0) * BAR * (0.084 * 85 * 1000 / 128.2) / 58.54, 0.01, id="crane_4_9"),
    # CRANE Ex. 4-13, p. 4-7 (turbulent, f from a chart): nu = 2.7 cSt, published pipe loss 0.665 bar
    pytest.param(0.0525, 30.48, 454.2e-3 / 60.0, 814.0, 2.7e-6 * 814.0, 0.665 * BAR, 0.02, id="crane_4_13"),
    # CHOPEY Problem 6.3 (laminar; 1994 ed. p. 6-4): fuel oil SG 0.850, 75 cP, published 1.17 psi
    pytest.param(22.626 * INCH, 30000 * FT, 500 * GPM, 0.850 * 999.0, 0.075, 1.17 * PSI, 0.01, id="chopey_6_3"),
    # CHOPEY Problem 6.4 (1994 ed. p. 6-5; turbulent, f from a chart): kerosene SG 0.813, 2.4 cP, published 17.3 psi
    pytest.param(6.065 * INCH, 5000 * FT, 500 * BBL / 3600.0, 0.813 * 999.0, 0.0024, 17.3 * PSI, 0.02, id="chopey_6_4"),
])
def test_pipe_friction_matches_published_oil_examples(d_m, length_m, q_m3s, rho, mu_pas, expected_pa, tol):
    """Pipe-only friction loss of oil worked examples in commercial steel (0.045 mm); sources: CRANE and CHOPEY."""
    pipe = Pipe("P", length=length_m, diameter=d_m, roughness=0.000045)
    assert pipe._friction_dp(q_m3s, rho, mu_pas) == pytest.approx(expected_pa, rel=tol)
