from typing import List, Optional, Tuple
import math
import numpy as np
from scipy.interpolate import PchipInterpolator

from simulation.equipment.base_node import HydraulicNode, pump_heat_factor, pump_shaft_power, total_of
from simulation.fluid_utils import FluidProperties

GRAVITY = 9.81  # m/s², same value as Tank
# Share of the locked-rotor loss that is linear in Q (viscous at low velocity). Keeps the
# resistance well defined at zero flow; the loss at rated flow stays exactly the rated head.
LOCKED_ROTOR_LINEAR_SHARE = 0.05


class CentrifugalPump(HydraulicNode):
    """
    A Centrifugal Pump that adds head to the network.
    Supports two curve definitions:
    - duty_point (default): H(Q) = H0 + C·Q², with H0 = H_rated·(1 + rise/100).
    - datasheet_points: shape-preserving cubic Hermite interpolation (PCHIP) through
      user-entered (Q, H) datasheet points with smooth C¹ extrapolation tails.

    In both modes ΔP = ρ·g·H(Q), so the pressure rise follows the fluid density.
    - Running, reverse flow: head rises above shutoff, so a weaker parallel pump
      dead-heads instead of passing reverse flow at shut-off head.
    - Stopped (D2): locked-rotor resistance in both directions,
      ΔP = −ρ·g·H_rated·[(1−ε)·x·|x| + ε·x], x = Q/Q_rated, ε = 5 % (rated head lost at rated flow).
    - efficiency: hydraulic pump efficiency, excluding the motor (pump heat, shaft power).
    """
    def __init__(self, name: str, flow_rated: float = 100.0 / 60000.0, head_rated: float = 50.0,
                 rise_to_shutoff_pct: float = 20.0, efficiency: float = 0.75,
                 npshr_m: float = 0.0, npsh_margin_m: float = 0.5,
                 curve_points: Optional[List[Tuple[float, float]]] = None):
        super().__init__(name, node_type="centrifugal_pump")

        self.efficiency = efficiency         # 0.0 to 1.0
        self.cavitation_warning = False
        self.npshr_m = npshr_m              # required NPSH from the datasheet (m), 0 = not entered
        self.npsh_margin_m = npsh_margin_m  # margin on top of NPSHr (m)
        self.npsha_m = None                 # available NPSH at the current operating point (m)

        self._speed_ratio = 1.0
        self._ramp_nominal = None
        self.is_relief_driver = True

        if curve_points is not None:
            pts = sorted((float(q), float(h)) for q, h in curve_points)
            if len(pts) < 3:
                raise ValueError("Datasheet pump curve requires at least 3 points")
            q_arr = np.array([q for q, _ in pts], dtype=float)
            h_arr = np.array([h for _, h in pts], dtype=float)
            if not (np.all(np.isfinite(q_arr)) and np.all(np.isfinite(h_arr))):
                raise ValueError("Datasheet pump curve values must be finite")
            if np.any(q_arr < 0.0) or np.any(h_arr < 0.0):
                raise ValueError("Datasheet pump curve flows and heads must not be negative")
            if np.any(np.diff(q_arr) <= 0.0):
                raise ValueError("Datasheet pump curve flows must be strictly ascending")

            self.curve_mode = "datasheet_points"
            self.curve_points: Optional[List[Tuple[float, float]]] = pts
            self.curve_flows: Optional[List[float]] = [q for q, _ in pts]
            self.curve_heads: Optional[List[float]] = [h for _, h in pts]
            self.rise_pct = 0.0
            self.C_coeff = 0.0

            self._pchip = PchipInterpolator(q_arr, h_arr)
            self._pchip_deriv = self._pchip.derivative()
            self._q_min = float(q_arr[0])
            self._h_at_q_min = float(h_arr[0])
            self._s_min = float(self._pchip_deriv(self._q_min))
            self._q_max = float(q_arr[-1])
            self._h_at_q_max = float(h_arr[-1])
            self._s_max = float(self._pchip_deriv(self._q_max))
            self._h_peak = float(np.max(h_arr))

            # Shutoff (Q = 0) value and right-hand slope for C¹ continuity across Q = 0 and Q = Q_min
            if self._q_min == 0.0:
                self.head_shutoff = self._h_at_q_min
                self._s_zero = self._s_min
            elif self._s_min <= 0.0:
                # Smooth quadratic extension back to horizontal slope at shutoff (H'(0) = 0)
                self.head_shutoff = self._h_at_q_min - 0.5 * self._s_min * self._q_min
                self._s_zero = 0.0
            else:
                # Drooping curve with shutoff omitted: linear C¹ tangent back to Q = 0
                self.head_shutoff = self._h_at_q_min - self._s_min * self._q_min
                self._s_zero = self._s_min
            self._h_shutoff_nom = self.head_shutoff

            # If a flat end segment gives s_max == 0, bend smoothly downward so head crosses zero
            self._k_tail = (
                max((self._h_peak - self._h_at_q_max) / (self._q_max ** 2), 1e-6)
                if self._s_max == 0.0 else 0.0
            )

            # Reference rating used for solver initial flow scaling and stopped locked-rotor resistance
            self.flow_rated = 0.75 * self._q_max
            self.head_rated = max(1e-3, self._nominal_head(self.flow_rated))
            self._k_rev = max(
                (self._h_peak - self._h_at_q_max) / (self._q_max ** 2),
                0.2 * self.head_rated / (self.flow_rated ** 2),
            )
        else:
            self.curve_mode = "duty_point"
            self.curve_points = None
            self.curve_flows = None
            self.curve_heads = None
            self._pchip = None
            self._pchip_deriv = None

            # Engineering Specs (SI Units)
            self.flow_rated = flow_rated         # m3/s
            self.head_rated = head_rated         # m
            self.rise_pct = rise_to_shutoff_pct  # %

            # Internal curve coefficients (head)
            self.head_shutoff = self.head_rated * (1.0 + self.rise_pct / 100.0)
            if self.flow_rated > 0:
                self.C_coeff = (self.head_rated - self.head_shutoff) / (self.flow_rated**2)  # m/(m³/s)², ≤ 0
            else:
                self.C_coeff = 0.0

        self.add_inlet()
        self.add_outlet()

    def _nominal_head(self, q: float) -> float:
        """Head (m) at nominal speed (λ = 1) for a datasheet-points curve."""
        if q < 0.0:
            return self._h_shutoff_nom + self._s_zero * q + self._k_rev * q * q
        if q < self._q_min:
            if self._s_min <= 0.0:
                return self._h_at_q_min + (self._s_min / (2.0 * self._q_min)) * (q * q - self._q_min * self._q_min)
            return self._h_at_q_min + self._s_min * (q - self._q_min)
        if q <= self._q_max:
            return float(self._pchip(q))
        dq = q - self._q_max
        return self._h_at_q_max + self._s_max * dq - self._k_tail * dq * dq

    def _nominal_head_derivative(self, q: float) -> float:
        """dH/dQ (m / (m³/s)) at nominal speed (λ = 1) for a datasheet-points curve."""
        if q < 0.0:
            return self._s_zero + 2.0 * self._k_rev * q
        if q < self._q_min:
            if self._s_min <= 0.0:
                return (self._s_min / self._q_min) * q
            return self._s_min
        if q <= self._q_max:
            return float(self._pchip_deriv(q))
        dq = q - self._q_max
        return self._s_max - 2.0 * self._k_tail * dq

    def is_extrapolated(self, flow_rate: float) -> bool:
        """True when running in forward flow outside the entered datasheet [Q_min, Q_max] span."""
        if self._pchip is None or flow_rate <= 1e-12:
            return False
        lam = self._speed_ratio
        if lam <= 0.0:
            return False
        q_nom = flow_rate / lam
        return bool(q_nom < self._q_min - 1e-12 or q_nom > self._q_max + 1e-12)

    def zero_head_flow(self) -> Optional[float]:
        """Forward flow (m³/s) where the datasheet curve crosses zero head above Q_max, if positive at Q_max."""
        if self._pchip is None or self._speed_ratio <= 0.0:
            return None
        if self._h_at_q_max <= 0.0:
            return self._q_max * self._speed_ratio
        if self._k_tail > 0.0:
            disc = self._s_max * self._s_max + 4.0 * self._k_tail * self._h_at_q_max
            dq = (self._s_max + math.sqrt(disc)) / (2.0 * self._k_tail)
            return (self._q_max + dq) * self._speed_ratio
        if self._s_max < 0.0:
            return (self._q_max - self._h_at_q_max / self._s_max) * self._speed_ratio
        return None

    def apply_relief_ramp(self, lam: float) -> None:
        """Speed ramp by the affinity laws: Q ∝ n, H ∝ n² (C_coeff stays the same)."""
        if not getattr(self, 'active', True):
            return  # a stopped pump is a resistance, not a driver
        if self._ramp_nominal is None:
            self._ramp_nominal = (self.flow_rated, self.head_rated, self.head_shutoff)
        q, h, h0 = self._ramp_nominal
        self._speed_ratio = float(lam)
        self.flow_rated = q * lam
        self.head_rated = h * lam * lam
        self.head_shutoff = h0 * lam * lam

    def reset_relief_ramp(self) -> None:
        if self._ramp_nominal is not None:
            self.flow_rated, self.head_rated, self.head_shutoff = self._ramp_nominal
            self._ramp_nominal = None
        self._speed_ratio = 1.0

    def _locked_rotor_head(self, flow_rate: float) -> float:
        """Head loss (m, signed with the flow) of the stopped pump."""
        if self.flow_rated <= 0:
            return 0.0
        x = flow_rate / self.flow_rated
        e = LOCKED_ROTOR_LINEAR_SHARE
        return self.head_rated * ((1.0 - e) * x * abs(x) + e * x)

    def _locked_rotor_head_derivative(self, flow_rate: float) -> float:
        if self.flow_rated <= 0:
            return 0.0
        x = flow_rate / self.flow_rated
        e = LOCKED_ROTOR_LINEAR_SHARE
        return self.head_rated * (2.0 * (1.0 - e) * abs(x) + e) / self.flow_rated

    def calculate_delta_p(self, flow_rate: float, density: float, viscosity: float = 0.001) -> float:
        """Pressure rise (Pa) at the given flow; negative when the pump acts as a resistance."""
        rho_g = density * GRAVITY
        if not getattr(self, 'active', True):
            return -rho_g * self._locked_rotor_head(flow_rate)
        if self._pchip is not None:
            lam = self._speed_ratio
            if lam <= 0.0:
                return 0.0
            return rho_g * (lam * lam) * self._nominal_head(flow_rate / lam)
        # C ≤ 0: falling curve for forward flow, mirrored (rising) for reverse flow
        return rho_g * (self.head_shutoff + self.C_coeff * flow_rate * abs(flow_rate))

    def calculate_dp_derivative(self, flow_rate: float, density: float, viscosity: float = 0.001) -> float:
        rho_g = density * GRAVITY
        if not getattr(self, 'active', True):
            return -rho_g * self._locked_rotor_head_derivative(flow_rate)
        if self._pchip is not None:
            lam = self._speed_ratio
            if lam <= 0.0:
                return 0.0
            return rho_g * lam * self._nominal_head_derivative(flow_rate / lam)
        return 2.0 * rho_g * self.C_coeff * abs(flow_rate)

    def shaft_power(self) -> float:
        """Shaft power (W) at the current operating point (`pump_shaft_power`); 0 when stopped."""
        if not self.inlets or not self.outlets:
            return 0.0
        return pump_shaft_power(self.inlets[0].flow_rate, total_of(self.outlets[0]) - total_of(self.inlets[0]),
                                self.efficiency, getattr(self, 'active', True))

    def calculate(self):
        """
        Updates the outlet port's state.
        """
        inlet = self.inlets[0]
        outlet = self.outlets[0]

        # NPSH check
        fluid_type = self.global_settings.fluid_type if self.global_settings else 'water'
        self.update_npsh(inlet)

        # Calculate the generated pressure
        dp = self.calculate_delta_p(inlet.flow_rate, inlet.density, inlet.viscosity)

        # Update outlet conditions
        outlet.pressure = inlet.pressure + dp
        outlet.flow_rate = inlet.flow_rate
        outlet.density = inlet.density
        outlet.viscosity = inlet.viscosity

        # Pump heat: dT = |dP|/(rho·cp)·(1−η)/η while the pump raises the pressure; a stopped or braking
        # pump (dP < 0) is a pure resistance, so all its pressure loss becomes heat (throttling)
        cp = FluidProperties.get_specific_heat(fluid_type, inlet.temperature)
        dt = (abs(dp) / (inlet.density * cp)) * pump_heat_factor(dp, self.efficiency, getattr(self, 'active', True))

        if inlet.flow_rate >= 0:
            outlet.temperature = inlet.temperature + dt
        else:
            inlet.temperature = outlet.temperature + dt

        # Dynamically update local properties based on temperature feedback
        outlet.density = FluidProperties.get_density(fluid_type, outlet.temperature)
        outlet.viscosity = FluidProperties.get_viscosity(fluid_type, outlet.temperature)
        inlet.density = FluidProperties.get_density(fluid_type, inlet.temperature)
        inlet.viscosity = FluidProperties.get_viscosity(fluid_type, inlet.temperature)

        return dp
