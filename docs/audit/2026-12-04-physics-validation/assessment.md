# Validation Cases Beyond Jeppson: Assessment

Date: 2026-12-04. Assesses the Gemini deep-search report [Real-World Systems for WalFlow Validation.md](Real-World%20Systems%20for%20WalFlow%20Validation.md) against WalFlow, and records the source intake for the cases chosen.

Input data and published result tables are copyrighted and are kept in the private reference library (`walflow-references/notes/`, files `JEPPSON-1976.md`, `CRANE-TP410_1988.md`, `CHOPEY-HCEC_2012-4th.md`, `CAMERON-HD_1996-18th.md`). This file cites example and page numbers only.

## 1. Verdict on the report's candidates

| Candidate | Kind of reference | Verdict | Reason |
| :--- | :--- | :--- | :--- |
| AFT Fathom verification cases | Textbook and handbook problems with stated inputs and answers | **Use** | Same kind of reference as Jeppson (already AFT Case 63). Complete inputs, exact answers, tight tolerances. Fits the reference-table pattern of `backend/tests/scenarios/test_literature_networks.py`. |
| EPANET Net 3 | Real network geometry, EPANET results | **Later (roadmap)** | Cross-solver check, a fair second level of validation. Run EPANET with the Darcy-Weisbach option for the reference values (its Hazen-Williams results differ by a few %). Roadmap "Cross-Solver Validation against EPANET". |
| BWCN / C-Town | Real network + SCADA | Not as a test | Compares calibration choices (demands, roughness, H-W conversion) more than the solver. |
| NIST IBAL | Measured lab data | No | Incomplete pipe geometry, 30 % PG not in the fluid library, steady windows cut from a transient. |
| ZeMA hydraulic rig | Measured lab data | No | No pipe dimensions or oil grade; cyclic duty with accumulator, no true steady state. |
| Cranfield PRONTO | Multiphase facility | No | Water-only intervals must be dug out of 1.7 GB by video and log. |
| DHS substation rig | Measured lab data, thermal | No | Temperatures and flows only, no pressure drops. |
| BattLeDIM / L-Town, Zenodo WDN, GraphLeak | Synthetic or benchmark SCADA | Not the datasets | Simulated with leaks (pressure-dependent emitters, not modelled) and added noise. A leak-free steady snapshot of a network is usable as an EPANET cross-check (same roadmap item); L-Town exceeds 500 nodes. |

**Corrections to the report:** WalFlow has no "Custom Fluid". The fluid library (`backend/simulation/fluid_utils.py`) is fixed; it includes Ethylene Glycol 30 %/50 % and Propylene Glycol 50 %, but not 30 % propylene glycol. Water is valid 0–150 °C. `WALFLOW_MAX_NODES = 500` and `WALFLOW_MAX_CASES = 20` are correct.

## 2. AFT cases: source intake

AFT publishes each case's source pages as scanned images; they were read on 2026-12-04. Cameron is now in the reference library (`literature/CAMERON-HD_1996-18th.pdf`) and its pages were checked against the scans; Crane is held as the TP-410M Metric Edition (1999, `literature/CRANE-TP410_1999-410M.pdf`), which carries the same oil examples in SI with its own numbers; the validation rows cite that edition. Chopey is held as the 4th edition (Hicks & Chopey, 2012, `literature/CHOPEY-HCEC_2012-4th.pdf`); its Problems 6.3 and 6.4 match the 1994 scans. Jeppson 1976 is not held, so for it the scans are the working source. Cite the original book and page, not AFT.

| AFT case | Original source | Topic | Inputs complete? | WalFlow fit |
| :--- | :--- | :--- | :--- | :--- |
| 31 | Crane TP-410 (1988), Ex. 4-8, p. 4-4 | Laminar oil, pipe + globe valve | Yes | Good |
| 32 | Crane TP-410, Ex. 4-9, p. 4-5 | Laminar oil, valves, elbow, 50 ft rise | Yes | Good |
| 30 | Crane TP-410, Ex. 4-7, p. 4-4 | Laminar oil, flow from given head | Yes | Good. Crane stops after one trial (118 gpm); the converged answer is ≈ 121 gpm. Test the converged value. |
| 34 | Crane TP-410, Ex. 4-13, p. 4-7 | Turbulent fuel oil, SI | Roughness implied (commercial steel chart) | Good, ±1 % (chart-read f) |
| 56 | Chopey (1994), Ex. 6-3, p. 6-4; 4th ed. (2012) Problem 6.3 | Laminar fuel oil, 30,000 ft | Yes | Good |
| 57 | Chopey, Ex. 6-4, pp. 6-5 ff.; 4th ed. Problem 6.4 | Turbulent kerosene | Yes (chart-read f) | Good, ±2 % |
| 12, 13 | Cameron Hydraulic Data, 18th ed. (1995; 2nd printing 1996 held), Ex. 1–2, p. 1-13 | NPSHA, 68 °F water | Yes | Good. Cameron's NPSHA is an energy balance from the tank surface, i.e. total inlet head, the same basis as WalFlow's NPSHa. |
| 14, 16 | Cameron, Ex. 3 and 5, pp. 1-14 to 1-16 | NPSHA, saturated liquid (212 °F; vacuum at 91.7 °F) | Yes | Good. Also checks that WalFlow's vapour pressure matches saturation. |
| 15 | Cameron, Ex. 4, pp. 1-14 to 1-15 | NPSHA, 350 °F | Yes | **Out of range:** 350 °F = 177 °C, above WalFlow water's 150 °C |
| 26 | Lindeburg, *Mechanical Engineering Review Manual*, 7th ed., Ex. 4.1, p. 4-6 | NPSHA | Not read yet | Later |
| 60 | Jeppson (1976), Example 1, pp. 86–87 | 7-pipe network, pump, PRV active | Yes; **Darcy-Weisbach**, e = 0.02 in | Good. The book's HGL at junction 4 (57.98 ft) is a misprint (≈ 54.95 expected; AFT 54.98). Do not test against it. |
| 66 | Jeppson (1976), Example 2, pp. 88–89 | 14-pipe network, pump, PRV closed (check valve) | Roughness not stated on the pages read; AFT notes one length typo (1000 → 500 ft) | Good once roughness is settled |
| 65 | Jeppson (1976), Problem 12, pp. 110–111 | 10-pipe SI network, 2 PRVs both closed, minor loss K = 10 | Roughness not stated (back-calculated f is near smooth pipe) | Good once roughness is settled. One demand is only legible via the mass balance. |
| 64 | Jeppson (1976), Problem 11, pp. 109–110 | 8-pipe network, pump, PRV active | Yes, but **Hazen-Williams** C 110/120/130 | Loose tolerance only (WalFlow uses Darcy-Weisbach). Jeppson and AFT disagree on the PRV state (active vs failed open). |
| 23 | ANSI/HI 9.6.7 | Pump viscosity correction | – | **Not applicable:** WalFlow does not apply the HI correction (`centrifugal_pump.md`) |
| 37 | Crane, Ex. 4-17 | Crude oil line with HI-corrected pump | – | Not applicable (HI correction) |

The report's statement that the PRV cases use Hazen-Williams is only true for Case 64. Cases 60 and 66 come from the Darcy-Weisbach section of the book.

## 3. Constraints for implementation

- **Fluids:** the oil cases give ρ and μ that do not match a library fluid. Test them at unit level against the pipe friction and fitting loss functions with the source's ρ and μ, as the Jeppson test does with `pipe._friction_dp`. Do not make them `.wlf` examples unless a matching fluid exists.
- **Units:** sources are in US units (in, ft, cfs, gpm, bbl/h, psi, cP); convert in the test, as `test_literature_networks.py` does.
- **Registration:** add `JEPPSON-1976`, `CHOPEY-HCEC` and `CAMERON-HD` to `docs/STANDARDS_REGISTER.md` Part A; `CRANE-TP410` exists, its edition for these examples is 1988.

## 4. Proposed order

1. **Oil friction rows:** done 2026-12-04. Crane TP-410M (1999) Ex. 4-7, 4-8, 4-9, 4-13 and Chopey Ex. 6-3, 6-4 as reference rows in `unit/fluids/test_pipe_friction_oil.py`; WalFlow within 0.9 %. The Crane verification of the same day also removed the reducer's extra wall friction (RED-01).
2. **NPSHA rows:** done 2026-12-04. Cameron Ex. 1, 2, 3, 5 (Cases 12, 13, 14, 16) in `unit/fluids/test_npsh.py`: tank (or vacuum pressure boundary) and suction pipe sized for the 2.92 ft loss; WalFlow within 0.04 ft. Ex. 4 (Case 15) stays out of range.
3. **Jeppson PRV networks:** on the roadmap (0.3.0, "Validation: Jeppson PRV Networks"), after the pump curve from datasheet points (0.2.5) and pipe elevation (0.3.0), which Case 60 needs: its three-point pump curve rises then falls, and its junctions sit at different elevations. Case 60 first (complete, Darcy-Weisbach, PRV active), as an example `.wlf` plus a test next to the existing Jeppson test. Then Case 66 and Case 65, once the roughness is settled. Case 64 with a loose tolerance or not at all.
