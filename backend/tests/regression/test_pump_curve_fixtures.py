"""The pump-chart formulas in the frontend (utils/pumpCurves.js) repeat the pump models. This test pins the
fixture file the frontend test checks against, so a change to either side fails a test. Regenerate with
`WALFLOW_WRITE_FIXTURES=1 pytest tests/test_pump_curve_fixtures.py`."""
from walflow_paths import FRONTEND_SRC
import pytest


import json
import os

from simulation.equipment.centrifugal_pump import CentrifugalPump
from simulation.equipment.volumetric_pump import VolumetricPump

PATH = os.path.join(FRONTEND_SRC, "utils", "pumpCurves.fixtures.json")
FRACTIONS = [0.0, 0.25, 0.5, 0.9, 1.0, 1.2]


def build():
    centrifugal = []
    for flow_lmin, head, rise, rho in ((100.0, 50.0, 20.0, 1000.0), (250.0, 30.0, 15.0, 850.0)):
        pump = CentrifugalPump("c", flow_rated=flow_lmin / 60000.0, head_rated=head, rise_to_shutoff_pct=rise)
        points = [[f * flow_lmin / 60000.0, max(0.0, pump.calculate_delta_p(f * flow_lmin / 60000.0, rho)) / 1e5] for f in FRACTIONS]
        centrifugal.append({"flowRatedLmin": flow_lmin, "headRatedM": head, "risePct": rise, "rho": rho, "points": points})

    volumetric = []
    for flow_lmin, kw, eff, drive in ((100.0, 5.0, 85.0, "fixed_speed"), (100.0, 1.5, 85.0, "vfd_power_limit")):
        pump = VolumetricPump("v", flow_rated=flow_lmin / 60000.0, motor_power=kw * 1000.0, efficiency=eff / 100.0, drive_type=drive)
        points = [[f * flow_lmin / 60000.0, max(0.0, pump.calculate_delta_p(f * flow_lmin / 60000.0, 1000.0)) / 1e5] for f in FRACTIONS]
        volumetric.append({"flowRatedLmin": flow_lmin, "motorPowerKw": kw, "efficiencyPct": eff,
                           "fixedSpeed": drive == "fixed_speed", "points": points})

    # Datasheet curves: Q0 = 0 (Grundfos CR 32-4) and Q0 > 0 (omitted shutoff)
    cr32_4_lmin_m = [
        {"flow_lmin": m3h * 1000.0 / 60.0, "head_m": h}
        for m3h, h in [(0.0, 77.8), (10.0, 74.5), (20.0, 68.0), (30.0, 59.1), (35.0, 53.0), (40.0, 45.0)]
    ]
    omitted_shutoff_lmin_m = [
        {"flow_lmin": 100.0, "head_m": 48.0},
        {"flow_lmin": 200.0, "head_m": 44.0},
        {"flow_lmin": 300.0, "head_m": 36.0},
        {"flow_lmin": 400.0, "head_m": 24.0},
    ]
    centrifugal_datasheet = []
    for label, raw_pts, rho in (
        ("cr32_4_with_shutoff", cr32_4_lmin_m, 998.2),
        ("omitted_shutoff", omitted_shutoff_lmin_m, 860.0),
    ):
        si_pts = [(p["flow_lmin"] / 60000.0, p["head_m"]) for p in raw_pts]
        pump = CentrifugalPump("ds", curve_points=si_pts)
        q_min = si_pts[0][0]
        q_max = si_pts[-1][0]
        sample_qs = sorted({
            -0.25 * q_max,
            0.0,
            *( [0.5 * q_min] if q_min > 0 else [] ),
            *[q for q, _ in si_pts],
            *[(si_pts[i][0] + si_pts[i + 1][0]) * 0.5 for i in range(len(si_pts) - 1)],
            1.15 * q_max,
            1.5 * q_max,
        })
        points = [[q, max(0.0, pump.calculate_delta_p(q, rho)) / 1e5] for q in sample_qs]
        centrifugal_datasheet.append({"label": label, "curvePoints": raw_pts, "rho": rho, "points": points})

    return {"centrifugal": centrifugal, "volumetric": volumetric, "centrifugal_datasheet": centrifugal_datasheet}


def test_pump_curve_fixture_matches_the_backend_models():
    expected = build()
    if os.environ.get("WALFLOW_WRITE_FIXTURES"):
        with open(PATH, "w", encoding="utf-8", newline="\n") as f:
            json.dump(expected, f, indent=2)
            f.write("\n")
    with open(PATH, encoding="utf-8") as f:
        stored = json.load(f)
    assert stored == json.loads(json.dumps(expected))
