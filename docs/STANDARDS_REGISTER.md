# Standards & Literature Register

Every standard, book, paper and textbook principle cited in section 2 of the equipment documents in [backend/simulation/equipment/](../backend/simulation/equipment/), with the status of each claim made from it.

**Origin:** the section 2 references were written by an LLM from memory, not from the documents. Until a claim is checked against the source it is **unverified** and must not be quoted as compliance.

The workflow for checking a source is the `standard-verification` skill ([.claude/skills/standard-verification/SKILL.md](../.claude/skills/standard-verification/SKILL.md)).

## How to read this register

- **Part A, Sources:** one row per source with a stable Ref ID, full citation and the current edition. The edition was checked on the web on 2026-10-23 from publisher, standards-body and reseller listings (bibliographic check only: the text was not read).
- **Part B, Claims:** one row per statement an equipment document makes from a source. A claim is verified against **one named edition** and the clause that supports it. A source can back several claims, and one claim can be backed by several sources.
- **Part C, Verification log:** one dated entry per verification session.

**Claim status**

| Status | Meaning |
| :--- | :--- |
| ⚪ Unverified | LLM-cited; the source has not been read |
| ✅ Verified | The clause supports the claim, and the doc and the code agree with it |
| ⚠️ Deviation | The source was read and the model differs; logged as a finding in `FINDINGS.md` (created when needed, deleted once all findings are closed) |
| ❌ Not in source | The source does not contain the claim; the citation is replaced or removed |
| ➖ Principle | Textbook principle (e.g. Darcy-Weisbach). No edition-specific claim to verify; any coefficient taken from a source needs its own source row |
| 🚩 | Pre-check flag from the bibliographic check: edition superseded, citation moved, applicability doubtful or source not found. Resolve when the source is read |

**Copyright rules for this public repository:** cite the clause, equation, table or figure number and paraphrase. A quote is at most one sentence. Never reproduce tables, figures or coefficient sets from a source. Longer excerpts and working notes live in the private reference library (`walflow-references/notes/`).

## Part A: Sources

### A.1 Standards

| Ref ID | Citation | Current edition (web check 2026-10-23) | Note |
| :--- | :--- | :--- | :--- |
| `API-520-1` | API Standard 520, *Sizing, Selection, and Installation of Pressure-relieving Devices — Part I: Sizing and Selection* | 10th ed., October 2020, Errata 1 (2023) | Read: superseded 7th ed. (January 2000) only, notes 2026-11-25; claims checked against it carry 🚩 until the 10th ed. is read. 7th ed. in the private library, 10th ed. not |
| `API-520-2` | API Standard 520, *… — Part II: Installation* | 7th ed., October 2020 | |
| `API-521` | API Standard 521, *Pressure-relieving and Depressuring Systems* | 7th ed., June 2020 | A reseller lists a newer edition; unconfirmed. Read: superseded 6th ed. (January 2014) and Addendum 1 (2008) to the 5th ed., notes 2026-11-25; claims checked against them carry 🚩 |
| `API-526` | API Standard 526, *Flanged Steel Pressure-relief Valves* | 8th ed., August 2023 | 7th ed. (2017) superseded |
| `API-527` | API Standard 527, *Seat Tightness of Pressure Relief Valves* | 5th ed., July 2020, reaffirmed 2025 | |
| `API-594` | API Standard 594, *Check Valves: Flanged, Lug, Wafer, and Butt-welding* | 9th ed., February 2022 | One reseller lists a 2026 edition; unconfirmed |
| `API-6D` | API Specification 6D, *Specification for Valves* | 25th ed., November 2021 | Title until the 24th ed. (2014): *Specification for Pipeline and Piping Valves* |
| `API-661` | API Standard 661, *Petroleum, Petrochemical, and Natural Gas Industries — Air-cooled Heat Exchangers* | 7th ed., July 2013, reaffirmed 2024 | Read: 7th ed. as reaffirmed 2018 (same text), notes 2026-11-25 |
| `API-674` | API Standard 674, *Positive Displacement Pumps — Reciprocating* | 3rd ed., 2010, errata to November 2025 | |
| `API-676` | API Standard 676, *Positive Displacement Pumps — Rotary* | 4th ed., February 2022 | |
| `ISO-4126-1` | ISO 4126-1, *Safety devices for protection against excessive pressure — Part 1: Safety valves* | ISO 4126-1:2013 + Amd 1:2016 (confirmed 2025) | EN ISO 4126-1:2013 also has A2:2019 (Annex ZA only). Read: EVS-EN ISO 4126-1:2013 + A1:2016 + A2:2019 (English) |
| `ISO-4126-2` | ISO 4126-2, *… — Part 2: Bursting disc safety devices* | ISO 4126-2:2018 | Read: DIN EN ISO 4126-2:2019-08, German version (= EN ISO 4126-2:2019, ISO text without modification). Covers definitions, types, testing and marking; no sizing |
| `ISO-4126-6` | ISO 4126-6, *… — Part 6: Application, selection and installation of bursting disc safety devices* | ISO 4126-6:2014 (confirmed 2022) | Read: DIN EN ISO 4126-6:2014-10, German version (= ISO 4126-6:2014 without modification) |
| `ISO-23251` | ISO 23251, *Petroleum, petrochemical and natural gas industries — Pressure-relieving and depressuring systems* | ISO 23251:2019 (2nd ed.); EN ISO 23251:2020 | |
| `ASME-VIII-1` | ASME Boiler and Pressure Vessel Code, Section VIII, Division 1, *Rules for Construction of Pressure Vessels* | Biennial; read: 2010 edition with 2011a Addenda | 🚩 Cited for UG-127. From the 2021 edition the overpressure protection rules are in Section XIII (`ASME-XIII`, not read). Read 2026-11-25: UG-125, UG-127, UG-134 |
| `ASME-XIII` | ASME Boiler and Pressure Vessel Code, Section XIII, *Rules for Overpressure Protection* | 2025 edition (first issued 2021) | Not cited yet; likely replacement for `ASME-VIII-1` UG-127 |
| `ISO-5167-1` | ISO 5167-1, *Measurement of fluid flow by means of pressure differential devices inserted in circular cross-section conduits running full — Part 1: General principles and requirements* | ISO 5167-1:2022, supersedes 2003 | Read: EVS-EN ISO 5167-1:2022 (identical text) |
| `ISO-5167-2` | ISO 5167-2, *… — Part 2: Orifice plates* | ISO 5167-2:2022 (published 2022-06), supersedes 2003 | Read: EVS-EN ISO 5167-2:2022 (identical text) |
| `ASME-MFC-3M` | ASME MFC-3M, *Measurement of Fluid Flow in Pipes Using Orifice, Nozzle, and Venturi* | MFC-3M-2004 incl. MFC-3Ma-2007, reaffirmed 2025 | Cited as a future option only |
| `IEC-60534-2-1` | IEC 60534-2-1, *Industrial-process control valves — Part 2-1: Flow capacity — Sizing equations for fluid flow under installed conditions* | Ed. 2.0, 2011, corrigendum 2015 | Read: DIN EN 60534-2-1:2012-01 (German, = EN 60534-2-1:2011) + Berichtigung 1:2015-11 (= IEC Cor.:2015, Annex E Ex. 3-4 only) |
| `IEC-60534-2-4` | IEC 60534-2-4, *Industrial-process control valves — Part 2-4: Flow capacity — Inherent flow characteristics and rangeability* | Ed. 2.0, 2009 | |
| `ISA-75.01.01` | ANSI/ISA-75.01.01 (60534-2-1 MOD), *Industrial-Process Control Valves — Part 2-1: Flow capacity — Sizing equations for fluid flow under installed conditions* | 2012 | US adoption of `IEC-60534-2-1` |
| `ISA-75.11.01` | ANSI/ISA-75.11.01, *Inherent Flow Characteristic and Rangeability of Control Valves* | 2013 | |
| `ISA-5.1` | ANSI/ISA-5.1, *Instrumentation and Control Symbols and Identification* | 2024 | 2022 edition historical |
| `ISO-9906` | ISO 9906, *Rotodynamic pumps — Hydraulic performance acceptance tests — Grades 1, 2 and 3* | ISO 9906:2012 | Read: DIN EN ISO 9906:2013-03, English translation (= EN ISO 9906:2012, ISO text without modification) |
| `HI-14.6` | ANSI/HI 14.6, *Rotodynamic Pumps for Hydraulic Performance Acceptance Tests* | 2022 | |
| `HI-9.6.1` | ANSI/HI 9.6.1, *Rotodynamic Pumps Guideline for NPSH Margin* | 2024 | 2024 changed the margin basis from NPSH3 to NPSHR. 🚩 Rotodynamic pumps only, but also cited for the volumetric pump |
| `HI-3.1-3.5` | ANSI/HI 3.1-3.5, *Rotary Pumps for Nomenclature, Definitions, Application, and Operation* | 2021 | |
| `ISO-3968` | ISO 3968, *Hydraulic fluid power — Filters — Evaluation of differential pressure versus flow* | ISO 3968:2017 (confirmed 2023) | |
| `ISO-16889` | ISO 16889, *Hydraulic fluid power — Filters — Multi-pass method for evaluating filtration performance of a filter element* | ISO 16889:2022 | |
| `EN-334` | EN 334, *Gas pressure regulators for inlet pressures up to 10 MPa (100 bar)* | EN 334:2019+A1:2024 | 🚩 Fuel-gas regulators; WalFlow models liquids |
| `TEMA` | Tubular Exchanger Manufacturers Association, *Standards of the Tubular Exchanger Manufacturers Association* | 11th ed., 2024 (online only); 10th ed., 2019 | |
| `ASME-B16.9` | ASME B16.9, *Factory-Made Wrought Buttwelding Fittings* | 2024 | Geometry catalogue only |
| `ASME-B36.10M` | ASME B36.10M, *Welded and Seamless Wrought Steel Pipe* | Newest confirmed: 2015; a later edition is likely | Geometry catalogue only |
| `ASME-B36.19M` | ASME B36.19M, *Stainless Steel Pipe* | 2018 (one listing) | Geometry catalogue only |
| `EN-10253-2` | EN 10253-2, *Butt-welding pipe fittings — Part 2: Non alloy and ferritic alloy steels with specific inspection requirements* | EN 10253-2:2021 (+A1:2025 in one listing) | Geometry catalogue only |
| `EN-10220` | EN 10220, *Seamless and welded steel tubes — Dimensions and masses per unit length* | 2002; current status unconfirmed | Geometry catalogue only |
| `EN-ISO-1127` | EN ISO 1127, *Stainless steel tubes — Dimensions, tolerances and conventional masses per unit length* | ISO 1127:1992 / EN ISO 1127:1996; current status unconfirmed | Geometry catalogue only |

### A.2 Literature

| Ref ID | Citation | Note |
| :--- | :--- | :--- |
| `CRANE-TP410` | Crane Co., *Flow of Fluids Through Valves, Fittings, and Pipe*, Technical Paper No. 410. Edition to be fixed when read; newest confirmed: 2018 U.S. edition | Later editions (2021, 80th anniversary) announced, unconfirmed. 🚩 Page numbers such as A-26 and A-29 change between editions |
| `IDELCHIK` | Idelchik, I.E., *Handbook of Hydraulic Resistance*, 4th ed., Begell House, 2007/2008, ISBN 978-1-56700-251-5 | 3rd ed.: Begell House / CRC, 1994. Diagram numbers differ between editions |
| `MILLER` | Miller, D.S., *Internal Flow Systems*, 2nd ed., BHRA (Information Services), Cranfield, 1990, ISBN 0-947711-77-5 | |
| `GULICH` | Gülich, J.F., *Centrifugal Pumps*, 4th ed., Springer, Cham, 2020, ISBN 978-3-030-14787-7, doi:10.1007/978-3-030-14788-4 | |
| `KAYS-LONDON` | Kays, W.M., London, A.L., *Compact Heat Exchangers*, 3rd ed., McGraw-Hill, New York, 1984 | |
| `KROGER` | Kröger, D.G., *Air-cooled Heat Exchangers and Cooling Towers: Thermal-flow Performance Evaluation and Design*, Vol. 1, PennWell, Tulsa, 2004, ISBN 978-0-87814-896-4 | 🚩 Cited from memory for typical air cooler resistance shares; not read |
| `HEDH` | Hewitt, G.F. (ed.), *Heat Exchanger Design Handbook* (HEDH), Begell House | 🚩 Edition and section to be fixed when read |
| `INCROPERA` | Bergman, T.L., Lavine, A.S., Incropera, F.P., DeWitt, D.P., *Fundamentals of Heat and Mass Transfer*, 8th ed., Wiley, 2017, ISBN 978-1-118-98917-3 | The docs cite "Incropera & DeWitt" (authors of the editions before 2011) |
| `CHURCHILL-1977` | Churchill, S.W. (1977). Friction-factor equation spans all fluid-flow regimes. *Chemical Engineering*, 84(24), 91–92 | Read: a 2-page reprint marked "Originally published November 7, 1977" (reprint pp. 94–95; volume, issue and original pages not printed on it) |
| `COLEBROOK-1939` | Colebrook, C.F. (1939). Turbulent flow in pipes, with particular reference to the transition region between the smooth and rough pipe laws. *Journal of the Institution of Civil Engineers*, 11(4), 133–156 | Start page consistent across sources; end page unconfirmed |
| `JEPPSON-1974` | Jeppson, R.W. (1974). *Steady Flow Analysis of Pipe Networks: An Instructional Manual*. Utah Water Research Laboratory, Utah State University, Reports, Paper 300 | Worked network examples for validation, no equipment claims. The 7-pipe network of Ch. V, problems 1–3 (pp. 47–48), is AFT Fathom Verification Case 63, which AFT cites from Jeppson, *Analysis of Flow in Pipe Networks*, Ann Arbor Science, 1976, p. 94. The 48-pipe network of Ch. VI, problem 3 (pp. 70–71), is a second example. Read: Utah State University, September 1974 (DigitalCommons@USU PDF revised 2023-03-27), `literature/JEPPSON-1974.pdf`, notes 2026-10-26 |
| `FISCHER-1992` | Fischer, A. (1992). A special Newton-type optimization method. *Optimization*, 24(3–4), 269–284 | |
| `DITTUS-BOELTER-1930` | Dittus, F.W., Boelter, L.M.K. (1930). Heat transfer in automobile radiators of the tubular type. *University of California Publications in Engineering*, 2(13), 443–461. Reprinted in *Int. Commun. Heat Mass Transfer*, 12(1), 3–22 (1985) | 🚩 The common form $\mathrm{Nu} = 0.023\,\mathrm{Re}^{0.8}\mathrm{Pr}^n$ is often attributed to McAdams rather than to this paper; check the attribution |
| `WUEST-1954` | Wuest, W. (1954): cited for the laminar discharge coefficient $C_d \approx 0.2\sqrt{\mathrm{Re}}$ | 🚩 Not found by the web check: title and journal unknown. Do not rely on it until it is identified |

### A.3 Principles

Textbook relations with no edition-specific content. They need no verification unless a coefficient or limit is taken from a source.

| Ref ID | Principle |
| :--- | :--- |
| `DARCY-WEISBACH` | Darcy-Weisbach pressure-loss equation |
| `HAGEN-POISEUILLE` | Hagen-Poiseuille laminar law |
| `DARCY-FORCHHEIMER` | Darcy-Forchheimer law for porous media |
| `AFFINITY-LAWS` | Pump affinity laws |
| `EPS-NTU` | Effectiveness-NTU method |
| `MASS-ENERGY` | Conservation of mass and enthalpy at a junction; hydrostatics $P = P_{\text{atm}} + \rho g h$ |
| `GLOBAL-GRADIENT` | Newton-Raphson network formulation with node pressures and edge flows solved together |

## Part B: Claims

Doc § is section 2 of the equipment document. "Verified against" names the exact edition read and "Clause" the location in it.

| Claim | Doc | Claim as the doc states it | Ref ID | Status | Verified against | Clause | Date | Note / finding |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| CR-01 | calibrated_restriction | Orifice flow equation for the equivalent orifice | `ISO-5167-1`, `ISO-5167-2` | ✅ | ISO 5167-1:2022, ISO 5167-2:2022 | 5167-1 §5.1 F(1); 5167-2 F(1) | 2026-10-23 | Form of the equation only ($\varepsilon = 1$); $C_d$ is WalFlow's own (CR-03), not Formula (4) |
| CR-02 | calibrated_restriction | Permanent pressure loss ratio, §5.4 Formula (7) with the model's $C_d$ | `ISO-5167-2` | ✅ | ISO 5167-2:2022 | §5.4 F(7) | 2026-10-23 | The code uses F(7) (was $1-\beta^2$, within ±2.5 % of F(7) for β 0.2-0.75). Was ❌ |
| CR-03 | calibrated_restriction | Laminar discharge coefficient $C_d \approx 0.2\sqrt{\mathrm{Re}}$ of small orifices | `WUEST-1954`, `IDELCHIK` | ⚪ 🚩 | | | | `WUEST-1954` not found |
| CR-04 | calibrated_restriction | Laminar law $\Delta P \propto \mu Q$ | `HAGEN-POISEUILLE` | ➖ | | | | |
| CR-05 | calibrated_restriction | Resistance coefficient $K$ for the quadratic law | `CRANE-TP410` | ⚪ | | | | |
| CP-01 | centrifugal_pump | Affinity laws $Q \propto n$, $H \propto n^2$ for the relief-analysis speed ramp | `AFFINITY-LAWS` | ➖ | | | | Also stated in ISO 9906:2012 §6.1.1 Eq. (27)-(28) for translating test results, within 50-120 % of rated speed; the relief ramp goes below that |
| CP-02 | centrifugal_pump | Definitions of rated flow, rated head, shutoff head and pump efficiency | `ISO-9906`, `HI-14.6` | ✅ | ISO 9906:2012 | §3.2.15 Eq. (11), §3.2.26 Eq. (15), §3.2.29 Eq. (16), §4.1-4.2 | 2026-11-24 | Rated flow and head = guarantee point $Q_G$, $H_G$ at rated speed; head is the pump total head incl. velocity heads (solver nodes at total pressure); shaft power $\lvert Q\rvert\Delta P_{\text{total}}/\eta$ = Eq. (15)-(16), $\eta$ excludes the driver. Shutoff head is not defined in ISO 9906: the model's own curve parameter $H_0 = H_r(1 + r/100)$. `HI-14.6` not read |
| CP-03 | centrifugal_pump | NPSHa compared with NPSHr plus a user margin | `HI-9.6.1` | ⚪ | | | | 2024 edition: margin on NPSHR, not NPSH3. The NPSHa formula agrees with ISO 9906:2012 §3.2.20 Eq. (13) with $z_D = 0$; ISO 9906 defines NPSHA, NPSHR and NPSH3 (§3.2.21-3.2.23), not the margin |
| CP-04 | centrifugal_pump | Quadratic head curve and locked-rotor resistance as an engineering approximation | `GULICH` | ⚪ | | | | |
| CV-01 | check_valve | Liquid Cv equation for the open valve loss | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | K_Cv = 1.732e9 is Eq. (1) inverted with N1 = 8.65e-2 (−0.1 %, N1 rounding); Annex E Ex. 1 reproduced (459.5 vs 460 kPa). Choked flow (§6.2) and $F_P$ (§8) not modelled; IEC scope is control valves (§1): verifies the equation form only |
| CV-02 | check_valve | Cracking pressure and non-return function of check valves | `API-594`, `API-6D` | ⚪ | | | | |
| CV-03 | check_valve | Fischer-Burmeister function for complementarity problems | `FISCHER-1992` | ⚪ | | | | |
| CVO-01 | check_valve_orifice | Liquid Cv equation for the open seat | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | Same as CV-01; IEC scope is control valves (§1): verifies the equation form only |
| CVO-02 | check_valve_orifice | Orifice equation and permanent loss ratio (Formula (7)) for the bypass | `ISO-5167-1`, `ISO-5167-2` | ✅ | ISO 5167-1:2022, ISO 5167-2:2022 | F(1); §5.4 F(7) | 2026-10-23 | Equation ✅ as CR-01; loss ratio F(7). Was ❌ |
| CVO-03 | check_valve_orifice | Cracking pressure of check valves | `API-594` | ⚪ | | | | |
| FLT-01 | filter | Datasheet drop at a rated flow in a reference fluid | `ISO-3968` | ⚪ | | | | |
| FLT-02 | filter | Terminal differential pressure as the change-out point | `ISO-16889` | ⚪ | | | | |
| FLT-03 | filter | Quadratic (inertial) plus linear (viscous) porous-media law | `DARCY-FORCHHEIMER` | ➖ | | | | |
| HX-01 | heat_exchanger | Effectiveness-NTU method, limit $C_{\min}/C_{\max} \to 0$ | `KAYS-LONDON`, `INCROPERA`, `EPS-NTU` | ⚪ | | | | |
| HX-02 | heat_exchanger | Flow scaling of the tube-side film coefficient with $\mathrm{Re}^{0.8}$ (turbulent) | `DITTUS-BOELTER-1930` | ⚪ 🚩 | | | | Attribution, see A.2 |
| HX-03 | heat_exchanger | Background for rated duty, design temperatures and allowable pressure drop | `API-661`, `TEMA` | ✅ 🚩 | API Std 661, 7th ed. (2013, R2018) | Annex B data sheet, §7.1.3, §7.2.1.6, A.3.9, A.3.10.2, Annex C, §10.4 | 2026-11-25 | The data sheet rates the duty with process temperatures in/out, flow and allowable pressure drop, as the model's rated duty, design temperatures and rated drop. The air cooler is rated at the design dry-bulb air inlet temperature from site data (A.3.9), as the model's `design_air_temp_c` (default 20 °C, stated). API 661 prescribes no thermal rating method, air-side correlation or air outlet temperature rule (only an effective MTD line on the data sheet; performance tests to ASME PTC 30, §10.4), so the ε-NTU model with an infinite-capacity air side is a model choice; air flow and temperature rise, airflow control (§7.2.1.6, Annex C), recirculation (A.3.10.2), fouling and tube velocity are stated as not modelled in the doc. 🚩 `TEMA` not read |
| HX-04 | heat_exchanger | UA from film resistances in series, only the tube-side film following the process flow; default tube-side share 25 % air-cooled, 50 % water-cooled | `KROGER`, `HEDH` | ⚪ 🚩 | | | | Defaults cited from memory, sources not in the reference library |
| LCV-01 | linear_control_valve | Incompressible sizing equation (Cv definition) | `IEC-60534-2-1`, `ISA-75.01.01` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | K_Cv = 1.732e9 is Eq. (1) inverted with N1 = 8.65e-2 (−0.1 %, N1 rounding); Annex E Ex. 1 reproduced (459.5 vs 460 kPa). Choked flow (§6.2) and $F_P$ (§8) not modelled |
| LCV-02 | linear_control_valve | Valve Reynolds number and Reynolds number factor $F_R$ | `IEC-60534-2-1`, `ISA-75.01.01` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §9 Eq. (23), Annex A Eq. (A.1), (A.6)-(A.8b), Tab. 1 | 2026-10-23 | Annex A implemented as written (Cv constants of Tab. 1); valve taken as line-size (A.4), $d = D$ = connected pipe bore. Deliberate deviation, stated in the doc, only where (A.7) starts below (A.6) ($n$ ≲ 1.2 with $F_L$ 0.9): no downward jump at Re_V = 10, and $F_R$ grows at most as Re_V^0.75 so Δp never falls with rising Q; Δp up to +20 % ($F_L$ 0.9) / +43 % ($F_L$ 0.98) within scope, Re_V ≈ 10-40. Was ⚠️ (smooth $F_R$ ≥ 0.5) |
| LCV-04 | linear_control_valve | Default $F_L$ = 0.9, $F_d$ = 0.46 (globe single port, contoured plug, flow to open) | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 | Tab. D.2 | 2026-10-23 | Typical values; the standard defers to manufacturer data. Full-travel values used at every opening. The 28 rows with a numeric $F_d$ (English IEC terms) seed the built-in valve style catalogue (`services/valve_style_defaults.py`), checked against the DIN EN copy; tapered needle and multistage rows left out. Publishing the coefficient table in the public repo was approved by the user (exception to the copyright rule of the verification skill) |
| LCV-03 | linear_control_valve | Linear inherent characteristic | `ISA-75.11.01`, `IEC-60534-2-4` | ⚪ | | | | |
| REG-01 | linear_regulator | Liquid Cv equation | `IEC-60534-2-1`, `ISA-75.01.01` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | Same as LCV-01 |
| REG-02 | linear_regulator | Linear inherent characteristic | `ISA-75.11.01` | ⚪ | | | | Same clause as LCV-03 |
| REG-03 | linear_regulator | Lock-up: closed tight at zero demand | `EN-334` | ⚪ 🚩 | | | | `EN-334` covers fuel-gas regulators |
| REG-04 | linear_regulator | Reynolds number factor $F_R$ and default $F_L$, $F_d$ | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §9 Eq. (23), Annex A, Tab. D.2 | 2026-11-23 | Same as LCV-02 and LCV-04; IEC 60534 is written for control valves, applied to the self-acting regulator with the same liquid equations. Lock-up (REG-03) bypasses the Cv equation |
| ORI-01 | orifice | Reader-Harris/Gallagher discharge coefficient | `ISO-5167-2` | ✅ | ISO 5167-2:2022 | §5.3.2.1 F(4) | 2026-10-23 | Corner tappings ($L_1 = L_2' = 0$), incl. the $D < 71.12$ mm term |
| ORI-02 | orifice | Permanent pressure loss, §5.4 Formula (7) | `ISO-5167-2` | ✅ | ISO 5167-2:2022 | §5.4.1 F(7) | 2026-10-23 | Evaluated with $C_d$, not $C_m$ |
| ORI-03 | orifice | Validity $\beta \in [0.1, 0.75]$, $d \ge 12.5$ mm, $50 \le D \le 1000$ mm | `ISO-5167-2` | ✅ | ISO 5167-2:2022 | §5.3.1 | 2026-10-23 | Geometry limits ✅. Reynolds limit $16\,000\beta^2$ for β > 0.56 (was a flat 16 000). Roughness limits (Tables 1, 2) not modelled |
| ORI-04 | orifice | General principles and requirements | `ISO-5167-1` | ✅ | ISO 5167-1:2022 | §5.1 F(1), §6.3 | 2026-10-23 | Tap Δp is F(1) inverted with $\varepsilon = 1$. Steady, single-phase flow (§6.3) consistent; cavitation (§6.3.2) not checked |
| PIPE-01 | pipe | Friction pressure drop | `DARCY-WEISBACH` | ➖ | | | | |
| PIPE-02 | pipe | One continuous friction-factor expression for laminar, transition and turbulent flow | `CHURCHILL-1977` | ✅ | Churchill (1977), reprint | Eq. (5), (18) | 2026-11-24 | Code = 8 × Eq. (18) (Darcy, Eq. (5)), all constants; 64/Re below Re = 10 equals Eq. (18) there. Colebrook within 2 % for Re ≥ 10⁴, up to 3 % at Re = 4000. No worked example in the source |
| PIPE-03 | pipe | Turbulent limit reproduced by Churchill; independent reference in the tests | `COLEBROOK-1939` | ⚪ | | | | |
| PIPE-04 | pipe | Sharp-edged pipe entrance $K = 0.5$ (A-29) | `CRANE-TP410` | ⚪ 🚩 | | | | Page number depends on the edition |
| PSV-01 | pressure_safety_valve | Set pressure (gauge) | `API-520-1`, `ISO-4126-1` | ✅ | ISO 4126-1:2013 + Amd 1:2016 | §3.5, §3.9 | 2026-11-24 | Gauge pressure at the valve inlet; the conventional valve's CDTP with back-pressure correction matches §3.9. API RP 520 Part I, 7th ed. (2000) §1.2.3.3 a agrees (10th ed. not read) |
| PSV-02 | pressure_safety_valve | 10 % overpressure for liquid service | `API-520-1`, `ISO-4126-1` | ✅ | ISO 4126-1:2013 + Amd 1:2016 | §3.7, §7.2.1 c) | 2026-11-24 | ISO limit for all fluids: 10 % of set or 0.1 bar, whichever is greater. The model uses 10 % (floor 10 mbar): equal above 1 bar(g), within the limit and conservative for the capacity check below. API RP 520 Part I, 7th ed. (2000) §2.2.1.2.4, §3.8.1.1 agrees: certified liquid capacity at 10 % overpressure; no absolute floor (10th ed. not read) |
| PSV-03 | pressure_safety_valve | Blowdown and reseat pressure | `API-520-1`, `ISO-4126-1` | ✅ | ISO 4126-1:2013 + Amd 1:2016 | §3.8, §3.15, §7.2.1 d) | 2026-11-24 | Reseat = set · (1 − blowdown); default 7 % inside the ISO liquid range (2.5-20 % or 0.6 bar). The input accepts the physical range 0-100 % and warns outside the ISO liquid range (§7.2.1 d), converted to % of the opening threshold, the spring setting of a conventional valve). API RP 520 Part I, 7th ed. (2000) §1.2.3.3 l agrees on the definition and gives no liquid limit (10th ed. not read) |
| PSV-04 | pressure_safety_valve | Cold differential test pressure (CDTP) of conventional valves | `API-520-1` | ✅ 🚩 | API RP 520 Part I, 7th ed. (2000) | §1.2.3.3 b, §3.4.3 | 2026-11-25 | CDTP = set − constant superimposed back pressure for a conventional valve; balanced valve uncorrected: as the model. Temperature correction (§3.4.2) and the 0.01 bar(g) floor are not from the source. 🚩 10th ed. not read |
| PSV-05 | pressure_safety_valve | Built-up backpressure of conventional valves at most 10 % of set | `API-520-1`, `API-520-2`, `API-521` | ✅ 🚩 | API RP 520 Part I, 7th ed. (2000); API Std 521, 6th ed. (2014) | 520-1 §3.3.3.1.3; 521 §4.9.4.3, §5.5.2 | 2026-11-25 | Limit ✅: conventional valve at 10 % allowable overpressure, built-up back pressure at most 10 % of set (520-1); 521 §5.5.2 sizes the manifold to that limit. Basis ✅: 521 §4.9.4.3 takes all valves of one contingency as flowing together, with any back pressure rise from the contingency as built-up; the model takes superimposed as the outlet with no automatic relief device relieving (devices the user forced open stay open as permanent sources), so flow from valves that opened earlier into the same header is built-up. `API-520-1` added as source. 🚩 520-1 10th ed., 521 7th ed. and `API-520-2` not read |
| PSV-06 | pressure_safety_valve | Balanced bellows valves usable up to about 50 % of set | `API-520-1`, `API-520-2`, `API-521` | ✅ 🚩 | API RP 520 Part I, 7th ed. (2000); API Std 521, 6th ed. (2014) | 520-1 §3.3.3.2.1, §3.3.3.3; 521 §5.5.2 | 2026-11-25 | Balanced valves typically usable up to about 50 % of set in total back pressure (superimposed + built-up), as the model's limit on total; pilot valves: lift not affected by back pressure, as the model (no limit). 521 §5.5.2: balanced valve capacity begins to fall at 30-50 % of set; capacity correction $K_w$ (520-1 Fig. 31) not modelled, stated in relief_device.md. `API-520-1` added as source. 🚩 520-1 10th ed., 521 7th ed. and `API-520-2` not read |
| PSV-07 | pressure_safety_valve | Orifice designations, which the Cv stands in for | `API-526` | ⚪ | | | | |
| PSV-08 | pressure_safety_valve | Seat tightness: the closed valve passes no flow | `API-527` | ⚪ | | | | API 527 sets allowable leakage rates; zero flow is an idealisation |
| PSV-09 | pressure_safety_valve | Liquid Cv equation for the open valve loss | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | Same as LCV-01; IEC scope is control valves (§1): verifies the equation form only; PSV capacity is rated by $K_d$ and area (API 520) |
| RED-01 | reducer | Gradual contraction and enlargement loss coefficients, referenced to the small bore (A-26) | `CRANE-TP410` | ⚪ 🚩 | | | | Page number depends on the edition |
| RED-02 | reducer | Background for conical contractions and diffusers | `IDELCHIK`, `MILLER` | ⚪ | | | | |
| RED-03 | reducer | Darcy friction factor for the transition wall friction | `CHURCHILL-1977` | ✅ | Churchill (1977), reprint | Eq. (5), (18) | 2026-11-24 | Same as PIPE-02 |
| RED-04 | reducer | Reducer and pipe dimensions (geometry only) | `ASME-B16.9`, `ASME-B36.10M`, `ASME-B36.19M` | ⚪ | | | | Catalogue data, not hydraulics |
| RED-05 | reducer | Reducer and pipe dimensions (geometry only) | `EN-10253-2`, `EN-10220`, `EN-ISO-1127` | ⚪ | | | | Catalogue data, not hydraulics |
| RLF-01 | relief_device | Gauge set pressure, 10 % overpressure at rated capacity for liquid, blowdown, reseat | `API-520-1`, `ISO-4126-1` | ✅ | ISO 4126-1:2013 + Amd 1:2016 | §3.5, §3.7, §3.8, §3.15, §7.2.1 | 2026-11-24 | As PSV-01..03; API RP 520 Part I, 7th ed. (2000) agrees (10th ed. not read) |
| RLF-02 | relief_device | Relieved pressure, accumulation and overpressure scenarios | `API-521`, `ISO-23251` | ✅ 🚩 | API Std 521, 6th ed. (2014); ASME VIII-1, 2010 + 2011a Addenda | 521 §3.1.1, §4.3.1, §4.4.2, Table 1, §4.9.4; UG-125(c) | 2026-11-25 | Accumulation is the rise above MAWP (521 §3.1.1), limited to 10 % or 3 psi for one device, 16 % or 4 psi for several, 21 % for fire (UG-125(c)); WalFlow has no MAWP and reports pressures, not accumulation. Closed outlet (§4.4.2): liquid relief rate = maximum pump-in rate, friction in the connecting line counts (§4.4.2.4): the unmitigated, relieved and ramped solves. Staggered set pressures, higher valves open only when needed (§4.9.4.2): the sequential release. Dynamic simulation (§4.3.3) not modelled (steady state). Multi-valve back pressure basis: see PSV-05. 🚩 7th ed. and `ISO-23251` not read |
| RLF-03 | relief_device | Bursting discs: burst pressure, open after burst | `ISO-4126-2`, `ASME-VIII-1` | ✅ 🚩 | ISO 4126-2:2018; ASME VIII-1, 2010 + 2011a Addenda | §3.1, §3.10; UG-127 | 2026-11-25 | Non-reclosing ✅ (§3.1). Burst pressure ✅: the model bursts on the inlet − outlet differential, as ISO defines it (§3.10); API RP 520 Part I 7th ed. §1.2.3.3 c agrees. ASME (2010) UG-127 fn. 46 says 'actuated by inlet static pressure' without addressing back pressure; fn. 53 and the UG-134 note warn that back pressure on the vent side raises the burst pressure, consistent with ISO. 🚩 `ASME-XIII` (current home of the rules) not read |
| RCV-01 | remote_control_valve | Liquid Cv equation | `IEC-60534-2-1`, `ISA-75.01.01` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | Same as LCV-01 |
| RCV-02 | remote_control_valve | PC → PCV loop notation | `ISA-5.1` | ⚪ | | | | Notation only; the controller is an idealisation |
| RCV-03 | remote_control_valve | Reynolds number factor $F_R$ and default $F_L$, $F_d$ | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §9 Eq. (23), Annex A, Tab. D.2 | 2026-10-23 | Same as LCV-02 and LCV-04 |
| RD-01 | rupture_disc | Burst pressure, application and sizing of bursting discs | `ISO-4126-2`, `ISO-4126-6` | ✅ | ISO 4126-2:2018; ISO 4126-6:2014 | 4126-2 §3.1, §3.10, §12; 4126-6 §3.21, §6.1.2, §6.2, Annex C | 2026-11-25 | Burst pressure is the inlet − outlet differential (§3.10), as in the model (10 bar disc, outlet 3 bar(g): bursts at 13 bar(g)); rated at burst differential + 10 %. Burst tolerance and coincident temperature (§3.11-3.15) not modelled, stated in the doc. ISO 4126-6 §3.21 and §6.1.2 and API RP 520 Part I 7th ed. §1.2.3.3 c confirm the differential basis. Sizing ✅: the open disc is a Cv or orifice resistance in the system solve, the extended method of Annex C (C.3.1.2); $K_R$ not modelled, stated in the doc |
| RD-02 | rupture_disc | Rupture disc devices (UG-127) | `ASME-VIII-1` | ✅ 🚩 | ASME VIII-1, 2010 + 2011a Addenda | UG-125(c), UG-127(a), UG-134(e) | 2026-11-25 | Disc as sole relieving device (UG-127(a)(3)); capacity by the flow resistance method (UG-127(a)(2)(a)(2), system resistance with certified $K_R$, × 0.90): the network solve, $K_R$ and 0.90 not applied, stated in the doc; burst tolerance ±2 psi / ±5 % (UG-127(a)(1), UG-134(e)) not modelled, stated. Burst basis: see RLF-03. 🚩 Rules moved to `ASME-XIII` from 2021, not read |
| RD-03 | rupture_disc | 10 % overpressure for liquid relief capacity | `API-520-1` | ✅ 🚩 | API RP 520 Part I, 7th ed. (2000) | Fig. 26, §3.11.1.2 | 2026-11-25 | Single disc: relieving pressure up to 110 % of MAWP with burst ≤ MAWP; the model rates at 110 % of burst, equal when burst = MAWP (no MAWP in WalFlow). Multiple (116 %) and fire (121 %) cases not modelled. 🚩 10th ed. not read |
| RD-04 | rupture_disc | Flow resistance method ($K_R$) for discs | `API-520-1` | ✅ 🚩 | API RP 520 Part I, 7th ed. (2000) | §3.11.1.3 | 2026-11-25 | The method sizes by total system resistance; the network solve with the disc as a Cv or orifice resistance is this approach. Not applied: manufacturer $K_R$ (stated) and the 0.90 capacity factor of §3.11.1.3.1, so utilisation is up to about 11 % higher than against API's derated capacity (now stated in the doc). 🚩 10th ed. not read |
| RD-05 | rupture_disc | Orifice flow equation for the reduced bore | `ISO-5167-2` | ✅ | ISO 5167-2:2022 | F(1) | 2026-10-23 | As CR-01; permanent loss ratio F(7) |
| RD-06 | rupture_disc | Liquid Cv equation for the full bore | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | Same as LCV-01; IEC scope is control valves (§1): verifies the equation form only |
| TCV-01 | three_way_tcv | Liquid Cv equation per path | `IEC-60534-2-1`, `ISA-75.01.01` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §6.1 Eq. (1), Tab. 1 | 2026-10-23 | Same as LCV-01 |
| TCV-02 | three_way_tcv | Linear complementary characteristic of a 3-way mixing valve | `ISA-75.11.01` | ⚪ | | | | |
| TCV-03 | three_way_tcv | Reynolds number factor $F_R$ per path and default $F_L$, $F_d$ | `IEC-60534-2-1` | ✅ | IEC 60534-2-1:2011 + Cor.:2015 | §9 Eq. (23), Annex A, Tab. D.2 | 2026-10-23 | Same as LCV-02 and LCV-04; Tab. D.2 has no 3-way row, globe single-port values used per path |
| PDP-01 | volumetric_pump | Flow set by displacement, relief protection on the discharge, rated power | `API-676`, `API-674` | ⚪ | | | | |
| PDP-02 | volumetric_pump | Definitions of displacement, slip and pump efficiency | `HI-3.1-3.5` | ⚪ | | | | |
| PDP-03 | volumetric_pump | NPSHa compared with NPSHr plus a user margin | `HI-9.6.1` | ⚪ 🚩 | | | | HI 9.6.1 covers rotodynamic pumps; rotary PD pumps use NPIP in HI 3.1-3.5 |

Documents with no source: `base_node`, `component_link`, `flow_boundary`, `pressure_boundary`, `measure_point`, `junction`, `tank` (idealisations; principles `MASS-ENERGY`, `GLOBAL-GRADIENT`).

## Part C: Verification log

| Date | Source (edition read) | Claims | Result | By |
| :--- | :--- | :--- | :--- | :--- |
| 2026-10-23 | Bibliographic web check of all sources in Part A (no source text read) | all | Editions recorded in Part A; 🚩 flags on CR-02, CR-03, CVO-02, HX-02, REG-03, PIPE-04, RED-01, RLF-03, RD-02, PDP-03 | Claude, from publisher, standards-body and reseller listings |
| 2026-10-23 | ISO 5167-1:2022 and ISO 5167-2:2022, read as EVS-EN ISO 5167-1/-2:2022 | CR-01, CR-02, CVO-02, ORI-01..04, RD-05 | ✅ CR-01, ORI-01, ORI-02, ORI-04, RD-05; ⚠️ ORI-03; ❌ CR-02, CVO-02; doc error in orifice.md §3.1 (all fixed since) | Claude; second opinion `walflow-physics-reviewer` (agreed) |
| 2026-10-23 | IEC 60534-2-1:2011 + Cor.:2015, read as DIN EN 60534-2-1:2012-01 + Berichtigung 1:2015-11 | CV-01, CVO-01, LCV-01, LCV-02, REG-01, PSV-09, RCV-01, RD-06, TCV-01 | ✅ all Cv-equation claims; ⚠️ LCV-02 (fixed since) | Claude; second opinion `walflow-physics-reviewer` (agreed on Cv equation; raised LCV-02 from ✅ to ⚠️) |
| 2026-10-23 | IEC 60534-2-1:2011, read as DIN EN 60534-2-1:2012-01 (Annex A, Tab. 1, Tab. D.2) | LCV-02, LCV-04, RCV-03, TCV-03 | ✅ all, after Annex A $F_R$ was implemented in the three control valves | Claude; second opinion `walflow-physics-reviewer` (equations, constants and units agreed) |
| 2026-10-26 | Jeppson (1974), USU instructional manual, Sept. 1974 (intake) | none | Added to Part A as a source of worked network examples; no claims checked | Claude |
| 2026-10-26 | Jeppson (1974), Ch. V problems 2 and 3, p. 48 (network validation, not a claim check) | none | WalFlow (Churchill friction, entrance loss K = 0.5) reproduces the 7-pipe network: flows within 0.005 cfs, friction losses within 0.07 ft, junction pressures within 0.05 psi; held by `scenarios/test_literature_networks.py` | Claude; second opinion `walflow-physics-reviewer` on the flow-source withdrawal the case needs (agreed) |
| 2026-10-26 | Jeppson (1974), Ch. VI problem 3, pp. 70–71 (48-pipe network validation, not a claim check) | none | WalFlow reproduces all 48 pipe flows within 0.02 cfs (0.7 %) and friction losses within 0.6 % (water 68 °F; no heads published, one supply is the tank head reference); four-pipe junctions are chained tees; held by `scenarios/test_literature_networks.py` | Claude |
| 2026-11-23 | IEC 60534-2-1:2011 + Cor.:2015 (no new reading; clauses of the 2026-10-23 sessions) | REG-04 (new) | ✅ after the regulator moved from the smooth viscosity correction to the Annex A $F_R$ of the control valves, with the same arguments, valve size and $F_L$, $F_d$ defaults | Claude; second opinion `walflow-physics-reviewer` on 2026-11-24 (agreed) |
| 2026-11-24 | Register audit against section 2 of all equipment documents and the private library (no source text read) | all | Statuses and claim IDs match the docs 1:1; REG-04 date and log entry corrected; `component_link` added to the documents with no source; former ❌ noted on CR-02, CVO-02; `JEPPSON-1974` has no copy in the private library | Claude |
| 2026-11-24 | Library check | JEPPSON-1974 | The copy (`literature/JEPPSON-1974.pdf`, notes dated 2026-10-26) is in the private library; the audit row above missed it. Part A note corrected | Claude |
| 2026-11-24 | ISO 9906:2012, read as DIN EN ISO 9906:2013-03 (English); Churchill (1977), read as reprint | CP-02, PIPE-02, RED-03 (notes on CP-01, CP-03) | ✅ CP-02 (shutoff head not in ISO 9906), ✅ PIPE-02, RED-03; numerical comparison with Colebrook added to pipe.md §3.3 | Claude; second opinion `walflow-physics-reviewer` (agreed; read code and docs, not the PDFs) |
| 2026-11-24 | ISO 4126-2:2018, read as DIN EN ISO 4126-2:2019-08 (German) | RD-01, RLF-03 | ⚠️ RD-01, RLF-03: burst on inlet gauge pressure instead of the inlet − outlet differential; non-reclosing ✅; finding opened in `FINDINGS.md` | Claude; second opinion `walflow-physics-reviewer` (agreed; not a documented simplification) |
| 2026-11-24 | ISO 4126-1:2013 + Amd 1:2016 (+ A2:2019), read as EVS-EN (English); ISO 4126-6:2014, read as DIN EN (German) | PSV-01..03, RLF-01, RD-01 | ✅ PSV-01..03, RLF-01 (ISO part; API 520 not read); RD-01 sizing consistent with Annex C.3, stays ⚠️ for the burst-pressure basis (§3.21 confirms it) | Claude; second opinion `walflow-physics-reviewer` (agreed) |
| 2026-11-25 | API RP 520 Part I, 7th ed. (2000), superseded; the 10th ed. (2020) cited in Part A is current and not read | PSV-01..04, RLF-01, RD-03, RD-04 (RD-01, RLF-03 notes) | ✅ 🚩 PSV-04, RD-03, RD-04 (🚩: 10th ed. not read); API part of PSV-01..03, RLF-01 agrees; disc burst pressure defined on the differential (§1.2.3.3 c), confirming the RD-01/RLF-03 deviation; 0.90 factor of §3.11.1.3.1 added to the rupture disc doc as not modelled | Claude; second opinion `walflow-physics-reviewer` (agreed; read code, not the PDF) |
| 2026-11-25 | API RP 520 Part I, 7th ed. (2000), continued | PSV-05, PSV-06 | ✅ 🚩 PSV-05 (§3.3.3.1.3), PSV-06 (§3.3.3.2.1, §3.3.3.3); `API-520-1` added as source, the backpressure rules are in Part I; Part II and API 521 not read | Claude; second opinion `walflow-physics-reviewer` (agreed; clause text in the brief, checked solver.py `_backpressure_result`) |
| 2026-11-25 | API Std 521, 6th ed. (2014) and Addendum 1 to the 5th ed.; ASME VIII-1 2010 + 2011a; API Std 661, 7th ed. (R2018); API RP 520-1 7th ed. copy replaced by a licensed IHS copy | PSV-05, PSV-06, RLF-02, RLF-03, RD-02, HX-03 | ✅ 🚩 RLF-02, RD-02, PSV-06; ⚠️ 🚩 PSV-05 (multi-valve built-up basis, 521 §4.9.4.3); ⚠️ HX-03 (air cooler rated at a fixed 20 °C, API 661 A.3.9); RLF-03 stays ⚠️, ASME read (fn. 46 does not address back pressure, fn. 53 supports the differential); addendum covers no claim; two findings opened in `FINDINGS.md` | Claude; second opinion `walflow-physics-reviewer` (agreed; clause text in the brief) |
| 2026-11-25 | Fix, no new reading (ISO 4126-2:2018, ISO 4126-6:2014) | RD-01, RLF-03 | ✅ RD-01; ✅ 🚩 RLF-03: the rupture disc now bursts on the inlet − outlet differential and is rated at burst differential + 10 %; `ASME-XIII` still not read | Claude; second opinion `walflow-physics-reviewer` (no findings) |
| 2026-11-25 | Fix, no new reading (API Std 521 6th ed.; ISO 4126-1:2013) | PSV-05, PSV-03 | ✅ 🚩 PSV-05: superimposed backpressure from the state with no automatic relief device relieving, so built-up covers the whole contingency (§4.9.4.3); PSV-03 stays ✅: blowdown clamp widened to the physical 0-100 %, warning outside the ISO 4126-1 §7.2.1 d) liquid range | Claude; second opinion `walflow-physics-reviewer` |
| 2026-11-25 | API Std 661, 7th ed. (R2018), second reading: data sheet, air design temperature, airflow control, rating, pressure drop, air side | HX-03 | ✅ 🚩 HX-03: air coolers rated at the design air inlet temperature (new input, default 20 °C); no rating method in API 661, so model boundaries (infinite-capacity air, fixed airflow, no recirculation, fouling or velocity limits) stated in the doc; UA exponent 0.6 for air coolers found without a source; 🚩 TEMA not read | Claude (clause extraction by a subagent from the PDF text); second opinion `walflow-physics-reviewer` |

## Private reference library

Source documents are copyrighted and are **not** stored in this repository. They live in the private repository `walflow-references`, cloned next to this one (`../walflow-references`):

```
walflow-references/
  standards/<Ref ID>_<edition>.pdf      e.g. standards/API-520-1_2020-10th.pdf
  literature/<Ref ID>_<edition>.pdf     e.g. literature/IDELCHIK_2008-4th.pdf
  notes/<Ref ID>_<edition>.md           clause excerpts and verification working notes
```

The file name carries the Ref ID from Part A and the edition, so a claim's "Verified against" entry names the file it was checked against.
