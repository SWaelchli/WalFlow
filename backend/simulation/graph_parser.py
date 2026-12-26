import math
from typing import List, Dict, Any, Optional
from pydantic import ValidationError
from simulation.schemas import ReactFlowGraph, ReactFlowNode, ReactFlowEdge, HydraulicNetwork
from simulation.equipment.tank import Tank
from simulation.equipment.centrifugal_pump import CentrifugalPump
from simulation.equipment.volumetric_pump import VolumetricPump
from simulation.equipment.linear_control_valve import LinearControlValve
from simulation.equipment.linear_regulator import LinearRegulator
from simulation.equipment.pipe import Pipe
from simulation.equipment.orifice import Orifice
from simulation.equipment.junction import Junction
from simulation.equipment.measure_point import MeasurePoint
from simulation.equipment.heat_exchanger import HeatExchanger
from simulation.equipment.filter import Filter
from simulation.equipment.remote_control_valve import RemoteControlValve
from simulation.equipment.three_way_tcv import ThreeWayTCV
from simulation.equipment.check_valve import CheckValve
from simulation.equipment.check_valve_orifice import CheckValveOrifice
from simulation.equipment.pressure_safety_valve import PressureSafetyValve
from simulation.equipment.rupture_disc import RuptureDisc
from simulation.equipment.calibrated_restriction import CalibratedRestriction
from simulation.equipment.reducer import Reducer
from simulation.equipment.pressure_boundary import PressureBoundary
from simulation.equipment.flow_boundary import FlowBoundary, FLOW_DIRECTIONS, FLOW_SPLITS
from simulation.equipment.base_node import HydraulicNode, InlineNode, NeutralPortNode, MIN_PUMP_EFFICIENCY
from simulation.equipment.component_link import ComponentLink, BoundaryLink
from simulation.fluid_utils import FluidProperties

# Valves whose pressure drop uses the IEC 60534-2-1 Annex A F_R: they carry F_L, F_d and the connected pipe bore
IEC_VALVE_TYPES = ('linear_control_valve', 'linear_regulator', 'remote_control_valve', 'three_way_tcv')


class ModelInputError(ValueError):
    """Invalid or missing user input in the diagram. The message names the component and is
    safe to show to the user unchanged."""


def _relief_pressure_barg(d: dict, key: str, name: str, what: str) -> float:
    """Relief set / burst pressure in bar(g). Files from before the switch store bar(a) under
    another key and are not converted: the device must be re-entered from its datasheet."""
    value = d.get(key)
    if value is None or value == '':
        raise ModelInputError(f"'{name}': {what} in bar(g) missing. Enter the {what} from the datasheet as gauge pressure.")
    value = float(value)
    if value <= 0.0:
        raise ModelInputError(f"'{name}': {what} must be above 0 bar(g).")
    return value

def _parse_signal_handle(handle) -> tuple:
    """(port type, port index) of a signal line's source handle, e.g. "signal-inlet-0" or "inlet-0";
    anything else senses outlet 0 (legacy node-level sensing)."""
    parts = str(handle or "").split('-')
    if len(parts) >= 2 and parts[-1].isdigit() and parts[-2] in ("inlet", "outlet"):
        return parts[-2], int(parts[-1])
    return "outlet", 0


def _neutral_port(handle, pipe_end: bool = False):
    """Port number k of a neutral handle ("port-k" / "signal-port-k"; a pipe end takes only "port-k"), None for
    any other handle."""
    parts = str(handle or "").split('-')
    if (len(parts) == 2 or not pipe_end and len(parts) > 2) and parts[-2] == 'port'             and parts[-1].isascii() and parts[-1].isdigit():
        return int(parts[-1])
    return None


class GraphParser:
    @staticmethod
    def _npsh_value(d: dict, key: str, default: float, name: str) -> float:
        """NPSHr / NPSH margin in m; empty = default, negative is an input error."""
        v = d.get(key)
        v = default if v in (None, '') else float(v)
        if v < 0.0:
            raise ModelInputError(f"'{name}': {key.replace('_m', '').upper().replace('_', ' ')} must not be negative.")
        return v

    @staticmethod
    def _num_ports(d: dict, name: str, cls) -> int:
        """Number of neutral ports: a whole number cls.MIN_PORTS to cls.MAX_PORTS (4.0 and "4" pass, 4.6 / null / ""
        do not), the rule of networkValidation.js."""
        num_ports = d.get('num_ports', cls.MIN_PORTS)
        try:
            whole = float(num_ports) == int(float(num_ports))
        except (TypeError, ValueError, OverflowError):
            whole = False
        num_ports = int(float(num_ports)) if whole else None
        if num_ports is None or not cls.MIN_PORTS <= num_ports <= cls.MAX_PORTS:
            raise ModelInputError(f"'{name}': number of ports must be a whole number {cls.MIN_PORTS} to {cls.MAX_PORTS}.")
        return num_ports

    @staticmethod
    def _max_discharge_pa(d: dict, name: str) -> float:
        """Outlet pressure limit of a PD pump / supplying flow boundary: bar(a) in the file, Pa(a) in the model (50 bar(a)
        default)."""
        bara = d.get('max_discharge_pressure_bara')
        bara = 50.0 if bara is None else float(bara)
        if bara <= 1.0:
            raise ModelInputError(f"'{name}': max. discharge pressure must be above 1 bar(a).")
        return bara * 100000.0

    @staticmethod
    def resolve_graph_for_case(graph: ReactFlowGraph, target_case_id: Optional[str] = None) -> ReactFlowGraph:
        """
        Creates a new ReactFlowGraph instance where the active case (or target_case_id) overrides
        have been layered on top of the baseline node data and global settings.
        """
        if not graph.cases:
            return graph
        
        case_id = target_case_id or graph.active_case_id
        if not case_id:
            return graph

        selected_case = next((c for c in graph.cases if c.id == case_id), None)
        if not selected_case:
            return graph

        # Clone global settings with overrides if present
        resolved_global_settings = graph.global_settings.model_copy() if graph.global_settings else None
        if resolved_global_settings and selected_case.overrides and selected_case.overrides.global_settings:
            # Only declared settings fields, validated like the baseline; unknown keys are ignored
            fields = type(resolved_global_settings).model_fields
            known = {k: v for k, v in selected_case.overrides.global_settings.items()
                     if k in fields and v is not None}
            if known:
                try:
                    resolved_global_settings = type(resolved_global_settings).model_validate(
                        {**resolved_global_settings.model_dump(), **known})
                except ValidationError as exc:
                    # Model-level errors have no field location: then name the overridden keys
                    bad = ", ".join(dict.fromkeys(str(e["loc"][0]) for e in exc.errors() if e.get("loc"))) \
                        or ", ".join(known)
                    raise ModelInputError(
                        f"Operating case '{selected_case.name}': invalid global setting override ({bad}).")

        # Clone nodes with node-level overrides if present
        resolved_nodes = []
        node_overrides = (selected_case.overrides.nodes if selected_case.overrides else {}) or {}
        for node in graph.nodes:
            if node.id in node_overrides:
                merged_data = {**node.data, **node_overrides[node.id]}
                resolved_nodes.append(ReactFlowNode(
                    id=node.id,
                    type=node.type,
                    position=node.position,
                    data=merged_data
                ))
            else:
                resolved_nodes.append(node)

        return ReactFlowGraph(
            nodes=resolved_nodes,
            edges=graph.edges,
            global_settings=resolved_global_settings,
            cases=graph.cases,
            active_case_id=case_id
        )

    @staticmethod
    def _validate_fluids(graph: ReactFlowGraph) -> None:
        """A fluid id that is not in the catalog is an input error (no silent water default)."""
        gs_fluid = getattr(graph.global_settings, 'fluid_type', None) if graph.global_settings else None
        ids = [("System fluid", gs_fluid or 'water')]
        for node in graph.nodes:
            if node.type == 'tank':
                continue  # tank fluid_type is ignored
            f = (node.data or {}).get('fluid_type')
            if f and f != 'system':
                ids.append((f"'{(node.data or {}).get('label') or node.id}': fluid", f))
        for what, fid in ids:
            if fid not in FluidProperties.FLUIDS:
                raise ModelInputError(f"{what} '{fid}' is not in the fluid catalog. Select a fluid from the list.")

    @staticmethod
    def parse_graph(graph: ReactFlowGraph, case_id: Optional[str] = None) -> HydraulicNetwork:
        """
        Converts a React Flow graph into a HydraulicNetwork, layering operating case overrides if specified.
        """
        resolved_graph = GraphParser.resolve_graph_for_case(graph, case_id)
        GraphParser._validate_fluids(resolved_graph)

        # 1. Instantiate Equipment Nodes (ignoring non-hydraulic visual annotations and instrument bubbles;
        #    signal edges into an instrument are then dropped below because their target is not a node)
        nodes_dict: Dict[str, HydraulicNode] = {}
        for node_data in resolved_graph.nodes:
            if node_data.type in ['text_bubble', 'note', 'annotation', 'instrument']:
                continue
            node = GraphParser.create_node(node_data, resolved_graph.global_settings)
            node.id = node_data.id
            nodes_dict[node_data.id] = node

        # 2. Map Connections (Edges)
        parsed_edges = []
        signal_edges = []

        for edge in resolved_graph.edges:

            edge_data = edge.data or {}
            
            # Identify Signal Edges (Yellow Links)
            edge_type = str(edge_data.get('type', '')).upper()
            if edge_type == 'SIGNAL':
                # Attached in edge order once the junction port slots exist
                signal_edges.append(edge)
                continue # Do not create a Pipe for signal edges

            # Create a Pipe node for this hydraulic edge
            pipe_name = edge.label or edge_data.get('label') or f"Pipe {edge.id}"
            
            # Pipe data in the file: length_m (m), diameter_m (m), roughness_mm (mm; default 0.045)
            try:
                roughness_m = 0.000045
                if edge_data.get('roughness_mm') is not None:
                    roughness_m = float(edge_data['roughness_mm']) / 1000.0
                length = float(edge_data.get('length_m', 25.0))
                diameter = float(edge_data.get('diameter_m', 0.1))
            except (ValueError, TypeError) as e:
                raise ModelInputError(f"Pipe '{pipe_name}': length, diameter or roughness is empty or not a number ({e}).") from e
            if diameter <= 0.0:
                raise ModelInputError(f"Pipe '{pipe_name}': diameter must be above 0.")
            if length < 0.0 or roughness_m < 0.0:
                raise ModelInputError(f"Pipe '{pipe_name}': length and roughness must not be negative.")

            pipe = Pipe(
                name=pipe_name,
                length=length,
                diameter=diameter,
                roughness=roughness_m
            )
            pipe.global_settings = resolved_graph.global_settings

            
            source_node = nodes_dict.get(edge.source)
            target_node = nodes_dict.get(edge.target)
            
            if source_node and target_node:
                parsed_edges.append({
                    "id": edge.id,
                    "label": pipe_name,
                    "source": edge.source,
                    "target": edge.target,
                    "source_port": edge.sourceHandle,
                    "target_port": edge.targetHandle,
                    "pipe": pipe
                })

        # Auto-detect the connected pipe diameter (orifice bore ratio, reduced bores, IEC 60534-2-1 F_R valve size):
        # the pipe at the inlet, else at the outlet; on an in-line component the pipe at port 0, else at port 1 (its
        # ComponentLink then takes the upstream pipe's bore in each property pass)
        for node_id, node in nodes_dict.items():
            if (hasattr(node, 'orifice_diameter') or node.node_type == 'calibrated_restriction'
                    or getattr(node, 'bore_type', '') == 'reduced_bore'
                    or node.node_type in IEC_VALVE_TYPES):
                if isinstance(node, InlineNode):
                    ends = [(e, side) for side in ('source', 'target') for e in parsed_edges if e[side] == node_id]
                    ends.sort(key=lambda es: str(es[0][f"{es[1]}_port"]))
                    pipes = [e["pipe"] for e, _ in ends]
                else:
                    pipes = ([e["pipe"] for e in parsed_edges if e["target"] == node_id]
                             + [e["pipe"] for e in parsed_edges if e["source"] == node_id])
                connected_d = next((p.diameter for p in pipes if p.diameter > 0), None)
                if connected_d is not None:
                    node.pipe_diameter = connected_d
                elif not getattr(node, 'pipe_diameter', 0):
                    node.pipe_diameter = 0.05248 # Default fallback (DN50)

        inline_nodes = {nid: n for nid, n in nodes_dict.items() if isinstance(n, InlineNode)}
        parsed_edges = GraphParser._build_component_links(nodes_dict, inline_nodes, parsed_edges,
                                                          resolved_graph.global_settings)
        parsed_edges = GraphParser._build_boundary_links(nodes_dict, parsed_edges, resolved_graph.global_settings)
        GraphParser._assign_junction_ports(nodes_dict, parsed_edges)
        for edge in signal_edges:
            source_id, handle, k = edge.source, edge.sourceHandle, _neutral_port(edge.sourceHandle)
            if source_id in inline_nodes:
                # A port of an in-line component: its hidden junction, at the pipe's slot (the link's on a free port)
                source_id = f"{source_id}#port-{1 if k == 1 else 0}"
                k = 0 if 0 in nodes_dict[source_id].port_slots else 1
            elif isinstance(nodes_dict.get(source_id), FlowBoundary):
                # A port of a flow boundary: its hidden node, at the pipe's port there
                hub = nodes_dict[source_id].port_hubs.get(k)
                if hub is None:   # a port without a pipe has nothing to sense
                    continue
                source_id, k = hub[0].id, hub[1]
            source_node = nodes_dict.get(source_id)
            if isinstance(source_node, NeutralPortNode):
                slot = source_node.port_slots.get(k)
                if slot is None and isinstance(source_node, MeasurePoint):
                    # The tap's one pin senses the node: at its other port when port 0 has no pipe
                    slot = next(iter(source_node.port_slots.values()), None)
                if slot is None:   # a port without a pipe has nothing to sense
                    continue
                handle = f"{slot[0]}-{slot[1]}"
            GraphParser._attach_signal(source_id, source_node, nodes_dict.get(edge.target), handle)

        network = HydraulicNetwork(nodes=nodes_dict, edges=parsed_edges, inline_nodes=inline_nodes)
        network.global_settings = resolved_graph.global_settings
        network.active_case_id = resolved_graph.active_case_id
        return network


    @staticmethod
    def _attach_signal(source_id: str, source_node, target_node, handle) -> None:
        """Sensing line from a port of source_node to a pilot relief valve or a remote control valve."""
        if isinstance(target_node, PressureSafetyValve):
            # Pilot sensing line
            # (only a pilot-operated valve reads it; the first line wins, as the setup panel shows it)
            if target_node.valve_type == 'pilot' and source_node is not None and target_node.pilot_source is None:
                port_type, port_idx = _parse_signal_handle(handle)
                ports = source_node.inlets if port_type == "inlet" else source_node.outlets
                if port_idx < len(ports) and source_node is not target_node:
                    target_node.remote_sensing_config = {"node_id": source_id, "port_type": port_type, "port_idx": port_idx}
                    target_node.pilot_source = (source_node, port_type, port_idx)
        elif isinstance(target_node, RemoteControlValve):
            port_type, port_idx = _parse_signal_handle(handle)
            target_node.remote_sensing_config = {
                "node_id": source_id,
                "port_type": port_type,
                "port_idx": port_idx
            }

    @staticmethod
    def _build_component_links(nodes_dict: Dict[str, HydraulicNode], inline_nodes: Dict[str, InlineNode],
                               parsed_edges: list, global_settings) -> list:
        """The solver edges. Each in-line component leaves nodes_dict and becomes a ComponentLink edge between two
        hidden two-port junctions, one at each of its ports (a valve link in EPANET): the pipe on port k ends on
        port 0 of junction k, the link on its port 1. A free component port leaves its junction a dead end. A pipe
        runs from an outlet to an inlet: a role port at its source is an outlet, at its target an inlet."""
        def port_index(edge_info, side):
            k = _neutral_port(edge_info[f"{side}_port"], pipe_end=True)
            if k not in (0, 1):
                raise ModelInputError(f"Pipe '{edge_info['label']}': '{inline_nodes[edge_info[side]].name}' has no "
                                      f"port \"{edge_info[f'{side}_port']}\".")
            return k

        def role(node_id, handle):
            """'outlet' / 'inlet' of a role port, None for a neutral port (junction, tank, boundary)."""
            if isinstance(nodes_dict[node_id], NeutralPortNode):
                return None
            prefix = str(handle or "").split('-')[0]
            return prefix if prefix in ('inlet', 'outlet') else None

        links = {}
        for nid, component in inline_nodes.items():
            del nodes_dict[nid]
            for k in (0, 1):
                hub = Junction(name=f"{component.name} port {k + 1}", num_ports=2)
                hub.id, hub.hidden = f"{nid}#port-{k}", True
                hub.global_settings = global_settings
                nodes_dict[hub.id] = hub
            links[nid] = {"id": f"{nid}#link", "label": component.name, "source": f"{nid}#port-0",
                          "target": f"{nid}#port-1", "source_port": "port-1", "target_port": "port-1",
                          "pipe": ComponentLink(component, global_settings)}

        for edge_info in parsed_edges:
            for side in ('source', 'target'):
                nid = edge_info[side]
                if nid in inline_nodes:
                    k = port_index(edge_info, side)
                    link = links[nid]["pipe"]
                    if link.adjacent[k] is not None:
                        raise ModelInputError(f"'{inline_nodes[nid].name}': Port {k + 1} takes one pipe.")
                    link.adjacent[k] = edge_info["pipe"]
                    edge_info[side], edge_info[f"{side}_port"] = f"{nid}#port-{k}", "port-0"
            if (role(edge_info["source"], edge_info["source_port"]) == 'inlet'
                    or role(edge_info["target"], edge_info["target_port"]) == 'outlet'):
                names = (nodes_dict[edge_info["source"]].name, nodes_dict[edge_info["target"]].name)
                raise ModelInputError(f"Pipe '{edge_info['label']}' from '{names[0]}' to '{names[1]}' joins two outlets, "
                                      "two inlets or runs from an inlet to an outlet. A line runs from an outlet to an inlet.")
        return parsed_edges + list(links.values())

    @staticmethod
    def _boundary_port(edge_info, side, node) -> int:
        """Port index k of a pipe end on a neutral port (port-k) of node, within its number of ports."""
        handle = str(edge_info[f"{side}_port"] or "")
        k = _neutral_port(handle, pipe_end=True)
        if k is None:
            raise ModelInputError(f"Pipe '{edge_info['label']}': '{node.name}' has no port \"{handle}\".")
        if k >= node.num_ports:   # ports are numbered from 1 on the canvas
            raise ModelInputError(f"Pipe '{edge_info['label']}': '{node.name}' has no Port "
                                  f"{k + 1} (it has {node.num_ports} port{'' if node.num_ports == 1 else 's'}).")
        return k

    @staticmethod
    def _build_boundary_links(nodes_dict: Dict[str, HydraulicNode], parsed_edges: list, global_settings) -> list:
        """The pipes of a flow boundary end on hidden junctions, each linked to an outlet of the boundary by a
        BoundaryLink, so the boundary's flow spring acts on each link (flow_boundary.md): one junction with all the
        pipes (port k of the boundary on its port k) for common_pressure, a two-port junction per connected port
        otherwise (the pipe on port 0). The link ends on the junction's last port. A pipe runs out of a supply and
        into a draw. A boundary without pipes gets no link and stays a lone node."""
        links = []
        for bid, boundary in [(i, n) for i, n in nodes_dict.items() if isinstance(n, FlowBoundary)]:
            ends = {}   # port k -> (edge, side)
            for edge_info in parsed_edges:
                for side in ('source', 'target'):
                    if edge_info[side] != bid:
                        continue
                    k = GraphParser._boundary_port(edge_info, side, boundary)
                    if k in ends:
                        raise ModelInputError(f"'{boundary.name}': Port {k + 1} takes one pipe.")
                    if (side == 'target') != boundary.is_draw:
                        raise ModelInputError(
                            f"Pipe '{edge_info['label']}' runs {'out of' if boundary.is_draw else 'into'} flow boundary "
                            f"'{boundary.name}', which {'draws' if boundary.is_draw else 'supplies'} flow. A pipe runs "
                            f"{'into a drawing' if boundary.is_draw else 'out of a supplying'} flow boundary.")
                    ends[k] = (edge_info, side)
            if not ends:
                continue
            common = boundary.flow_split == 'common_pressure'
            # An open port is ignored with a flow per port; an equal share needs every port connected
            if boundary.flow_split == 'total_split' and len(ends) < boundary.num_ports:
                free = min(set(range(boundary.num_ports)) - set(ends)) + 1
                raise ModelInputError(f"'{boundary.name}': Port {free} has no pipe. With the flow distributed equally "
                                      "every port needs a pipe: connect it, lower the number of ports or select another "
                                      "flow split.")
            groups = ([(f"{bid}#ports", f"{boundary.name} ports", sorted(ends))] if common
                      else [(f"{bid}#port-{k}", f"{boundary.name} port {k + 1}", [k]) for k in sorted(ends)])
            for hub_id, hub_name, ports in groups:
                hub = Junction(name=hub_name, num_ports=boundary.num_ports + 1 if common else 2)
                hub.id, hub.hidden = hub_id, True
                hub.global_settings = global_settings
                nodes_dict[hub_id] = hub
                link = BoundaryLink()
                for k in ports:
                    edge_info, side = ends[k]
                    hub_port = k if common else 0
                    edge_info[side], edge_info[f"{side}_port"] = hub_id, f"port-{hub_port}"
                    boundary.port_hubs[k] = (hub, hub_port)
                    if len(ports) == 1:
                        link.adjacent = edge_info["pipe"]
                boundary.add_outlet()
                boundary.outlet_ports.append(ports[0])
                links.append({"id": f"{bid}#link" + ("" if common else f"-{ports[0]}"), "label": boundary.name,
                              "source": bid, "target": hub_id, "source_port": f"outlet-{len(boundary.outlets) - 1}",
                              "target_port": f"port-{hub.num_ports - 1}", "pipe": link})
        return parsed_edges + links

    @staticmethod
    def _assign_junction_ports(nodes_dict: Dict[str, HydraulicNode], parsed_edges: list) -> None:
        """Gives every pipe end on a neutral port (port-k) of a junction, tank or pressure boundary an inlet slot
        when the pipe is drawn into the node and an outlet slot when drawn out of it, and rewrites the edge's port to
        that slot for the solver."""
        for edge_info in parsed_edges:
            for end, as_inlet in (("source", False), ("target", True)):
                node = nodes_dict[edge_info[end]]
                if not isinstance(node, NeutralPortNode):
                    continue
                k = GraphParser._boundary_port(edge_info, end, node)
                try:
                    edge_info[f"{end}_port"] = node.assign_port(k, as_inlet)
                except ValueError as e:
                    raise ModelInputError(f"'{node.name}': {e}.") from e

    @staticmethod
    def create_node(node_data: ReactFlowNode, global_settings: Any = None) -> HydraulicNode:
        """Builds one equipment node; unreadable numeric fields become a ModelInputError naming the component."""
        try:
            node = GraphParser._build_node(node_data, global_settings)
        except ModelInputError:
            raise
        except (ValueError, TypeError) as e:
            name = (node_data.data or {}).get('label') or f"{node_data.type}_{node_data.id}"
            raise ModelInputError(f"'{name}': a numeric field is empty or not a number ({e}).") from e
        GraphParser._check_node_geometry(node, node_data)
        return node

    @staticmethod
    def _check_node_geometry(node: HydraulicNode, node_data: ReactFlowNode) -> None:
        """Rated values used as divisors must be above zero."""
        name = (node_data.data or {}).get('label') or f"{node_data.type}_{node_data.id}"
        if node_data.type == 'heat_exchanger' and node.rated_flow_lmin <= 0.0:
            raise ModelInputError(f"'{name}': rated flow must be above 0 L/min.")
        if (node_data.type == 'heat_exchanger' and node.tube_side_share_pct is not None
                and not 0.0 <= node.tube_side_share_pct <= 100.0):
            raise ModelInputError(f"'{name}': tube-side resistance share must be between 0 and 100 %.")
        if node_data.type in IEC_VALVE_TYPES:
            # IEC 60534-2-1 style factors divide and take roots in F_R
            if not 0.0 < node.fl <= 1.0:
                raise ModelInputError(f"'{name}': F_L must be above 0 and at most 1.")
            if node.fd <= 0.0:
                raise ModelInputError(f"'{name}': F_d must be above 0.")

    @staticmethod
    def _check_calibration_point(node: CalibratedRestriction, name: str) -> None:
        """A calibrated restriction needs a positive flow and a positive pressure drop at the calibration point."""
        if node.flow_base_lmin <= 0:
            raise ModelInputError(f"'{name}': calibration flow must be above 0 L/min.")
        if node.outlet_pressure_base_bar <= 0:
            raise ModelInputError(f"'{name}': calibration outlet pressure must be above 0 bar(a).")
        if node.inlet_pressure_base_bar <= node.outlet_pressure_base_bar:
            raise ModelInputError(f"'{name}': calibration inlet pressure must be above the outlet pressure.")
        if node.temp_base_c <= -273.15:
            raise ModelInputError(f"'{name}': calibration temperature must be above absolute zero.")

    @staticmethod
    def _build_node(node_data: ReactFlowNode, global_settings: Any = None) -> HydraulicNode:
        t = node_data.type
        d = node_data.data
        name = d.get('label', f"{t}_{node_data.id}")
        
        if t == 'tank':
            # A tank always uses the system fluid (a stale per-tank fluid_type in old files is ignored)
            fluid_type = getattr(global_settings, 'fluid_type', None) or 'water'

            node = Tank(
                name=name,
                elevation=float(d.get('elevation_m', 0.0)),
                fluid_level=float(d.get('level_m', 1.0)),
                temperature=float(d.get('temperature_k', 293.15)),
                fluid_type=fluid_type,
                num_ports=GraphParser._num_ports(d, name, Tank)
            )
        elif t == 'centrifugal_pump' or t == 'pump':
            curve_mode = str(d.get('curve_mode', 'duty_point'))
            if curve_mode not in ('duty_point', 'datasheet_points'):
                raise ModelInputError(f"Pump '{name}': unknown curve mode '{curve_mode}'.")
            eff_pct = float(d.get('efficiency_pct', 75.0))
            if not 100.0 * MIN_PUMP_EFFICIENCY <= eff_pct <= 100.0:
                raise ModelInputError(f"Pump '{name}': efficiency must be between {100.0 * MIN_PUMP_EFFICIENCY:g} and 100 %.")
            npshr_m = GraphParser._npsh_value(d, 'npshr_m', 0.0, name)
            npsh_margin_m = GraphParser._npsh_value(d, 'npsh_margin_m', 0.5, name)

            if curve_mode == 'datasheet_points':
                raw_points = d.get('curve_points')
                if not isinstance(raw_points, list) or not (3 <= len(raw_points) <= 50):
                    raise ModelInputError(f"Pump '{name}': datasheet curve requires between 3 and 50 (flow, head) points.")
                pts = []
                for idx, pt in enumerate(raw_points, start=1):
                    if not isinstance(pt, dict) or 'flow_lmin' not in pt or 'head_m' not in pt:
                        raise ModelInputError(f"Pump '{name}': curve point {idx} must include flow_lmin and head_m.")
                    try:
                        q_lmin = float(pt['flow_lmin'])
                        h_m = float(pt['head_m'])
                    except (TypeError, ValueError) as exc:
                        raise ModelInputError(f"Pump '{name}': curve point {idx} must contain numeric flow and head values.") from exc
                    if not (math.isfinite(q_lmin) and math.isfinite(h_m)):
                        raise ModelInputError(f"Pump '{name}': curve point {idx} must contain finite flow and head values.")
                    if q_lmin < 0.0 or h_m < 0.0:
                        raise ModelInputError(f"Pump '{name}': curve point {idx} flow and head must not be negative.")
                    pts.append((q_lmin, h_m))
                pts.sort(key=lambda item: item[0])
                for i in range(len(pts) - 1):
                    if abs(pts[i + 1][0] - pts[i][0]) <= 1e-9:
                        raise ModelInputError(f"Pump '{name}': datasheet curve contains duplicate flow values ({pts[i][0]:g} L/min).")
                heads = [h for _, h in pts]
                if max(heads) <= 0.0:
                    raise ModelInputError(f"Pump '{name}': datasheet curve must have at least one point with head above 0 m.")
                if heads[-1] >= max(heads) or heads[-2] < heads[-1]:
                    raise ModelInputError(f"Pump '{name}': datasheet curve head must fall toward the highest flow point.")

                si_points = [(q / 60000.0, h) for q, h in pts]
                node = CentrifugalPump(
                    name=name,
                    efficiency=eff_pct / 100.0,
                    npshr_m=npshr_m,
                    npsh_margin_m=npsh_margin_m,
                    curve_points=si_points,
                )
                if node.head_shutoff <= 0.0:
                    raise ModelInputError(
                        f"Pump '{name}': extrapolated shut-off head is not positive. Include the shut-off point at zero flow."
                    )
            else:
                flow_rated_lmin = float(d.get('flow_rated_lmin', 100.0))
                rise_pct = float(d.get('rise_to_shutoff_pct', 20.0))
                # D1 (B1a): pumps are rated in head. Older files only have pressure_rated_bar and
                # are deliberately not converted; the user enters the head once.
                head_m = d.get('head_rated_m')
                if head_m is None or float(head_m) <= 0:
                    raise ModelInputError(f"Pump '{name}': rated head missing. Enter the rated head (m) in the pump inspector.")

                node = CentrifugalPump(
                    name=name,
                    flow_rated=flow_rated_lmin / 60000.0,
                    head_rated=float(head_m),
                    rise_to_shutoff_pct=rise_pct,
                    efficiency=eff_pct / 100.0,
                    npshr_m=npshr_m,
                    npsh_margin_m=npsh_margin_m,
                )
        elif t == 'volumetric_pump':
            # flow_rated_lmin in L/min -> convert to m3/s
            flow_lmin = float(d.get('flow_rated_lmin', 100.0))
            flow_m3s = flow_lmin / 60000.0
            
            # motor_power_kw in kW -> convert to W
            power_kw = float(d.get('motor_power_kw', 5.0))
            power_w = power_kw * 1000.0
            
            # efficiency_pct in % -> convert to decimal
            eff_pct = float(d.get('efficiency_pct', 85.0))
            if not 100.0 * MIN_PUMP_EFFICIENCY <= eff_pct <= 100.0:
                raise ModelInputError(f"Pump '{name}': efficiency must be between {100.0 * MIN_PUMP_EFFICIENCY:g} and 100 %.")
            eff_dec = eff_pct / 100.0

            node = VolumetricPump(
                name=name,
                flow_rated=flow_m3s,
                motor_power=power_w,
                efficiency=eff_dec,
                drive_type=str(d.get('drive_type', 'fixed_speed')),
                max_discharge_pressure=GraphParser._max_discharge_pa(d, name),
                npshr_m=GraphParser._npsh_value(d, 'npshr_m', 0.0, name),
                npsh_margin_m=GraphParser._npsh_value(d, 'npsh_margin_m', 0.5, name)
            )
        elif t == 'linear_control_valve':
            node = LinearControlValve(
                name=name,
                max_cv=float(d.get('max_cv', 50.0)),
                opening_pct=float(d.get('opening_pct', 50.0)),
                fl=float(d.get('fl', 0.9)),
                fd=float(d.get('fd', 0.46))
            )
        elif t == 'remote_control_valve':
            node = RemoteControlValve(
                name=name,
                max_cv=float(d.get('max_cv', 50.0)),
                set_pressure=float(d.get('set_pressure_pa', 500000.0)),
                backpressure=bool(d.get('backpressure', False)),
                fl=float(d.get('fl', 0.9)),
                fd=float(d.get('fd', 0.46))
            )
        elif t == 'linear_regulator':
            node = LinearRegulator(
                name=name,
                max_cv=float(d.get('max_cv', 50.0)),
                set_pressure=float(d.get('set_pressure_pa', 500000.0)),
                backpressure=bool(d.get('backpressure', False)),
                fl=float(d.get('fl', 0.9)),
                fd=float(d.get('fd', 0.46))
            )
        elif t == 'orifice':
            node = Orifice(
                name=name,
                pipe_diameter=float(d.get('pipe_diameter_m', 0.1)),
                orifice_diameter=float(d.get('orifice_diameter_m', 0.07)),
                standard=str(d.get('standard', 'iso_5167'))
            )
        elif t == 'calibrated_restriction':
            node = CalibratedRestriction(
                name=name,
                flow_base_lmin=float(d.get('flow_base_lmin', 10.0)),
                inlet_pressure_base_bar=float(d.get('inlet_pressure_base_bara', 3.5)),
                outlet_pressure_base_bar=float(d.get('outlet_pressure_base_bara', 1.0)),
                temp_base_c=float(d.get('temp_base_c', 45.0)),
                restriction_model=str(d.get('restriction_model', 'orifice')),
                fluid_type=str(d.get('fluid_type', 'system'))
            )
            GraphParser._check_calibration_point(node, name)
        elif t == 'reducer' or t == 'expander':
            # Diameters / length in meters. Missing or null values fall back to the
            # Reducer defaults (DN80 x DN50 STD), which coerces each field itself; 0 or below is an input error.
            for field in ('diameter_in_m', 'diameter_out_m', 'length_m'):
                if d.get(field) is not None and float(d[field]) <= 0.0:
                    raise ModelInputError(f"Reducer '{name}': {field} must be above 0.")
            roughness_mm = d.get('roughness_mm')
            if roughness_mm is not None and float(roughness_mm) < 0.0:
                raise ModelInputError(f"Reducer '{name}': roughness_mm must not be negative.")
            node = Reducer(
                name=name,
                diameter_in=d.get('diameter_in_m'),
                diameter_out=d.get('diameter_out_m'),
                length=d.get('length_m'),
                cone_angle_deg=d.get('cone_angle_deg'),
                reducer_type=d.get('reducer_type'),
                standard=d.get('standard'),
                dn_large=d.get('dn_large'),
                dn_small=d.get('dn_small'),
                sch_large=d.get('sch_large'),
                sch_small=d.get('sch_small'),
                roughness=float(roughness_mm) / 1000.0 if roughness_mm is not None else None
            )
        elif t == 'heat_exchanger':
            # A missing rated pressure drop means the inspector default (0.5 bar), not "no drop"
            rated_flow = float(d.get('rated_flow_lmin', 500.0))
            rated_dp = float(d.get('rated_dp_bar', 0.5))

            node = HeatExchanger(
                name=name,
                rated_cooling_kw=float(d.get('rated_cooling_kw', 300.0)),
                rated_flow_lmin=rated_flow,
                design_inlet_temp_c=float(d.get('design_inlet_temp_c', 50.0)),
                medium_temp_c=float(d.get('medium_temp_c', 10.0)),
                design_air_temp_c=float(d.get('design_air_temp_c', 20.0)),
                rated_dp_bar=rated_dp,
                cooler_type=str(d.get('cooler_type', 'water_cooled')),
                rating_method=str(d.get('rating_method', 'rated_duty')),
                design_outlet_temp_c=float(d.get('design_outlet_temp_c', 40.0)),
                ua_direct_w_k=float(d.get('ua_direct_w_k', 1000.0)),
                # Missing or empty: the cooler type's default share
                tube_side_share_pct=(float(d['tube_side_share_pct'])
                                     if d.get('tube_side_share_pct') not in (None, '') else None)
            )
        elif t == 'filter':
            node = Filter(
                name=name,
                dp_clean_bar=float(d.get('dp_clean_bar', 0.2)),
                dp_terminal_bar=float(d.get('dp_terminal_bar', 1.0)),
                flow_ref_lmin=float(d.get('flow_ref_lmin', 100.0)),
                clogging_pct=float(d.get('clogging_pct', 0.0)),
                ref_viscosity_mpas=(float(d['ref_viscosity_mpas']) if d.get('ref_viscosity_mpas') not in (None, '') else None)
            )
        elif t == 'junction':
            # Neutral ports port-0 .. port-(N-1); inlet / outlet slots are assigned from the pipes (_assign_junction_ports)
            node = Junction(name=name, num_ports=GraphParser._num_ports(d, name, Junction))
        elif t == 'measure_point':
            # In-line tap: zero pressure drop, sensed through its pin (signal-inlet-0)
            node = MeasurePoint(name=name)
        elif t == 'three_way_tcv':
            node = ThreeWayTCV(
                name=name,
                max_cv=float(d.get('max_cv', 50.0)),
                set_temperature=float(d.get('set_temperature_c', 40.0)) + 273.15,
                hot_port_idx=int(d.get('hot_port_idx', 0)),
                fl=float(d.get('fl', 0.9)),
                fd=float(d.get('fd', 0.46))
            )
        elif t == 'check_valve':
            node = CheckValve(
                name=name,
                cv=float(d.get('cv', 10.0)),
                cracking_pressure_bar=float(d.get('cracking_pressure_bar', 0.05))
            )
        elif t == 'check_valve_orifice':
            node = CheckValveOrifice(
                name=name,
                cv=float(d.get('cv', 10.0)),
                cracking_pressure_bar=float(d.get('cracking_pressure_bar', 0.05)),
                pipe_diameter=float(d.get('pipe_diameter_m', 0.1)),
                orifice_diameter=float(d.get('orifice_diameter_m', 0.01))
            )
        elif t == 'pressure_safety_valve' or t == 'psv':
            node = PressureSafetyValve(
                name=name,
                set_pressure_barg=_relief_pressure_barg(d, 'set_pressure_barg', name, "set pressure"),
                cv=float(d.get('cv', 10.0)),
                action_mode=str(d.get('action_mode', 'pop_action')),
                blowdown_pct=float(d.get('blowdown_pct', 7.0)),
                forced_state=str(d.get('forced_state', 'auto')),
                valve_type=str(d.get('valve_type', 'conventional')),
                design_superimposed_bp_barg=float(d.get('design_superimposed_bp_barg') or 0.0)
            )
        elif t == 'rupture_disc':
            node = RuptureDisc(
                name=name,
                burst_pressure_barg=_relief_pressure_barg(d, 'burst_pressure_barg', name, "burst pressure"),
                bore_type=str(d.get('bore_type', 'full_bore')),
                cv=float(d.get('cv', 10.0)),
                pipe_diameter=float(d.get('pipe_diameter_m', 0.05248)),
                orifice_diameter=float(d.get('orifice_diameter_m', 0.01)),
                forced_state=str(d.get('forced_state', 'auto'))
            )
        elif t == 'pressure_boundary':
            node = PressureBoundary(
                name=name,
                set_pressure=float(d.get('set_pressure_bara', 6.0)) * 100_000.0,
                temperature=float(d.get('temperature_k', 293.15)),
                num_ports=GraphParser._num_ports(d, name, PressureBoundary),
            )
        elif t == 'flow_boundary':
            direction = str(d.get('flow_direction', 'supply'))
            if direction not in FLOW_DIRECTIONS:
                raise ModelInputError(f"'{name}': flow direction must be supply or draw.")
            flow_split = str(d.get('flow_split', 'common_pressure'))
            if flow_split not in FLOW_SPLITS:
                raise ModelInputError(f"'{name}': flow split must be common pressure, total split or per port.")
            set_flow_lmin = float(d.get('set_flow_lmin', 50.0))
            if set_flow_lmin < 0.0:
                raise ModelInputError(f"'{name}': set flow must not be negative; select draw to withdraw flow.")
            raw_min_suction = d.get('min_suction_pressure_bara')
            if raw_min_suction in (None, ''):
                min_suction_pa = None
            else:
                min_suction_bara = float(raw_min_suction)
                if min_suction_bara < 0.0:
                    raise ModelInputError(f"'{name}': min. suction pressure must not be below 0 bar(a).")
                min_suction_pa = min_suction_bara * 100_000.0
            port_flows = None
            if flow_split == 'per_port':
                raw = d.get('port_flows_lmin') or []
                port_flows = [float(raw[k]) if k < len(raw) and raw[k] is not None else set_flow_lmin
                              for k in range(GraphParser._num_ports(d, name, FlowBoundary))]
                if min(port_flows) < 0.0:
                    raise ModelInputError(f"'{name}': port flows must not be negative; select draw to withdraw flow.")
                port_flows = [q / 60_000.0 for q in port_flows]
                set_flow_lmin = sum(port_flows) * 60_000.0   # the reference a relief ramp scales
            node = FlowBoundary(
                name=name,
                set_flow=set_flow_lmin / 60_000.0,
                temperature=float(d.get('temperature_k', 293.15)),
                # the discharge limit only applies to a supply (a draw ignores a stale value)
                max_discharge_pressure=GraphParser._max_discharge_pa(d, name) if direction == 'supply' else 50e5,
                min_suction_pressure=min_suction_pa,
                direction=direction,
                flow_split=flow_split,
                num_ports=GraphParser._num_ports(d, name, FlowBoundary),
                port_flows=port_flows,
            )
        else:
            raise ModelInputError(f"'{name}': unknown component type \"{t}\". Replace or delete it.")
        
        node.global_settings = global_settings
        if 'active' in d:
            node.active = bool(d['active'])
        if 'relief_ramp_enabled' in d:
            node.relief_ramp_enabled = bool(d['relief_ramp_enabled'])
        return node
