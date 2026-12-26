import math

from simulation.equipment.base_node import HydraulicNode, total_of
from simulation.equipment.check_valve import FB_P_SCALE
from simulation.fluid_utils import FluidProperties

# Separate from check_valve.FB_EPSILON (1e-6): a 1 Pa corner width avoids line-search stalls when a
# temperature-dependent vapour-pressure limit shifts slightly between outer iterations (~0.7 Pa at the corner,
# 5e-6 Pa at a 1 bar margin).
FLOW_LIMIT_FB_EPSILON = 1e-5

FLOW_DIRECTIONS = ("supply", "draw")
# common_pressure: one pressure at all ports, the set flow is the total and the split is solved;
# total_split: the set flow is the total, each connected port takes an equal share at its own pressure;
# per_port: each connected port takes its own set flow (port_flows) at its own pressure
FLOW_SPLITS = ("common_pressure", "total_split", "per_port")


class FlowBoundary(HydraulicNode):
    """
    Constant Flow Boundary — supplies or draws a fixed volumetric flow rate.

    Uses a high-stiffness spring formulation to force the flow through each of its outlets to the set flow (m³/s),
    signed: out of the boundary for a supply, into it for a draw.

    Ports
    -----
    1 to 8 neutral ports (port-0 .. port-(N-1)) on the canvas. The parser puts hidden nodes at them (one shared node
    for common_pressure, one per connected port otherwise) and links each to an outlet of this node by a BoundaryLink;
    port_hubs maps a canvas port to its hidden node and port there.
    """

    MIN_PORTS = 1
    MAX_PORTS = 8
    _BASE_STIFFNESS_PA_PER_M3S = 1e10
    # Numerical guard only: limits the pressure change the spring can impose against the set direction (solver search
    # steps). The user-facing limits are max_discharge_pressure (supply) and min_suction_pressure (draw).
    _HARD_CAP_PA = 20_000_000.0

    def __init__(
        self,
        name: str,
        set_flow: float = 8.333e-4,           # 50 L/min default
        temperature: float = 293.15,          # 20 °C default
        max_discharge_pressure: float = 50e5, # Pa(a): supply pressure limit, 50 bar(a) default
        min_suction_pressure: float = None,   # Pa(a): draw pressure limit; None defaults to the fluid's vapour pressure
        direction: str = "supply",
        flow_split: str = "common_pressure",
        num_ports: int = 1,
        port_flows: list = None,              # m³/s per canvas port (per_port); None gives every port set_flow
    ):
        super().__init__(name, node_type="flow_boundary")

        self.set_flow = abs(float(set_flow))            # m³/s, magnitude; direction gives the sign
        self.temperature = float(temperature)           # K
        self.max_discharge_pressure = float(max_discharge_pressure)  # Pa(a)
        self._min_suction_pressure = None if min_suction_pressure is None else float(min_suction_pressure)  # Pa(a) or None
        self.direction = direction
        self.flow_split = flow_split
        self.num_ports = num_ports
        self.port_flows = [abs(float(q)) for q in port_flows] if port_flows is not None else None
        self.port_hubs = {}   # canvas port index -> (hidden node, its port index), set by the parser
        self.outlet_ports = []   # outlet index -> its canvas port, set by the parser
        self._last_draw_temps = {}  # outlet index -> last arriving fluid temperature while drawing

        self.pressure_cap_reached = False    # supply: outlet pressure held at max_discharge_pressure
        self.suction_limit_reached = False   # draw: outlet pressure held at min_suction_pressure

        self.is_pressure_boundary = False
        self.blocks_flow_on_shutdown = False
        # The pressure limit is a complementarity row (calculate_delta_p with p_in_pa, p_out_pa): a plain clamp has
        # zero slope on the limit, and Newton fails once draws pull their ports down to it
        self.use_mcp_formulation = True

        # A draw only lowers pressures when ramped up, so it drives no relief
        self.is_relief_driver = direction == "supply"
        self._ramp_nominal_flow = None

    @property
    def is_draw(self) -> bool:
        return self.direction == "draw"

    def apply_relief_ramp(self, lam: float) -> None:
        """Flow ramp: set flow ∝ lam."""
        if self._ramp_nominal_flow is None:
            self._ramp_nominal_flow = self.set_flow
        self.set_flow = self._ramp_nominal_flow * lam

    def reset_relief_ramp(self) -> None:
        if self._ramp_nominal_flow is not None:
            self.set_flow = self._ramp_nominal_flow
            self._ramp_nominal_flow = None

    def _link_flow(self, total: float, outlet: int = 0) -> float:
        """Signed flow of one outlet (link): the total, its equal share over the links for total_split, or its port's
        own set flow for per_port (scaled like set_flow by a relief ramp)."""
        if self.flow_split == "per_port" and self.port_flows is not None and outlet < len(self.outlet_ports):
            nominal = self._ramp_nominal_flow if self._ramp_nominal_flow is not None else self.set_flow
            q = self.port_flows[self.outlet_ports[outlet]] * (total / nominal if nominal > 0.0 else 1.0)
        elif self.flow_split == "total_split":
            q = total / max(1, len(self.outlets))
        else:
            q = total
        return -q if self.is_draw else q

    def target_flow(self, outlet: int = 0) -> float:
        """Signed set flow of an outlet, positive out of the boundary."""
        return self._link_flow(self.set_flow, outlet)

    def stiffness(self, outlet: int = 0) -> float:
        # 10 MPa per 1 % flow deviation, referenced to the case flow (unchanged by a relief ramp)
        q_ref = self._link_flow(self._ramp_nominal_flow if self._ramp_nominal_flow is not None else self.set_flow,
                                outlet)
        if abs(q_ref) < 1e-6:
            return self._BASE_STIFFNESS_PA_PER_M3S
        return 1.0e7 / (0.01 * abs(q_ref))

    @property
    def min_suction_pressure(self) -> float:
        """Active draw suction limit in Pa(a) for outlet 0 (explicit override or fluid vapour pressure)."""
        return self.effective_min_suction_pressure(0)

    @min_suction_pressure.setter
    def min_suction_pressure(self, value) -> None:
        self._min_suction_pressure = None if value is None else float(value)

    def _outlet_temperature(self, outlet: int = 0) -> float:
        """Fluid temperature at outlet `outlet` for vapour-pressure lookup: the hidden hub's link port
        (the mixed temperature arriving from the network on a draw), falling back to self.temperature.
        If flow reverses temporarily on a draw (flow_rate > 0), keep the last drawing temperature so the
        boundary's hidden temperature_k never drops Pv and causes a 2-cycle."""
        if outlet < len(self.outlet_ports):
            hub_entry = self.port_hubs.get(self.outlet_ports[outlet])
            if hub_entry is not None:
                hub = hub_entry[0]
                link_port = hub.port(hub.num_ports - 1)
                if link_port is not None:
                    if outlet >= len(self.outlets) or self.outlets[outlet].flow_rate <= 0.0:
                        self._last_draw_temps[outlet] = link_port.temperature
                        return link_port.temperature
                    return self._last_draw_temps.get(outlet, self.temperature)
        return self.temperature

    def effective_min_suction_pressure(self, outlet: int = 0) -> float:
        """Active draw suction limit in Pa(a) for `outlet`: explicit user value, or fluid vapour pressure."""
        if self._min_suction_pressure is not None:
            return self._min_suction_pressure
        return FluidProperties.get_vapor_pressure(self._get_fluid_type(), self._outlet_temperature(outlet))

    def _atm(self) -> float:
        return getattr(self.global_settings, 'atmospheric_pressure', 101325.0) if self.global_settings else 101325.0

    def _dp_limits(self, outlet: int = 0) -> tuple:
        """(lowest, highest) spring dp; the outlet pressure is P_atm - dp (the solver pins the node to P_atm)."""
        if self.is_draw:
            return -self._HARD_CAP_PA, self._atm() - self.effective_min_suction_pressure(outlet)
        return -max(0.0, self.max_discharge_pressure - self._atm()), self._HARD_CAP_PA

    def refresh_warnings(self) -> None:
        """Flags set when the flow is limited by the pressure limit of its direction (the solve caps total pressure)."""
        totals = [total_of(p) for p in self.outlets]
        self.pressure_cap_reached = bool(not self.is_draw and totals
                                         and max(totals) >= self.max_discharge_pressure - 1.0)
        self.suction_limit_reached = bool(
            self.is_draw and totals
            and any(t <= self.effective_min_suction_pressure(i) + 1.0 for i, t in enumerate(totals))
        )

    def _get_fluid_type(self) -> str:
        return getattr(self.global_settings, 'fluid_type', 'water')

    def _set_port_fluid_properties(self, port, temp_k: float) -> None:
        fluid_type = self._get_fluid_type()
        port.temperature = temp_k
        port.density = FluidProperties.get_density(fluid_type, temp_k)
        port.viscosity = FluidProperties.get_viscosity(fluid_type, temp_k)

    def calculate_delta_p(self, flow_rate: float, density: float, viscosity: float = 0.001, outlet: int = 0,
                          p_in_pa: float = None, p_out_pa: float = None, update_state: bool = True) -> float:
        """
        Flow Mode: spring curve forcing the flow of outlet `outlet` (signed, out of the boundary) to its set flow.
        dp = stiffness * (Q_actual - Q_target), 10 MPa per 1 % flow deviation, within the pressure limits.
        With p_in_pa and p_out_pa (the solver's edge row): the limit as a smoothed Fischer-Burmeister complementarity
        between the margin m of the outlet pressure to its limit and m - c, c the margin of the spring's outlet
        pressure. phi = 0 is the outlet pressure max(limit, spring) of a draw (min for a supply) within the smoothing
        (m (m - c) = FLOW_LIMIT_FB_EPSILON²/2 scaled), with a slope on both sides of the limit. Returns Δp - FB_P_SCALE phi.
        """
        # A plain clamp: a slope k again for flow against the direction (no reverse flow on a limit) would put a kink at
        # zero flow, where the solve starts, and fails the line search (Jeppson 48-pipe network)
        dp = self.stiffness(outlet) * (flow_rate - self.target_flow(outlet))
        lo, hi = self._dp_limits(outlet)
        if p_in_pa is None or p_out_pa is None:
            return max(lo, min(hi, dp))
        # The numerical guard on the other side stays a plain clamp, as without the pressures
        if self.is_draw:
            limit_out = p_in_pa - hi        # the outlet pressure the spring may pull down to
            m, c = (p_out_pa - limit_out) / FB_P_SCALE, (p_in_pa - max(lo, dp) - limit_out) / FB_P_SCALE
        else:
            limit_out = p_in_pa - lo        # the outlet pressure the spring may push up to
            m, c = (limit_out - p_out_pa) / FB_P_SCALE, (limit_out - (p_in_pa - min(hi, dp))) / FB_P_SCALE
        phi = math.sqrt(m**2 + (m - c)**2 + FLOW_LIMIT_FB_EPSILON**2) - (m + (m - c))
        return (p_in_pa - p_out_pa) - FB_P_SCALE * phi

    def calculate(self) -> float:
        """Stamps the set temperature and its fluid properties on the outlets (the solver pins the node pressure)."""
        for outlet in self.outlets:
            self._set_port_fluid_properties(outlet, self.temperature)
        return 0.0

    # Canvas ports, read from the hidden nodes (telemetry, sensing)
    def port(self, port_idx: int):
        """The port of the pipe on canvas port port_idx (at its hidden node), or None when no pipe is on it."""
        hub = self.port_hubs.get(port_idx)
        return hub[0].port(hub[1]) if hub else None

    def port_flow_into(self, port_idx: int) -> float:
        """Volume flow into the boundary through port_idx (negative for a supply; 0 without a pipe)."""
        hub = self.port_hubs.get(port_idx)
        return hub[0].port_flow_into(hub[1]) if hub else 0.0
