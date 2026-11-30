# Check Valve (`check_valve`)

## 1. Overview & Purpose

A check valve (non-return valve) lets fluid pass in one direction only. In the forward direction it opens when the pressure difference reaches its cracking pressure; against reverse flow it closes tight.

Use it on pump discharges (so a standby pump does not run backwards), in parallel supply lines, and anywhere backflow must be prevented.

## 2. Governing Standards & Reference Literature

Each claim is tracked in [docs/STANDARDS_REGISTER.md](../../../docs/STANDARDS_REGISTER.md) with the edition and clause it was verified against. ⚪ unverified (LLM-cited, not yet checked against the source), ✅ verified, ⚠️ deviation, ➖ textbook principle, 🚩 open pre-check flag.

| Claim | Type | Source (edition) | Used for | Status |
| :--- | :--- | :--- | :--- | :--- |
| CV-01 | Standard | IEC 60534-2-1:2011 | Liquid Cv equation for the open valve loss | ✅ IEC 60534-2-1:2011 §6.1 Eq. (1) |
| CV-02 | Standard | API Std 594, 9th ed. (2022); API Spec 6D, 25th ed. (2021) | Cracking pressure, non-return function | ⚪ Unverified |
| CV-03 | Literature | Fischer (1992), *Optimization* 24(3–4), 269–284 | Fischer-Burmeister function for complementarity problems | ⚪ Unverified |

## 3. Physical & Mathematical Implementation

### 3.1 Open valve loss (`open_seat_dp`)

$$\Delta P_{\text{fric}}(Q) = \frac{K_{Cv}\, \rho\, Q|Q|}{\big(\max(10^{-4},\ C_v F_R)\big)^2}, \qquad K_{Cv} = 1.732 \times 10^9$$

with a smooth viscosity correction $F_R$ (`FluidProperties.get_valve_fr`). It is not the IEC 60534-2-1 Annex A factor of the control valves: a check valve is outside the scope of IEC 60534. An equivalent trim diameter and a valve Reynolds number:

$$d_v = \max\!\left(0.002,\ 0.01\sqrt{C_v}\right)\ \text{m}, \qquad \mathrm{Re}_v = \frac{\rho\, |Q|\, d_v}{\mu\, \pi d_v^2 / 4}, \qquad F_R = \min\!\left(1,\ \max\!\left(0.4,\ \frac{\mathrm{Re}_v + 200}{\mathrm{Re}_v + 400}\right)\right)$$

$F_R$ falls from 1 (turbulent) to 0.5 at zero flow, so the loss stays quadratic in $Q$ (at most four times the turbulent value); laminar valve flow ($\Delta P \propto \mu Q$) is not reproduced.

### 3.2 Complementarity condition

A check valve is either closed or open:

| State | Flow | Pressure difference $\Delta p = P_{\text{in}} - P_{\text{out}}$ |
| :--- | :--- | :--- |
| Closed | $Q = 0$ | $\Delta p \le P_{\text{crack}}$ |
| Open | $Q > 0$ | $\Delta p = P_{\text{crack}} + \Delta P_{\text{fric}}(Q)$ |

With $a = Q / 10^{-3}$ and $b = (P_{\text{crack}} + \Delta P_{\text{fric}}(Q) - \Delta p) / 10^5$ this is the complementarity problem $a \ge 0$, $b \ge 0$, $a \cdot b = 0$.

### 3.3 Fischer-Burmeister formulation (`calculate_delta_p` with `p_in_pa`, `p_out_pa`)

$$\phi(a, b) = \sqrt{a^2 + b^2 + \varepsilon^2} - (a + b) = 0, \qquad \varepsilon = 10^{-6}$$

$\phi = 0$ holds exactly when the complementarity condition holds (for $\varepsilon \to 0$). $\phi$ is smooth, so Newton can cross between closed and open without switching equations. $\varepsilon$ smooths the corner: at the solution $a\,b = \varepsilon^2/2$, so a closed valve with 1 bar across it leaks about $5 \times 10^{-16}$ m³/s, and an open valve's $\Delta p$ misses cracking + seat friction by $\varepsilon^2/2 \cdot 10^5 \cdot 10^{-3} / Q = 5 \times 10^{-11}/Q$ Pa (0.05 Pa at $Q = 10^{-9}$ m³/s). With the earlier $\varepsilon = 10^{-4}$ that error was $5 \times 10^{-7}/Q$ Pa: a false pressure rise of several Pa for a trickle below 0.1 mL/s.

The solver gives the valve's edge this row (`use_mcp_formulation = True`, see [base_node.md](base_node.md#34-complementarity-mcp-components)): the method returns $\Delta p - 10^5 \phi$, so the edge pressure balance reads $\phi = 0$. $P_{\text{out}}$ is estimated as the downstream node pressure plus the outlet pipe loss. The Jacobian of the row is a numerical central difference of the whole row, with steps inside the smoothed corner ($0.1\,\varepsilon$ scaled: 0.01 Pa and $10^{-10}$ m³/s).

**Held seated between solves** (`update_hold`, like the held states of the relief devices): the smoothing always lets a seated valve pass a small forward flow ($a\,b = \varepsilon^2/2$), and in a ring without drive this becomes a circulation (of order $10^{-8}$ to $10^{-7}$ m³/s at $\varepsilon = 10^{-6}$, depending on Cv and cracking pressure). After each hydraulic solve a valve that is seated but passes more than `Q_DEAD_LEG` is held closed: its row becomes $Q = 0$ exactly, and the network is solved again. A held valve whose $\Delta p$ exceeds the cracking pressure by more than 0.1 Pa (`HOLD_RELEASE_MARGIN_PA`, the Newton residual tolerance at its default of $10^{-6}$ scaled by $10^5$ Pa) is released and solved again. The release is final for the run: the held solve has shown a drive above cracking, so the valve's trickle is real, although its smoothed state alone looks like a smoothing circulation. Each valve therefore changes state at most twice per run. Every run starts with no valve held or released.

**Seated or open after the solve** (`is_seated`): the valve is seated when it is held, no flow passes ($|Q| \le$ `Q_DEAD_LEG`), its $\Delta p$ does not exceed the cracking pressure (not for a released valve), or the solved pressure margin exceeds the scaled flow ($b > a$, also any reverse flow). Only a seated valve shuts in a section (stagnant pressures, see base_node.md); an open valve passing a trickle keeps its section in the solve, however small the flow.

### 3.4 Smoothed fallback (`calculate_delta_p` without pressures)

Outside the Newton system (property propagation, thermal balance) the valve uses a smooth single-valued curve:

$$\Delta P = P_{\text{crack}} \tanh\!\left(\frac{Q}{q_s}\right) + \frac{K_{Cv}\, \rho\, Q|Q|}{C_{v,b}^2}, \qquad C_{v,b} = s\, C_v F_R + (1 - s) \cdot 10^{-4}, \quad s = \tfrac{1}{2}\big(1 + \tanh(Q / q_s)\big)$$

with $q_s = 10^{-5}$ m³/s (0.6 L/min). Reverse flow sees a closed-valve leak Cv of $10^{-4}$.

### 3.5 Worked example

Cv 10, cracking 0.05 bar, water at 20 °C:

| Forward flow | Friction | $\Delta p$ when open |
| :--- | :--- | :--- |
| 30 L/min | 0.044 bar | 0.094 bar |
| 60 L/min | 0.175 bar | 0.225 bar |
| 120 L/min | 0.695 bar | 0.745 bar |

The cracking pressure stays in the open-state drop at every flow (the spring is not modelled as reaching full lift).

## 4. Thermal & Energy Balance

The pressure drop is throttling loss, with the drop of the smoothed curve (3.4):

$$\Delta T = \frac{|\Delta P|}{\rho\, c_p(T)}$$

applied to the outlet for $Q \ge 0$ and to the inlet for $Q < 0$. A closed valve passes no flow and adds no heat.

## 5. Parameter & Unit Specification Table

| Parameter (UI Label) | UI Unit | Backend Var | SI Unit | Default | Valid Range | Description |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Flow Coefficient (Cv) | Cv | `self.cv` | Cv | 10 | $\ge 0.001$ | Cv of the open valve |
| Cracking ΔP | bar (psi) | `self.cracking_pressure_bar` | bar (→ Pa) | 0.05 | $\ge 0$ | Pressure difference to open |

## 6. Operating Modes & Model Boundaries

- **Steady state:** open or closed equilibrium; no slam, no disc dynamics ($\Delta t = 0$).
- **Solver flags:**
  - `use_mcp_formulation = True`
  - `is_pressure_boundary = False`, `blocks_flow_on_shutdown = False`
- **Inactive:** `active` has no effect.
- **Reverse flow:** blocked (leakage below $10^{-11}$ m³/s at normal pressures).
- **Shut-in sections:** a seated check valve (`is_seated`, see 3.3: held, $|Q| \le$ `Q_DEAD_LEG`, $\Delta p$ not above cracking unless released from the hold, or pressure margin above the scaled flow) counts as closed for sections without a pressure boundary; an open valve passing a trickle does not. Such a section takes its pressure through the check valve as a leak path, ranked after a stopped pump and before a relief seat (see [base_node.md](base_node.md#6-operating-modes--model-boundaries)).
- **Temperatures of a closed valve:** each side of a closed check valve takes the temperature of its own nearest live neighbour or boundary (dead-leg rule in [base_node.md](base_node.md#6-operating-modes--model-boundaries)), so the inlet and outlet can differ.
- **Operating cases:** Cv and cracking pressure can be overridden per case.
- **Not modelled:** partial lift between cracking and full open, reverse flow needed to close the disc, water hammer at closing, the cracking pressure falling off at high flow.
- **Limits of the hold (3.3):**
  - A drive of at most 0.1 Pa above cracking across a held valve is not resolved: the valve stays closed. It is held in the first place when its smoothing error ($5 \times 10^{-11}/Q$ Pa, 3.3) exceeds its seat friction, e.g. Cv 1000 and cracking 0 at $Q = 10^{-6}$ m³/s; a branch that would carry such a trickle on a 0.05 Pa drive is then reported without flow. 0.1 Pa is the Newton residual tolerance of the solve at its default, so a smaller drive is below its resolution anyway; a tighter user tolerance does not move the margin.
  - The release is final for the run. If a later controller or property step removes the drive across a released valve in a ring, the smoothing circulation (see 3.3) can come back for that valve. Holding it again would let the valve switch back and forth between solves.

## 7. Verification & Benchmarks

| Test | Benchmark |
| :--- | :--- |
| `backend/tests/unit/solver/test_check_valve_mcp.py::test_fischer_burmeister_check_valve` | Cv 10, 0.05 bar, 60 L/min water: with $\Delta p$ = cracking + friction the MCP form returns that drop within 1 Pa; closed with 0.5 bar reverse difference it returns $\Delta p$ within 1 Pa |
| `test_check_valve_mcp.py::test_check_valve_mcp_in_solver` | Source tank 1 m, sink tank 10 m: the valve closes, flow below $10^{-5}$ m³/s |
| `test_check_valve_mcp.py::test_dynamic_topology_reduction` | A valve in a dead end is pruned; zero flow on its pipe |
| `backend/tests/unit/equipment/test_check_valve.py::test_smoothed_curve_without_pressures` | Smoothed curve: forward drop at 60 L/min above the cracking pressure; reverse drop negative |
| `backend/tests/unit/solver/test_stagnant_branches.py::test_dead_leg_behind_a_check_valve_takes_the_header_pressure` | A dead leg behind a closed check valve takes the header pressure |
| `backend/tests/unit/fluids/test_throttling_heat.py::test_f1_16_throttling_heat_magnitude` | Open valve: outlet temperature rise $= \Delta P/(\rho c_p)$ within 2 % |

## Data Fields

Node type: `check_valve`. Field names follow the naming rule in [base_node.md](base_node.md), which also lists the fields of every component.

| Field | Unit in file | Default |
|---|---|---|
| `cv` | Cv | 10 |
| `cracking_pressure_bar` | bar | 0.05 |
