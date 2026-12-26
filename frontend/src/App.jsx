import {
  ReactFlow,
  ConnectionMode,
  Background, 
  Controls, 
  ControlButton, 
  useNodesState, 
  useEdgesState, 
  addEdge, 
  applyEdgeChanges,
  ReactFlowProvider
} from '@xyflow/react';
import { notify, confirmDialog } from './utils/dialogs';
import { parseServerTime } from './utils/serverTime';
import { validateNetwork, checkNewConnection, normalizeConnection, flipBoundaryEdges, flipBlockedMessage, dropEdgesToMissingHandles, PORT_TAKEN_MESSAGE, CANNOT_CONNECT_MESSAGE } from './utils/networkValidation';
import { junctionLayout, junctionPortCount, PIN_TIP, PIN_LENGTH } from './utils/junctionLayout';
import { boundaryLayout, boundaryPortCount, BOUNDARY_PORT_TYPES } from './utils/boundaryLayout';
import { summarizeStats, deriveRunState } from './utils/runStatus';
import { collectEquipmentAlerts, equipmentAlertNotes } from './utils/equipmentAlerts';
import { sensingPinLabel } from './utils/portLabels';
import { MIN_ZOOM, fitDiagram, fitWhenDrawn, sameViewport } from './utils/canvasFit';
import RunBanners from './components/overlays/RunBanners';
import '@xyflow/react/dist/style.css'; 
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import axios from 'axios';

import TankNode from './nodes/TankNode';
import CentrifugalPumpNode from './nodes/CentrifugalPumpNode';
import VolumetricPumpNode from './nodes/VolumetricPumpNode';
import OrificeNode from './nodes/OrificeNode';
import LinearControlValveNode from './nodes/LinearControlValveNode';
import LinearRegulatorNode from './nodes/LinearRegulatorNode';
import FilterNode from './nodes/FilterNode';
import HeatExchangerNode from './nodes/HeatExchangerNode';
import JunctionNode from './nodes/JunctionNode';
import MeasurePointNode from './nodes/MeasurePointNode';
import InstrumentNode from './nodes/InstrumentNode';
import RemoteControlValveNode from './nodes/RemoteControlValveNode';
import ThreeWayTCVNode from './nodes/ThreeWayTCVNode';
import CheckValveNode from './nodes/CheckValveNode';
import CheckValveOrificeNode from './nodes/CheckValveOrificeNode';
import PressureSafetyValveNode from './nodes/PressureSafetyValveNode';
import RuptureDiscNode from './nodes/RuptureDiscNode';
import TextBubbleNode from './nodes/TextBubbleNode';
import CalibratedRestrictionNode from './nodes/CalibratedRestrictionNode';
import ReducerNode from './nodes/ReducerNode';
import PressureBoundaryNode from './nodes/PressureBoundaryNode';
import FlowBoundaryNode from './nodes/FlowBoundaryNode';


import MenuBar from './components/layout/MenuBar';
import CommandBar from './components/layout/CommandBar';
import CollabNotice from './components/overlays/CollabNotice';
import Sidebar from './components/panels/Sidebar';
import InspectorPanel from './components/panels/InspectorPanel';
import DataList from './components/panels/DataList';

import PipeEdge from './edges/PipeEdge';
import SignalEdge from './edges/SignalEdge';
import { CataloguePage, HelpInfoModal, LoginModal, ProjectManagerModal, AdminSetupModal, AdminHubModal, SaveAsModal, NewDrawingModal, CopyDrawingModal, LazyModal, LazyPage } from './components/common/LazyModal';
import HeatmapLegend from './components/overlays/HeatmapLegend';

import CanvasLoadingOverlay from './components/overlays/CanvasLoadingOverlay';
import { FlameIcon, InboxIcon, CrossIcon, ReliefValveIcon } from './components/symbols/IconLibrary';
import AppShell from './components/layout/AppShell';
import ActivityRail from './components/layout/ActivityRail';
import { SIDE_PANES } from './components/layout/sidePanes';
import useShellMode from './components/layout/useShellMode';
import StatusBar from './components/layout/StatusBar';
import ReliefScenarioManager from './components/overlays/ReliefScenarioManager';
import { AuthProvider } from './context/AuthProvider';
import { useAuth } from './hooks/useAuth';
import { UnitProvider, useUnits } from './context/UnitContext';
import { useTheme } from './context/ThemeContext';

import { useWebSocketSimulation } from './hooks/useWebSocketSimulation';
import { useCanvasHistory } from './hooks/useCanvasHistory';
import { getDefaultPipeData, DEFAULT_PIPE_LENGTH_M } from './utils/pipeDefaults';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { runCommand, getCommand } from './commands/commandList';
import { buildContextMenuItems } from './commands';
import { instrumentPinsOf } from './commands/context';
import { useAutoSaveSession } from './hooks/useAutoSaveSession';
import { getTabId, isEmptyDraft } from './utils/draftStorage';
import { serializeDiagram, blankDiagram, toSolverGraph, checkDiagramFile, stripResults, sanitizeDiagramElements } from './utils/diagramFile';
import { computeCaseInputHashes, isCaseResultStale } from './utils/resultHash';
import { solverMessageKey } from './utils/graphSignature';
import { mapCached } from './utils/itemMemo';
import { useHeatmapSettings } from './hooks/useHeatmapSettings';
import { usePipeClasses } from './hooks/usePipeClasses';
import { useProjectDetails } from './hooks/useProjectDetails';
import { useFittingStandards } from './hooks/useFittingStandards';
import { useCanvasLoading } from './hooks/useCanvasLoading';
import { useModalManager } from './hooks/useModalManager';
import { useOperatingCases } from './hooks/useOperatingCases';
import { defaultNodeData } from './utils/nodeDefaults';
import { DEFAULT_DRAWING_SETTINGS, migrateDrawingSettings, withEffectiveSolver } from './utils/settingsLevels';
import useSettingsLevels from './hooks/useSettingsLevels';
import { nextAutoTag } from './utils/autoTag';
import { splitEdgeWithTap, canInsertTap } from './utils/insertTap';
import { readInstruments, defaultInstrumentData } from './utils/instrumentReadings';
import CanvasContextMenu from './components/canvas/CanvasContextMenu';
import EmptyCanvasHint from './components/canvas/EmptyCanvasHint';

import { FILE_EXTENSION } from './constants';
import { DEFAULT_BASE_CASE, isCaseVariableProperty } from './constants/case_constants';
import {
  getEffectiveNodeData,
  getEffectiveEdgeData,
  getCaseTelemetrySet,
  getActiveCase,
  hasActiveOverrides,
  updateCaseOverride
} from './utils/case_resolver';

import greetingCanvas from './data/GreetingCanvas.wlf';
import { activeProjectFromDetail, pipeConnectionBlockMessage } from './utils/activeProject';

const nodeTypes = {
  tank: TankNode,
  pump: CentrifugalPumpNode, // Legacy support
  centrifugal_pump: CentrifugalPumpNode,
  volumetric_pump: VolumetricPumpNode,
  orifice: OrificeNode,
  linear_control_valve: LinearControlValveNode,
  check_valve: CheckValveNode,
  check_valve_orifice: CheckValveOrificeNode,
  pressure_safety_valve: PressureSafetyValveNode,
  psv: PressureSafetyValveNode,
  rupture_disc: RuptureDiscNode,
  linear_regulator: LinearRegulatorNode,
  filter: FilterNode,
  heat_exchanger: HeatExchangerNode,
  junction: JunctionNode,
  measure_point: MeasurePointNode,
  instrument: InstrumentNode,
  remote_control_valve: RemoteControlValveNode,
  three_way_tcv: ThreeWayTCVNode,
  text_bubble: TextBubbleNode,
  calibrated_restriction: CalibratedRestrictionNode,
  reducer: ReducerNode,
  expander: ReducerNode,
  pressure_boundary: PressureBoundaryNode,
  flow_boundary: FlowBoundaryNode,

};

const edgeTypes = {
  pipe: PipeEdge,
  default: PipeEdge,
  signal: SignalEdge,
};

// Symbol size (px) of components that differ from the 60 x 60 default, to centre a dropped node on the cursor
const DROP_NODE_SIZES = {
  filter: { width: 60, height: 40 },
  tank: { width: 60, height: 100 },
  orifice: { width: 40, height: 60 },
  calibrated_restriction: { width: 40, height: 60 },
  measure_point: { width: 40, height: 20 },
  reducer: { width: 54, height: 44 },


  rupture_disc: { width: 70, height: 70 },
};
const DEFAULT_DROP_NODE_SIZE = { width: 60, height: 60 };

const PRO_OPTIONS = { hideAttribution: true };

const KNOWN_NODE_TYPES =new Set(Object.keys(nodeTypes));

const getId = () => `node_${crypto.randomUUID().split('-')[0]}`;
const getEdgeId = () => `edge_${crypto.randomUUID().split('-')[0]}`;

const getNextLabelNumber = (edges) => {
  let maxNum = 99; // Default starting from 100
  edges.forEach(edge => {
    const label = edge.data?.label || edge.label || '';
    const match = label.match(/(?:Pipe|Signal)\s+(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) {
        maxNum = num;
      }
    }
  });
  return maxNum + 1;
};

function WalFlowContent() {
  const { currentUser, isAuthenticated, isAdmin, adminStatus } = useAuth();
  const reactFlowWrapper = useRef(null);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const fitViewPendingRef = useRef(false);
  
  const [isBoxSelecting, setIsBoxSelecting] = useState(false); // rubber-band selection in progress
  const [inspectedNode, setInspectedNode] = useState(null);
  const [settingsRequest, setSettingsRequest] = useState(null); // { n, tab }: asks the Settings pane to show a tab
  const [sidePane, setSidePane] = useState('components');
  // React Flow reports the end of a box selection only while the pointer is over the pane; a release elsewhere ends it too
  useEffect(() => {
    if (!isBoxSelecting) return undefined;
    const end = () => setIsBoxSelecting(false);
    window.addEventListener('mouseup', end);
    window.addEventListener('blur', end);
    return () => {
      window.removeEventListener('mouseup', end);
      window.removeEventListener('blur', end);
    };
  }, [isBoxSelecting]);
  // The side pane remembers its docked and its overlay state apart: it starts closed when it overlays the canvas
  const [dockedPaneOpen, setDockedPaneOpen] = useState(true);
  const [overlayPaneOpen, setOverlayPaneOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('setup');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectedEdge, setInspectedEdge] = useState(null);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges] = useEdgesState([]);
  const {
    isHelpModalOpen, helpModalInitialTab, isAuthModalOpen, isProjectManagerModalOpen, isAdminHubOpen,
    isSaveAsModalOpen, isNewDrawingModalOpen, isCopyDrawingModalOpen, copyDrawingSource, activeModal, projectManagerProjectId,
    handleOpenHelpModal, handleCloseModal, handleOpenAdminHub, handleOpenAuthModal,
    handleOpenSaveAsModal, handleOpenNewDrawingModal, handleOpenCopyDrawingModal, handleOpenProjectManagerModal,
  } = useModalManager();

  // Active Cloud Project & Auto-Save Session Hook
  const [activeProject, setActiveProject] = useState(null);
  const [activeDiagram, setActiveDiagram] = useState(null);
  // Bumped when drawings are added elsewhere (a copy), so the Drawings pane reloads its lists
  const [diagramsRefreshKey, setDiagramsRefreshKey] = useState(0);
  const [showRestoredToast, setShowRestoredToast] = useState(false);

  // Routing State (/ vs /catalogue); the old /pipes address forwards to /catalogue
  const [currentPath, setCurrentPath] = useState(() => {
    if (window.location.pathname === '/pipes') {
      window.history.replaceState({}, '', '/catalogue');
      return '/catalogue';
    }
    return window.location.pathname;
  });

  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname === '/pipes') window.history.replaceState({}, '', '/catalogue');
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((path) => {
    window.history.pushState({}, '', path);
    setCurrentPath(path);
  }, []);

  const { pipeClasses, fetchPipeClasses, availablePipeClasses, allowCustomPipes, projectRulesLoaded } = usePipeClasses(activeProject);
  const { projectDetailsFailed, retryProjectDetails } = useProjectDetails({ activeProject, setActiveProject, currentUser });
  // Load the fitting catalogs (database) early: new pipes and reducers take their sizes from them
  useFittingStandards('pipe_schedule');
  useFittingStandards('reducer');


  const [awaitingInitialSolve, setAwaitingInitialSolve] = useState(false);
  const { isCanvasLoading, canvasLoadingLabel, showCanvasLoading, hideCanvasLoading, scheduleLoad, isLoadScheduled } = useCanvasLoading({ nodes, edges, awaitingInitialSolve });

  // Frame the diagram after a load, an example or a new drawing. The fit waits until the loaded nodes are drawn and
  // measured (React Flow cannot frame nodes it has not measured yet), so it stays pending until it has run.
  const [openFitViewport, setOpenFitViewport] = useState(null); // view set by the fit on opening, until the first results are framed
  useEffect(() => {
    if (!fitViewPendingRef.current || !reactFlowInstance) return undefined;
    if (nodes.length === 0) {
      fitViewPendingRef.current = false;
      return undefined;
    }
    return fitWhenDrawn(reactFlowInstance, nodes.map((n) => n.id), {
      onFit: (viewport) => {
        fitViewPendingRef.current = false;
        setOpenFitViewport(viewport);
      }
    });
  }, [nodes, reactFlowInstance]);

  // Reset active cloud project when user switches accounts or logs out
  const prevUserIdRef = useRef(currentUser?.id);
  useEffect(() => {
    // Only reset if we transition from a valid user to a different user, or to logged out.
    // This prevents resetting activeProject and activeDiagram on initial boot when the user session hydrates.
    if (prevUserIdRef.current && prevUserIdRef.current !== currentUser?.id) {
      setActiveProject(null);
      setActiveDiagram(null);
    }
    prevUserIdRef.current = currentUser?.id;
  }, [currentUser?.id]);

  const {
    cases, setCases, activeCaseId, setActiveCaseId, showReliefScenarios, setShowReliefScenarios,
    handleAddCase, handleRenameCase, handleDeleteCase, handleReorderCases, handleResetCaseOverride, handleSetCaseOverride,
    handleUpdateCaseTelemetry, handleClearCaseTelemetry, batchStats, handleBatchResultsTelemetry,
    caseRuns, resetCaseRuns,
  } = useOperatingCases({ nodes });

  const { unitSystem, setUnitSystem, pressureBasis, setPressureBasis, flowUnit, setFlowUnit, setAtmosphericPressure } = useUnits();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const dragCounter = useRef(0);
  const [isFileDragging, setIsFileDragging] = useState(false);

  const clipboardRef = useRef({ nodes: [], edges: [] });
  const [globalSettings, setGlobalSettings] = useState(DEFAULT_DRAWING_SETTINGS);
  const {
    userSettings,
    updateUserSolver,
    projectSettings,
    updateProjectSettings
  } = useSettingsLevels({
    isAuthenticated,
    activeProjectId: activeProject?.id || null,
    unitSystem,
    setUnitSystem,
    pressureBasis,
    setPressureBasis,
    flowUnit,
    setFlowUnit,
    theme,
    setTheme
  });
  // Solver settings in force (Drawing > Project > Global): what the solver and the result hash see
  const effectiveGlobalSettings = useMemo(
    () => withEffectiveSolver(globalSettings, { project: projectSettings, user: userSettings }),
    [globalSettings, projectSettings, userSettings]
  );
  const [autoRunPending, setAutoRunPending] = useState(false);


  const {
    saveStatus,
    lastSavedTimestamp,
    restoredDraftTime,
    clearLocalDraft,
    loadLocalDraftOnBoot,
    offerOrphanDraft,
    adoptOfferedOrphan,
    keepUnopenedOwnDraft,
    reconcileDraft,
    markLoaded,
    triggerManualCloudSave,
    lockInfo,
    isLockedByOther,
    isLockedByOtherTab,
    hasLock,
    reacquireAfterReconnect,
    checkoutDiagram,
    checkinDiagram,
    collabNotice,
    dismissCollabNotice
  } = useAutoSaveSession({
    nodes,
    edges,
    globalSettings,
    cases,
    activeCaseId,
    reactFlowInstance,
    isAuthenticated,
    activeProject,
    setActiveProject,
    activeDiagram,
    setActiveDiagram,
    isCanvasLoadPending: isLoadScheduled
  });

  // Global UI Body Fix
  useEffect(() => {
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.overflow = 'hidden';
    document.body.style.width = '100vw';
    document.body.style.height = '100vh';
  }, []);

  const handleRotation = useCallback((nodeId) => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === nodeId) {
          const currentRotation = node.data.rotation || 0;
          const nextRotation = (currentRotation + 90) % 360;
          return { ...node, data: { ...node.data, rotation: nextRotation } };
        }
        return node;
      })
    );
  }, [setNodes]);

  const {
    ws,
    isSimulating,
    isConnected,
    lastRunAt,
    resetRunState: resetSingleRunState,
    clearRunError,
    runSimulation,
    handleValveChange,
    telemetryMode,
    setTelemetryMode,
    graphError,
    runError,
    runErrorId,
    runErrorTarget,
    runErrorDetail,
    runErrorCaseId,
    loginRequired
  } = useWebSocketSimulation({
    nodes,
    edges,
    globalSettings: effectiveGlobalSettings,
    cases,
    activeCaseId,
    onUpdateCaseTelemetry: handleUpdateCaseTelemetry,
    onClearCaseTelemetry: handleClearCaseTelemetry
  });

  // Another drawing replaces the canvas: no run of any case describes it
  const resetRunState = useCallback(() => {
    resetSingleRunState();
    resetCaseRuns();
  }, [resetSingleRunState, resetCaseRuns]);

  // Solve all records the outcome of every case; it replaces an earlier single-run error of a case it covered
  const handleBatchResults = useCallback((batchResults, inputHashes) => {
    handleBatchResultsTelemetry(batchResults, inputHashes);
    if (runErrorCaseId && (batchResults || []).some(r => r.case_id === runErrorCaseId)) clearRunError();
  }, [handleBatchResultsTelemetry, runErrorCaseId, clearRunError]);

  // Model checks before a run. Errors block it, warnings are only listed in the status panel.
  const validation = useMemo(() => validateNetwork({ nodes, edges }, KNOWN_NODE_TYPES), [nodes, edges]);
  const [statusPanelOpen, setStatusPanelOpen] = useState(false);
  const closeStatusPanel = useCallback(() => setStatusPanelOpen(false), []);
  const toggleStatusPanel = useCallback(() => setStatusPanelOpen(open => !open), []);

  const runChecked = useCallback((options) => {
    if (validation.errors.length > 0) {
      // An automatic run after loading stays quiet; the chip shows the count
      if (options?.silent !== true) {
        setStatusPanelOpen(true);
        notify(`Simulation not started: ${validation.errors.length} error${validation.errors.length > 1 ? 's' : ''} in the model. See the status panel.`, 'error');
      }
      return false;
    }
    return runSimulation(options);
  }, [validation, runSimulation]);

  // After a diagram is loaded, solve it once the solver is connected (results are never stored in files)
  useEffect(() => {
    if (!autoRunPending || !isConnected) return;
    setAutoRunPending(false);
    runChecked({ silent: true });
  }, [autoRunPending, isConnected, runChecked]);

  // The readouts grow when the first results of an opening arrive: frame once more, unless the user has moved the view
  // since the fit on opening. Later runs never move the view.
  useEffect(() => {
    if (!openFitViewport || !reactFlowInstance) return undefined;
    if (!lastRunAt) {
      // No results to wait for: the opening's run has finished (or failed) or was never started
      if (!autoRunPending && !awaitingInitialSolve && !isSimulating) setOpenFitViewport(null);
      return undefined;
    }
    return fitWhenDrawn(reactFlowInstance, nodes.map((n) => n.id), {
      duration: 250,
      shouldFit: () => {
        const unmoved = sameViewport(reactFlowInstance.getViewport(), openFitViewport);
        if (!unmoved) setOpenFitViewport(null);
        return unmoved;
      },
      onFit: () => setOpenFitViewport(null)
    });
  }, [openFitViewport, lastRunAt, autoRunPending, awaitingInitialSolve, isSimulating, nodes, reactFlowInstance]);

  // Track initial simulation solve completion to coordinate canvas loading overlay dismissal
  const initialSolveStartedRef = useRef(false);
  useEffect(() => {
    if (!awaitingInitialSolve) {
      initialSolveStartedRef.current = false;
      return;
    }

    if (!isConnected || validation.errors.length > 0 || runError) {
      setAwaitingInitialSolve(false);
      initialSolveStartedRef.current = false;
      return;
    }

    if (isSimulating) {
      initialSolveStartedRef.current = true;
    } else if (initialSolveStartedRef.current) {
      setAwaitingInitialSolve(false);
      initialSolveStartedRef.current = false;
    }
  }, [awaitingInitialSolve, isConnected, validation.errors.length, runError, isSimulating]);

  // Hash of the inputs each case is solved from, and whether its stored results still match
  const caseInputHashes = useMemo(
    () => computeCaseInputHashes({ nodes, edges, globalSettings: effectiveGlobalSettings, cases }),
    [nodes, edges, effectiveGlobalSettings, cases]
  );
  const activeCaseObj = useMemo(() => getActiveCase(cases, activeCaseId), [cases, activeCaseId]);
  const resultsStale = isCaseResultStale(activeCaseObj, caseInputHashes);
  const unmitigatedTelemetry = getCaseTelemetrySet(activeCaseObj, 'unmitigated_global');
  // The status bar and banner describe the active case: its last run (single or Solve all), or "Not run yet"
  const activeRun = caseRuns[activeCaseObj?.id] || null;
  const activeStats = activeRun?.stats || null;
  const activeRunAt = activeRun?.at || null;
  // A failed single run is shown for the case it was for, not for the others
  const activeRunError = runError && (!runErrorCaseId || runErrorCaseId === activeCaseObj?.id) ? runError : null;
  // Alert names only need each node's id and label; a string key keeps the notes from recomputing on every drag frame
  const nodeNamesKey = JSON.stringify(nodes.map(n => [n.id, n.data?.label || '', n.data?.tag || '']));
  const equipmentNotes = useMemo(
    () => {
      const named = JSON.parse(nodeNamesKey).map(([id, label, tag]) => ({ id, data: { label, tag } }));
      return equipmentAlertNotes(collectEquipmentAlerts(getCaseTelemetrySet(activeCaseObj, 'mitigated'), named));
    },
    [activeCaseObj, nodeNamesKey]
  );
  const runSummary = useMemo(() => summarizeStats(activeStats, equipmentNotes), [activeStats, equipmentNotes]);
  const runStatus = useMemo(
    () => deriveRunState({ isConnected, loginRequired, isSimulating, stats: activeStats, runError: activeRunError, resultsStale, equipmentNotes }),
    [isConnected, loginRequired, isSimulating, activeStats, activeRunError, resultsStale, equipmentNotes]
  );

  // History stack hook
  // A cloud drawing that is open but not checked out by this user
  const isReadOnly = !!activeDiagram && !hasLock;
  // The toast's button must act on the drawing that is open now, not the one it was shown for
  const checkoutRef = useRef(checkoutDiagram);
  const openDiagramIdRef = useRef(activeDiagram?.id);
  useEffect(() => {
    checkoutRef.current = checkoutDiagram;
    openDiagramIdRef.current = activeDiagram?.id;
  }, [checkoutDiagram, activeDiagram]);
  const readOnlyDiagramId = activeDiagram?.id;
  const notifyReadOnly = useCallback(() => {
    if (isLockedByOtherTab) {
      notify('You are editing this drawing in another tab.', 'warning', { key: `read-only-tab:${readOnlyDiagramId}` });
    } else if (isLockedByOther) {
      notify(`Read-only: ${lockInfo?.username || 'another user'} is editing this drawing.`, 'warning', { key: `read-only-locked:${readOnlyDiagramId}` });
    } else {
      notify('This drawing is read-only. Check it out to edit.', 'warning', {
        key: `read-only:${readOnlyDiagramId}`,
        action: {
          label: 'Check out',
          onClick: () => { if (openDiagramIdRef.current === readOnlyDiagramId) checkoutRef.current(); },
        },
      });
    }
  }, [isLockedByOther, isLockedByOtherTab, lockInfo, readOnlyDiagramId]);
  const blockIfReadOnly = useCallback(() => {
    if (!isReadOnly) return false;
    notifyReadOnly();
    return true;
  }, [isReadOnly, notifyReadOnly]);
  const handleAddCaseGuarded = useCallback(() => {
    if (blockIfReadOnly()) return;
    return handleAddCase();
  }, [blockIfReadOnly, handleAddCase]);

  const { pushHistorySnapshot, requestSnapshot, resetHistory, hasEdits, undo, redo } = useCanvasHistory({
    nodes,
    edges,
    cases,
    isReadOnly,
    setNodes,
    setEdges,
    setCases,
    setSelectedNode: () => {},
    setSelectedEdge: () => {},
    handleRotation,
    handleValveChange,
  });

  // Copy / Paste / Actions
  const copySelected = useCallback(() => {
    const selectedNodesList = nodes.filter((n) => n.selected);
    const selectedNodeIds = new Set(selectedNodesList.map((n) => n.id));
    const selectedEdgesList = edges.filter(
      (e) => e.selected || (selectedNodeIds.has(e.source) && selectedNodeIds.has(e.target))
    );

    if (selectedNodesList.length > 0 || selectedEdgesList.length > 0) {
      const cleanNodes = selectedNodesList.map(({ data, ...rest }) => {
        const { telemetry: _telemetry, onRotate: _onRotate, onChange: _onChange, ...restData } = data || {};
        return { ...rest, data: restData };
      });
      const cleanEdges = selectedEdgesList.map(({ data, ...rest }) => {
        const { telemetry: _telemetry, ...restData } = data || {};
        return { ...rest, data: restData };
      });
      clipboardRef.current = {
        nodes: JSON.parse(JSON.stringify(cleanNodes)),
        edges: JSON.parse(JSON.stringify(cleanEdges)),
        pasteCount: 0,
      };
    }
  }, [nodes, edges]);

  const pasteCopied = useCallback(() => {
    const copiedNodes = clipboardRef.current.nodes;
    const copiedEdges = clipboardRef.current.edges;
    if (!copiedNodes || copiedNodes.length === 0) return;
    if (blockIfReadOnly()) return;

    const idMap = {};
    // Each repeated paste of the same copy steps further away from the original
    clipboardRef.current.pasteCount = (clipboardRef.current.pasteCount || 0) + 1;
    const offset = 40 * clipboardRef.current.pasteCount;
    const takenLabels = nodes.map((nd) => nd.data?.label);

    const newNodes = copiedNodes.map((n) => {
      const newId = getId();
      const label = nextAutoTag(n.type, takenLabels);
      takenLabels.push(label);
      idMap[n.id] = newId;

      return {
        ...n,
        id: newId,
        position: {
          x: n.position.x + offset,
          y: n.position.y + offset,
        },
        selected: true,
        data: {
          ...n.data,
          label,
          onRotate: handleRotation,
          onChange: (n.type === 'linear_control_valve' || n.type === 'remote_control_valve') ? handleValveChange : undefined,
        },
      };
    });

    const nextNum = getNextLabelNumber(edges);
    const pastedEdges = (copiedEdges || [])
      .filter((e) => idMap[e.source] && idMap[e.target])
      .map((e, idx) => {
        const isSignal = e.data?.type === 'SIGNAL';
        const labelNum = nextNum + idx;
        const label = isSignal ? `Signal ${labelNum}` : `Pipe ${labelNum}`;
        const newEdgeId = getEdgeId();
        return {
          ...e,
          id: newEdgeId,
          label: label,
          source: idMap[e.source],
          target: idMap[e.target],
          selected: true,
          data: {
            ...e.data,
            label: label,
          },
        };
      });

    const { edges: newEdges } = dropEdgesToMissingHandles(newNodes, pastedEdges);

    setNodes((nds) => nds.map((n) => ({ ...n, selected: false })).concat(newNodes));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })).concat(newEdges));
    requestSnapshot();

    if (newNodes.length === 1) {
      setInspectedNode(newNodes[0]);
      setInspectedEdge(null);
      setInspectorOpen(true);
    }
  }, [handleRotation, handleValveChange, setNodes, setEdges, nodes, edges, requestSnapshot, blockIfReadOnly]);

  const duplicateSelected = useCallback(() => {
    copySelected();
    setTimeout(() => {
      pasteCopied();
    }, 0);
  }, [copySelected, pasteCopied]);

  const deleteSelected = useCallback(() => {
    const selectedNodesList = nodes.filter((n) => n.selected);
    const selectedEdgesList = edges.filter((e) => e.selected);

    if (selectedNodesList.length === 0 && selectedEdgesList.length === 0) return;
    if (blockIfReadOnly()) return;

    const nodeIdsToDelete = new Set(selectedNodesList.map((n) => n.id));
    const edgeIdsToDelete = new Set(selectedEdgesList.map((e) => e.id));

    const nextNodes = nodes.filter((n) => !nodeIdsToDelete.has(n.id));
    const nextEdges = edges.filter(
      (e) => !edgeIdsToDelete.has(e.id) && !nodeIdsToDelete.has(e.source) && !nodeIdsToDelete.has(e.target)
    );

    setNodes(nextNodes);
    setEdges(nextEdges);
    if (inspectedNode && nodeIdsToDelete.has(inspectedNode.id)) setInspectedNode(null);
    if (inspectedEdge && (edgeIdsToDelete.has(inspectedEdge.id) || nodeIdsToDelete.has(inspectedEdge.source) || nodeIdsToDelete.has(inspectedEdge.target))) {
      setInspectedEdge(null);
    }
    requestSnapshot();
  }, [nodes, edges, inspectedNode, inspectedEdge, setNodes, setEdges, requestSnapshot, blockIfReadOnly]);

  const selectAllNodes = useCallback(() => {
    setNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
  }, [setNodes, setEdges]);

  const rotateSelectedNode = useCallback(() => {
    const selectedNodesList = nodes.filter((n) => n.selected);
    if (selectedNodesList.length > 0) {
      if (blockIfReadOnly()) return;
      selectedNodesList.forEach((n) => handleRotation(n.id));
      requestSnapshot(); // recorded after the rotation is applied
    }
  }, [nodes, handleRotation, requestSnapshot, blockIfReadOnly]);

  // Rotate button on the node itself: same lock check and undo step as the R shortcut
  const rotateNode = useCallback((nodeId) => {
    if (blockIfReadOnly()) return;
    handleRotation(nodeId);
    requestSnapshot();
  }, [handleRotation, requestSnapshot, blockIfReadOnly]);

  const deselectAll = useCallback(() => {
    setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
  }, [setNodes, setEdges]);

  // Right-click menus (components, pipes, empty canvas)
  const [contextMenu, setContextMenu] = useState(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const onNodeContextMenu = useCallback((event, node) => {
    event.preventDefault();
    setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
    setInspectedNode(node);
    setInspectedEdge(null);
    setContextMenu({ x: event.clientX, y: event.clientY, kind: 'node', nodeId: node.id });
  }, [setNodes, setEdges]);

  // Adds a pressure instrument above a component, wired to one of its pins (one undo step)
  const addInstrumentAtPin = useCallback((nodeId, portId) => {
    if (blockIfReadOnly()) return;
    const host = nodes.find(n => n.id === nodeId);
    if (!host) return;
    // Up and to the right of the pin, so the signal line rises and turns into the bubble's left-hand input
    let position;
    const isBoundary = BOUNDARY_PORT_TYPES.has(host.type);
    const jPort = host.type === 'junction' ? junctionLayout(junctionPortCount(host.data))
      : isBoundary ? boundaryLayout(host.type === 'tank' ? 'tank' : 'circle', boundaryPortCount(host.data)) : null;
    const jp = jPort?.ports.find(p => p.id === portId);
    if (jp) {
      // Junction and boundaries: the pin head, found from the port position and needle angle in the rotated frame
      const halfX = (jPort.size ?? jPort.width) / 2;
      const halfY = (jPort.size ?? jPort.height) / 2;
      const rot = ((host.data?.rotation || 0) * Math.PI) / 180;
      const [ox, oy] = [jp.x - halfX, jp.y - halfY];
      const px = host.position.x + halfX + ox * Math.cos(rot) - oy * Math.sin(rot);
      const py = host.position.y + halfY + ox * Math.sin(rot) + oy * Math.cos(rot);
      const pa = ((jp.pinAngle + (host.data?.rotation || 0)) * Math.PI) / 180;
      const head = PIN_TIP + PIN_LENGTH;
      const hx = px + Math.cos(pa) * head;
      const hy = py + Math.sin(pa) * head;
      position = { x: hx + 40, y: Math.sin(pa) > 0.5 ? hy + 50 : hy - 110 };
    } else {
      const atEnd = portId.startsWith('outlet') || (host.type !== 'junction' && portId === 'port-1');
      const pinX = host.type === 'measure_point' ? 20 : (atEnd ? (host.measured?.width ?? host.width ?? 60) : host.type === 'junction' ? (host.measured?.width ?? host.width ?? 40) / 2 : 0);
      position = { x: host.position.x + pinX + 40, y: host.position.y - 110 };
    }
    const instrument = {
      id: getId(),
      type: 'instrument',
      position,
      selected: true,
      data: defaultNodeData('instrument', {
        label: defaultInstrumentData('P', nodes.map(n => n.data?.label)).label,
        ambientTemperature: globalSettings.ambient_temperature,
        onRotate: handleRotation,
        onChange: handleValveChange,
        pressureBasis,
      }),
    };
    const label = `Signal ${getNextLabelNumber(edges)}`;
    const signal = {
      id: getEdgeId(),
      source: nodeId,
      sourceHandle: `signal-${portId}`,
      target: instrument.id,
      targetHandle: 'signal-in',
      label,
      type: 'step',
      style: {},
      data: { label, type: 'SIGNAL' },
    };
    setNodes(nds => nds.map(n => ({ ...n, selected: false })).concat(instrument));
    setEdges(eds => eds.map(e => ({ ...e, selected: false })).concat(signal));
    setInspectedNode(instrument);
    setInspectedEdge(null);
    setInspectorOpen(true);
    requestSnapshot();
  }, [nodes, edges, setNodes, setEdges, requestSnapshot, blockIfReadOnly, pressureBasis, globalSettings.ambient_temperature, handleRotation, handleValveChange]);

  const onEdgeContextMenu = useCallback((event, edge) => {
    event.preventDefault();
    setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === edge.id })));
    setInspectedEdge(edge);
    setInspectedNode(null);
    setContextMenu({ x: event.clientX, y: event.clientY, kind: 'edge', edgeId: edge.id });
  }, [setNodes, setEdges]);

  // Splits a pipe at the clicked point with a measurement tap (one undo step)
  const insertTapOnEdge = useCallback((edgeId, screenPoint) => {
    if (blockIfReadOnly() || !reactFlowInstance) return;
    const result = splitEdgeWithTap({
      nodes,
      edges,
      edgeId,
      position: reactFlowInstance.screenToFlowPosition(screenPoint),
      tapId: getId(),
      tapData: defaultNodeData('measure_point', {
        label: nextAutoTag('measure_point', nodes.map(n => n.data?.label)),
        ambientTemperature: globalSettings.ambient_temperature,
        onRotate: handleRotation,
        onChange: handleValveChange,
      }),
      downstreamEdgeId: getEdgeId(),
      downstreamLabel: `Pipe ${getNextLabelNumber(edges)}`,
    });
    if (!result) return;
    const selectedTap = { ...result.tap, selected: true };
    setNodes(result.nodes.map(n => ({ ...n, selected: n.id === result.tap.id })));
    setEdges(result.edges.map(e => ({ ...e, selected: false })));
    setInspectedNode(selectedTap);
    setInspectedEdge(null);
    setInspectorOpen(true);
    requestSnapshot();
  }, [nodes, edges, reactFlowInstance, globalSettings.ambient_temperature, handleRotation, handleValveChange, setNodes, setEdges, requestSnapshot, blockIfReadOnly]);

  const onPaneContextMenu = useCallback((event) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY, kind: 'pane' });
  }, []);

  const selectNodeById = useCallback((nodeId) => {
    const targetNode = nodes.find(n => n.id === nodeId);
    if (targetNode) {
      setInspectedNode(targetNode);
      setInspectedEdge(null);
      setInspectorOpen(true);
      setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === nodeId })));
      setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
    }
  }, [nodes, setNodes, setEdges]);

  const selectEdgeById = useCallback((edgeId) => {
    const targetEdge = edges.find(e => e.id === edgeId);
    if (targetEdge) {
      setInspectedEdge(targetEdge);
      setInspectedNode(null);
      setInspectorOpen(true);
      setEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === edgeId })));
      setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
    }
  }, [edges, setNodes, setEdges]);

  const handleSelectComponent = useCallback((id, type) => {
    let selectType = type;
    if (!selectType) {
      selectType = nodes.some(n => n.id === id) ? 'Node' : 'Connection';
    }

    if (selectType === 'Node') {
      selectNodeById(id);
      if (reactFlowInstance) {
        const targetNode = nodes.find(n => n.id === id);
        if (targetNode) {
          const x = targetNode.position.x + (targetNode.measured?.width ?? targetNode.width ?? 80) / 2;
          const y = targetNode.position.y + (targetNode.measured?.height ?? targetNode.height ?? 80) / 2;
          reactFlowInstance.setCenter(x, y, { zoom: 1.2, duration: 800 });
        }
      }
    } else {
      selectEdgeById(id);
      if (reactFlowInstance) {
        const targetEdge = edges.find(e => e.id === id);
        if (targetEdge) {
          const sourceNode = nodes.find(n => n.id === targetEdge.source);
          const targetNode = nodes.find(n => n.id === targetEdge.target);
          if (sourceNode && targetNode) {
            const x = (sourceNode.position.x + targetNode.position.x) / 2;
            const y = (sourceNode.position.y + targetNode.position.y) / 2;
            reactFlowInstance.setCenter(x, y, { zoom: 1.2, duration: 800 });
          }
        }
      }
    }
  }, [nodes, edges, selectNodeById, selectEdgeById, reactFlowInstance]);

  const onEdgesChangeCustom = useCallback(
    (changes) => setEdges((eds) => {
      const nextEdges = applyEdgeChanges(changes, eds);
      return nextEdges.map(e => {
        const isSignal = e.data?.type === 'SIGNAL';
        let style = {};

        if (e.selected && !isSignal) {
          style = { stroke: 'var(--color-info)', strokeWidth: 3 };
        }

        return { ...e, style };
      });
    }),
    [setEdges]
  );

  // One gate for every load path. Returns true when the diagram is accepted.
  const loadData = useCallback((data) => {
    const check = checkDiagramFile(data, KNOWN_NODE_TYPES);
    if (!check.ok) {
      hideCanvasLoading();
      setAwaitingInitialSolve(false);
      notify(check.message, 'warning');
      return false;
    }
    resetRunState();
    // The inspector must not keep showing an item of the drawing that is being replaced
    setInspectedNode(null);
    setInspectedEdge(null);
    setInspectorOpen(false);
    showCanvasLoading();
    scheduleLoad(() => {
      // Results are never loaded from a file; old or hand-edited files may still carry them
      const stripped = stripResults({ nodes: data.nodes, edges: data.edges, cases: data.cases || [] });
      // A file may only set the node and pipe fields the canvas needs
      const clean = { ...stripped, ...sanitizeDiagramElements(stripped) };
      const seenNodeIds = new Set();
      const restoredNodes = clean.nodes.map((node, idx) => {
        let uniqueId = node.id || `node_${idx}`;
        while (seenNodeIds.has(uniqueId)) {
          uniqueId = `node_${Math.random().toString(36).substring(2, 9)}`;
        }
        seenNodeIds.add(uniqueId);
        return {
          ...node,
          id: uniqueId,
          data: {
            ...node.data,
            rotation: node.data?.rotation || 0,
            onRotate: handleRotation,
            onChange: (node.type === 'linear_control_valve' || node.type === 'remote_control_valve') ? handleValveChange : undefined
          }
        };
      });

      const seenEdgeIds = new Set();
      const restoredEdges = clean.edges.map((edge, idx) => {
        let uniqueId = edge.id || `edge_${idx}`;
        while (seenEdgeIds.has(uniqueId)) {
          uniqueId = `edge_${Math.random().toString(36).substring(2, 9)}`;
        }
        seenEdgeIds.add(uniqueId);
        return {
          ...edge,
          id: uniqueId,
          label: edge.data?.label || uniqueId
        };
      });
      // An edge to a port its component does not have cannot be drawn: remove it and say so once
      const { edges: validEdges, dropped } = dropEdgesToMissingHandles(restoredNodes, restoredEdges);
      if (dropped > 0) {
        notify(`${dropped} ${dropped === 1 ? 'connection was' : 'connections were'} removed: ${dropped === 1 ? 'it pointed' : 'they pointed'} to a port the component does not have.`, 'warning');
      }
      setNodes(restoredNodes);
      setEdges(validEdges);
      resetHistory(restoredNodes, validEdges, clean.cases.length > 0 ? clean.cases : [DEFAULT_BASE_CASE]);
      fitViewPendingRef.current = true;
      // Settings of the loaded drawing replace the previous ones; old files keep their solver values as a
      // ticked drawing override, and their stored unit system is ignored (display preference of the user)
      setGlobalSettings({ ...DEFAULT_DRAWING_SETTINGS, ...migrateDrawingSettings(data.globalSettings || { use_drawing_solver: false }) });
      if (clean.cases.length > 0) {
        setCases(clean.cases);
        setActiveCaseId(data.active_case_id || clean.cases[0].id);
      } else {
        setCases([DEFAULT_BASE_CASE]);
        setActiveCaseId('case_base');
      }
      // Solve the loaded diagram so it opens with results, as soon as the solver is connected
      if (restoredNodes.length > 0) {
        setAutoRunPending(true);
        setAwaitingInitialSolve(isConnected);
      } else {
        setAutoRunPending(false);
        setAwaitingInitialSolve(false);
      }
    });
    return true;
  }, [handleValveChange, handleRotation, setNodes, setEdges, setCases, setActiveCaseId, showCanvasLoading, hideCanvasLoading, scheduleLoad, resetHistory, resetRunState, isConnected]);

  const handleLoadDiagramWithCheck = useCallback(async (dataOrLoader, diagramTitle = '', options = {}) => {
    showCanvasLoading('Opening drawing…');
    setAwaitingInitialSolve(isConnected);
    let data = dataOrLoader;
    if (typeof dataOrLoader === 'function') {
      try {
        const mod = await dataOrLoader();
        data = mod?.default || mod;
      } catch (err) {
        hideCanvasLoading();
        setAwaitingInitialSolve(false);
        console.error('Failed to load diagram:', err);
        notify('Failed to load diagram.', 'error');
        return false;
      }
    }
    // Reject a bad file before anything about the open drawing changes
    const check = checkDiagramFile(data, KNOWN_NODE_TYPES);
    if (!check.ok) {
      hideCanvasLoading();
      setAwaitingInitialSolve(false);
      notify(check.message, 'warning');
      return false;
    }
    const hasCloudDiagram = !!activeDiagram?.id;
    if ((activeProject || hasCloudDiagram) && !options.skipProjectCheck) {
      const displayTitle = diagramTitle ? `"${diagramTitle}"` : 'this diagram';
      const cloudTarget = hasCloudDiagram ? `drawing "${activeDiagram.title}"` : `project "${activeProject.title}"`;
      const confirmText = `Are you sure you want to load ${displayTitle}?\n\nNote: This closes the cloud ${cloudTarget} and detaches cloud sync, so the cloud copy is not overwritten.`;

      hideCanvasLoading();
      const proceed = await confirmDialog({
        title: 'Load diagram?',
        message: confirmText,
        confirmLabel: 'Load',
      });
      if (!proceed) {
        hideCanvasLoading();
        setAwaitingInitialSolve(false);
        return false;
      }
      showCanvasLoading('Opening drawing…');

      // Detach cloud sync FIRST: save pending edits of the open drawing
      // (serialized now, before the new content loads), then release its lock.
      if (hasCloudDiagram && hasLock) {
        triggerManualCloudSave().finally(() => checkinDiagram());
      }
      setActiveDiagram(null);
      setActiveProject(null);
    } else if (diagramTitle && (options.isTemplate || options.promptConfirmation) && nodes.length > 0 && hasEdits()) {
      // Only work that would be lost needs a question; an empty or untouched canvas loads straight away
      hideCanvasLoading();
      const proceed = await confirmDialog({ title: 'Load example?', message: `Load "${diagramTitle}"?`, confirmLabel: 'Load' });
      if (!proceed) {
        hideCanvasLoading();
        setAwaitingInitialSolve(false);
        return false;
      }
      showCanvasLoading('Opening drawing…');
    }

    return loadData(data);
  }, [showCanvasLoading, hideCanvasLoading, setAwaitingInitialSolve, isConnected, activeProject, activeDiagram, hasLock, triggerManualCloudSave, checkinDiagram, setActiveDiagram, loadData, nodes.length, hasEdits]);

  // StrictMode runs the boot effect twice: the draft check (and its questions) must happen once per page load
  const bootDraftCheckedRef = useRef(false);
  useEffect(() => {
    if (bootDraftCheckedRef.current) return;
    bootDraftCheckedRef.current = true;
    const applyDraft = async (draft, isOrphan = false) => {
      const result = await reconcileDraft(draft);
      let data = result.data;
      let attachDiagram = true;
      let restored = result.restored;
      if (result.conflict) {
        const savedAt = parseServerTime(result.updatedAt);
        const savedWhen = savedAt && !Number.isNaN(savedAt.getTime())
          ? `${savedAt.toDateString() === new Date().toDateString() ? '' : `${savedAt.toLocaleDateString()} `}${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : '';
        const loadCloud = await confirmDialog({
          title: 'Newer cloud version',
          message: `${draft.active_diagram_title ? `"${draft.active_diagram_title}"` : 'This drawing'} was saved elsewhere${savedWhen ? ` (cloud version saved ${savedWhen})` : ''} after your unsaved local changes. Load the cloud version, or keep your local copy detached from the cloud (it will not overwrite the cloud).`,
          confirmLabel: 'Load cloud version',
          cancelLabel: 'Keep local copy',
        });
        if (!loadCloud) {
          data = { ...draft, active_diagram_id: null, active_diagram_title: null, active_diagram_description: null };
          attachDiagram = false;
          restored = true;
        } else {
          // The discarded draft is not offered again after a reload
          clearLocalDraft();
        }
      }
      if (attachDiagram && result.source === 'server') markLoaded(data);
      if (!loadData(data)) {
        // The stored draft stays where it is: an orphan stays an orphan, this tab's own draft is set aside before an edit replaces it
        if (!isOrphan) keepUnopenedOwnDraft();
        notify('The unsaved drawing could not be opened. It is kept in this browser.', 'warning');
        return;
      }
      if (isOrphan) adoptOfferedOrphan();
      if (draft.active_project_id && draft.active_project_title) {
        setActiveProject({
          id: draft.active_project_id,
          title: draft.active_project_title,
          description: '',
          updated_at: draft.timestamp || new Date().toISOString()
        });
        // The draft holds only id and title; useProjectDetails fetches the pipe classes and members
      }
      if (attachDiagram && draft.active_diagram_id && draft.active_diagram_title) {
        setActiveDiagram({
          id: draft.active_diagram_id,
          title: draft.active_diagram_title,
          description: draft.active_diagram_description || '',
          ...(result.source === 'server' ? { updated_at: result.updatedAt } : {})
        });
      }
      if (restored && !isEmptyDraft(draft)) {
        setShowRestoredToast(true);
        setTimeout(() => setShowRestoredToast(false), 5000);
      }
    };

    // This tab's own draft (reload) is restored directly; otherwise a draft left by a closed tab is offered
    const draft = loadLocalDraftOnBoot();
    if (draft) {
      applyDraft(draft);
    } else {
      loadData(greetingCanvas);
      offerOrphanDraft().then((orphan) => { if (orphan) applyDraft(orphan, true); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onConnect = useCallback((rawParams) => {
    if (activeDiagram && !hasLock) {
      notifyReadOnly();
      return;
    }
    // The canvas connects in loose mode; a role outlet is stored as the source and a role inlet as the target, neutral ports as drawn
    const direction = normalizeConnection(nodes, rawParams);
    if (!direction.ok) {
      notify(direction.message || CANNOT_CONNECT_MESSAGE, 'warning');
      return;
    }
    const params = direction.connection;
    const isSourceSignal = !!params.sourceHandle?.startsWith('signal-');
    const isTargetSignal = !!params.targetHandle?.startsWith('signal-');
    const isSignal = isSourceSignal && isTargetSignal;
    // An instrument input reads one pin
    const targetIsInstrument = nodes.some(n => n.id === params.target && n.type === 'instrument');
    if (isSignal && targetIsInstrument && edges.some(e => e.target === params.target && e.targetHandle === params.targetHandle)) {
      notify('This instrument input is already wired. Delete its signal line first.', 'warning');
      return;
    }
    // A PSV pilot senses one point
    const targetIsPsv = nodes.some(n => n.id === params.target && (n.type === 'pressure_safety_valve' || n.type === 'psv'));
    if (isSignal && targetIsPsv && edges.some(e => e.target === params.target && e.targetHandle === 'signal-in')) {
      notify('This pilot is already connected. Delete its sensing line first.', 'warning');
      return;
    }
    if (!isSignal && !checkNewConnection(edges, params).ok) {
      notify(PORT_TAKEN_MESSAGE, 'warning');
      return;
    }
    // A new pipe takes its class from the project's rules, which must be loaded first
    if (!isSignal) {
      const blocked = pipeConnectionBlockMessage({ projectRulesLoaded, projectDetailsFailed, currentUser });
      if (blocked) {
        notify(blocked, 'warning');
        return;
      }
    }
    const pipeData = isSignal ? {} : getDefaultPipeData(availablePipeClasses, allowCustomPipes);

    setEdges((eds) => {
      const nextNum = getNextLabelNumber(eds);
      const label = isSignal ? `Signal ${nextNum}` : `Pipe ${nextNum}`;
      const newId = getEdgeId();
      
      const newEdge = { 
        ...params, 
        id: newId,
        label: label,
        animated: !isSignal,
        type: isSignal ? 'step' : 'default',
        style: {},
        data: {
          label: label,
          type: isSignal ? 'SIGNAL' : 'PIPE',
          length_m: DEFAULT_PIPE_LENGTH_M,
          ...pipeData
        }
      };
      return addEdge(newEdge, eds);
    });
    requestSnapshot();
  }, [setEdges, edges, nodes, activeDiagram, hasLock, notifyReadOnly, availablePipeClasses, allowCustomPipes, projectRulesLoaded, projectDetailsFailed, currentUser, requestSnapshot]);

  // A port takes one pipe. The red handle while dragging comes from isValidConnection; the reason is
  // shown when the drag ends on a handle that was refused.
  // Holds the reason (or null) for the last handle the drag was over; one toast per drag
  const refusedConnectionRef = useRef(null);
  // Read through a ref so the callback stays stable while nodes move
  const isValidConnection = useCallback((connection) => {
    const direction = normalizeConnection(nodesRef.current, connection);
    refusedConnectionRef.current = null;
    if (!direction.ok) {
      const { sourceHandle, targetHandle } = connection || {};
      const isSig = (h) => String(h ?? '').startsWith('signal-');
      if (connection?.source === connection?.target && sourceHandle === targetHandle) return false; // over the handle it started from
      refusedConnectionRef.current = direction.message ?? (isSig(sourceHandle) !== isSig(targetHandle)
        ? 'A signal handle cannot connect to a hydraulic port.'
        : isSig(sourceHandle)
          ? 'A sensing pin connects to an instrument or valve signal input.'
          : CANNOT_CONNECT_MESSAGE);
      return false;
    }
    const check = checkNewConnection(edges, direction.connection);
    refusedConnectionRef.current = check.ok ? null : check.message;
    return check.ok;
  }, [edges]);
  const onConnectStart = useCallback(() => { refusedConnectionRef.current = null; }, []);
  const onConnectEnd = useCallback((event) => {
    // On touch, touchend.target is the start handle, so look at the element under the end point
    const pt = event?.changedTouches?.[0] ?? event;
    const overHandle = Number.isFinite(pt?.clientX) && Number.isFinite(pt?.clientY)
      ? document.elementFromPoint(pt.clientX, pt.clientY)?.closest?.('.react-flow__handle')
      : null;
    if (refusedConnectionRef.current && overHandle) notify(refusedConnectionRef.current, 'warning');
    refusedConnectionRef.current = null;
  }, []);

  const onNodeClick = useCallback((event, node) => {
    setInspectedNode(node);
    setInspectedEdge(null);
    setInspectorOpen(true);
  }, []);

  const onEdgeClick = useCallback((event, edge) => {
    setInspectedEdge(edge);
    setInspectedNode(null);
    setInspectorOpen(true);
  }, []);

  const onPaneClick = useCallback(() => {
    // Decoupled sticky inspector: clicking empty canvas clears selection in React Flow only
  }, []);

  const updateNodeData = useCallback((nodeId, newData, targetCaseId = null) => {
    if (activeDiagram && !hasLock) {
      notifyReadOnly();
      return false;
    }
    const effectiveCaseId = targetCaseId || activeCaseId;
    const targetCaseObj = cases.find(c => c.id === effectiveCaseId) || DEFAULT_BASE_CASE;
    const isBase = targetCaseObj.is_base;

    // A flow boundary is stored as the pipe source when it supplies and as the pipe target when it draws,
    // so a new direction (never a case override) turns every pipe on it around (signal lines stay).
    const flowHost = nodesRef.current.find(n => n.id === nodeId && n.type === 'flow_boundary');
    if (flowHost && newData.flow_direction && newData.flow_direction !== (flowHost.data?.flow_direction ?? 'supply')) {
      const blocked = flipBlockedMessage(nodesRef.current, edgesRef.current, nodeId, newData.flow_direction);
      if (blocked) {
        notify(blocked, 'warning');
        return false;
      }
      // Pipes that turn around keep no results: their inlet and outlet values would show swapped until the next run
      const flipped = new Set(edgesRef.current
        .filter(e => (e.source === nodeId || e.target === nodeId) && String(e.data?.type ?? '').toUpperCase() !== 'SIGNAL'
          && !String(e.sourceHandle ?? '').startsWith('signal-') && !String(e.targetHandle ?? '').startsWith('signal-'))
        .map(e => e.id));
      if (flipped.size) {
        setCases(prev => prev.map(c => {
          const strip = (set) => (set?.edges ? { ...set, edges: Object.fromEntries(Object.entries(set.edges).filter(([id]) => !flipped.has(id))) } : set);
          return { ...c, telemetry: strip(c.telemetry), telemetry_unmitigated: strip(c.telemetry_unmitigated), telemetry_peak: strip(c.telemetry_peak) };
        }));
      }
      setEdges((eds) => flipBoundaryEdges(eds, nodeId));
    }

    // The selected node follows `nodes` in an effect, so the updaters below stay free of side effects
    if (isBase) {
      setNodes((nds) =>
        nds.map((node) => (node.id === nodeId ? { ...node, data: { ...node.data, ...newData } } : node))
      );
    } else {
      const caseVarUpdates = {};
      const globalUpdates = {};

      Object.entries(newData).forEach(([key, val]) => {
        if (isCaseVariableProperty(key)) {
          caseVarUpdates[key] = val;
        } else {
          globalUpdates[key] = val;
        }
      });

      if (Object.keys(caseVarUpdates).length > 0) {
        const targetNode = nodesRef.current.find(n => n.id === nodeId);
        setCases(prev => {
          let updatedCases = prev;
          Object.entries(caseVarUpdates).forEach(([key, val]) => {
            const baseValue = targetNode?.data?.[key];
            updatedCases = updateCaseOverride(updatedCases, activeCaseId, nodeId, key, val, baseValue);
          });
          return updatedCases;
        });
      }

      if (Object.keys(globalUpdates).length > 0) {
        setNodes((nds) =>
          nds.map((node) => (node.id === nodeId ? { ...node, data: { ...node.data, ...globalUpdates } } : node))
        );
      }
    }
    return true;
  }, [activeCaseId, cases, setNodes, setEdges, setCases, activeDiagram, hasLock, notifyReadOnly]);

  // Canvas valve slider: live-preview the opening on the backend, then store it case-aware
  // (an override in a non-base case) so the case badge shows and the base case stays untouched.
  const handleCanvasValveChange = useCallback((newValue, nodeId) => {
    if (isReadOnly) return; // Controlled slider snaps back; avoids an alert per drag tick
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ action: 'update_valve', value: parseFloat(newValue), node_id: nodeId }));
    }
    updateNodeData(nodeId, { opening_pct: newValue });
  }, [isReadOnly, ws, updateNodeData]);

  const updateEdgeData = useCallback((edgeId, newData) => {
    if (activeDiagram && !hasLock) {
      notifyReadOnly();
      return false;
    }
    // The selected pipe follows `edges` in an effect, so this updater stays free of side effects
    setEdges((eds) =>
      eds.map((edge) => (edge.id === edgeId ? {
        ...edge,
        label: newData.label !== undefined ? newData.label : edge.label,
        data: { ...edge.data, ...newData }
      } : edge))
    );
    return true;
  }, [setEdges, activeDiagram, hasLock, notifyReadOnly]);

  // Inspector edits are committed one field at a time (blur, Enter, select, toggle): each is one undo step.
  // The canvas valve slider calls updateNodeData directly, so a drag tick never records a step.
  const commitNodeData = useCallback((nodeId, newData, targetCaseId = null) => {
    const applied = updateNodeData(nodeId, newData, targetCaseId);
    if (applied) requestSnapshot();
    return applied;
  }, [requestSnapshot, updateNodeData]);

  const commitEdgeData = useCallback((edgeId, newData) => {
    const applied = updateEdgeData(edgeId, newData);
    if (applied) requestSnapshot();
    return applied;
  }, [requestSnapshot, updateEdgeData]);

  const onDragEnter = useCallback((event) => {
    event.preventDefault();
    dragCounter.current += 1;
    const types = event.dataTransfer.types ? Array.from(event.dataTransfer.types) : [];
    if (types.includes('Files') && !types.includes('application/reactflow')) {
      setIsFileDragging(true);
    }
  }, []);

  const onDragLeave = useCallback((event) => {
    event.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsFileDragging(false);
    }
  }, []);

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      dragCounter.current = 0;
      setIsFileDragging(false);
      
      const type = event.dataTransfer.getData('application/reactflow');
      if (type && activeDiagram && !hasLock) {
        notifyReadOnly();
        return;
      }

      // Check if user dropped a .wlf or .json file onto the canvas
      if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
        const file = event.dataTransfer.files[0];
        if (file.name.endsWith('.wlf') || file.name.endsWith('.json')) {
          const reader = new FileReader();
          reader.onload = (e) => {
            try {
              const parsed = JSON.parse(e.target.result);
              handleLoadDiagramWithCheck(parsed, file.name);
            } catch {
              notify('Failed to parse dropped project file. Please check file format.', 'error');
            }
          };
          reader.readAsText(file);
          return;
        }
      }

      if (!type || !reactFlowInstance) return;

      const size = DROP_NODE_SIZES[type] || DEFAULT_DROP_NODE_SIZE;
      const cursor = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const position = { x: cursor.x - size.width / 2, y: cursor.y - size.height / 2 };

      const newNode = {
        id: getId(),
        type,
        position,
        data: {
          ...defaultNodeData(type, {
            label: nextAutoTag(type, nodes.map(n => n.data?.label)),
            ambientTemperature: globalSettings.ambient_temperature,
            onRotate: handleRotation,
            onChange: handleValveChange,
            pressureBasis,
          }),
        },
      };

      setNodes((nds) => nds.concat(newNode));
      requestSnapshot();
    },
    [reactFlowInstance, handleValveChange, handleRotation, setNodes, handleLoadDiagramWithCheck, activeDiagram, hasLock, notifyReadOnly, requestSnapshot, nodes, globalSettings.ambient_temperature, pressureBasis]
  );

  const onSave = useCallback(() => {
    const flowData = serializeDiagram({ nodes, edges, globalSettings, cases, activeCaseId });
    const blob = new Blob([JSON.stringify(flowData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `walflow-diagram${FILE_EXTENSION}`;
    link.click();
    URL.revokeObjectURL(url);
  }, [nodes, edges, globalSettings, cases, activeCaseId]);

  const onDeleteNode = useCallback((nodeId) => {
    if (activeDiagram && !hasLock) {
      notifyReadOnly();
      return;
    }
    setNodes((nds) => nds.filter((node) => node.id !== nodeId));
    setEdges((eds) => eds.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
    if (inspectedNode?.id === nodeId) setInspectedNode(null);
    if (inspectedEdge && (inspectedEdge.source === nodeId || inspectedEdge.target === nodeId)) {
      setInspectedEdge(null);
    }
    requestSnapshot();
  }, [setNodes, setEdges, activeDiagram, hasLock, notifyReadOnly, requestSnapshot, inspectedNode, inspectedEdge]);

  const onDeleteEdge = useCallback((edgeId) => {
    if (activeDiagram && !hasLock) {
      notifyReadOnly();
      return;
    }
    setEdges((eds) => eds.filter((edge) => edge.id !== edgeId));
    if (inspectedEdge?.id === edgeId) setInspectedEdge(null);
    requestSnapshot();
  }, [setEdges, activeDiagram, hasLock, notifyReadOnly, requestSnapshot, inspectedEdge]);

  const resetCanvas = useCallback(() => {
    fitViewPendingRef.current = true;
    setNodes([]);
    setEdges([]);
    resetHistory([], [], [DEFAULT_BASE_CASE]);
    setInspectedNode(null);
    setInspectedEdge(null);
    setInspectorOpen(false);
    setCases([DEFAULT_BASE_CASE]);
    setActiveCaseId('case_base');
    setGlobalSettings(DEFAULT_DRAWING_SETTINGS);
    resetRunState();
    setAwaitingInitialSolve(false);
  }, [setNodes, setEdges, setCases, setActiveCaseId, resetHistory, resetRunState]);

  const handleSaveAs = useCallback(async ({ title, description, project_id }) => {
    try {
      const flowData = serializeDiagram({ nodes, edges, globalSettings, cases, activeCaseId });

      const response = await axios.post('/api/diagrams', {
        title,
        description,
        diagram_data: JSON.stringify(flowData),
        project_id
      });

      setActiveDiagram({
        id: response.data.id,
        title: response.data.title,
        description: response.data.description,
        updated_at: response.data.updated_at
      });

      if (project_id) {
        const projRes = await axios.get(`/api/projects/${project_id}`);
        setActiveProject(activeProjectFromDetail(projRes.data));
      } else {
        setActiveProject(null);
      }

      notify("Drawing copy saved successfully.", 'success');
    } catch {
      notify("Failed to perform Save As.", 'error');
    }
  }, [nodes, edges, globalSettings, cases, activeCaseId, setActiveDiagram, setActiveProject]);

  const handleCreateNewDrawing = useCallback(async ({ title, description, project_id, isDraft }) => {
    if (isDraft) {
      showCanvasLoading('Creating new drawing…');
      resetCanvas();
      setActiveProject(null);
      setActiveDiagram(null);
      clearLocalDraft();
      notify("New local draft initialized.", 'success');
      return;
    }

    try {
      const blankPayload = blankDiagram();

      const response = await axios.post('/api/diagrams', {
        title,
        description,
        diagram_data: JSON.stringify(blankPayload),
        project_id
      });

      let project = null;
      if (project_id) {
        const projRes = await axios.get(`/api/projects/${project_id}`);
        project = activeProjectFromDetail(projRes.data);
      }

      // Load first; the drawing becomes active only once its content is on its way to the canvas
      if (loadData(blankPayload) === false) return;
      markLoaded(blankPayload);
      setActiveDiagram({
        id: response.data.id,
        title: response.data.title,
        description: response.data.description,
        updated_at: response.data.updated_at
      });
      setActiveProject(project);
      notify("New cloud drawing created successfully.", 'success');
    } catch {
      notify("Failed to create new cloud drawing.", 'error');
    }
  }, [resetCanvas, clearLocalDraft, setActiveDiagram, setActiveProject, loadData, markLoaded, showCanvasLoading]);

  // Entry point of the Make a copy dialog for the command, the Drawings pane and the Project Manager.
  // The copy is made from the saved server state, so the dialog says so when the open drawing has unsaved changes.
  const requestCopyDrawing = useCallback((source) => {
    const isOpenDrawing = source.id === activeDiagram?.id;
    const hasUnsavedChanges = isOpenDrawing
      && ((hasEdits() && saveStatus !== 'saved_cloud') || saveStatus === 'saving_cloud' || saveStatus === 'error');
    handleOpenCopyDrawingModal({ ...source, hasUnsavedChanges });
  }, [activeDiagram, saveStatus, hasEdits, handleOpenCopyDrawingModal]);

  // Opens the new copy the way the Drawings pane opens a drawing (the load is accepted before it becomes active)
  const handleCopiedDrawing = useCallback(async (detail, project) => {
    const copiedMessage = `Copied as '${detail.title}'`;
    setDiagramsRefreshKey((k) => k + 1);
    let parsed;
    try {
      parsed = JSON.parse(detail.diagram_data);
    } catch {
      notify(`${copiedMessage}. It could not be opened; open it from the Drawings pane.`, 'warning');
      return;
    }
    const accepted = await handleLoadDiagramWithCheck(parsed, detail.title, { skipProjectCheck: true });
    if (accepted === false) {
      notify(`${copiedMessage}. Open it from the Drawings pane.`, 'success');
      return;
    }
    markLoaded(parsed);
    setActiveDiagram({
      id: detail.id,
      title: detail.title,
      description: detail.description,
      updated_at: detail.updated_at
    });
    if (detail.project_id) {
      try {
        const projRes = await axios.get(`/api/projects/${detail.project_id}`);
        setActiveProject(activeProjectFromDetail(projRes.data));
      } catch {
        setActiveProject({
          id: detail.project_id,
          title: project?.title || '',
          description: project?.description,
          allowed_pipe_classes: project?.allowed_pipe_classes,
          allow_custom_pipes: project?.allow_custom_pipes !== false
        });
      }
    } else {
      setActiveProject(null);
    }
    notify(copiedMessage, 'success');
  }, [handleLoadDiagramWithCheck, markLoaded, setActiveDiagram, setActiveProject]);

  // The solver gets the graph again only when something it uses changes: not on drag, selection or
  // when results arrive. The key is cheap; the graph itself is read from a ref when the timer fires.
  const solverKey = useMemo(
    () => solverMessageKey({ nodes, edges, globalSettings: effectiveGlobalSettings, cases, activeCaseId }),
    [nodes, edges, effectiveGlobalSettings, cases, activeCaseId]
  );
  const latestGraphRef = useRef(null);
  useEffect(() => {
    latestGraphRef.current = { nodes, edges, globalSettings: effectiveGlobalSettings, cases, activeCaseId };
  });
  useEffect(() => {
    const handler = setTimeout(() => {
      if (isConnected && ws.current && ws.current.readyState === WebSocket.OPEN && latestGraphRef.current) {
        ws.current.send(JSON.stringify({
          action: 'update_graph',
          graph: toSolverGraph(latestGraphRef.current)
        }));
      }
    }, 250);

    return () => clearTimeout(handler);
  }, [solverKey, isConnected, ws]);

  useEffect(() => {
    if (isConnected && ws.current && ws.current.readyState === WebSocket.OPEN && activeDiagram?.id) {
      ws.current.send(JSON.stringify({ 
        action: 'join_diagram', 
        diagram_id: activeDiagram.id,
        session_id: getTabId()
      }));
    }
  }, [isConnected, activeDiagram?.id, ws]);

  // A reconnected socket: the server kept the lock for 60 s at most, so take it again if this tab held it
  useEffect(() => {
    if (isConnected) reacquireAfterReconnect();
  }, [isConnected, reacquireAfterReconnect]);

  // The inspector shows the selected component and pipe; they follow edits made to the lists
  const nodesRef = useRef(nodes);
  useEffect(() => { nodesRef.current = nodes; });
  const edgesRef = useRef(edges);
  useEffect(() => { edgesRef.current = edges; });
  useEffect(() => {
    if (inspectedNode) {
      const liveNode = nodes.find(n => n.id === inspectedNode.id);
      if (!liveNode) setInspectedNode(null);
      else if (liveNode !== inspectedNode) setInspectedNode(liveNode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);
  useEffect(() => {
    if (inspectedEdge) {
      const liveEdge = edges.find(e => e.id === inspectedEdge.id);
      if (!liveEdge) setInspectedEdge(null);
      else if (liveEdge !== inspectedEdge) setInspectedEdge(liveEdge);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edges]);

  const { heatmapSettings, setHeatmapSettings, computeGlobalHeatmapRange, computedHeatmapRange } = useHeatmapSettings({
    edges, cases, activeCaseId, telemetryMode,
  });

  // Pipes and components that did not change keep their object between renders, so a drag frame re-renders only
  // the moved node
  const [edgeCache] = useState(() => new Map());
  const [nodeCache] = useState(() => new Map());
  // handleCanvasValveChange depends on the node list, so it changes on every drag frame; the nodes get a stable
  // wrapper that always calls the latest version
  const valveChangeRef = useRef(handleCanvasValveChange);
  useEffect(() => { valveChangeRef.current = handleCanvasValveChange; });
  const stableValveChange = useCallback((value, nodeId) => valveChangeRef.current(value, nodeId), []);
  // One undo step when a slider drag ends: the state already holds the final opening, so record it directly
  const valveCommitRef = useRef(null);
  useEffect(() => { valveCommitRef.current = () => pushHistorySnapshot(nodes, edges, cases); });
  const stableValveCommit = useCallback(() => valveCommitRef.current?.(), []);

  const styledEdges = useMemo(() => {
    const deps = [cases, activeCaseId, telemetryMode, isSimulating, heatmapSettings.mode, computedHeatmapRange.min, computedHeatmapRange.max];
    return mapCached(edges, edgeCache, deps, (edge) => {
      const effectiveData = getEffectiveEdgeData(edge, cases, activeCaseId, telemetryMode);
      const isSignal = edge.data?.type === 'SIGNAL';
      const tele = effectiveData.telemetry || edge.data?.telemetry || {};
      const hasFlow = isSimulating || (tele.inlets?.[0]?.flow_rate && Math.abs(tele.inlets[0].flow_rate) > 1e-5);
      return {
        ...edge,
        type: isSignal ? 'signal' : 'pipe',
        animated: false,
        className: (isSignal && hasFlow) ? 'simulating' : '',
        data: {
          ...edge.data,
          ...effectiveData,
          heatmapMode: heatmapSettings.mode,
          activeRange: computedHeatmapRange,
          isSimulating,
        },
        style: isSignal ? edge.style : {
          ...edge.style,
          stroke: heatmapSettings.mode !== 'default' ? undefined : (hasFlow ? 'var(--color-primary)' : 'var(--color-brand-ink)'),
          strokeWidth: hasFlow ? 3.5 : 2.5,
        }
      };
    });
  }, [edges, edgeCache, cases, activeCaseId, telemetryMode, isSimulating, heatmapSettings.mode, computedHeatmapRange]);

  const interactiveNodes = useMemo(() => {
    return mapCached(nodes, nodeCache, [cases, activeCaseId, telemetryMode, rotateNode, stableValveChange, stableValveCommit], (node) => {
      const effectiveData = getEffectiveNodeData(node, cases, activeCaseId, telemetryMode);
      const hasOverrides = hasActiveOverrides(node.id, cases, activeCaseId);
      return {
        ...node,
        // No per-node `draggable`: in React Flow 12 it overrides `nodesDraggable`, which carries the canvas and drawing lock
        data: {
          ...node.data,
          ...effectiveData,
          hasCaseOverrides: hasOverrides,
          onRotate: rotateNode,
          onChange: (node.type === 'linear_control_valve' || node.type === 'remote_control_valve') ? stableValveChange : undefined,
          onChangeEnd: node.type === 'linear_control_valve' ? stableValveCommit : undefined,
        }
      };
    });
  }, [nodes, nodeCache, cases, activeCaseId, telemetryMode, rotateNode, stableValveChange, stableValveCommit]);

  // Site atmospheric pressure of the active case: the offset of the gauge pressure basis
  const activeAtmosphericPa = getActiveCase(cases, activeCaseId)?.overrides?.global_settings?.atmospheric_pressure ?? effectiveGlobalSettings.atmospheric_pressure;
  useEffect(() => {
    setAtmosphericPressure(activeAtmosphericPa);
  }, [activeAtmosphericPa, setAtmosphericPressure]);

  // Instrument readings of the active case; edited alarm limits apply at once, without a re-run
  const instrumentReadings = useMemo(() => {
    const activeCase = getActiveCase(cases, activeCaseId);
    return readInstruments(nodes, edges, getCaseTelemetrySet(activeCase, telemetryMode), activeAtmosphericPa);
  }, [nodes, edges, cases, activeCaseId, telemetryMode, activeAtmosphericPa]);

  // An instrument keeps its object while its reading is unchanged, so a drag frame does not re-render it
  const [instrumentCache] = useState(() => new Map());
  const canvasNodes = useMemo(() => interactiveNodes.map((node) => {
    if (node.type !== 'instrument') return node;
    const reading = instrumentReadings.get(node.id) || { value: null, state: null };
    const hit = instrumentCache.get(node.id);
    if (hit && hit.base === node && hit.value === reading.value && hit.state === reading.state) return hit.out;
    const out = { ...node, data: { ...node.data, reading } };
    instrumentCache.set(node.id, { base: node, value: reading.value, state: reading.state, out });
    return out;
  }), [interactiveNodes, instrumentReadings, instrumentCache]);

  const effectiveInspectedNode = useMemo(() => {
    if (!inspectedNode) return null;
    const liveNode = nodes.find(n => n.id === inspectedNode.id) || inspectedNode;
    const effectiveData = getEffectiveNodeData(liveNode, cases, activeCaseId, telemetryMode);
    return {
      ...liveNode,
      data: {
        ...liveNode.data,
        ...effectiveData
      }
    };
  }, [inspectedNode, nodes, cases, activeCaseId, telemetryMode]);

  const effectiveInspectedEdge = useMemo(() => {
    if (!inspectedEdge) return null;
    const liveEdge = edges.find(e => e.id === inspectedEdge.id) || inspectedEdge;
    const effectiveData = getEffectiveEdgeData(liveEdge, cases, activeCaseId, telemetryMode);
    return {
      ...liveEdge,
      data: {
        ...liveEdge.data,
        ...effectiveData
      }
    };
  }, [inspectedEdge, edges, cases, activeCaseId, telemetryMode]);

  // Command list: the context every command reads (selection, flags, state, and the existing handlers)
  // Canvas lock (drag, connect and select all off); set by the canvas controls lock button and the toggle command
  const [canvasInteractive, setCanvasInteractive] = useState(true);
  const canvasLocked = !canvasInteractive;
  const resultsCommandsRef = useRef(null);
  const shellMode = useShellMode(inspectorOpen);

  // Passive "inspected" markers: clone only the single matching item so drag performance stays O(1)
  const displayNodes = useMemo(() => {
    if (!inspectorOpen || !inspectedNode) return canvasNodes;
    const targetId = inspectedNode.id;
    let changed = false;
    const next = canvasNodes.map((n) => {
      if (n.id !== targetId) return n;
      changed = true;
      return { ...n, className: n.className ? `${n.className} is-inspected` : 'is-inspected' };
    });
    return changed ? next : canvasNodes;
  }, [canvasNodes, inspectorOpen, inspectedNode]);

  const displayEdges = useMemo(() => {
    if (!inspectorOpen || !inspectedEdge) return styledEdges;
    const targetId = inspectedEdge.id;
    let changed = false;
    const next = styledEdges.map((e) => {
      if (e.id !== targetId) return e;
      changed = true;
      return { ...e, data: { ...e.data, isInspected: true } };
    });
    return changed ? next : styledEdges;
  }, [styledEdges, inspectorOpen, inspectedEdge]);

  const canvasSelectedCount = useMemo(
    () => nodes.filter((n) => n.selected).length + edges.filter((e) => e.selected).length,
    [nodes, edges]
  );
  const sidePaneOpen = shellMode.paneOverlay ? overlayPaneOpen : dockedPaneOpen;
  const setSidePaneOpen = shellMode.paneOverlay ? setOverlayPaneOpen : setDockedPaneOpen;
  const closeSidePane = useCallback(() => setSidePaneOpen(false), [setSidePaneOpen]);
  const selectPane = useCallback((id) => {
    if (id === sidePane) setSidePaneOpen(open => !open);
    else { setSidePane(id); setSidePaneOpen(true); }
  }, [sidePane, setSidePaneOpen]);
  // Opens (never collapses) a pane, optionally on a tab; used by the empty-canvas hint and the status bar units slot
  const openPane = useCallback((id, tab) => {
    setSidePane(id);
    setSidePaneOpen(true);
    if (tab) setSettingsRequest(prev => ({ n: (prev?.n || 0) + 1, tab }));
  }, [setSidePaneOpen]);
  const fitView = useCallback(() => { fitDiagram(reactFlowInstance, { duration: 250 }); }, [reactFlowInstance]);
  // Same switch as the lock button of the canvas controls
  const toggleLock = useCallback(() => setCanvasInteractive((interactive) => !interactive), []);

  // Tools > Catalogue: opens the page, and on the page goes back to the drawing (after the page's unsaved-edit check)
  const pageLeaveGuardRef = useRef(null);
  const toggleCatalogue = useCallback(async () => {
    if (currentPath !== '/catalogue') {
      navigateTo('/catalogue');
      return;
    }
    if (pageLeaveGuardRef.current && !(await pageLeaveGuardRef.current())) return;
    fetchPipeClasses();
    navigateTo('/');
  }, [currentPath, navigateTo, fetchPipeClasses]);

  // What the open page reports about itself (usePageState): the menu bar and the keys read it through ctx.pageState
  const [pageRegistration, setPageRegistration] = useState(null);
  const registerPageState = useCallback((owner, state) => {
    setPageRegistration((prev) => {
      if (state) return { owner, state };
      return prev?.owner === owner ? null : prev;
    });
  }, []);
  const pageState = pageRegistration?.state ?? null;

  const commandCtx = useMemo(() => {
    const selectedNodes = nodes.filter((n) => n.selected);
    const selectedEdges = edges.filter((e) => e.selected);
    const menuNode = contextMenu?.kind === 'node' ? nodes.find((n) => n.id === contextMenu.nodeId) : null;
    const menuEdge = contextMenu?.kind === 'edge' ? edges.find((e) => e.id === contextMenu.edgeId) : null;
    // Component an instrument can be added to: the one right-clicked, else the single selected component
    const instrumentNode = menuNode || (selectedNodes.length === 1 ? selectedNodes[0] : null);
    // Pipe a tap can be inserted in: the one right-clicked, else the single selected pipe
    const tapEdge = menuEdge || (selectedEdges.length === 1 ? selectedEdges[0] : null);
    return {
      page: currentPath === '/catalogue' ? 'catalogue' : 'drawing',
      pageState: currentPath === '/catalogue' ? pageState : null,
      registerPageState,
      isReadOnly,
      isAuthenticated,
      isAdmin,
      isSimulating,
      hasSavedDrawing: !!activeDiagram?.id,
      selection: { nodes: selectedNodes, edges: selectedEdges },
      hasClipboard: () => clipboardRef.current.nodes.length > 0,
      cases,
      activeCaseId,
      showReliefScenarios,
      telemetryMode,
      heatmapMode: heatmapSettings.mode,
      sidePane,
      sidePaneOpen,
      inspectorOpen,
      canvasLocked,
      hasCanvas: !!reactFlowInstance,
      instrumentTarget: instrumentNode
        ? { nodeId: instrumentNode.id, pins: instrumentPinsOf(instrumentNode), isTap: instrumentNode.type === 'measure_point' }
        : null,
      pinLabel: (port) => sensingPinLabel(instrumentNode?.type, port),
      tapTarget: tapEdge ? {
        edgeId: tapEdge.id,
        canTap: canInsertTap(tapEdge),
        // Where the tap goes: the right-click point, else the centre of the canvas
        getPoint: () => {
          if (menuEdge && contextMenu) return { x: contextMenu.x, y: contextMenu.y };
          const rect = reactFlowWrapper.current?.getBoundingClientRect();
          return { x: (rect?.left || 0) + (rect?.width || 0) / 2, y: (rect?.top || 0) + (rect?.height || 0) / 2 };
        },
      } : null,
      getResults: () => resultsCommandsRef.current,
      actions: {
        newDrawing: handleOpenNewDrawingModal,
        copyDrawing: () => requestCopyDrawing({
          id: activeDiagram.id,
          title: activeDiagram.title,
          project_id: activeProject?.id ?? null,
        }),
        openDrawings: () => handleOpenProjectManagerModal(null),
        save: triggerManualCloudSave,
        saveAs: handleOpenSaveAsModal,
        importFile: () => document.getElementById('sidebar-file-upload')?.click(),
        exportFile: onSave,
        undo,
        redo,
        copy: copySelected,
        paste: pasteCopied,
        duplicate: duplicateSelected,
        deleteSelected,
        selectAll: selectAllNodes,
        rotate: rotateSelectedNode,
        deselectAll,
        addInstrument: addInstrumentAtPin,
        insertTap: insertTapOnEdge,
        selectPane, openPane,
        toggleInspector: () => setInspectorOpen(prev => !prev),
        zoomIn: () => reactFlowInstance?.zoomIn(),
        zoomOut: () => reactFlowInstance?.zoomOut(),
        fitView,
        toggleLock,
        setHeatmapMode: (mode) => setHeatmapSettings(prev => ({ ...prev, mode })),
        toggleReliefScenarios: () => setShowReliefScenarios(prev => !prev),
        setTelemetryMode,
        run: () => runChecked(),
        selectCase: setActiveCaseId,
        addCase: handleAddCaseGuarded,
        toggleCatalogue,
        openProjects: () => handleOpenProjectManagerModal(null),
        openAdminHub: handleOpenAdminHub,
        openHelp: handleOpenHelpModal,
      },
    };
  }, [
    nodes, edges, contextMenu, isReadOnly, isAuthenticated, isAdmin, isSimulating,
    cases, activeCaseId, showReliefScenarios, telemetryMode, heatmapSettings.mode, sidePane, sidePaneOpen, inspectorOpen, canvasLocked, reactFlowInstance,
    handleOpenNewDrawingModal, handleOpenProjectManagerModal, triggerManualCloudSave, handleOpenSaveAsModal, onSave,
    activeDiagram, activeProject, requestCopyDrawing,
    undo, redo, copySelected, pasteCopied, duplicateSelected, deleteSelected, selectAllNodes, rotateSelectedNode, deselectAll,
    addInstrumentAtPin, insertTapOnEdge, selectPane, openPane, fitView, toggleLock, setHeatmapSettings, setShowReliefScenarios, setTelemetryMode,
    runChecked, setActiveCaseId, handleAddCaseGuarded, currentPath, toggleCatalogue, handleOpenAdminHub, handleOpenHelpModal,
    pageState, registerPageState,
  ]);

  useKeyboardShortcuts(commandCtx);
  const contextMenuItems = useMemo(
    () => (contextMenu ? buildContextMenuItems(contextMenu.kind, commandCtx) : []),
    [contextMenu, commandCtx]
  );

  const heatmapActive = heatmapSettings.mode !== 'default';

  if (currentPath === '/catalogue') {

    return (
      <>
        <LazyPage>
          <CataloguePage
            ctx={commandCtx}
            leaveGuardRef={pageLeaveGuardRef}
            menuBar={<MenuBar ctx={commandCtx} onOpenAuthModal={handleOpenAuthModal} />}
          />
        </LazyPage>
        <LazyModal
          as={LoginModal}
          isOpen={isAuthModalOpen}
          onClose={handleCloseModal}
          adminExists={adminStatus.adminExists}
        />
        <LazyModal
          as={AdminHubModal}
          isOpen={isAdminHubOpen}
          onClose={handleCloseModal}
          onLoadDiagram={loadData}
        />
        <LazyModal
          as={HelpInfoModal}
          isOpen={isHelpModalOpen}
          onClose={handleCloseModal}
          initialTab={helpModalInitialTab}
          page={commandCtx.page}
          ctx={commandCtx}
        />


      </>
    );
  }


  return (
    <AppShell
      paneOpen={sidePaneOpen}
      paneOverlay={shellMode.paneOverlay}
      inspectorOpen={inspectorOpen}
      inspectorOverlay={shellMode.inspectorOverlay}
      onClosePane={closeSidePane}
      onCloseInspector={() => setInspectorOpen(false)}
      paneTitle={SIDE_PANES.find(p => p.id === sidePane)?.title}
      header={<>
        <MenuBar
          ctx={commandCtx}
          onOpenAuthModal={handleOpenAuthModal}
          onLogoutClear={resetCanvas}
          activeProject={activeProject}
          activeDiagram={activeDiagram}
          saveStatus={saveStatus}
          lastSavedTimestamp={lastSavedTimestamp}
          isLockedByOther={isLockedByOther}
          lockInfo={lockInfo}
        />
        <CommandBar ctx={commandCtx} />
      </>}
      rail={<ActivityRail
        activePane={sidePane}
        paneOpen={sidePaneOpen}
        onSelect={selectPane}
      />}
      pane={<>
        <Sidebar
          activeTab={sidePane}
          settingsRequest={settingsRequest}
          onLoad={handleLoadDiagramWithCheck}
          markLoaded={markLoaded}
          globalSettings={globalSettings}
          onUpdateGlobalSettings={setGlobalSettings}
          userSettings={userSettings}
          onUpdateUserSolver={updateUserSolver}
          projectSettings={projectSettings}
          onUpdateProjectSettings={updateProjectSettings}
          templates={{
            "Getting Started": {
              "Welcome canvas": greetingCanvas
            },
            "Industrial Process Systems": {
              "API 614 Lube Oil System (LOS)": () => import('./data/examples/Example_API_614_LOS.wlf'),
              "API 682 Mechanical Seal Flush": () => import('./data/examples/Example_API_682_Seal_Flush.wlf'),
              "Industrial Chilled Water Circuit": () => import('./data/examples/Example_Chilled_Water_Loop.wlf'),
              "Large Reference Network": () => import('./data/examples/Example_Large_Reference_Network.wlf')
            },
            "Capability Spotlights": {
              "Pressure Regulation: PRV vs BPR": () => import('./data/examples/Example_Pressure_Regulation.wlf'),
              "Thermal Management & 3-Way TCV": () => import('./data/examples/Example_Thermal_Management.wlf'),
              "Centrifugal vs Volumetric Pumping": () => import('./data/examples/Example_Pump_Comparison.wlf'),
              "Remote Control & Interlocks": () => import('./data/examples/Example_Remote_Control.wlf'),
              "Parallel Pumping & Min-Flow": () => import('./data/examples/Example_Parallel_Pumps.wlf'),
              "Multi-PSV & Rupture Disc Protection": () => import('./data/examples/Example_Multi_PSV_Protection.wlf')
            },
            "Validation Benchmarks": {
              "Jeppson (1974) 7-Pipe Network": () => import('./data/examples/Example_Jeppson_7Pipe_Network.wlf'),
              "Jeppson (1974) 48-Pipe Network": () => import('./data/examples/Example_Jeppson_48Pipe_Network.wlf')
            }
          }}
          isAuthenticated={isAuthenticated}
          currentUser={currentUser}
          activeProject={activeProject}
          setActiveProject={setActiveProject}
          projectDetailsFailed={projectDetailsFailed}
          onRetryProjectDetails={retryProjectDetails}
          activeDiagram={activeDiagram}
          setActiveDiagram={setActiveDiagram}
          saveStatus={saveStatus}
          lastSavedTimestamp={lastSavedTimestamp}
          hasLock={hasLock}
          isLockedByOther={isLockedByOther}
          lockInfo={lockInfo}
          onCheckout={checkoutDiagram}
          onCheckin={checkinDiagram}
          onSaveAsClick={handleOpenSaveAsModal}
          onCopyDrawing={requestCopyDrawing}
          diagramsRefreshKey={diagramsRefreshKey}
          onOpenProjectsModal={(projId) => {
            handleOpenProjectManagerModal(projId || null);
          }}

        />

        <input
          id="sidebar-file-upload"
          type="file"
          style={{ display: 'none' }}
          accept=".wlf,.json"
          onChange={(e) => {
            const file = e.target.files[0];
            if (file) {
              const reader = new FileReader();
              reader.onload = (event) => {
                try {
                  const parsed = JSON.parse(event.target.result);
                  handleLoadDiagramWithCheck(parsed, file.name);
                } catch {
                  notify('Failed to load project file. Please ensure it is a valid .wlf or .json file.', 'error');
                }
              };
              reader.readAsText(file);
            }
            e.target.value = '';
          }}
        />
      </>}
      canvas={
            <div 
              className="shell-canvas-surface"
              ref={reactFlowWrapper}
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
          >
          <RunBanners
            runError={runError}
            runErrorId={runErrorId}
            runErrorTarget={runErrorTarget}
            runErrorDetail={runErrorDetail}
            summary={runSummary}
            resultKey={activeStats}
            onSelect={handleSelectComponent}
            onOpenStatus={() => setStatusPanelOpen(true)}
          >
            {graphError && (
              <div role="status" className="infobar infobar-error">
                <span className="infobar-icon"><CrossIcon size={13} color="var(--color-danger-text)" /></span>
                <span className="infobar-text">{`The solver rejected the last change: ${graphError}`}</span>
              </div>
            )}
          </RunBanners>

          <div className="canvas-viewport">
          {isFileDragging && (
            <div style={{
              position: 'absolute',
              top: 16,
              left: 16,
              right: 16,
              bottom: 16,
              backgroundColor: 'color-mix(in srgb, var(--color-surface-dark) 88%, transparent)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              zIndex: 'calc(var(--z-modal) - 1)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              border: '3px dashed var(--color-primary)',
              borderRadius: '16px',
              boxShadow: 'var(--shadow-xl)',
              pointerEvents: 'none',
              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}>
              <div style={{ marginBottom: '16px' }}>
                <InboxIcon size={56} color="var(--color-primary-text)" />
              </div>
              <h2 style={{ color: 'var(--color-text-inverse)', margin: '0 0 8px 0', fontSize: 'var(--fs-2xl)', fontWeight: '700', letterSpacing: '-0.01em' }}>
                Drop a .wlf file to open it
              </h2>
              <p style={{ color: 'var(--color-text-muted)', margin: 0, fontSize: 'var(--fs-md)', fontWeight: '500' }}>
                Release anywhere on the canvas to load the drawing
              </p>
            </div>
          )}


          {nodes.length === 0 && !isCanvasLoading && <EmptyCanvasHint onBrowseExamples={() => runCommand('view.examples', commandCtx, { open: true })} />}

          <ReactFlow
            proOptions={PRO_OPTIONS}
            colorMode={resolvedTheme}
            nodes={displayNodes}
            edges={displayEdges} 
            nodeTypes={nodeTypes} 
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChangeCustom}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            connectionMode={ConnectionMode.Loose}
            edgesReconnectable={false}
            onConnectStart={onConnectStart}
            onConnectEnd={onConnectEnd}
            onNodeClick={onNodeClick}
            onEdgeClick={onEdgeClick}
            onNodeContextMenu={onNodeContextMenu}
            onEdgeContextMenu={onEdgeContextMenu}
            onPaneContextMenu={onPaneContextMenu}
            onNodesDelete={(deleted) => {
              const deletedIds = new Set(deleted.map(n => n.id));
              if (inspectedNode && deletedIds.has(inspectedNode.id)) setInspectedNode(null);
              if (inspectedEdge && (deletedIds.has(inspectedEdge.source) || deletedIds.has(inspectedEdge.target))) {
                setInspectedEdge(null);
              }
              requestSnapshot();
            }}
            onEdgesDelete={(deleted) => {
              if (inspectedEdge && deleted.some(e => e.id === inspectedEdge.id)) setInspectedEdge(null);
              requestSnapshot();
            }}
            onPaneClick={onPaneClick}
            onSelectionStart={() => setIsBoxSelecting(true)}
            onSelectionEnd={() => setIsBoxSelecting(false)}
            onInit={setReactFlowInstance}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onNodeDragStop={requestSnapshot}
            nodesDraggable={canvasInteractive && (!activeDiagram || hasLock)}
            nodesConnectable={canvasInteractive && (!activeDiagram || hasLock)}
            deleteKeyCode={isReadOnly || activeModal ? null : 'Backspace'}
            elementsSelectable={canvasInteractive}
            minZoom={MIN_ZOOM}
          >
            <Background gap={16} size={1} />
            <Controls onInteractiveChange={setCanvasInteractive}>
              <ControlButton 
                onClick={() => runCommand('view.heatmap', commandCtx)}
                title={heatmapSettings.mode === 'default' ? "Show pressure heatmap" : "Hide pressure heatmap"}
                aria-label="Pressure heatmap"
                aria-pressed={heatmapSettings.mode !== 'default'}
                className={heatmapSettings.mode !== 'default' ? 'active' : ''}
              >
                <FlameIcon size={14} />
              </ControlButton>
              <ControlButton
                onClick={() => runCommand('view.relief-scenarios', commandCtx)}
                title={showReliefScenarios ? "Hide relief scenario manager" : "Show relief scenario manager"}
                aria-label="Relief scenario manager"
                aria-pressed={showReliefScenarios}
                className={showReliefScenarios ? 'active' : ''}
              >
                <ReliefValveIcon size={14} />
              </ControlButton>
            </Controls>
          </ReactFlow>

  {contextMenu && contextMenuItems.length > 0 && (
    <CanvasContextMenu x={contextMenu.x} y={contextMenu.y} items={contextMenuItems} onClose={closeContextMenu} />
  )}

  <LazyModal
    as={HelpInfoModal}
    isOpen={isHelpModalOpen}
    onClose={handleCloseModal}
    initialTab={helpModalInitialTab}
    page={commandCtx.page}
    ctx={commandCtx}
  />

  <LazyModal
    as={LoginModal}
    isOpen={isAuthModalOpen}
    onClose={handleCloseModal}
  />

  <LazyModal
    as={ProjectManagerModal}
    isOpen={isProjectManagerModalOpen}
    onClose={handleCloseModal}
    onLoadDiagram={loadData}
    markLoaded={markLoaded}
    activeProject={activeProject}
    setActiveProject={setActiveProject}
    activeDiagram={activeDiagram}
    setActiveDiagram={setActiveDiagram}
    initialProjectId={projectManagerProjectId}
    showCanvasLoading={showCanvasLoading}
    hideCanvasLoading={hideCanvasLoading}
    onCopyDrawing={requestCopyDrawing}
  />

  <LazyModal
    as={SaveAsModal}
    isOpen={isSaveAsModalOpen}
    onClose={handleCloseModal}
    onSaveAs={handleSaveAs}
    currentTitle={activeDiagram?.title || "Untitled Drawing"}
  />

  <LazyModal
    as={NewDrawingModal}
    isOpen={isNewDrawingModalOpen}
    onClose={handleCloseModal}
    onCreateNew={handleCreateNewDrawing}
  />

  <LazyModal
    as={CopyDrawingModal}
    isOpen={isCopyDrawingModalOpen}
    onClose={handleCloseModal}
    source={copyDrawingSource}
    onCopied={handleCopiedDrawing}
  />

          <CollabNotice notice={collabNotice} onDismiss={dismissCollabNotice} />

          {showRestoredToast && (
            <div style={{
                position: 'fixed',
                bottom: '24px',
                right: '24px',
                backgroundColor: 'var(--color-brand-darkest)',
                color: 'var(--color-text-inverse)',
                border: '1px solid var(--color-brand-ink)',
                borderRadius: '12px',
                padding: '12px 18px',
                fontSize: 'var(--fs-base)',
                fontWeight: '600',
                boxShadow: 'var(--shadow-lg)',
                zIndex: 'var(--z-toast)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                animation: 'walflowToastFadeIn 0.3s ease-out'
              }}>
              <style>
                {`
                  @keyframes walflowToastFadeIn {
                    from { opacity: 0; transform: translateY(10px); }
                    to { opacity: 1; transform: translateY(0); }
                  }
                `}
              </style>
              <div style={{ width: '8px', height: '8px', minWidth: '8px', borderRadius: '50%', backgroundColor: 'var(--color-success)', display: 'inline-block' }} />
              <div>
                <div style={{ fontWeight: '700', color: 'var(--color-primary-text)' }}>Restored unsaved drawing</div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-muted)', fontWeight: '400', marginTop: '1px' }}>
                  {restoredDraftTime ? `Restored workspace saved at ${restoredDraftTime}` : 'Restored previous unsaved workspace'}
                </div>
              </div>
              <button
                onClick={() => setShowRestoredToast(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-text-muted)',
                  cursor: 'pointer',
                  fontSize: 'var(--fs-md)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  display: 'inline-flex',
                  alignItems: 'center'
                }}
                aria-label="Dismiss"
              >
                <CrossIcon size={14} />
              </button>
            </div>
          )}

          <LazyModal
            as={AdminSetupModal}
            isOpen={!adminStatus.adminExists}
            onClose={() => {}}
          />

  <LazyModal
    as={AdminHubModal}
    isOpen={isAdminHubOpen}
    onClose={handleCloseModal}
    onLoadDiagram={loadData}
  />

          <div className="canvas-overlays">
            <HeatmapLegend 
              heatmapMode={heatmapSettings.mode} 
              onModeChange={(mode) => setHeatmapSettings(prev => ({ ...prev, mode }))}
              autoScale={heatmapSettings.autoScale}
              onToggleAutoScale={() => setHeatmapSettings(prev => {
                const nextAutoScale = !prev.autoScale;
                if (!nextAutoScale) {
                  const globalRange = computeGlobalHeatmapRange(prev.mode);
                  return {
                    ...prev,
                    autoScale: false,
                    customRanges: {
                      ...prev.customRanges,
                      [prev.mode]: globalRange
                    }
                  };
                }
                return { ...prev, autoScale: true };
              })}
              globalAutoScale={heatmapSettings.globalAutoScale}
              onToggleGlobalAutoScale={() => setHeatmapSettings(prev => ({ ...prev, globalAutoScale: !prev.globalAutoScale }))}
              activeRange={computedHeatmapRange}
              customRange={heatmapSettings.customRanges[heatmapSettings.mode]}
              onUpdateCustomRange={(min, max) => setHeatmapSettings(prev => ({
                ...prev,
                customRanges: {
                  ...prev.customRanges,
                  [prev.mode]: { min, max }
                }
              }))}
              onResetCustomRange={() => setHeatmapSettings(prev => {
                const globalRange = computeGlobalHeatmapRange(prev.mode);
                return {
                  ...prev,
                  customRanges: {
                    ...prev.customRanges,
                    [prev.mode]: globalRange
                  }
                };
              })}
            />

            {showReliefScenarios && (
              <ReliefScenarioManager
                cases={cases}
                activeCaseId={activeCaseId}
                telemetryMode={telemetryMode}
                onToggleTelemetryMode={setTelemetryMode}
                onClose={() => setShowReliefScenarios(false)}
              />
            )}
          </div>

          <CanvasLoadingOverlay visible={isCanvasLoading} label={canvasLoadingLabel} />
          </div>
        </div>
      }
      inspector={inspectorOpen && (
        <aside className="shell-inspector-area" aria-label="Inspector">
        <InspectorPanel
          key={canvasSelectedCount > 1 ? 'multi' : (inspectedNode?.id || inspectedEdge?.id || 'empty')}
          node={inspectedNode}
          edge={inspectedEdge}
          effectiveNode={effectiveInspectedNode}
          effectiveEdge={effectiveInspectedEdge}
          selectionCount={canvasSelectedCount}
          onLocate={handleSelectComponent}
          onUpdate={commitNodeData}
          onUpdateEdge={commitEdgeData}
          onDelete={onDeleteNode}
          onDeleteEdge={onDeleteEdge}
          onCollapse={() => setInspectorOpen(false)}
          heatmapActive={heatmapActive}
          cases={cases}
          activeCaseId={activeCaseId}
          onResetCaseOverride={(nodeId, propKey) => { requestSnapshot(); handleResetCaseOverride(nodeId, propKey); }}
          allNodes={nodes}
          allEdges={styledEdges}
          unmitigatedTelemetry={unmitigatedTelemetry}
          availablePipeClasses={availablePipeClasses}
          catalogPipeClasses={pipeClasses}
          projectRulesLoaded={projectRulesLoaded}
          allowCustomPipes={allowCustomPipes}
          activeTab={inspectorTab}
          setActiveTab={setInspectorTab}
        />
        </aside>
      )}
      results={
        <DataList 
          nodes={interactiveNodes} 
          edges={styledEdges} 
          rawNodes={nodes}
          rawEdges={edges}
          onUpdateEdge={commitEdgeData} 
          onUpdateNode={commitNodeData}
          onSelectNode={selectNodeById}
          onSelectEdge={selectEdgeById}
          cases={cases}
          activeCaseId={activeCaseId}
          globalSettings={effectiveGlobalSettings}
          onRenameCase={handleRenameCase}
          onDeleteCase={handleDeleteCase}
          onReorderCases={handleReorderCases}
          onBatchResults={handleBatchResults}
          telemetryMode={telemetryMode}
          telemetryUnmitigated={unmitigatedTelemetry}
          caseInputHashes={caseInputHashes}
          onSetCaseOverride={handleSetCaseOverride}
          runSimulation={runChecked}
          commandsRef={resultsCommandsRef}
          exportName={activeProject?.title || activeDiagram?.title || ''}
          onSelectCase={(caseId) => getCommand('simulation.active-case').children(commandCtx).find((c) => c.id === `simulation.active-case.${caseId}`)?.run()}
          isBoxSelecting={isBoxSelecting}
          onSolveAll={() => runCommand('simulation.solve-all', commandCtx)}
          availablePipeClasses={availablePipeClasses}
          catalogPipeClasses={pipeClasses}
          projectRulesLoaded={projectRulesLoaded}
          allowCustomPipes={allowCustomPipes}
        />
      }
      status={
        <StatusBar
          ctx={commandCtx}
          activeCaseName={activeCaseObj?.name || 'Base case'}
          warningCount={validation.errors.length + validation.warnings.length}
          hasErrors={validation.errors.length > 0}
          onOpenWarnings={toggleStatusPanel}
          onOpenUnits={() => runCommand('view.settings', commandCtx, { open: true, tab: 'global' })}
          chip={{
            status: runStatus,
            lastRunAt: activeRunAt,
            errors: validation.errors,
            warnings: validation.warnings,
            notes: runSummary?.notes || [],
            runError: activeRunError,
            runErrorDetail: activeRunError ? runErrorDetail : null,
            stats: activeStats,
            batchStats,
            open: statusPanelOpen,
            onToggle: toggleStatusPanel,
            onClose: closeStatusPanel,
            onSelect: (id, type) => { setStatusPanelOpen(false); handleSelectComponent(id, type); },
          }}
        />
      }
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <UnitProvider>
        <ReactFlowProvider>
          <WalFlowContent />
        </ReactFlowProvider>
      </UnitProvider>
    </AuthProvider>
  );
}
