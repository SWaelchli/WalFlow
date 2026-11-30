# Heat Exchanger (`heat_exchanger`)

## 1. Overview & Purpose

A cooler (or heater) on the process side of a heat exchanger. The utility side (cooling water, air) is not modelled as a flow; it is an infinite-capacity medium at a fixed temperature. The exchanger is rated at a design point, and the outlet temperature at any other flow and inlet temperature follows from the effectiveness-NTU method.

| `rating_method` | Input | UA from |
| :--- | :--- | :--- |
| `rated_duty` (default) | rated cooling duty at rated flow and design inlet temperature | the design outlet temperature this duty gives |
| `design_temps` | design inlet and outlet temperature at rated flow | the design temperatures directly |
| `ua_direct` | UA in W/K | entered |

The pressure drop on the process side is quadratic through a rated drop at rated flow.

## 2. Governing Standards & Reference Literature

Each claim is tracked in [docs/STANDARDS_REGISTER.md](../../../docs/STANDARDS_REGISTER.md) with the edition and clause it was verified against. ⚪ unverified (LLM-cited, not yet checked against the source), ✅ verified, ⚠️ deviation, ➖ textbook principle, 🚩 open pre-check flag.

| Claim | Type | Source (edition) | Used for | Status |
| :--- | :--- | :--- | :--- | :--- |
| HX-01 | Literature / Principle | Kays & London, *Compact Heat Exchangers*, 3rd ed. (1984); Bergman, Lavine, Incropera & DeWitt, *Fundamentals of Heat and Mass Transfer*, 8th ed. (2017); Effectiveness-NTU method | Effectiveness-NTU method, limit $C_{\min}/C_{\max} \to 0$ | ⚪ Unverified |
| HX-02 | Literature | Dittus & Boelter (1930), *Univ. Calif. Publ. Eng.* 2(13), 443–461 | Flow scaling of the tube-side film coefficient ($\mathrm{Nu} \propto \mathrm{Re}^{0.8}$, turbulent) | ⚪ Unverified 🚩 |
| HX-04 | Literature | Kröger, *Air-cooled Heat Exchangers and Cooling Towers*, PennWell (2004); Hewitt (ed.), *Heat Exchanger Design Handbook*, Begell House | Overall resistance as film resistances in series; typical tube-side share (air coolers with water or light hydrocarbons about 10–30 %, liquid–liquid shell-and-tube about half) | ⚪ Unverified 🚩 cited from memory |
| HX-03 | Standard | API Std 661, 7th ed. (2013, R2018; R2024 same text, not read); TEMA Standards, 11th ed. (2024) | Background for the rated duty, design temperatures and allowable pressure drop | ✅ API 661 7th ed. (R2018) Annex B data sheet (heat exchanged, process flow and temperatures, allowable pressure drop, air inlet design dry bulb), A.3.9 (site design air temperature); API 661 prescribes no rating method. TEMA unverified 🚩 |

## 3. Physical & Mathematical Implementation

### 3.1 Rated UA (`_calculate_ua_rated`)

Medium temperature for sizing: $T_{m,\text{rated}}$ = the cooling medium temperature (water-cooled) or the design air inlet temperature `design_air_temp_c` (air-cooled; the site design dry-bulb temperature of the API 661 data sheet, A.3.9; default 20 °C). With the drawing's ambient equal to the design air temperature the rated duty is reproduced at the rating point. Rated mass flow $\dot m_r = Q_r\, \rho(T_{\text{in,design}})$.

For `rated_duty` the design outlet temperature is $T_{\text{out}} = T_{\text{in}} - \dot Q_r / (\dot m_r\, c_p)$. Then, for `rated_duty` and `design_temps`, the exact inversion for an infinite-capacity medium:

$$\varepsilon_d = \frac{T_{\text{in}} - T_{\text{out}}}{T_{\text{in}} - T_{m,\text{rated}}}, \qquad \text{NTU}_d = -\ln(1 - \varepsilon_d), \qquad UA_r = \text{NTU}_d\, \dot m_r\, c_p$$

$\varepsilon_d$ is clamped to $10^{-5} \dots 0.999$ for the calculation. The unclamped value is reported as `design_effectiveness` with `rating_status`:

| `rating_status` | Condition | Meaning |
| :--- | :--- | :--- |
| `ok` | $\varepsilon_d \le 0.95$ | feasible rating |
| `high_effectiveness` | $0.95 < \varepsilon_d < 1$ | needs a very large exchanger |
| `infeasible` | $\varepsilon_d \ge 1$, or $\varepsilon_d \le 0$ (or no temperature difference to the medium) with a non-zero duty | the rated duty needs the fluid colder than the medium, or the medium is on the wrong side of the design inlet (e.g. design air at or above the design inlet temperature); `design_effectiveness` is empty when inlet and medium are equal |

$c_p$ and $\rho$ are evaluated in the system fluid at the design inlet temperature, so $UA_r$ is a fixed property of the exchanger and does not drift with the operating temperature. The rating is cached and recomputed only when an input changes.

### 3.2 UA at the operating flow

The overall resistance is the tube-side (process) film resistance in series with the rest (medium-side film, wall, fouling). Only the tube-side film follows the process flow, with the turbulent film coefficient $h \propto \mathrm{Re}^{0.8}$ (HX-02); the medium flow is fixed, so the rest is constant (HX-04):

$$\frac{1}{UA} = \frac{1}{UA_r}\left[x \left(\frac{Q_r}{|Q|}\right)^{0.8} + (1 - x)\right]$$

$x$ is the tube-side share of the total resistance at the rating point (`tube_side_share_pct` / 100; from the data sheet: service U divided by the tube-side film coefficient, both on the same area). An empty field takes the cooler type's default: 25 % air-cooled (the air side dominates; typically 10–30 % for water or light hydrocarbons, more for viscous oils), 50 % water-cooled (liquid on both sides). $x = 1$ gives $UA \propto Q^{0.8}$, $x = 0$ a constant UA. The rating point is reproduced exactly for any $x$.

### 3.3 Outlet temperature (`calculate_temperature`)

$$\text{NTU} = \frac{UA}{\dot m\, c_p}, \qquad \varepsilon = 1 - e^{-\text{NTU}}, \qquad T_{\text{out}} = T_{\text{in}} - \varepsilon\,(T_{\text{in}} - T_m)$$

$T_m$ is the cooling medium temperature (water-cooled) or the global ambient temperature (air-cooled). For NTU > 50, $T_{\text{out}} = T_m$. The solver's junction mixing solve (`base_node.md` §4.2) uses the slope $\partial T_{\text{out}}/\partial T_{\text{in}} = 1-\varepsilon$ at the current flow (`temperature_slope()`; 0 for NTU > 50, 1 without flow). The formula works in both directions: a fluid colder than the medium is heated. The actual duty is

$$\dot Q = \dot m\, c_p\, (T_{\text{in}} - T_{\text{out}})$$

### 3.4 Pressure drop (`calculate_delta_p`)

$$\Delta P = k\, \rho\, Q|Q|\, f(\mathrm{Re}_{hx}), \qquad k = \frac{\Delta P_r}{\rho_{\text{ref}}\, Q_r^2\, f(\mathrm{Re}_{\text{ref}})}$$

$$\mathrm{Re}_{hx} = \frac{\rho\, (|Q| / A_{hx})\, d_{hx}}{\mu}, \qquad d_{hx} = 10\ \text{mm}, \quad A_{hx} = \max(10^{-4},\ Q_r / 2)\ \text{m}^2$$

$f$ is the viscosity factor of the [filter](filter.md#33-viscosity-factor-fluidpropertiesget_filter_viscosity_factor) ($1 + 100/\mathrm{Re}$ in the laminar range). $A_{hx}$ gives 2 m/s in the channels at rated flow.

The reference state is the system fluid at the design inlet temperature: $\rho_{\text{ref}}$, $\mu_{\text{ref}}$ and $\mathrm{Re}_{\text{ref}}$ at $Q_r$ (the same calibration as the [filter](filter.md)). The rated drop is reproduced exactly at the rating point in any fluid; away from it the drop follows density and viscosity. Default exchanger (0.5 bar at 500 L/min, design inlet 50 °C):

| Fluid at rated flow | $\Delta P$ |
| :--- | :--- |
| Water, 50 °C (reference) | 0.500 bar |
| Water, 20 °C | 0.505 bar |
| ISO VG 46, 50 °C (reference) | 0.500 bar |
| ISO VG 46, 40 °C | 0.539 bar |
| ISO VG 46, 20 °C | 0.741 bar |

A `pressure_drop_factor` passed to the constructor (tests only, not a data field) replaces $k$ by `pressure_drop_factor / 1000` without calibration.

### 3.5 Worked example

Default rating: 300 kW at 500 L/min, design inlet 50 °C, water-cooled at 10 °C, default tube-side share 50 %. Inlet at 50 °C:

| Fluid | Flow | $UA/UA_r$ | $\varepsilon_d$ (design) | Outlet | Duty |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Water | 250 L/min | 0.730 | 0.218 | 37.9 °C | 207 kW |
| Water | 500 L/min (rated) | 1 | 0.218 | 41.3 °C | 300 kW |
| Water | 750 L/min | 1.161 | 0.218 | 43.1 °C | 358 kW |
| ISO VG 46 | 250 L/min | 0.730 | 0.512 | 24.0 °C | 190 kW |
| ISO VG 46 | 500 L/min (rated) | 1 | 0.512 | 29.5 °C | 300 kW |

### 3.6 Derivative

The class has no analytical derivative; the solver differentiates the outlet pressure numerically (see [base_node.md](base_node.md#33-jacobian)).

## 4. Thermal & Energy Balance

Section 3.3 is the energy balance: the duty $\dot Q$ leaves the process fluid to the medium (or enters it when heating). The pressure drop adds no throttling heat. The duty and the outlet temperature are part of the property propagation between hydraulic solves, so density and viscosity downstream follow the cooled fluid.

## 5. Parameter & Unit Specification Table

| Parameter (UI Label) | UI Unit | Backend Var | SI Unit | Default | Valid Range | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Operating Status | bool | `self.active` | - | Active (On) | On / Off | Off: no heat transfer |
| Rating Method | text | `self.rating_method` | - | rated_duty | rated_duty, design_temps, ua_direct | How UA is found |
| Rated Flow | L/min (GPM) | `self.rated_flow_lmin` | L/min | 500 | $> 0$ | Process flow at the rating point |
| Rated Cooling | kW (BTU/h) | `self.rated_cooling_kw` | kW | 300 | $\ge 0$ | Duty at the rating point (`rated_duty`) |
| Design Inlet Temp | °C (°F) | `self.design_inlet_temp_c` | °C | 50 | fluid validity range | Process inlet at the rating point |
| Design Outlet Temp | °C (°F) | `self.design_outlet_temp_c` | °C | 40 | between inlet and medium | Process outlet at the rating point (`design_temps`) |
| Heat Transfer Coeff (UA) | W/K | `self.ua_direct_w_k` | W/K | 1000 | $\ge 0$ | UA at rated flow (`ua_direct`) |
| Cooler Type | text | `self.cooler_type` | - | water_cooled | water_cooled, air_cooled | Medium temperature and default tube-side share |
| Tube-side Resistance Share | % | `self.tube_side_share_pct` | % | empty (25 air-cooled, 50 water-cooled) | 0 to 100 | Share of the process film in the total resistance at the rating point (3.2) |
| Cooling Medium Temp | °C (°F) | `self.medium_temp_c` | °C | 10 | any | Medium temperature (water-cooled) |
| Design Air Inlet Temp | °C (°F) | `self.design_air_temp_c` | °C | 20 | any | Site design dry-bulb air temperature the rating refers to (air-cooled, API 661 A.3.9) |
| Rated ΔP | bar (psi) | `self.rated_dp_bar` | bar | 0.5 | $\ge 0$ | Process-side drop at rated flow |

A missing rated drop is 0.5 bar, not zero. The parser rejects a rated flow $\le 0$ and a tube-side share outside 0 to 100 %. A missing or empty share (also in older files) takes the cooler type's default.

## 6. Operating Modes & Model Boundaries

- **Steady state:** fixed medium temperature, no thermal inertia ($\Delta t = 0$).
- **Solver flags:** all `False` (`is_pressure_boundary`, `blocks_flow_on_shutdown`, `use_mcp_formulation`).
- **Inactive:** no heat transfer ($T_{\text{out}} = T_{\text{in}}$, duty 0); the pressure drop stays.
- **Zero flow:** no heat transfer at $|Q| \le$ `Q_DEAD_LEG` (1e-9 m³/s, solver noise, see `base_node.md` §4.1); the leaving port takes the entering temperature until the dead-leg fill sets it.
- **Reverse flow:** the hydraulic drop is symmetric. The thermal calculation takes the port the fluid enters by (the outlet port in reverse flow) and writes the cooled temperature to the port it leaves by, so duty and temperatures are the same as in forward flow.
- **Air-cooled:** the rating uses the design air inlet temperature (default 20 °C, also for older files without the field); operation uses the drawing's ambient temperature, so at another ambient the duty differs from the rated duty. The medium temperature field is not used. Boundaries against API Std 661 (7th ed.), which prescribes no thermal rating method:
  - the air is an infinite-capacity medium: no air flow, air outlet temperature or air-side pressure drop (data sheet results); away from the rating point the duty is therefore somewhat high where the real air would warm up;
  - fixed airflow: no fan speed or pitch control, louvres or recirculation holding the process outlet temperature (API 661 §7.2.1.6, Annex C); at low ambient the model overcools where a controlled cooler would hold its set point;
  - hot-air recirculation between bays (A.3.10.2) and altitude are not modelled: include them in the design air temperature and the drawing's ambient;
  - the rated duty is taken as the service (fouled) rating; clean performance, fouling resistances and tube velocity limits of the data sheet are not modelled;
  - single pass against a uniform air temperature: no air temperature rise along the bundle and no cross-flow or pass-arrangement correction (the data sheet's effective MTD); exact at the rating point, where UA is calibrated;
  - API 661 gives no air-side or tube-side correlation; the flow dependence of UA (3.2) uses the tube-side share from the data sheet, or a literature default (HX-04, unverified).
- **Tube-side flow regime:** the tube-side film follows the turbulent law $h \propto \mathrm{Re}^{0.8}$ at every flow. Laminar tube-side flow (Nu nearly independent of flow) is not modelled: there UA falls faster with the flow than in reality, so below rated flow the model cools less (conservative). No tube geometry is entered, so the regime is not checked.
- **Operating cases:** status, rating and medium temperature can be overridden per case (e.g. summer and winter cooling water).
- **Not modelled:** the utility side (its flow, temperature rise and pressure drop), fouling, phase change, throttling heat of the pressure drop.

## 7. Verification & Benchmarks

| Test | Benchmark |
| :--- | :--- |
| `backend/tests/unit/equipment/test_heat_exchanger_thermal.py::test_cooler_sizing_modes` | `design_temps`, ISO VG 46, 387 L/min, 65 → 40 °C, medium 10 °C: at rated flow the outlet is 40 °C within $10^{-5}$ K; `ua_direct` 2000 W/K gives an outlet between 10 and 65 °C |
| `test_heat_exchanger_thermal.py::test_rating_is_reproduced_at_rated_flow_and_design_air_temperature` | Air cooler rated 300 kW (or 50 → 40 °C) at design air 35 °C, ambient 35 °C: duty within 0.1 % (outlet within $10^{-5}$ K); default 20 °C at 20 °C ambient; a water cooler ignores the field |
| `test_heat_exchanger_default.py::test_design_air_temperature_is_read_from_node_data_and_defaults_to_20c` | Parser reads `design_air_temp_c`; missing key gives 20 °C |
| `test_heat_exchanger_thermal.py::test_ua_follows_flow_through_the_tube_side_share_only` | Air cooler, share 20 %, at 50 % and 150 % of rated flow; water cooler, share 80 %, at 50 %: outlet equals an independent series-resistance calculation within 0.01 K |
| `test_heat_exchanger_thermal.py::test_rated_duty_is_reproduced_for_any_tube_side_share` | Shares 0, 25 and 100 %, both cooler types: rated duty within 0.1 % |
| `test_heat_exchanger_default.py::test_tube_side_share_is_read_from_node_data_and_defaults_by_cooler_type`, `test_tube_side_share_outside_0_to_100_is_rejected`, `test_all_tube_side_resistance_gives_ua_proportional_to_flow_to_the_0_8` | Parser reads the share, keeps 0; missing, null or empty gives 25 % air-cooled and 50 % water-cooled; −1 and 101 rejected; share 100 % gives $UA \propto Q^{0.8}$ |
| `test_heat_exchanger_thermal.py::test_water_and_air_coolers` | Water- and air-cooled, cooling and heating: outlet between inlet and medium |
| `backend/tests/unit/equipment/test_heat_exchanger_rating.py::test_infeasible_rating_is_reported` | 300 kW from 100 L/min of oil with 40 K available: `infeasible`, $\varepsilon_d > 1$ |
| `test_heat_exchanger_rating.py::test_rating_with_medium_on_wrong_side_of_inlet` | Design inlet 40 °C: air at 45 °C or water at 45 °C with 300 kW `infeasible` ($\varepsilon_d < 0$); air at 40 °C `infeasible`, `design_effectiveness` empty; zero duty with air above the inlet `ok` |
| `test_heat_exchanger_rating.py::test_modest_rating_is_ok` | 30 kW: `ok`, $0 < \varepsilon_d < 0.95$ |
| `backend/tests/unit/equipment/test_heat_exchanger_default.py` | Missing rated drop: 0.5 bar at rated flow in water at 50 °C within 0.1 %; an explicit value is kept |
| `test_heat_exchanger_default.py::test_rated_dp_is_reproduced_at_the_design_inlet_temperature` | Water and ISO VG 46 at the design inlet temperature: rated drop at rated flow within 0.1 % |
| `test_heat_exchanger_default.py::test_rated_ua_uses_the_design_inlet_state_not_the_operating_temperature` | ISO VG 46 at 80 °C, rating at 50 °C: outlet equals an independent ε-NTU calculation with $UA_r$ from the design state within 0.01 K |
| `backend/tests/unit/equipment/test_heat_exchanger_flow_direction.py` | Mirrored forward and reverse networks: duty equal within 1 % |
| `backend/tests/unit/solver/test_active_inactive.py::test_inactive_heat_exchanger` | Inactive: $T_{\text{out}} = T_{\text{in}}$ within $10^{-6}$ K, duty 0 |
| `backend/tests/unit/solver/test_basic_components.py::test_heat_exchanger` | Network solve: outlet colder than inlet |

## Data Fields

Node type: `heat_exchanger`. Field names follow the naming rule in [base_node.md](base_node.md), which also lists the fields of every component.

| Field | Unit in file | Default |
|---|---|---|
| `rated_cooling_kw` | kW | 300 |
| `rated_flow_lmin` | L/min | 500 |
| `rated_dp_bar` | bar | 0.5 |
| `design_inlet_temp_c` | °C | 50 |
| `design_outlet_temp_c` | °C | 40 |
| `medium_temp_c` | °C | 10 |
| `design_air_temp_c` | °C | 20 |
| `cooler_type` | text (`water_cooled` / `air_cooled`) | water_cooled |
| `rating_method` | text (`rated_duty` / `design_temps` / `ua_direct`) | rated_duty |
| `ua_direct_w_k` | W/K | 1000 |
| `tube_side_share_pct` | % | empty (cooler type's default) |
