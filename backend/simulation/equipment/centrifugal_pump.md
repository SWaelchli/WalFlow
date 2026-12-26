# Centrifugal Pump (`centrifugal_pump`)

## 1. Overview & Purpose

A centrifugal pump adds head to the flow along a falling curve—either generated from its rated duty point and rise to shutoff (`duty_point`, default) or interpolated through vendor datasheet points (`datasheet_points`). Where it operates on the curve follows from the system curve of the connected network. The pump is rated in **head**, so its pressure rise follows the fluid density: the same pump gives less pressure in oil than in water. The head is a total head (Hydraulic Institute): it raises the total pressure, and the reported static rise differs from it by the velocity heads of the suction and discharge pipes when they differ in size (see [base_node.md](base_node.md#36-total-pressure-at-nodes-static-pressure-at-ports)).

A stopped pump is a locked-rotor resistance in both directions. At the suction the available NPSH is computed and compared with the required NPSH plus a margin.

Node types `centrifugal_pump` and the older `pump` build the same model.

## 2. Governing Standards & Reference Literature

Each claim is tracked in [docs/STANDARDS_REGISTER.md](../../../docs/STANDARDS_REGISTER.md) with the edition and clause it was verified against. ⚪ unverified (LLM-cited, not yet checked against the source), ✅ verified, ⚠️ deviation, ➖ textbook principle, 🚩 open pre-check flag.

| Claim | Type | Source (edition) | Used for | Status |
| :--- | :--- | :--- | :--- | :--- |
| CP-01 | Principle | Pump affinity laws | $Q \propto n$, $H \propto n^2$ for the relief-analysis speed ramp | ➖ Principle |
| CP-02 | Standard / Literature | ISO 9906:2012; ANSI/HI 14.6-2022 | Definitions of rated flow, rated head, shutoff head and pump efficiency | ✅ ISO 9906:2012 §3.2.15, §3.2.26, §3.2.29, §4.2 (shutoff head: the model's own curve parameter, not defined there) |
| CP-03 | Standard | ANSI/HI 9.6.1-2024 | NPSHa compared with NPSHr plus a user margin | ⚪ Unverified |
| CP-04 | Literature | Gülich, *Centrifugal Pumps*, 4th ed. (2020) | Quadratic head curve and locked-rotor resistance as an engineering approximation | ⚪ Unverified |

The duty-point curve is a single-point approximation; the datasheet-points curve interpolates a manufacturer's $(Q, H)$ table directly.

## 3. Physical & Mathematical Implementation

### 3.1 Head curve (`calculate_delta_p`, running)

**Duty-point mode (`curve_mode = "duty_point"`, default):**

$$H(Q) = H_0 + C\, Q\,|Q|, \qquad H_0 = H_r \left(1 + \frac{r}{100}\right), \qquad C = \frac{H_r - H_0}{Q_r^2} \le 0$$

$$\Delta P = \rho\, g\, H(Q), \qquad g = 9.81\ \text{m/s}^2$$

| Symbol | Meaning |
| :--- | :--- |
| $Q_r$, $H_r$ | rated flow [m³/s] and rated head [m] |
| $r$ | rise to shutoff [%] |
| $H_0$ | shutoff head at $Q = 0$ [m] |
| $\rho$ | density at the pump inlet [kg/m³] |

The pump raises the pressure: $P_{\text{out}} = P_{\text{in}} + \Delta P$ (see [base_node.md](base_node.md#32-how-a-component-enters-the-equations)).

- **Beyond the zero-head flow** $Q > Q_r \sqrt{H_0/(H_0 - H_r)}$ the head becomes negative and the pump acts as a resistance; the curve stays continuous.
- **Reverse flow**: $H = H_0 - C\,Q^2$ rises above the shutoff head. A weaker pump in parallel therefore dead-heads instead of passing reverse flow at shutoff head.

Example curve, $Q_r$ = 100 L/min, $H_r$ = 50 m, $r$ = 20 %:

| Flow | Head | Water ($\rho$ = 998 kg/m³) |
| :--- | :--- | :--- |
| 0 | 60 m | 5.87 bar |
| 50 L/min | 57.5 m | 5.63 bar |
| 100 L/min (rated) | 50 m | 4.90 bar |
| 150 L/min | 37.5 m | 3.67 bar |
| 245 L/min | 0 m | 0 bar |
| −100 L/min (reverse) | 70 m | 6.85 bar |

**Datasheet-points mode (`curve_mode = "datasheet_points"`):**

Given 3 to 50 points $(Q_i, H_i)$ with strictly ascending $Q_i \ge 0$ and $H_i \ge 0$, nominal head $H_{\text{nom}}(Q)$ uses shape-preserving cubic Hermite interpolation (`scipy.interpolate.PchipInterpolator`) inside $[Q_0, Q_n]$ so the curve passes through every entered point without overshoot, with smooth $C^1$ extensions outside the table:

- **Inside $[Q_0, Q_n]$:** $H_{\text{nom}}(Q) = \text{PCHIP}(Q)$.
- **Below $Q_0$ (when $Q_0 > 0$, shutoff omitted):** with $s_0 = H'_{\text{PCHIP}}(Q_0^+)$,
  - if $s_0 \le 0$: quadratic extension to horizontal shutoff, $H_{\text{nom}}(Q) = H_0 + \dfrac{s_0}{2 Q_0}(Q^2 - Q_0^2)$, giving $H_0^{\text{shutoff}} = H_0 - \tfrac{1}{2} s_0 Q_0$ and $s_{\text{zero}} = 0$;
  - if $s_0 > 0$ (drooping start): linear tangent, $H_{\text{nom}}(Q) = H_0 + s_0 (Q - Q_0)$, giving $H_0^{\text{shutoff}} = H_0 - s_0 Q_0$ and $s_{\text{zero}} = s_0$ (rejected if $H_0^{\text{shutoff}} \le 0$).
- **Above $Q_n$ (toward runout and braking):** with $s_n = H'_{\text{PCHIP}}(Q_n^-)$ and $\Delta Q = Q - Q_n$, $H_{\text{nom}}(Q) = H_n + s_n \Delta Q - k_{\text{tail}} \Delta Q^2$, where $k_{\text{tail}} = \max\!\left((H_{\max} - H_n)/Q_n^2,\ 10^{-6}\right)$ when $s_n = 0$ and $0$ otherwise.
- **Reverse flow ($Q < 0$):** $H_{\text{nom}}(Q) = H_0^{\text{shutoff}} + s_{\text{zero}} Q + k_{\text{rev}} Q^2$, with $k_{\text{rev}} = \max\!\left((H_{\max} - H_n)/Q_n^2,\ 0.2 H_r / Q_r^2\right)$, matching $H$ and $H'$ at $Q = 0$ while rising above shutoff to resist backflow.

For solver initial flow scaling and stopped locked-rotor resistance, the reference rating is $Q_r = 0.75\, Q_n$ and $H_r = \max(10^{-3},\ H_{\text{nom}}(Q_r))$. When the solved forward flow lies outside $[Q_0, Q_n]$, telemetry sets `curve_extrapolated = true`.

Drooping curves (a slight head rise near shutoff) are accepted, but the head must fall toward the highest flow point ($H_n < \max H$ and $H_{n-1} \ge H_n$).

### 3.2 Stopped pump (locked rotor)

With `active = false` the pump is a resistance in both directions (decision D2). It loses its rated head at rated flow:

$$\Delta P = -\rho\, g\, H_r \left[(1 - \varepsilon)\, x|x| + \varepsilon\, x\right], \qquad x = \frac{Q}{Q_r}, \quad \varepsilon = 0.05$$

The linear share $\varepsilon$ (`LOCKED_ROTOR_LINEAR_SHARE`) keeps the resistance defined at zero flow. A stopped centrifugal pump stays in the solve (`blocks_flow_on_shutdown = False`), so flow can pass through it, for example from a parallel running pump.

### 3.3 Derivative (`calculate_dp_derivative`)

$$\frac{\partial \Delta P}{\partial Q} = \begin{cases} 2\,\rho\, g\, C\,|Q| & \text{running (duty point)} \\ \rho\, g\, \lambda\, H'_{\text{nom}}(Q / \lambda) & \text{running (datasheet points, speed ratio } \lambda\text{)} \\ -\rho\, g\, \dfrac{H_r}{Q_r}\left[2 (1 - \varepsilon)|x| + \varepsilon\right] & \text{stopped} \end{cases}$$

The duty-point running slope is zero at $Q = 0$ and symmetric in $\pm Q$. In datasheet-points mode, the derivative is exact and $C^1$-continuous across $Q = 0$, $Q_0$, all interior knots, and $Q_n$ (0 when $\lambda \le 0$). The solver uses this derivative directly in the Jacobian (pumps are the exception to the numeric differentiation, see [base_node.md](base_node.md#33-jacobian)).

### 3.4 Shaft power (`shaft_power`)

$$P_{\text{shaft}} = \begin{cases} \dfrac{|Q|\, \Delta P}{\max(0.01,\ \eta)} & \Delta P > 0 \ 0 & \Delta P \le 0 \end{cases}$$

$\eta$ is the hydraulic pump efficiency (motor losses not included). A running pump with reverse flow and $\Delta P > 0$ (a stronger parallel pump pushes flow back through it) still draws $|Q|\,\Delta P/\eta$: the motor drives the impeller, and the power goes to 0 smoothly at $Q = 0$. A stopped or braking pump has zero shaft power (`pump_shaft_power` in [base_node.py](base_node.py)). The case KPI sums this power.

### 3.5 NPSH (`update_npsh`)

$$\text{NPSH}_a = \frac{P_{0,\text{in}} - P_v(T_{\text{in}})}{\rho\, g}, \qquad P_{0,\text{in}} = P_{\text{in}} + \frac{\rho\, v_{\text{in}}^2}{2}$$

$P_{0,\text{in}}$ is the total suction pressure (Hydraulic Institute): the reported static inlet pressure plus the velocity head of the suction pipe (`total_of`), $P_v$ the vapour pressure of the system fluid. NPSHa is always reported. `cavitation_warning` is set when the pump is running and

$$\text{NPSH}_a < \text{NPSH}_r + \text{margin}$$

NPSHr = 0 means "not entered"; the warning then fires only when NPSHa falls below the margin.

### 3.6 Relief analysis ramp

The pump is a relief driver. `apply_relief_ramp(λ)` scales the speed by the affinity laws: $Q_r \to \lambda Q_r$, $H_r \to \lambda^2 H_r$, $H_0 \to \lambda^2 H_0$ ($C$ unchanged in duty-point mode). In datasheet-points mode it stores $\lambda$ and evaluates $H_\lambda(Q) = \lambda^2 H_{\text{nom}}(Q/\lambda)$ and $\partial H_\lambda/\partial Q = \lambda H'_{\text{nom}}(Q/\lambda)$ without rebuilding the interpolator. A stopped pump is not ramped. See [relief_device.md](relief_device.md).

### 3.7 System curve on the results chart

The chart's system curve is an estimate $\Delta P_{sys} = \Delta P_{static} + K Q^2$, fitted to the operating point and to the slope of the system there. After the solve, `NetworkSolver._update_pump_system_slopes` adds a constant rise $\varepsilon$ to the pump's pressure-balance row and solves the linear system once with the Jacobian at the solved point. This gives $dQ/d\varepsilon$ and the pump's own change of rise. The slope is $S = d(\Delta P_{pump} + \varepsilon)/dQ$, stored as `system_slope` (Pa per m³/s). Telemetry `pump_curves.system_dp_pa` then uses $K = \max(0, S / 2Q_{op})$ and $\Delta P_{static} = \Delta P_{op} - K Q_{op}^2$. Relief states, control positions and fluid properties are held at their solved values.

The curve is exact at the operating point only. Pipe friction grows with about $Q^{1.8\text{-}2}$, not exactly $Q^2$, so part of the friction shows up in $\Delta P_{static}$: in a pure friction system it reads a few percent of the operating rise instead of 0. With no forward flow there is no system curve.

## 4. Thermal & Energy Balance

The share of the shaft power that is not hydraulic power heats the fluid:

$$\Delta T = \frac{|\Delta P|}{\rho\, c_p(T_{\text{in}})} \cdot \frac{1 - \eta}{\eta}$$

with $\eta \ge 1$ % (the input minimum, also used for the shaft power), so the heat is exactly $P_{\text{shaft}} - |Q|\,\Delta P$. The factor depends on the sign of $\Delta P$ only, so the heat does not jump when the flow of a dead-headed pump changes sign. In reverse flow this leaves out the throttling loss of the backflow (no four-quadrant characteristic); it is an approximation.

A stopped pump, and a running pump the fluid drives through it ($\Delta P < 0$, beyond runout), is a pure resistance: all its pressure loss becomes heat ($\Delta T = |\Delta P| / (\rho c_p)$, `pump_heat_factor` in [base_node.py](base_node.py)). The rise is applied to the outlet for $Q \ge 0$ and to the inlet for $Q < 0$; density and viscosity are then re-evaluated at both ends.

Example: water, 50 m head (4.9 bar), $\eta$ = 75 %: $\Delta T \approx 0.04$ K.

## 5. Parameter & Unit Specification Table

| Parameter (UI Label) | UI Unit | Backend Var | SI Unit | Default | Valid Range | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Operating Status | bool | `self.active` | - | running | running / stopped | Stopped = locked-rotor resistance |
| Curve Mode | text | `self.curve_mode` | - | `duty_point` | `duty_point`, `datasheet_points` | Single duty point or interpolated datasheet table |
| Rated Flow | L/min (GPM) | `self.flow_rated` | m³/s | 100 L/min | $> 0$ | Duty point flow $Q_r$ (duty-point mode) |
| Rated Head | m (ft) | `self.head_rated` | m | required (new pump in the UI: 50 m) | $> 0$ | Duty point head $H_r$ (duty-point mode) |
| Rise to Shut-off | % | `self.rise_pct` | - | 20 | $\ge 0$ | Shutoff head above rated head (duty-point mode) |
| Datasheet Curve Points | L/min (m³/h, L/s, GPM), m (ft) | `self.curve_points` | m³/s, m | none | 3–50 points, $Q, H \ge 0$, unique $Q$, falling tail | Vendor $(Q, H)$ curve table (datasheet-points mode) |
| Pump Efficiency | % | `self.efficiency` | fraction | 75 % | 1-100 % | Hydraulic efficiency (power and heat) |
| NPSHr | m (ft) | `self.npshr_m` | m | 0 (not entered) | $\ge 0$ | Required NPSH from the datasheet |
| NPSH margin | m (ft) | `self.npsh_margin_m` | m | 0.5 | $\ge 0$ | Margin added to NPSHr for the warning |

The parser rejects an unknown `curve_mode`, an efficiency outside 1-100 %, and a negative NPSH value. In duty-point mode it rejects a missing or non-positive rated head (older files with only `pressure_rated_bar` are deliberately not converted, decision D1). In datasheet-points mode it rejects fewer than 3 or more than 50 points, non-finite or negative values, duplicate flows, all-zero heads, a non-falling high-flow tail, or a non-positive extrapolated shutoff head.

## 6. Operating Modes & Model Boundaries

- **Steady state:** fixed speed, no start-up or run-down ($\Delta t = 0$).
- **Solver flags:**
  - `is_pressure_boundary = False`
  - `blocks_flow_on_shutdown = False` (a stopped pump is a resistance, not a block)
  - `use_mcp_formulation = False`
  - `is_relief_driver = True`
- **Inactive:** locked-rotor resistance, no heat from efficiency, zero shaft power, no cavitation warning.
- **Reverse flow:** running pump: head rises above shutoff; stopped pump: resistance.
- **Operating cases:** status and all ratings can be overridden per case (e.g. duty and standby pump).
- **No static head of its own:** suction and discharge heights enter through the tank elevations, see [tank.md](tank.md#32-elevation-and-the-common-datum).
- **Not modelled:**
  - viscosity correction of head and efficiency (ANSI/HI 9.6.7); the curve is the water curve for every fluid, scaled only by density;
  - efficiency varying along the curve; $\eta$ is one value;
  - variable speed in normal operation (only the relief ramp changes speed);
  - cavitation effects on the curve; the warning does not change the hydraulics.

## 7. Verification & Benchmarks

| Test | Benchmark |
| :--- | :--- |
| `backend/tests/unit/equipment/test_pumps.py::test_pump_pressure_rise_follows_density` | $Q_r$ = 100 L/min, $H_r$ = 50 m, 20 %: $\Delta P = \rho g \cdot 50$ at rated flow and $\rho g \cdot 60$ at zero flow (water 20 °C, VG 46 at 20 and 80 °C), within $10^{-9}$ |
| `test_pumps.py::test_operating_point_in_oil_system` | VG 46 at 40 °C lifted 30 m between tanks: head 30 m within 0.3 m; flow $Q_r\sqrt{3}$ within 1 % |
| `test_pumps.py::test_running_pump_resists_reverse_flow` | At $-Q_r$: $\Delta P = \rho g \cdot 70$ m; slope 0 at $Q = 0$ and equal at $\pm Q_r$ |
| `test_pumps.py::test_stopped_pump_loses_rated_head_at_rated_flow` | Stopped: $\Delta P = \mp 1000 \cdot g \cdot 50$ Pa at $\pm Q_r$ |
| `test_pumps.py::test_kpi_power_is_shaft_power_and_stopped_pump_counts_zero` | Case KPI power is the shaft power; a stopped pump counts zero |
| `test_pumps.py::test_old_file_with_rated_pressure_only_is_blocked`, `test_efficiency_outside_1_to_100_pct_is_rejected` | Missing rated head and efficiency outside 1-100 % are input errors |
| `backend/tests/unit/equipment/test_pump_waste_heat.py::test_centrifugal_pump_heats_the_fluid_by_its_inefficiency` | VG 46, $\eta$ = 50 %: $\Delta T = \Delta P/(\rho c_p) \cdot (1-\eta)/\eta$ within 0.2 % |
| `test_pump_waste_heat.py::test_heat_is_shaft_power_minus_hydraulic_power_at_low_efficiency[centrifugal-1.0]` | $\eta$ = 100 %: shaft power equals the hydraulic power, no heat |
| `test_pump_waste_heat.py::test_heat_is_shaft_power_minus_hydraulic_power_at_low_efficiency` | $\eta$ = 2, 5, 8 %: shaft power $Q\Delta P/\eta$ ($10^{-9}$), heat $= P_{\text{shaft}} - Q\Delta P$ within 0.2 % |
| `test_pump_waste_heat.py::test_braking_pump_turns_all_its_pressure_drop_into_heat` | 60 m head drives flow beyond runout: $\Delta T = |\Delta P|/(\rho c_p)$ within 0.2 %, zero shaft power |
| `test_pump_waste_heat.py::test_heat_does_not_depend_on_the_sign_of_a_near_zero_flow` | Dead-headed pump at $Q = \pm 10^{-12}$ m³/s: same $\Delta T$ ($10^{-6}$) |
| `test_pump_waste_heat.py::test_running_pump_in_reverse_flow_still_draws_shaft_power` | $Q$ = −2 L/s, $\eta$ = 50 %: shaft power $|Q|\Delta P/\eta$, $\Delta T = \Delta P/(\rho c_p)\cdot(1-\eta)/\eta$ on the inlet ($10^{-9}$) |
| `backend/tests/unit/fluids/test_npsh.py::test_npsha_matches_hand_calculation` | Supply tank 3 m level: NPSHa $= (P_{\text{in}} - P_v)/(\rho g)$ within $10^{-9}$, between 9 and 13 m |
| `test_npsh.py::test_warns_when_npsha_below_npshr_plus_margin`, `test_margin_is_editable` | Warning with NPSHr 20 m; none with NPSHr 3 m + 0.5 m; a margin equal to NPSHa triggers it |
| `test_npsh.py::test_npsha_matches_cameron_examples` | NPSHa against Cameron Hydraulic Data (18th ed.) Ex. 1, 2, 3, 5, pp. 1-13 to 1-16: open tank 10 ft below and above the pump at 68 °F, boiling water at 212 °F, vacuum hotwell at 91.7 °F, suction loss 2.92 ft; within 0.05 ft. Ex. 4 (350 °F) is outside the water range |
| `backend/tests/unit/solver/test_active_inactive.py::test_stopped_pump_between_equal_heads_passes_no_flow` | A stopped pump between equal heads passes no flow |

## Data Fields

Node type: `centrifugal_pump`, `pump`. Field names follow the naming rule in [base_node.md](base_node.md), which also lists the fields of every component.

| Field | Unit in file | Default |
|---|---|---|
| `curve_mode` | text (`duty_point` / `datasheet_points`) | `duty_point` |
| `curve_points` | table (`flow_lmin` [L/min], `head_m` [m]) | none |
| `flow_rated_lmin` | L/min | 100 |
| `head_rated_m` | m | required (duty point) |
| `rise_to_shutoff_pct` | % | 20 |
| `efficiency_pct` | % | 75 |
| `npshr_m` | m | 0 |
| `npsh_margin_m` | m | 0.5 |
