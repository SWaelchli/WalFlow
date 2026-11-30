from simulation.equipment.base_node import HydraulicNode, Q_DEAD_LEG, total_of
from simulation.fluid_utils import FluidProperties
import math

# Smoothed Fischer-Burmeister complementarity of the seat: phi(a, b) = 0 gives a·b = FB_EPSILON²/2, so the valve's
# Δp misses cracking + seat friction by FB_EPSILON²/2 · FB_P_SCALE · FB_Q_SCALE / Q (Pa) at a flow Q, and a seated
# valve leaks FB_EPSILON²/2 · FB_Q_SCALE / b
FB_EPSILON = 1e-6
FB_P_SCALE = 100000.0
FB_Q_SCALE = 0.001
# A held valve is released once its Δp exceeds cracking by more than the Newton residual tolerance of the solve
# at its default (1e-6 scaled by FB_P_SCALE): a smaller excess is not resolved
HOLD_RELEASE_MARGIN_PA = 0.1

def open_seat_dp(cv: float, flow_rate: float, density: float, viscosity: float = 0.001) -> float:
    """Open seat friction drop: Cv with the IEC 60534 viscosity factor F_R over the nominal seat bore.
    Shared with the check valve with orifice."""
    K_CV_SI = 1.732e9
    d_v = max(0.002, 0.01 * math.sqrt(cv))
    v_v = flow_rate / (0.25 * math.pi * d_v**2)
    re_v = (density * abs(v_v) * d_v) / max(1e-7, viscosity)
    cv_adj = max(0.0001, cv * FluidProperties.get_valve_fr(re_v))
    return (K_CV_SI * density * flow_rate * abs(flow_rate)) / (cv_adj ** 2)


class CheckValve(HydraulicNode):
    """
    A check valve (non-return valve) that permits fluid flow in only one direction.
    Requires a minimum cracking pressure to open in the forward direction.
    """
    def __init__(self, name: str, cv: float = 10.0, cracking_pressure_bar: float = 0.05):
        super().__init__(name, node_type="check_valve")
        self.use_mcp_formulation = True
        self.cv = max(0.001, cv)
        self.cracking_pressure_bar = max(0.0, cracking_pressure_bar)
        # Held seated between hydraulic solves (update_hold): the smoothed complementarity always passes a small
        # forward flow, which a seated valve must not (e.g. a circulation in a ring without drive)
        self.held_closed = False
        # Released from the hold in this run: the held solve showed a drive above cracking, so its trickle is real
        # (the smoothed state alone cannot tell it from a smoothing circulation); never held again in the run
        self.released = False

        self.add_inlet()
        self.add_outlet()

    def calculate_delta_p(self, flow_rate: float, density: float, viscosity: float = 0.001, p_in_pa: float = None, p_out_pa: float = None, update_state: bool = True) -> float:
        """
        Calculates pressure drop across the check valve with viscosity correction.
        If p_in_pa and p_out_pa are provided, evaluates using the Fischer-Burmeister MCP formulation.
        Otherwise, falls back to hyperbolic tangent smoothing.
        """
        if p_in_pa is not None and p_out_pa is not None:
            if self.held_closed:
                # Seated, held between solves: the row reads Q = 0 exactly (no smoothing leak)
                return (p_in_pa - p_out_pa) - FB_P_SCALE * (flow_rate / FB_Q_SCALE)
            a, b = self._complementarity_pair(flow_rate, density, viscosity, p_in_pa, p_out_pa)
            phi = math.sqrt(a**2 + b**2 + FB_EPSILON**2) - (a + b)
            return (p_in_pa - p_out_pa) - FB_P_SCALE * phi

        K_CV_SI = 1.732e9
        cracking_pa = self.cracking_pressure_bar * 100000.0

        # Width scale for transition (1e-5 m3/s = 0.6 L/min)
        scale = 1e-5

        # Smoothed cracking pressure term
        cracking_term = cracking_pa * math.tanh(flow_rate / scale)

        # Sigmoid blend factor for valve open/closed state
        s = 0.5 * (1.0 + math.tanh(flow_rate / scale))

        effective_cv = self.cv
        d_v = max(0.002, 0.01 * math.sqrt(effective_cv))
        v_v = flow_rate / (0.25 * math.pi * d_v**2) if d_v > 0 else 0.0
        re_v = (density * abs(v_v) * d_v) / max(1e-7, viscosity)
        fr = FluidProperties.get_valve_fr(re_v)
        cv_adj = max(0.0001, effective_cv * fr)

        # Blended Cv: transitions smoothly from open cv_adj to closed leak cv (1e-4)
        cv_blended = s * cv_adj + (1.0 - s) * 1e-4

        dp_friction = (K_CV_SI * density * flow_rate * abs(flow_rate)) / (cv_blended ** 2)
        return cracking_term + dp_friction

    def _complementarity_pair(self, flow_rate, density, viscosity, p_in_pa, p_out_pa):
        """(a, b) of the complementarity 0 <= a ⊥ b >= 0: the scaled flow and the scaled pressure margin
        cracking + seat friction − Δp (zero while the valve is open, positive while it is seated)."""
        dp_friction = open_seat_dp(self.cv, flow_rate, density, viscosity)
        a = flow_rate / FB_Q_SCALE
        b = (self.cracking_pressure_bar * 100000.0 + dp_friction - (p_in_pa - p_out_pa)) / FB_P_SCALE
        return a, b

    def is_seated(self, p_in_pa: float, p_out_pa: float, flow_rate: float, density: float,
                  viscosity: float = 0.001) -> bool:
        """True when the solved state is the seated valve: held closed, no flow passes, the state lies on the
        closed branch of the complementarity (pressure margin above the scaled flow, also any reverse flow), or
        Δp does not exceed the cracking pressure. The smoothing always lets a seated valve pass a small forward
        flow (a·b = ε²/2) at a Δp just below cracking, e.g. a circulation in a ring without drive. A driven trickle
        looks the same, so the Δp test does not apply to a valve released from the hold: its held solve showed
        the drive, and it is open however small the flow."""
        if self.held_closed or abs(flow_rate) <= Q_DEAD_LEG:
            return True
        if not self.released and (p_in_pa - p_out_pa) <= self.cracking_pressure_bar * 100000.0:
            return True
        a, b = self._complementarity_pair(flow_rate, density, viscosity, p_in_pa, p_out_pa)
        return b > a

    def reset_run_state(self):
        """Every run starts with the smoothed complementarity (no valve held or released)."""
        self.held_closed = False
        self.released = False

    def update_hold(self) -> bool:
        """Between hydraulic solves, from the solved port pressures: hold a seated valve that still passes a
        smoothing flow (|Q| > Q_DEAD_LEG) closed, and release a held valve whose Δp exceeds cracking by more than
        HOLD_RELEASE_MARGIN_PA. A release is final for the run, so each valve changes at most twice. True if
        changed; the solve is then repeated."""
        inlet, outlet = self.inlets[0], self.outlets[0]
        p_in, p_out = total_of(inlet), total_of(outlet)
        if self.held_closed:
            if p_in - p_out > self.cracking_pressure_bar * 100000.0 + HOLD_RELEASE_MARGIN_PA:
                self.held_closed = False
                self.released = True
                return True
            return False
        if self.released:
            return False
        q = inlet.flow_rate
        if abs(q) > Q_DEAD_LEG and self.is_seated(p_in, p_out, q, *self.upstream_fluid()):
            self.held_closed = True
            return True
        return False

    def calculate(self):

        """
        Updates outlet conditions and status telemetry based on flow state.
        """
        inlet = self.inlets[0]
        outlet = self.outlets[0]

        dp = self.calculate_delta_p(inlet.flow_rate, inlet.density, inlet.viscosity)

        outlet.pressure = inlet.pressure - dp
        outlet.flow_rate = inlet.flow_rate
        outlet.density = inlet.density
        outlet.viscosity = inlet.viscosity

        fluid_type = getattr(self.global_settings, 'fluid_type', 'water')
        if inlet.flow_rate >= 0:
            cp = FluidProperties.get_specific_heat(fluid_type, inlet.temperature)
            dt = abs(dp) / (inlet.density * cp)
            outlet.temperature = inlet.temperature + dt
        else:
            cp = FluidProperties.get_specific_heat(fluid_type, outlet.temperature)
            dt = abs(dp) / (outlet.density * cp)
            inlet.temperature = outlet.temperature + dt

        # Dynamically update local properties based on temperature feedback
        outlet.density = FluidProperties.get_density(fluid_type, outlet.temperature)
        outlet.viscosity = FluidProperties.get_viscosity(fluid_type, outlet.temperature)
        inlet.density = FluidProperties.get_density(fluid_type, inlet.temperature)
        inlet.viscosity = FluidProperties.get_viscosity(fluid_type, inlet.temperature)

        # Outlet temperature already includes the throttling heat; do not overwrite it
        return dp
