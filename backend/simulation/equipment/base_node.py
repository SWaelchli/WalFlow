from typing import List, Optional
import uuid

# Import the Port schema from our sibling file
from simulation.schemas import GlobalSettings, Port
from simulation.fluid_utils import FluidProperties

# Two "no flow" thresholds for two questions, kept apart on purpose:
# m³/s: below this the flow sign is solver noise (mass rows converge to ~2e-10, Newton step_tol >= 1e-9) and carries
# no temperature (dead leg); real trickles, e.g. ~3e-8 through a Cv 0.001 valve, stay above it
Q_DEAD_LEG = 1e-9
# m³/s (6 mL/min): an edge below this flow anchors no pressure group (stagnant pressures; a check valve is closed by
# its solved state, CheckValve.is_seated); a port between the two thresholds is flagged stagnant but still carries
# its flow's temperature
Q_STAGNANT = 1e-7


def total_of(port) -> float:
    """Total pressure at a port: static plus the velocity head of its pipe, as the solver reported it; the static
    pressure where no total is reported (before a solve, or while the solver still writes totals to the ports)."""
    return port.pressure if port.total_pressure is None else port.total_pressure


def select_inward(items, inflow):
    """The items that feed a node, given their inward flow (positive into the node): flows above Q_DEAD_LEG. A smaller
    flow is solver noise and feeds no mix (a 1e-10 m³/s trickle 70 K hotter would shift it 0.1 K), unless only such
    flows arrive and together they exceed Q_DEAD_LEG: then they are what leaves, and all of them count."""
    signed = [x for x in items if inflow(x) > 0]
    live = [x for x in signed if inflow(x) > Q_DEAD_LEG]
    if live:
        return live
    return signed if sum(inflow(x) for x in signed) > Q_DEAD_LEG else []

# Lowest pump efficiency the parser accepts (1 %); guards shaft power and heat against division by zero
MIN_PUMP_EFFICIENCY = 0.01


def pump_shaft_power(flow_rate: float, dp_rise: float, efficiency: float, active: bool = True) -> float:
    """Shaft power (W) of a pump: |Q|·dP/eta while it raises the pressure (dP > 0), in reverse flow too,
    where the motor still drives the impeller; 0 when it is stopped or braking (dP <= 0)."""
    if not active or dp_rise <= 0:
        return 0.0
    return abs(flow_rate) * dp_rise / max(MIN_PUMP_EFFICIENCY, efficiency)


def pump_heat_factor(dp_rise: float, efficiency: float, active: bool = True) -> float:
    """Share of the pump |dP| that heats the fluid: (1 - eta)/eta while it raises the pressure, so the heat
    is P_shaft - |Q|·dP; 1 when it is stopped or braking (dP < 0), as in a throttle. Depends on the sign of dP
    only, so the heat does not jump when a dead-headed pump's flow changes sign."""
    if not active or dp_rise < 0:
        return 1.0
    eta = max(MIN_PUMP_EFFICIENCY, efficiency)
    return (1.0 - eta) / eta

class HydraulicNode:
    """
    This is the parent class for ALL equipment in WalFlow. 
    Pumps, Valves, Tanks, and Pipes will all inherit from this.
    It ensures every piece of equipment has standard inlets, outlets, and a calculate method.
    """
    def __init__(self, name: str, node_type: str):
        self.id = str(uuid.uuid4())  # Unique ID for the React Flow canvas to track
        self.name = name
        self.node_type = node_type   # e.g., "centrifugal_pump", "gate_valve"
        self.global_settings: Optional[GlobalSettings] = None  # To be injected by GraphParser
        self.active = True          # Component active status (can be overridden per case)
        
        # Solver categorization properties (overridden by subclasses to support solver dynamic pruning and MCP)
        self.is_pressure_boundary = False
        self.blocks_flow_on_shutdown = False
        self.use_mcp_formulation = False

        # Relief analysis: drivers (pumps, sources) scale with a ramp factor to find the
        # steady state at which a relief device reaches its set pressure. Subclasses that drive
        # the system set is_relief_driver and override apply_relief_ramp / reset_relief_ramp.
        self.is_relief_driver = False
        self.relief_ramp_enabled = True  # user switch "Ramp during relief analysis"

        # Every node can have multiple inlets and outlets
        self.inlets: List[Port] = []
        self.outlets: List[Port] = []

    def add_inlet(self) -> Port:
        new_port = Port()
        self.inlets.append(new_port)
        return new_port

    def add_outlet(self) -> Port:
        new_port = Port()
        self.outlets.append(new_port)
        return new_port

    def calculate_temperature(self):
        """
        Default temperature calculation: Energy balance for mixing.
        Direction-aware: Uses ports with INWARD flow as sources.
        """
        total_mass_flow = 0.0
        weighted_temp_sum = 0.0
        
        # Check all ports (inlets and outlets) for inward flow
        inward_ports = self.inward_ports()
        inward_ids = {id(p) for p in inward_ports}
        outward_ports = [p for p in self.inlets + self.outlets if id(p) not in inward_ids]

        if not inward_ports:
            return
            
        # If we only have ONE inward port and NO specialized delta-T logic has been applied
        # to the outward ports yet, we just propagate the inward temperature.
        # Specialized nodes (HX, Orifice) set their outlet temp BEFORE calling this.
        
        # Enthalpy balance: sum(m_i * h_i) = m_total * h_mix, with h = integral of cp dT
        fluid_type = getattr(self.global_settings, 'fluid_type', 'water')
        enthalpy_sum = 0.0
        for port in inward_ports:
            m_dot = abs(port.flow_rate) * port.density
            total_mass_flow += m_dot
            weighted_temp_sum += m_dot * port.temperature
            enthalpy_sum += m_dot * FluidProperties.get_enthalpy(fluid_type, port.temperature)

        # inward_ports only holds ports with positive inward flow, so total_mass_flow > 0
        mix_temp = FluidProperties.get_temperature_from_enthalpy(
            fluid_type, enthalpy_sum / total_mass_flow, weighted_temp_sum / total_mass_flow)

        for port in outward_ports:
            port.temperature = mix_temp

    def temperature_slope(self) -> float:
        """Change of the leaving temperature per kelvin of the mixed arriving temperature, used by the solver's
        junction mixing solve. 1 when the node's own heating does not depend on the inlet temperature."""
        return 1.0

    def inward_ports(self) -> List[Port]:
        """The ports that feed the node (select_inward): inward flow is q on an inlet and -q on an outlet."""
        outlet_ids = {id(p) for p in self.outlets}
        return select_inward(self.inlets + self.outlets, lambda p: -p.flow_rate if id(p) in outlet_ids else p.flow_rate)

    def has_inflow(self) -> bool:
        """True when a port feeds the node (inward_ports): flow at or below Q_DEAD_LEG does not count, unless together
        the arriving flows exceed it."""
        return bool(self.inward_ports())

    def update_outward_properties(self) -> None:
        """Density and viscosity of the ports with outward flow at their own temperature (junctions)."""
        if not self.global_settings:
            return
        fluid_type = self.global_settings.fluid_type
        inward_ids = {id(p) for p in self.inward_ports()}
        for port in (p for p in self.inlets + self.outlets if id(p) not in inward_ids):
            port.density = FluidProperties.get_density(fluid_type, port.temperature)
            port.viscosity = FluidProperties.get_viscosity(fluid_type, port.temperature)

    def update_npsh(self, inlet) -> None:
        """NPSHa = (P_total - Pv)/(rho g) at a pump suction, always reported: the total suction pressure, static
        plus the suction velocity head (total_of). The cavitation warning is raised when NPSHa < NPSHr + margin
        (NPSHr 0 when no datasheet value is entered)."""
        fluid_type = getattr(self.global_settings, 'fluid_type', 'water')
        pv = FluidProperties.get_vapor_pressure(fluid_type, inlet.temperature)
        self.npsha_m = (total_of(inlet) - pv) / (max(1.0, inlet.density) * 9.81)
        # Pump attributes (only pumps call this)
        required = (getattr(self, 'npshr_m', None) or 0.0) + getattr(self, 'npsh_margin_m', 0.0)
        self.cavitation_warning = bool(getattr(self, 'active', True) and self.npsha_m < required)

    def apply_relief_ramp(self, lam: float) -> None:
        """Scales the driving parameters to the fraction lam (0..1) of their case value.
        Overridden by relief drivers; reset_relief_ramp() restores the case value."""
        pass

    def reset_relief_ramp(self) -> None:
        """Restores the case values changed by apply_relief_ramp()."""
        pass

    def upstream_fluid(self) -> tuple:
        """(density, viscosity) at the port the flow enters by in the last property pass (port 0 of its side): the
        inlet in forward flow, the outlet in reverse flow, the inlet without flow. Held fixed during a solve."""
        if self.inlets and (self.inlets[0].flow_rate >= 0 or not self.outlets):
            return self.inlets[0].fluid()
        if self.outlets:
            return self.outlets[0].fluid()
        return 1000.0, 0.001

    def calculate(self):
        """
        The simulation engine will call this method iteratively.
        This is just a placeholder. When we create the specific Pump or Valve classes,
        we will override this method with the actual mathematical logic (like the pump curve).
        """
        raise NotImplementedError("This method must be overridden by the specific equipment class.")

    def calculate_dp_derivative(self, flow_rate: float, density: float, viscosity: float = 0.001) -> float:
        """
        Numerical derivative fallback of pressure drop with respect to flow rate.
        Can be overridden by subclasses for analytical derivatives.
        """
        dq = 1e-6
        has_update_state = getattr(self, 'has_update_state_param', False) or (self.node_type in ['pressure_safety_valve', 'rupture_disc', 'check_valve'])

        # Provided by resistive subclasses; not defined here, as hasattr(node, 'calculate_delta_p') tells them apart
        delta_p = getattr(self, 'calculate_delta_p')
        if has_update_state:
            dp_plus = delta_p(flow_rate + dq, density, viscosity, update_state=False)
            dp_minus = delta_p(flow_rate - dq, density, viscosity, update_state=False)
        else:
            dp_plus = delta_p(flow_rate + dq, density, viscosity)
            dp_minus = delta_p(flow_rate - dq, density, viscosity)

        return (dp_plus - dp_minus) / (2.0 * dq)


class InlineNode(HydraulicNode):
    """
    A component with two neutral ports (port-0, port-1) and the same law in both flow directions: an odd
    calculate_delta_p. It is no node of the solve: the parser makes it a ComponentLink edge between two hidden
    junctions at its ports, which evaluates it at its upstream fluid and fills its ports (flow_rate positive into the
    component).
    """
    def __init__(self, name: str, node_type: str):
        super().__init__(name, node_type)
        self.ports: List[Port] = [Port(), Port()]

    def calculate(self):
        raise TypeError(f"'{self.name}' is solved by its ComponentLink, not as a node")

    def upstream_port(self) -> Port:
        """The port the flow enters by; port 0 without flow."""
        return self.ports[1] if self.ports[1].flow_rate > 0 else self.ports[0]

    def downstream_port(self) -> Port:
        return self.ports[0] if self.ports[1].flow_rate > 0 else self.ports[1]


class NeutralPortNode(HydraulicNode):
    """
    A node with num_ports neutral ports (port-0 .. port-(N-1)), each usable as inlet or outlet: junction, tank,
    pressure boundary. All its ports share one pressure.

    The solver works with inlets and outlets: the parser gives each connected port an inlet slot when the pipe is
    drawn into the node and an outlet slot when it is drawn out of it (assign_port). Flows are signed, so the drawn
    direction only sets the sign. port_slots maps a port index to its slot for the telemetry.
    """
    MIN_PORTS = 1
    MAX_PORTS = 8
    # All ports share one total pressure: the dead-port rule of the static pressure report takes all of them as one side
    single_side = True

    def __init__(self, name: str, node_type: str, num_ports: int = 1):
        super().__init__(name, node_type)
        self.num_ports = num_ports
        self.port_slots = {}   # port index -> ("inlet" | "outlet", slot index)

    def assign_port(self, port_idx: int, as_inlet: bool) -> str:
        """Slot handle ("inlet-i" / "outlet-i") for a pipe on port_idx, drawn into (as_inlet) or out of the node."""
        if port_idx in self.port_slots:
            raise ValueError(f"Port {port_idx + 1} takes one pipe")  # 1-based, as on the canvas
        if as_inlet:
            self.add_inlet()
            slot = ("inlet", len(self.inlets) - 1)
        else:
            self.add_outlet()
            slot = ("outlet", len(self.outlets) - 1)
        self.port_slots[port_idx] = slot
        return f"{slot[0]}-{slot[1]}"

    def port(self, port_idx: int):
        """The slot port of port_idx, or None when no pipe is on it."""
        slot = self.port_slots.get(port_idx)
        if slot is None:
            return None
        return (self.inlets if slot[0] == "inlet" else self.outlets)[slot[1]]

    def port_flow_into(self, port_idx: int) -> float:
        """Volume flow into the node through port_idx (positive in, negative out; 0 without a pipe)."""
        slot = self.port_slots.get(port_idx)
        if slot is None:
            return 0.0
        q = (self.inlets if slot[0] == "inlet" else self.outlets)[slot[1]].flow_rate
        return q if slot[0] == "inlet" else -q
