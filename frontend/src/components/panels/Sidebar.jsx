import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { notify, confirmDialog } from '../../utils/dialogs';
import axios from 'axios';
import { getTabId, isMyTabLock } from '../../utils/draftStorage';
import { CLIENT_ID } from '../../hooks/useAutoSaveSession';
import { describeLockState } from '../../utils/lockState';
import { EquipmentSymbol } from '../symbols/SymbolLibrary';
import { CrossIcon, FolderIcon, SearchIcon, TrashIcon, LockIcon, UnlockIcon, FolderOpenIcon, CaretDownIcon, CaretRightIcon, GearIcon, FileIcon, NoteEditIcon, DotIcon } from '../symbols/IconLibrary';
import { FLUID_CATEGORIES, FLUID_LIBRARY } from '../../constants/fluid_library';
import { useUnits } from '../../context/UnitContext';
import { useTheme } from '../../context/ThemeContext';
import { THEME_CHOICES, THEME_LABELS } from '../../utils/theme';
import { PRESSURE_BASES, FLOW_UNITS, pressureBasisLabel, flowUnitLabel } from '../../utils/converters';
import { FILE_FORMAT_VERSION, APP_VERSION } from '../../constants';
import { blankDiagram } from '../../utils/diagramFile';
import { resolveSolverSettings, SOLVER_KEYS } from '../../utils/settingsLevels';
import SolverSettingsGroup from './SolverSettingsGroup';
import DraftNumberInput from '../common/DraftNumberInput';



import { clickableProps } from '../../utils/a11yProps';
import { activeProjectFromDetail } from '../../utils/activeProject';
const categorizedEquipment = [
  {
    name: 'Boundaries',
    items: [
      { type: 'tank', label: 'Tank', description: '', keywords: ['tk', 'reservoir', 'vessel'] },
      { type: 'pressure_boundary', label: 'Pressure Boundary', description: 'Constant Pressure', keywords: ['pb', 'source', 'sink', 'supply'] },
      { type: 'flow_boundary', label: 'Flow Boundary', description: 'Constant Flow', keywords: ['fb', 'source', 'sink', 'feed'] },
    ]
  },
  {
    name: 'Power & Drive',
    items: [
      { type: 'centrifugal_pump', label: 'Centrifugal Pump', description: 'Dynamic Pump', keywords: ['p', 'pump', 'cp'] },
      { type: 'volumetric_pump', label: 'Volumetric Pump', description: 'Positive Displacement Pump', keywords: ['p', 'pump', 'pd', 'vp'] },
    ]
  },
  {
    name: 'Pressure & Flow Control',
    items: [
      { type: 'linear_control_valve', label: 'Control Valve', description: '', keywords: ['cv', 'fcv', 'lcv', 'pcv', 'control'] },
      { type: 'check_valve', label: 'Check Valve', description: '', keywords: ['nrv', 'non-return', 'nonreturn'] },
      { type: 'check_valve_orifice', label: 'Check Valve w/ Orifice', description: '', keywords: ['nrv', 'non-return', 'nonreturn'] },
      { type: 'pressure_safety_valve', label: 'Safety Relief Valve', description: '', keywords: ['psv', 'prv', 'srv', 'relief', 'safety'] },
      { type: 'rupture_disc', label: 'Rupture Disc', description: '', keywords: ['rd', 'bursting', 'burst'] },
      { type: 'remote_control_valve', label: 'Remote Control Valve', description: '', keywords: ['rcv', 'cv', 'fcv', 'lcv', 'pcv', 'control'] },
      { type: 'linear_regulator', label: 'Pressure Regulator', description: '', keywords: ['pcv', 'prv', 'bpr', 'regulator'] },
      { type: 'three_way_tcv', label: '3-Way Temperature Valve', description: '', keywords: ['tcv', 'temperature', 'mixing', 'diverting'] },
    ]
  },
  {
    name: 'Piping & Fittings',
    items: [
      { type: 'reducer', label: 'Reducer / Expander', description: '', keywords: ['red', 'expander', 'swage'] },
      { type: 'orifice', label: 'Orifice', description: 'Flow Restriction Element', keywords: ['fo', 'ro', 'restriction'] },
      { type: 'calibrated_restriction', label: 'Calibrated Restriction', description: 'Flow/dP-calibrated', keywords: ['cr', 'restriction'] },
    ]
  },
  {
    name: 'Instrumentation',
    items: [
      { type: 'measure_point', label: 'Measurement Tap', description: '', keywords: ['tap', 'mp', 'probe'] },
      { type: 'instrument', label: 'Instrument', description: '', keywords: ['pit', 'tit', 'fit', 'transmitter', 'gauge'] },
    ]
  },
  {
    name: 'Distribution & Manifolds',
    items: [
      { type: 'junction', label: 'Junction', description: 'Branch / Merge, 3 to 8 Ports', keywords: ['tee', 'manifold', 'header', 'branch', 'merge'] },
    ]
  },


  {
    name: 'Auxiliary',
    items: [
      { type: 'filter', label: 'Filter', description: '', keywords: ['f', 'strainer'] },
      { type: 'heat_exchanger', label: 'Cooler', description: '', keywords: ['hx', 'e', 'cooler', 'exchanger'] },
    ]
  },
  {
    name: 'Documentation & Notes',
    items: [
      { type: 'text_bubble', label: 'Note', description: '', keywords: ['note', 'comment', 'annotation'] },
    ]
  }
];

const theme = {
  primary: 'var(--color-primary)',
  primaryHover: 'var(--color-primary-hover)',
  brandDark: 'var(--color-brand-ink)',
  brandDarker: 'var(--color-brand-darker)',
  slate50: 'var(--color-surface-hover)',
  slate100: 'var(--color-border)',
  slate200: 'var(--color-border)',
  slate500: 'var(--color-text-secondary)',
  slate800: 'var(--color-text-primary)',
  white: 'var(--color-surface)',
  shadow: 'var(--shadow-md)'
};


function CollapsibleCategory({ name, items, onDragStart }) {
  const [isExpanded, setIsExpanded] = useState(true);

  if (items.length === 0) return null;

  return (
    <div style={{ marginBottom: '4px' }}>
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsExpanded(!isExpanded);
          }
        }}
        tabIndex="0"
        role="button"
        aria-expanded={isExpanded}
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          padding: '10px 8px', 
          cursor: 'pointer',
          userSelect: 'none',
          borderRadius: '6px',
          backgroundColor: isExpanded ? theme.slate50 : 'transparent',
          transition: 'background-color 0.2s',
          outline: 'none'
        }}
      >
        <h3 style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: theme.slate500, margin: 0, letterSpacing: '0.05em' }}>{name}</h3>
        <CaretDownIcon size={10} color={theme.slate500} style={{ transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s' }} />
      </div>
      
      {isExpanded && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '8px 4px 16px 4px' }}>
          {items.map((item) => (
            <div
              key={item.type}
              onDragStart={(event) => onDragStart(event, item.type)}
              draggable
              className="sidebar-drag-card"
            >
              <div style={{ height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>
                <EquipmentSymbol type={item.type} size={36} />
              </div>
              <div style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', color: theme.slate800, lineHeight: '1.2' }}>{item.label}</div>
              {item.description ? (
                <div style={{ fontSize: 'var(--fs-xs)', color: theme.slate500, lineHeight: '1.3', marginTop: '2px' }}>{item.description}</div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ExamplesList({ templates, onLoad }) {
  // Check if templates has categories (nested objects)
  const isCategorized = templates && Object.values(templates).some(v => v && typeof v === 'object' && !v.format && !v.nodes);
  const groups = isCategorized ? Object.entries(templates || {}) : [[null, templates || {}]];

  return (
    <div className="examples-list">
      {groups.map(([category, items]) => (
        <div key={category || 'all'} className="examples-group">
          {category && <h3 className="examples-group-title">{category}</h3>}
          {Object.entries(items || {}).map(([name, data]) => (
            <button
              key={name}
              type="button"
              onClick={() => onLoad(data, name, { isTemplate: true })}
              className="sidebar-list-item"
            >
              <span className="examples-bullet">•</span>
              <span>{name}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function ProjectFolderRow({ project, isExpanded, onToggle, onManage }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div 
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 8px',
        borderRadius: '6px',
        cursor: 'pointer',
        backgroundColor: hovered ? 'var(--color-border)' : 'transparent',
        transition: 'background-color 0.15s ease',
        fontSize: 'var(--fs-sm)',
        fontWeight: '600',
        color: 'var(--color-text-primary)'
      }}
    >
      <div {...clickableProps} onClick={onToggle} style={{ display: 'flex', alignItems: 'center', gap: '6px', flexGrow: 1, overflow: 'hidden' }}>
        {isExpanded ? <CaretDownIcon size={10} color="var(--color-text-secondary)" /> : <CaretRightIcon size={10} color="var(--color-text-secondary)" />}
        <FolderIcon size={14} color="var(--color-brand-ink)" />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.title}</span>
      </div>
      {hovered && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onManage(project.id);
          }}
          title="Manage project members and sharing"
          aria-label="Manage project members and sharing"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--color-brand-ink)',
            cursor: 'pointer',
            padding: '2px 4px',
            display: 'flex',
            alignItems: 'center',
            borderRadius: '4px'
          }}
        >
          <GearIcon size={14} />
        </button>
      )}
    </div>
  );
}

function DiagramRow({ diagram, isActive, isHighlighted, onClick, onOpen, onToggleLock, onDelete, currentUser }) {
  const [hovered, setHovered] = useState(false);

  const lock = diagram.lock_info;
  const userId = currentUser ? currentUser.id : null;
  let lockState = describeLockState(lock, userId);
  // Only the active drawing can be held by this tab; a 'mine' lock on another row is a stale list entry
  if (lockState.kind === 'mine' && !isActive) lockState = describeLockState(null, userId);
  const isLocked = lockState.kind !== 'free';
  const isLockedByMe = lockState.kind === 'mine';
  const lockTip = lockState.kind === 'mine' ? 'Editing: checked out in this tab' : lockState.label;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '5px 8px',
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: 'var(--fs-xs)',
        backgroundColor: isActive ? 'var(--color-brand-dark)' : isHighlighted ? 'var(--color-border)' : hovered ? 'var(--color-surface-muted)' : 'transparent',
        color: isActive ? 'var(--color-text-inverse)' : 'var(--color-text-primary)',
        fontWeight: isActive ? '700' : isHighlighted ? '600' : '500',
        transition: 'all 0.15s ease'
      }}
    >
      <div {...clickableProps} 
        onClick={onClick}
        onDoubleClick={onOpen}
        style={{ display: 'flex', alignItems: 'center', gap: '6px', flexGrow: 1, overflow: 'hidden' }}
      >
        <FileIcon size={14} color={isActive ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)'} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexGrow: 1 }}>{diagram.title}</span>
      </div>
      {/* Action buttons sit beside the row button, not inside it */}
      <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {(hovered || isHighlighted) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
              title="Open drawing"
              aria-label="Open drawing"
              style={{
                background: 'transparent',
                border: 'none',
                color: isActive ? 'var(--color-text-inverse)' : 'var(--color-brand-ink)',
                cursor: 'pointer',
                padding: '2px 4px',
                display: 'flex',
                alignItems: 'center',
                borderRadius: '4px'
              }}
            >
              <FolderOpenIcon size={12} color={isActive ? 'var(--color-text-inverse)' : 'var(--color-brand-ink)'} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(e);
              }}
              title="Delete drawing"
              aria-label="Delete drawing"
              style={{
                background: 'transparent',
                border: 'none',
                color: isActive ? 'var(--color-text-inverse)' : 'var(--color-danger)',
                cursor: 'pointer',
                padding: '2px 4px',
                display: 'flex',
                alignItems: 'center',
                borderRadius: '4px'
              }}
            >
              <TrashIcon size={12} color={isActive ? 'var(--color-text-inverse)' : 'var(--color-danger)'} />
            </button>
          </div>
        )}
        {isLocked && (
          <span
            title={lockTip}
            aria-label={lockTip}
            style={{
              marginLeft: '4px',
              padding: '1px 6px',
              borderRadius: '10px',
              fontSize: '10px',
              fontWeight: '700',
              lineHeight: 1.4,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              whiteSpace: 'nowrap',
              backgroundColor: isLockedByMe ? 'var(--color-success-tint)' : 'var(--color-warning-bg)',
              color: isLockedByMe ? 'var(--color-success-text)' : 'var(--color-warning-text)',
              border: `1px solid ${isLockedByMe ? 'var(--color-success-border)' : 'var(--color-warning-border)'}`
            }}
          >
            {isLockedByMe ? 'Editing' : <><LockIcon size={10} />{lockState.initials}</>}
          </span>
        )}
        {isActive && !(isLocked && !isLockedByMe) && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleLock();
            }}
            title={isLockedByMe ? 'Release edit lock (check in)' : 'Check out to edit'}
            aria-label={isLockedByMe ? 'Release edit lock' : 'Check out to edit'}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '2px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              marginLeft: '4px',
              borderRadius: '4px',
              transition: 'opacity 0.15s'
            }}
          >
            {isLockedByMe ? <LockIcon size={12} color="var(--color-text-inverse)" /> : <UnlockIcon size={12} color="color-mix(in srgb, var(--color-text-inverse) 60%, transparent)" />}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Sidebar({
  onLoad,
  globalSettings,
  onUpdateGlobalSettings,
  userSettings,
  onUpdateUserSolver,
  projectSettings,
  onUpdateProjectSettings,
  templates,
  isAuthenticated,
  currentUser,
  activeProject,
  setActiveProject,
  projectDetailsFailed = false,
  onRetryProjectDetails,
  activeDiagram,
  setActiveDiagram,
  markLoaded,
  saveStatus,
  lastSavedTimestamp,
  hasLock,
  isLockedByOther,
  lockInfo,
  onCheckout,
  onCheckin,
  onSaveAsClick,
  onOpenProjectsModal,
  settingsRequest = null,
  activeTab = 'components'
}) {
  const { unitSystem, setUnitSystem, isImperial, pressureBasis, setPressureBasis, flowUnit, setFlowUnit } = useUnits();
  const { theme: themeChoice, setTheme: setThemeChoice } = useTheme();
  const [settingsSubTab, setSettingsSubTab] = useState('drawing'); // 'drawing' | 'project' | 'global'
  // A new request (the status bar units slot) switches the Settings tab; the initial value does nothing
  const [seenSettingsRequest, setSeenSettingsRequest] = useState(settingsRequest);
  if (settingsRequest !== seenSettingsRequest) {
    setSeenSettingsRequest(settingsRequest);
    if (settingsRequest?.tab) setSettingsSubTab(settingsRequest.tab);
  }
  const [searchQuery, setSearchQuery] = useState('');

  // Solver settings on the three levels: Drawing > Project > Global
  const solverInForce = resolveSolverSettings({ drawing: globalSettings, project: projectSettings, user: userSettings });
  const solverBelowDrawing = resolveSolverSettings({ drawing: { use_drawing_solver: false }, project: projectSettings, user: userSettings });
  const solverBelowProject = resolveSolverSettings({ user: userSettings });
  const drawingSolverOn = globalSettings.use_drawing_solver === true;
  const projectSolverOn = projectSettings?.use_project_solver === true;
  const drawingSolverValues = Object.fromEntries(SOLVER_KEYS.map(k => [k, globalSettings[k] ?? solverBelowDrawing.values[k]]));

  const toggleDrawingSolver = (on) => {
    // ticking starts from the values in force, so nothing changes until the user edits
    onUpdateGlobalSettings({ ...globalSettings, ...(on ? solverBelowDrawing.values : {}), use_drawing_solver: on });
  };
  const saveProjectSettings = async (next) => {
    try {
      await onUpdateProjectSettings(next);
    } catch (err) {
      notify(err.response?.data?.detail || 'Failed to save the project settings.', 'error');
    }
  };
  const toggleProjectSolver = (on) => saveProjectSettings({
    use_project_solver: on,
    solver: on ? solverBelowProject.values : (projectSettings?.solver || solverBelowProject.values),
  });

  const [projectsList, setProjectsList] = useState([]);
  const [standaloneList, setStandaloneList] = useState([]);
  const [expandedProjects, setExpandedProjects] = useState({});
  const [projectDiagrams, setProjectDiagrams] = useState({});
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [highlightedDiagramId, setHighlightedDiagramId] = useState(null);

  // Pipe classes catalog & Project Settings state
  const [pipeClasses, setPipeClasses] = useState([]);
  const [savingPipeSpecs, setSavingPipeSpecs] = useState(false);
  const [pipeSpecSearch, setPipeSpecSearch] = useState('');

  // Drawing metadata state
  const [drawingTitle, setDrawingTitle] = useState(activeDiagram?.title || 'Local Draft');
  const [drawingDesc, setDrawingDesc] = useState(activeDiagram?.description || '');
  const [isSavingDrawingMeta, setIsSavingDrawingMeta] = useState(false);

  useEffect(() => {
    if (activeDiagram) {
      setDrawingTitle(activeDiagram.title || 'Untitled Drawing');
      setDrawingDesc(activeDiagram.description || '');
    } else {
      setDrawingTitle('Local Draft');
      setDrawingDesc('');
    }
  }, [activeDiagram]);

  const fetchPipeClasses = useCallback(async () => {
    try {
      const res = await axios.get('/api/pipe-classes');
      setPipeClasses(res.data);
    } catch {
      console.warn("Failed to load pipe classes catalog in sidebar.");
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'settings' && settingsSubTab === 'project') {
      fetchPipeClasses();
    }
  }, [activeTab, settingsSubTab, fetchPipeClasses]);

  // Owner only: a project without its members loaded (still loading) is read-only
  const isOwnerOfActiveProject = Boolean(
    activeProject?.members?.some(m => m.user_id === currentUser?.id && m.role === 'owner')
  );
  // undefined: the saved list has not arrived yet; null: all allowed; []: none
  const pipeClassesLoaded = activeProject?.allowed_pipe_classes !== undefined;

  const handleTogglePipeClass = async (classId) => {
    if (!activeProject || !isOwnerOfActiveProject || !pipeClassesLoaded) return;
    setSavingPipeSpecs(true);
    try {
      // Allow-lists may hold class codes (older projects); toggle on ids so both forms are handled
      const currentAllowed = activeProject.allowed_pipe_classes
        ? pipeClasses
          .filter(c => activeProject.allowed_pipe_classes.includes(c.id) || activeProject.allowed_pipe_classes.includes(c.code))
          .map(c => c.id)
        : pipeClasses.map(c => c.id);
      let nextAllowed;
      if (currentAllowed.includes(classId)) {
        nextAllowed = currentAllowed.filter(id => id !== classId);
      } else {
        nextAllowed = [...currentAllowed, classId];
      }
      const isAllSelected = pipeClasses.length > 0 && nextAllowed.length === pipeClasses.length;
      const finalAllowed = isAllSelected ? null : nextAllowed;

      const res = await axios.put(`/api/projects/${activeProject.id}`, {
        allowed_pipe_classes: finalAllowed
      });

      if (setActiveProject) {
        setActiveProject(prev => (prev && prev.id === activeProject.id ? {
          ...prev,
          allowed_pipe_classes: res.data.allowed_pipe_classes
        } : prev));
      }
    } catch {
      notify("Failed to update the project pipe classes.", 'error');
    } finally {
      setSavingPipeSpecs(false);
    }
  };

  const handleSetAllPipeClasses = async (enableAll) => {
    if (!activeProject || !isOwnerOfActiveProject || !pipeClassesLoaded) return;
    setSavingPipeSpecs(true);
    try {
      const finalAllowed = enableAll ? null : [];
      const res = await axios.put(`/api/projects/${activeProject.id}`, {
        allowed_pipe_classes: finalAllowed
      });
      if (setActiveProject) {
        setActiveProject(prev => (prev && prev.id === activeProject.id ? {
          ...prev,
          allowed_pipe_classes: res.data.allowed_pipe_classes
        } : prev));
      }
    } catch {
      notify("Failed to update the project pipe classes.", 'error');
    } finally {
      setSavingPipeSpecs(false);
    }
  };

  const handleSetAllowCustomPipes = async (allow) => {
    if (!activeProject || !isOwnerOfActiveProject || !pipeClassesLoaded) return;
    if ((activeProject.allow_custom_pipes !== false) === allow) return;
    setSavingPipeSpecs(true);
    try {
      const res = await axios.put(`/api/projects/${activeProject.id}`, {
        allow_custom_pipes: allow
      });
      if (setActiveProject) {
        setActiveProject(prev => (prev && prev.id === activeProject.id ? {
          ...prev,
          allow_custom_pipes: res.data.allow_custom_pipes !== false
        } : prev));
      }
    } catch {
      notify("Failed to update custom dimensions setting.", 'error');
    } finally {
      setSavingPipeSpecs(false);
    }
  };

  const handleSaveDrawingMetadata = async () => {
    if (!activeDiagram || !activeDiagram.id || !isAuthenticated) return;
    if (!drawingTitle.trim()) return;
    setIsSavingDrawingMeta(true);
    try {
      const res = await axios.put(`/api/diagrams/${activeDiagram.id}`, {
        title: drawingTitle.trim(),
        description: drawingDesc.trim()
      }, { headers: { 'X-Walflow-Session': getTabId(), 'X-Walflow-Client-Id': CLIENT_ID } });
      if (setActiveDiagram) {
        setActiveDiagram(prev => ({
          ...prev,
          title: res.data.title,
          description: res.data.description,
          updated_at: res.data.updated_at
        }));
      }
      fetchWorkspaceFiles();
    } catch (err) {
      // Refused (e.g. the lock was lost): say so and show the saved title and description again
      const detail = err?.response?.data?.detail;
      notify(typeof detail === 'string' ? detail : 'The drawing info could not be saved.', 'error');
      setDrawingTitle(activeDiagram.title || '');
      setDrawingDesc(activeDiagram.description || '');
    } finally {
      setIsSavingDrawingMeta(false);
    }
  };

  const fetchWorkspaceFiles = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingFiles(true);
    try {
      const projRes = await axios.get('/api/projects');
      setProjectsList(projRes.data);
      const diagRes = await axios.get('/api/diagrams');
      setStandaloneList(diagRes.data);
    } catch {
      console.warn("Failed to load workspace files");
    } finally {
      setLoadingFiles(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (activeTab === 'drawings' && isAuthenticated) {
      fetchWorkspaceFiles();
    }
  }, [activeTab, isAuthenticated, fetchWorkspaceFiles, activeDiagram]);

  const updateDiagramLockState = useCallback((diagramId, newLock) => {
    setStandaloneList(prev => prev.map(d => {
      if (d.id === diagramId) {
        return { ...d, lock_info: newLock };
      }
      return d;
    }));

    setProjectDiagrams(prev => {
      const updated = { ...prev };
      let changed = false;
      for (const projId in updated) {
        const list = updated[projId];
        if (list && list.some(d => d.id === diagramId)) {
          updated[projId] = list.map(d => {
            if (d.id === diagramId) {
              return { ...d, lock_info: newLock };
            }
            return d;
          });
          changed = true;
        }
      }
      return changed ? updated : prev;
    });
  }, []);

  // Keep explorer tree padlocks instantly synchronized with active drawing lock status changes
  useEffect(() => {
    if (!activeDiagram) return;
    updateDiagramLockState(activeDiagram.id, lockInfo);
  }, [activeDiagram, lockInfo, updateDiagramLockState]);

  // Only the open drawing can be checked out or in from the explorer; other rows just show their status
  const handleToggleLock = useCallback(async (diagram) => {
    if (!isAuthenticated) return;
    if (activeDiagram?.id !== diagram.id) return;
    const sessionConfig = { headers: { 'X-Walflow-Session': getTabId() } };
    const lock = diagram.lock_info;
    const isLocked = !!lock;
    const isLockedByMe = isMyTabLock(lock, currentUser ? currentUser.id : null);

    if (isLocked) {
      if (!isLockedByMe) return; // Safeguard: locked by someone else or in another tab
      try {
        await axios.post(`/api/diagrams/${diagram.id}/checkin`, null, sessionConfig);
        updateDiagramLockState(diagram.id, null);
        if (activeDiagram?.id === diagram.id && onCheckin) {
          onCheckin();
        }
      } catch (err) {
        console.error("Failed to release lock from explorer:", err);
      }
    } else {
      try {
        const res = await axios.post(`/api/diagrams/${diagram.id}/checkout`, null, sessionConfig);
        if (res.data.status === 'success') {
          const newLock = res.data.lock;
          updateDiagramLockState(diagram.id, newLock);
          if (activeDiagram?.id === diagram.id && onCheckout) {
            onCheckout();
          }
        }
      } catch (err) {
        console.error("Failed to acquire lock from explorer:", err);
        if (err.response && err.response.data && err.response.data.detail) {
          notify(err.response.data.detail, 'warning');
        } else {
          notify('Could not check out diagram. It may be locked by another user.', 'error');
        }
      }
    }
  }, [isAuthenticated, currentUser, activeDiagram, onCheckout, onCheckin, updateDiagramLockState]);

  const panelLock = describeLockState(lockInfo, currentUser ? currentUser.id : null);

  // Changes whenever this tab completes a checkout (a new lock), also when switching between drawings
  const checkoutKey = panelLock.kind === 'mine' ? (lockInfo.locked_at || 'mine') : null;

  // The session's lock state for the open drawing is newer than any list response that was
  // requested before the checkout, so list rows for the open drawing take it over.
  const activeIdRef = React.useRef(null);
  activeIdRef.current = activeDiagram ? activeDiagram.id : null;
  const lockInfoRef = React.useRef(null);
  lockInfoRef.current = lockInfo;
  const withActiveLock = useCallback((list) => (
    lockInfoRef.current && activeIdRef.current != null
      ? list.map(d => (d.id === activeIdRef.current ? { ...d, lock_info: lockInfoRef.current } : d))
      : list
  ), []);

  // Latest request number per project; a response from an older request is dropped
  const projectRequestSeqRef = React.useRef({});
  const fetchProjectDiagrams = useCallback(async (projectId) => {
    const seq = (projectRequestSeqRef.current[projectId] || 0) + 1;
    projectRequestSeqRef.current[projectId] = seq;
    try {
      const res = await axios.get(`/api/diagrams?project_id=${projectId}`);
      if (projectRequestSeqRef.current[projectId] !== seq) return;
      setProjectDiagrams(prev => ({ ...prev, [projectId]: withActiveLock(res.data) }));
    } catch {
      console.warn("Failed to fetch project diagrams");
    }
  }, [withActiveLock]);

  const projectDiagramsRef = React.useRef(projectDiagrams);
  projectDiagramsRef.current = projectDiagrams;

  // A drawing that becomes active gets its project folder opened and the selection highlight.
  // The folder's list is only fetched here if it was never loaded; otherwise it is fetched
  // once its checkout completes (next effect), so the released lock of the previous drawing shows.
  useEffect(() => {
    if (!activeDiagram) return;
    setHighlightedDiagramId(activeDiagram.id);
    const projectId = activeProject ? activeProject.id : null;
    if (!projectId) return;
    setExpandedProjects(prev => (prev[projectId] ? prev : { ...prev, [projectId]: true }));
    if (!projectDiagramsRef.current[projectId]) fetchProjectDiagrams(projectId);
  }, [activeDiagram?.id, activeProject?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!checkoutKey || !activeProject) return;
    fetchProjectDiagrams(activeProject.id);
  }, [checkoutKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lock events only reach the open drawing, so other rows go stale while the app is in the
  // background. On regaining focus the expanded folders and the standalone list are refetched (data only).
  const expandedProjectsRef = React.useRef(expandedProjects);
  expandedProjectsRef.current = expandedProjects;
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let timer = null;
    const refetchExpanded = () => {
      Object.keys(expandedProjectsRef.current).filter(id => expandedProjectsRef.current[id]).forEach(fetchProjectDiagrams);
      axios.get('/api/diagrams')
        .then(res => setStandaloneList(withActiveLock(res.data)))
        .catch(() => console.warn("Failed to fetch standalone diagrams"));
    };
    // focus and visibilitychange usually fire together; one pending timer coalesces them
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; refetchExpanded(); }, 150);
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') schedule(); };
    window.addEventListener('focus', schedule);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', schedule);
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer) clearTimeout(timer);
    };
  }, [isAuthenticated, fetchProjectDiagrams, withActiveLock]);

  const toggleProjectExpand = async (projectId) => {
    const isExpanded = !!expandedProjects[projectId];
    setExpandedProjects(prev => ({ ...prev, [projectId]: !isExpanded }));

    if (!isExpanded && !projectDiagrams[projectId]) {
      await fetchProjectDiagrams(projectId);
    }
  };

  const handleLoadCloudDiagram = async (diagramId, project) => {
    try {
      const response = await axios.get(`/api/diagrams/${diagramId}`);
      const parsedData = JSON.parse(response.data.diagram_data);
      
      // Load first; switch project/diagram only if the load was accepted.
      // Cloud diagrams carry their own project, so no "detach cloud sync" prompt.
      const accepted = await onLoad(parsedData, response.data.title, { skipProjectCheck: true });
      if (accepted === false) return;
      if (markLoaded) markLoaded(parsedData);

      if (setActiveDiagram) {
        setActiveDiagram({
          id: response.data.id,
          title: response.data.title,
          description: response.data.description,
          updated_at: response.data.updated_at
        });
      }

      if (setActiveProject) {
        if (project) {
          try {
            const freshProj = await axios.get(`/api/projects/${project.id}`);
            setActiveProject(activeProjectFromDetail(freshProj.data));
          } catch {
            setActiveProject({
              id: project.id,
              title: project.title,
              description: project.description,
              allowed_pipe_classes: project.allowed_pipe_classes,
              allow_custom_pipes: project.allow_custom_pipes !== false
            });
          }
        } else {
          setActiveProject(null);
        }
      }
    } catch {
      notify("Failed to load drawing from cloud.", 'error');
    }
  };


  const handleDeleteDiagram = async (e, diagramId, title) => {
    e.stopPropagation();
    const ok = await confirmDialog({
      title: 'Delete drawing?',
      message: `Delete drawing '${title}'? This action cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await axios.delete(`/api/diagrams/${diagramId}`);
      notify(`Drawing '${title}' deleted successfully.`, 'success');
      
      if (activeDiagram && activeDiagram.id === diagramId) {
        if (setActiveDiagram) setActiveDiagram(null);
        if (setActiveProject) setActiveProject(null);
        onLoad(blankDiagram());
      }
      
      fetchWorkspaceFiles();
      
      setProjectDiagrams(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(pid => {
          next[pid] = next[pid].filter(d => d.id !== diagramId);
        });
        return next;
      });
    } catch {
      notify("Failed to delete drawing. You must be the owner of the project or drawing creator.", 'error');
    }
  };

  const filteredEquipment = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return categorizedEquipment.map(category => ({
      ...category,
      items: category.items.filter(item => 
        item.label.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.type.toLowerCase().includes(query) ||
        (item.keywords || []).some(k => k.includes(query))
      )
    })).filter(category => category.items.length > 0);
  }, [searchQuery]);

  const onDragStart = (event, nodeType) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  const labelStyle = { display: 'block', fontSize: 'var(--fs-xs)', fontWeight: '600', color: theme.slate500, marginBottom: '6px' };
  const inputStyle = { width: '100%' };
  const hintStyle = { fontSize: 'var(--fs-xs)', color: theme.slate500, marginTop: '4px' };

  return (
    <div className="shell-pane-body">

      <div style={{ flexGrow: 1 }}>
        {activeTab === 'components' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ 
              position: 'sticky', 
              top: '-16px', 
              marginTop: '-16px',
              marginLeft: '-16px',
              marginRight: '-16px',
              paddingTop: '16px',
              paddingLeft: '16px',
              paddingRight: '16px',
              paddingBottom: '8px', 
              background: theme.white, 
              zIndex: 5
            }}>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center' }}>
                  <SearchIcon size={14} />
                </span>
                <input 
                  type="text" 
                  placeholder="Search equipment..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ ...inputStyle, paddingLeft: '36px' }}
                />
                {searchQuery && (
                  <button aria-label="Clear search" title="Clear search" 
                    onClick={() => setSearchQuery('')}
                    style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: theme.slate500, cursor: 'pointer', display: 'inline-flex' }}
                  >
                    <CrossIcon size={14} />
                  </button>
                )}
              </div>
            </div>
            
            {filteredEquipment.length > 0 ? (
              filteredEquipment.map((category) => (
                <CollapsibleCategory key={category.name} name={category.name} items={category.items} onDragStart={onDragStart} />
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '20px', color: theme.slate500, fontSize: 'var(--fs-sm)' }}>
                No components match "{searchQuery}"
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* 3-Tier Segmented Sub-Tab Switcher */}
            <div style={{
              display: 'flex',
              background: 'var(--color-surface-muted)',
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)'
            }}>
              {[
                { id: 'drawing', label: 'Drawing' },
                { id: 'project', label: 'Project' },
                { id: 'global', label: 'Global' }
              ].map((sub) => {
                const isActive = settingsSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSettingsSubTab(sub.id)}
                    style={{
                      flex: 1,
                      padding: '5px 8px',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: 'var(--fs-xs)',
                      fontWeight: '700',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      backgroundColor: isActive ? 'var(--color-brand-dark)' : 'transparent',
                      color: isActive ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                      boxShadow: isActive ? 'var(--shadow-sm)' : 'none'
                    }}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>

            {/* SUB-TAB 1: DRAWING SETTINGS */}
            {settingsSubTab === 'drawing' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Drawing Info & Metadata Card */}
                <div style={{
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: 'var(--color-text-secondary)', letterSpacing: '0.04em' }}>
                      Drawing Info
                    </span>
                    <span style={{
                      fontSize: 'var(--fs-xs)',
                      fontWeight: '700',
                      padding: '2px 6px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--color-surface-muted)',
                      color: 'var(--color-brand-ink)',
                      border: '1px solid var(--color-border)'
                    }}>
                      Format v{FILE_FORMAT_VERSION}
                    </span>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--fs-xs)', fontWeight: '600', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                      Title
                    </label>
                    <input
                      type="text"
                      value={drawingTitle}
                      onChange={(e) => setDrawingTitle(e.target.value)}
                      onBlur={handleSaveDrawingMetadata}
                      disabled={!activeDiagram || !hasLock}
                      placeholder="Drawing Title"
                      className="form-input"
                      style={{ width: '100%', height: '32px', fontSize: 'var(--fs-sm)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 'var(--fs-xs)', fontWeight: '600', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                      Description
                    </label>
                    <input
                      type="text"
                      value={drawingDesc}
                      onChange={(e) => setDrawingDesc(e.target.value)}
                      onBlur={handleSaveDrawingMetadata}
                      disabled={!activeDiagram || !hasLock}
                      placeholder="Optional notes or system description"
                      className="form-input"
                      style={{ width: '100%', height: '32px', fontSize: 'var(--fs-sm)' }}
                    />
                  </div>

                  {activeDiagram && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px' }}>
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
                        {isLockedByOther ? (panelLock.kind === 'my_other_tab' ? 'Open in another tab of yours' : 'Locked by another user') : hasLock ? 'Checked out (editing)' : 'Available (read-only)'}
                      </span>
                      {hasLock && (
                        <button
                          type="button"
                          onClick={handleSaveDrawingMetadata}
                          disabled={isSavingDrawingMeta}
                          className="btn-secondary"
                          style={{ fontSize: 'var(--fs-xs)', padding: '3px 8px', borderRadius: '4px', height: '24px' }}
                        >
                          {isSavingDrawingMeta ? 'Saving...' : 'Save Info'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Fluid Dynamics */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <h3 style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: theme.slate500, margin: 0, letterSpacing: '0.05em' }}>
                    Fluid Dynamics
                  </h3>
                  
                  <div>
                    <label style={labelStyle}>System fluid</label>
                    <select 
                      value={globalSettings.fluid_type}
                      onChange={(e) => onUpdateGlobalSettings({ ...globalSettings, fluid_type: e.target.value })}
                      className="form-select"
                      style={inputStyle}
                    >
                      {FLUID_CATEGORIES.map((category) => (
                        <optgroup key={category} label={category}>
                          {FLUID_LIBRARY.filter((f) => f.category === category).map((f) => (
                            <option key={f.id} value={f.id}>{f.label}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <p style={hintStyle}>Sets fluid properties (density, viscosity, thermal capacity) circulating through the network.</p>
                  </div>

                  <div>
                    <label style={labelStyle}>Ambient temperature ({isImperial ? '°F' : '°C'})</label>
                    <DraftNumberInput
                      step="0.1"
                      displayValue={
                        isImperial
                          ? ((globalSettings.ambient_temperature - 273.15) * 1.8 + 32).toFixed(1)
                          : (globalSettings.ambient_temperature - 273.15).toFixed(1)
                      }
                      onCommit={(text) => {
                        const rawVal = parseFloat(text);
                        if (isNaN(rawVal)) return;
                        const kelvin = isImperial ? ((rawVal - 32) / 1.8) + 273.15 : rawVal + 273.15;
                        if (kelvin <= 0) return;
                        onUpdateGlobalSettings({ ...globalSettings, ambient_temperature: kelvin });
                      }}
                      className="form-input"
                      style={inputStyle}
                    />
                    <p style={hintStyle}>Baseline environment temperature affecting heat losses and fluid properties.</p>
                  </div>

                  <div>
                    <label style={labelStyle}>Atmospheric pressure ({pressureBasisLabel(unitSystem, PRESSURE_BASES.ABSOLUTE)})</label>
                    <DraftNumberInput
                      step={isImperial ? "0.01" : "0.001"}
                      displayValue={
                        isImperial
                          ? (globalSettings.atmospheric_pressure * 0.00014503773773).toFixed(2)
                          : Number((globalSettings.atmospheric_pressure / 100000).toFixed(5))
                      }
                      onCommit={(text) => {
                        const rawVal = parseFloat(text);
                        if (isNaN(rawVal) || rawVal <= 0) return;
                        const pa = isImperial ? rawVal * 6894.757293 : rawVal * 100000;
                        onUpdateGlobalSettings({ ...globalSettings, atmospheric_pressure: pa });
                      }}
                      className="form-input"
                      style={inputStyle}
                    />
                    <p style={hintStyle}>Reference atmospheric pressure used for open reservoirs and absolute calculations.</p>
                  </div>
                </div>

                {/* Numerical Solver Settings */}
                <div style={{ borderTop: `1px solid ${theme.slate100}`, paddingTop: '16px' }}>
                  <SolverSettingsGroup
                    values={drawingSolverOn ? drawingSolverValues : solverBelowDrawing.values}
                    onChange={(patch) => onUpdateGlobalSettings({ ...globalSettings, ...patch })}
                    toggle={{ checked: drawingSolverOn, onChange: toggleDrawingSolver, label: 'Use drawing solver settings (overrides project and global)' }}
                    inheritedFrom={solverBelowDrawing.source}
                    inForce={drawingSolverOn}
                  />
                </div>
              </div>
            )}

            {/* SUB-TAB 2: PROJECT SETTINGS */}
            {settingsSubTab === 'project' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {activeProject ? (
                  <>
                    {/* Active Project Card */}
                    <div style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <FolderIcon size={16} color="var(--color-brand-ink)" />
                          <span style={{ fontSize: 'var(--fs-base)', fontWeight: '700', color: 'var(--color-text-primary)' }}>
                            {activeProject.title}
                          </span>
                        </div>
                        {onOpenProjectsModal && (
                          <button
                            type="button"
                            onClick={() => onOpenProjectsModal(activeProject.id)}
                            className="btn-secondary"
                            style={{ fontSize: 'var(--fs-xs)', padding: '3px 8px', borderRadius: '4px', height: '24px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="Manage project members and sharing"
                          >
                            <GearIcon size={12} /> Team
                          </button>
                        )}
                      </div>
                      {activeProject.description && (
                        <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
                          {activeProject.description}
                        </p>
                      )}
                    </div>

                    {/* Available pipe classes */}
                    <div style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '8px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ margin: 0, color: 'var(--color-primary-text)', fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Available Pipe Classes
                        </h3>
                        {isOwnerOfActiveProject && pipeClassesLoaded && (
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => handleSetAllPipeClasses(true)}
                              disabled={savingPipeSpecs}
                              className="btn-secondary"
                              style={{ height: '20px', fontSize: 'var(--fs-xs)', padding: '0 6px', borderRadius: '4px', backgroundColor: 'var(--color-surface-muted)', border: '1px solid var(--color-border)' }}
                            >
                              All
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetAllPipeClasses(false)}
                              disabled={savingPipeSpecs}
                              className="btn-secondary"
                              style={{ height: '20px', fontSize: 'var(--fs-xs)', padding: '0 6px', borderRadius: '4px', backgroundColor: 'var(--color-surface-muted)', border: '1px solid var(--color-border)' }}
                            >
                              None
                            </button>
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                        <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
                          {projectDetailsFailed
                            ? "Could not load this project's settings."
                            : !pipeClassesLoaded
                            ? "Loading project pipe classes…"
                            : !activeProject.allowed_pipe_classes
                            ? "All pipe classes are active for this project."
                            : `${activeProject.allowed_pipe_classes.length} of ${pipeClasses.length} pipe classes enabled.`}
                        </p>
                        {projectDetailsFailed && (
                          <button
                            type="button"
                            onClick={onRetryProjectDetails}
                            className="btn-secondary"
                            style={{ height: '20px', fontSize: 'var(--fs-xs)', padding: '0 6px', borderRadius: '4px', backgroundColor: 'var(--color-surface-muted)', border: '1px solid var(--color-border)' }}
                          >
                            Retry
                          </button>
                        )}
                      </div>

                      {/* Pipe class search filter */}
                      <div>
                        <input
                          type="text"
                          value={pipeSpecSearch}
                          onChange={(e) => setPipeSpecSearch(e.target.value)}
                          placeholder="Filter pipe classes by code or name..."
                          className="form-input"
                          style={{ width: '100%', height: '28px', fontSize: 'var(--fs-xs)', padding: '0 8px' }}
                        />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto', paddingRight: '4px' }}>
                        {pipeClasses.length === 0 ? (
                          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', textAlign: 'center', padding: '12px' }}>
                            Loading pipe classes...
                          </div>
                        ) : (
                          pipeClasses
                            .filter(pc => {
                              if (!pipeSpecSearch.trim()) return true;
                              const q = pipeSpecSearch.toLowerCase();
                              return (
                                pc.code.toLowerCase().includes(q) ||
                                pc.name.toLowerCase().includes(q) ||
                                (pc.material_grade && pc.material_grade.toLowerCase().includes(q))
                              );
                            })
                            .map(pc => {
                              const isAllowed = pipeClassesLoaded && (!activeProject.allowed_pipe_classes || activeProject.allowed_pipe_classes.includes(pc.id) || activeProject.allowed_pipe_classes.includes(pc.code));
                              return (
                                <label
                                  key={pc.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    backgroundColor: isAllowed ? 'var(--color-surface-muted)' : 'transparent',
                                    border: `1px solid ${isAllowed ? 'var(--color-border)' : 'transparent'}`,
                                    fontSize: 'var(--fs-xs)',
                                    color: isAllowed ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                                    cursor: isOwnerOfActiveProject ? 'pointer' : 'default',
                                    opacity: isAllowed ? 1 : 0.6
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isAllowed}
                                    disabled={!isOwnerOfActiveProject || !pipeClassesLoaded || savingPipeSpecs}
                                    onChange={() => handleTogglePipeClass(pc.id)}
                                    style={{ cursor: isOwnerOfActiveProject ? 'pointer' : 'default' }}
                                  />
                                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <span style={{ fontWeight: '600' }}>
                                      <span style={{ color: 'var(--color-primary-text)', marginRight: '4px' }}>[{pc.code}]</span>
                                      {pc.name}
                                    </span>
                                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
                                      {pc.rating_class} • {pc.material_grade} • ε={pc.roughness_mm}mm
                                    </span>
                                  </div>
                                </label>
                              );
                            })
                        )}
                      </div>

                      {/* Allow Manual / Custom Dimensions Toggle */}
                      <div style={{
                        marginTop: '6px',
                        paddingTop: '10px',
                        borderTop: '1px solid var(--color-border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}>
                        <div>
                          <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '600', color: 'var(--color-text-primary)', display: 'block' }}>
                            Custom Dimensions
                          </span>
                          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
                            Allow manual pipe diameters
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '4px', backgroundColor: 'var(--color-surface-muted)', padding: '2px', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                          <button
                            type="button"
                            onClick={() => handleSetAllowCustomPipes(true)}
                            disabled={!isOwnerOfActiveProject || !pipeClassesLoaded || savingPipeSpecs}
                            style={{
                              padding: '2px 10px',
                              fontSize: 'var(--fs-xs)',
                              fontWeight: '700',
                              borderRadius: '4px',
                              border: 'none',
                              cursor: isOwnerOfActiveProject ? 'pointer' : 'default',
                              backgroundColor: activeProject.allow_custom_pipes !== false ? 'var(--color-brand-dark)' : 'transparent',
                              color: activeProject.allow_custom_pipes !== false ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                              boxShadow: activeProject.allow_custom_pipes !== false ? 'var(--shadow-sm)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetAllowCustomPipes(false)}
                            disabled={!isOwnerOfActiveProject || !pipeClassesLoaded || savingPipeSpecs}
                            style={{
                              padding: '2px 10px',
                              fontSize: 'var(--fs-xs)',
                              fontWeight: '700',
                              borderRadius: '4px',
                              border: 'none',
                              cursor: isOwnerOfActiveProject ? 'pointer' : 'default',
                              backgroundColor: activeProject.allow_custom_pipes === false ? 'var(--color-brand-dark)' : 'transparent',
                              color: activeProject.allow_custom_pipes === false ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                              boxShadow: activeProject.allow_custom_pipes === false ? 'var(--shadow-sm)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            No
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Project solver settings (owner edits) */}
                    <div style={{ borderTop: `1px solid ${theme.slate100}`, paddingTop: '16px' }}>
                      <SolverSettingsGroup
                        values={projectSolverOn ? { ...solverBelowProject.values, ...projectSettings.solver } : solverBelowProject.values}
                        onChange={(patch) => saveProjectSettings({ use_project_solver: true, solver: { ...solverBelowProject.values, ...projectSettings?.solver, ...patch } })}
                        toggle={{
                          checked: projectSolverOn,
                          onChange: toggleProjectSolver,
                          label: 'Use project solver settings (overrides global)',
                          disabled: !isOwnerOfActiveProject,
                          // no owner-only hint while the members are still missing
                          disabledHint: activeProject.members === undefined ? undefined : 'Only project owners can change the project solver settings.',
                        }}
                        inheritedFrom={solverBelowProject.source}
                        overriddenBy={projectSolverOn && drawingSolverOn ? 'drawing' : null}
                        inForce={projectSolverOn && !drawingSolverOn}
                        readOnly={!isOwnerOfActiveProject}
                      />
                    </div>
                  </>
                ) : (
                  /* Standalone Mode Banner */
                  <div style={{
                    backgroundColor: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '8px',
                    padding: '20px 16px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--color-surface-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <FolderIcon size={20} color="var(--color-brand-ink)" />
                    </div>
                    <div>
                      <h3 style={{ margin: '0 0 4px 0', fontSize: 'var(--fs-base)', fontWeight: '700', color: 'var(--color-text-primary)' }}>
                        Standalone Drawing
                      </h3>
                      <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', lineHeight: '1.4' }}>
                        This drawing is not part of a cloud project. All pipe classes and manual pipe dimensions are available.
                      </p>
                    </div>
                    {isAuthenticated && onSaveAsClick && (
                      <button
                        type="button"
                        onClick={onSaveAsClick}
                        className="btn-secondary"
                        style={{ height: '30px', padding: '0 14px', fontSize: 'var(--fs-xs)', fontWeight: '600', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <FolderIcon size={14} /> Save into cloud project
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 3: GLOBAL SETTINGS */}
            {settingsSubTab === 'global' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Colour theme */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h3 style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: theme.slate500, margin: 0, letterSpacing: '0.05em' }}>
                    Appearance
                  </h3>
                  <div>
                    <label style={labelStyle}>Theme</label>
                    <div role="group" aria-label="Theme" style={{ display: 'flex', gap: '6px', background: 'var(--color-surface-muted)', padding: '4px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                      {THEME_CHOICES.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          aria-pressed={themeChoice === choice}
                          onClick={() => setThemeChoice(choice)}
                          style={{
                            flex: 1,
                            padding: '6px 8px',
                            fontSize: 'var(--fs-sm)',
                            fontWeight: '600',
                            borderRadius: '6px',
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            backgroundColor: themeChoice === choice ? 'var(--color-brand-dark)' : 'transparent',
                            color: themeChoice === choice ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                            boxShadow: themeChoice === choice ? 'var(--shadow-sm)' : 'none'
                          }}
                        >
                          {THEME_LABELS[choice]}
                        </button>
                      ))}
                    </div>
                    <p style={hintStyle}>System follows the operating system and switches with it.</p>
                  </div>
                </div>

                {/* Engineering Unit System */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h3 style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: theme.slate500, margin: 0, letterSpacing: '0.05em' }}>
                    Unit System
                  </h3>
                  
                  <div>
                    <label style={labelStyle}>Engineering units</label>
                    <div style={{ display: 'flex', gap: '6px', background: 'var(--color-surface-muted)', padding: '4px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setUnitSystem('metric');
                        }}
                        style={{
                          flex: 1,
                          padding: '6px 8px',
                          fontSize: 'var(--fs-sm)',
                          fontWeight: '600',
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          backgroundColor: unitSystem === 'metric' ? 'var(--color-brand-dark)' : 'transparent',
                          color: unitSystem === 'metric' ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                          boxShadow: unitSystem === 'metric' ? 'var(--shadow-sm)' : 'none'
                        }}
                      >
                        Metric (SI)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUnitSystem('imperial');
                        }}
                        style={{
                          flex: 1,
                          padding: '6px 8px',
                          fontSize: 'var(--fs-sm)',
                          fontWeight: '600',
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          backgroundColor: unitSystem === 'imperial' ? 'var(--color-brand-dark)' : 'transparent',
                          color: unitSystem === 'imperial' ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                          boxShadow: unitSystem === 'imperial' ? 'var(--shadow-sm)' : 'none'
                        }}
                      >
                        Imperial (US)
                      </button>
                    </div>
                    <p style={hintStyle}>
                      {unitSystem === 'metric'
                        ? `Displaying pressure in bar, flow in ${flowUnitLabel(unitSystem, flowUnit)}, temp in °C, pipe in m/mm.`
                        : 'Displaying pressure in psi, flow in gpm, temp in °F, pipe in ft/in.'}
                    </p>
                  </div>

                  <div>
                    <label style={labelStyle}>Pressure basis</label>
                    <div role="group" aria-label="Pressure basis" style={{ display: 'flex', gap: '6px', background: 'var(--color-surface-muted)', padding: '4px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                      {[PRESSURE_BASES.ABSOLUTE, PRESSURE_BASES.GAUGE].map((basis) => (
                        <button
                          key={basis}
                          type="button"
                          aria-pressed={pressureBasis === basis}
                          onClick={() => setPressureBasis(basis)}
                          style={{
                            flex: 1,
                            padding: '6px 8px',
                            fontSize: 'var(--fs-sm)',
                            fontWeight: '600',
                            borderRadius: '6px',
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            backgroundColor: pressureBasis === basis ? 'var(--color-brand-dark)' : 'transparent',
                            color: pressureBasis === basis ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                            boxShadow: pressureBasis === basis ? 'var(--shadow-sm)' : 'none'
                          }}
                        >
                          {pressureBasisLabel(unitSystem, basis)}
                        </button>
                      ))}
                    </div>
                    <p style={hintStyle}>
                      Absolute pressures are shown and entered as {pressureBasisLabel(unitSystem, pressureBasis)}. Gauge subtracts the drawing's atmospheric pressure. Pressure differences, and relief set and burst pressures (always gauge), do not change.
                    </p>
                  </div>

                  {!isImperial && (
                    <div>
                      <label style={labelStyle}>Flow unit</label>
                      <div role="group" aria-label="Flow unit" style={{ display: 'flex', gap: '6px', background: 'var(--color-surface-muted)', padding: '4px', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
                        {[FLOW_UNITS.LMIN, FLOW_UNITS.M3H].map((unit) => (
                          <button
                            key={unit}
                            type="button"
                            aria-pressed={flowUnit === unit}
                            onClick={() => setFlowUnit(unit)}
                            style={{
                              flex: 1,
                              padding: '6px 8px',
                              fontSize: 'var(--fs-sm)',
                              fontWeight: '600',
                              borderRadius: '6px',
                              border: 'none',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              backgroundColor: flowUnit === unit ? 'var(--color-brand-dark)' : 'transparent',
                              color: flowUnit === unit ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                              boxShadow: flowUnit === unit ? 'var(--shadow-sm)' : 'none'
                            }}
                          >
                            {flowUnitLabel(unitSystem, unit)}
                          </button>
                        ))}
                      </div>
                      <p style={hintStyle}>Imperial keeps gpm.</p>
                    </div>
                  )}
                </div>

                {/* Global solver settings: always active unless a project or drawing overrides them */}
                <div style={{ borderTop: `1px solid ${theme.slate100}`, paddingTop: '16px' }}>
                  <SolverSettingsGroup
                    values={userSettings.solver}
                    onChange={onUpdateUserSolver}
                    overriddenBy={null}
                    inForce={solverInForce.source === 'global'}
                  />
                  {solverInForce.source !== 'global' && (
                    <p style={{ ...hintStyle, marginTop: '8px' }}>
                      Not in force for the open drawing: the <strong>{solverInForce.source === 'drawing' ? 'Drawing' : 'Project'}</strong> settings take precedence.
                    </p>
                  )}
                </div>

                {/* System Specs & Version Info */}
                <div style={{
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <h3 style={{ margin: 0, fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: 'var(--color-text-secondary)', letterSpacing: '0.04em' }}>
                    System Specifications
                  </h3>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-sm)' }}>
                    <span style={{ color: 'var(--color-text-secondary)' }}>App Version:</span>
                    <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>v{APP_VERSION}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-sm)' }}>
                    <span style={{ color: 'var(--color-text-secondary)' }}>File Format:</span>
                    <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>v{FILE_FORMAT_VERSION}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-sm)' }}>
                    <span style={{ color: 'var(--color-text-secondary)' }}>Physics Engine:</span>
                    <span style={{ fontWeight: '700', color: 'var(--color-text-primary)' }}>Steady-State (Δt=0)</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'examples' && <ExamplesList templates={templates} onLoad={onLoad} />}

        {activeTab === 'drawings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: '100%' }}>
            {/* Active Drawing Card */}
            <div style={{
              backgroundColor: theme.slate50,
              border: `1px solid ${theme.slate200}`,
              borderRadius: '8px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}>
              <div style={{ display: 'block', fontSize: 'var(--fs-xs)', fontWeight: '600', color: theme.brandDark }}>
                Active drawing
              </div>
              {activeDiagram ? (
                <>
                  <div style={{ fontSize: 'var(--fs-base)', fontWeight: '700', color: theme.slate800, wordBreak: 'break-all' }}>
                    <FileIcon size={14} color={theme.slate500} style={{ marginRight: '6px' }} />{activeDiagram.title}
                  </div>
                  <div style={{ fontSize: 'var(--fs-xs)', color: theme.slate500 }}>
                    {activeProject ? `Project: ${activeProject.title}` : 'Standalone drawing'}
                  </div>
                  <div style={{ fontSize: 'var(--fs-xs)', color: theme.slate500, marginTop: '2px' }}>
                    {saveStatus === 'saving_cloud' ? 'Saving changes...' :
                     saveStatus === 'error' ? 'Sync error' :
                     lastSavedTimestamp ? `Last saved: ${lastSavedTimestamp}` : 'Saved to cloud'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                    {isLockedByOther ? (
                      <span style={{ fontSize: 'var(--fs-xs)', padding: '2px 8px', borderRadius: '10px', backgroundColor: 'var(--color-warning-bg)', color: 'var(--color-warning-text)', border: '1px solid var(--color-warning-border)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <LockIcon size={11} /> {panelLock.kind === 'my_other_tab' ? 'Open in another tab of yours' : `Locked by ${lockInfo?.username || 'another user'}`}
                      </span>
                    ) : hasLock ? (
                      <span style={{ fontSize: 'var(--fs-xs)', padding: '2px 8px', borderRadius: '10px', backgroundColor: 'var(--color-success-tint)', color: 'var(--color-success-text)', border: '1px solid var(--color-success-border)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <DotIcon size={8} /> Checked out
                      </span>
                    ) : (
                      <span style={{ fontSize: 'var(--fs-xs)', padding: '2px 8px', borderRadius: '10px', backgroundColor: 'var(--color-surface-muted)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)', fontWeight: '600' }}>
                        Available (read-only)
                      </span>
                    )}
                  </div>
                  <div style={{ marginTop: '6px' }}>
                    {isLockedByOther ? (
                      <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--color-warning-text)' }}>{panelLock.kind === 'my_other_tab' ? 'Drawing is read-only here while another tab of yours has it checked out.' : 'Drawing is read-only while another user has it checked out.'}</p>
                    ) : hasLock ? (
                      <button onClick={onCheckin} className="btn-secondary" style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <UnlockIcon size={14} /> Release edit lock
                      </button>
                    ) : (
                      <button onClick={onCheckout} className="btn-secondary" style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <NoteEditIcon size={14} /> Check out to edit
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 'var(--fs-base)', fontWeight: '700', color: theme.slate800 }}>
                    <NoteEditIcon size={14} color={theme.slate500} style={{ marginRight: '6px' }} />Local draft
                  </div>
                  <div style={{ fontSize: 'var(--fs-xs)', color: theme.slate500 }}>
                    {isAuthenticated
                      ? 'Kept in this browser only. Use Save as to store it in the cloud.'
                      : 'Kept in this browser only. Sign in to save it to the cloud.'}
                  </div>
                </>
              )}
            </div>

            {/* Drawings Explorer */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexGrow: 1, minHeight: '200px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: theme.slate500, letterSpacing: '0.04em' }}>Drawings</span>
                {isAuthenticated && onOpenProjectsModal && (
                  <button 
                    onClick={() => onOpenProjectsModal(null)} 
                    style={{ background: 'transparent', border: 'none', color: 'var(--color-brand-ink)', fontSize: 'var(--fs-xs)', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <GearIcon size={12} /> Manage projects
                  </button>
                )}
              </div>
              
              {!isAuthenticated ? (
                <div style={{ padding: '16px', border: `1px dashed ${theme.slate200}`, borderRadius: '8px', textAlign: 'center', fontSize: 'var(--fs-sm)', color: theme.slate500, backgroundColor: theme.slate50 }}>
                  Sign in to browse your cloud projects and drawings.
                </div>
              ) : (
                <div className="matrix-scroll-container" style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '300px', overflowY: 'auto', paddingRight: '4px' }}>
                  {/* Project Folders */}
                  {projectsList.map(p => {
                    const isExpanded = !!expandedProjects[p.id];
                    const diags = projectDiagrams[p.id] || [];
                    return (
                      <div key={p.id} style={{ display: 'flex', flexDirection: 'column' }}>
                        <ProjectFolderRow 
                          project={p}
                          isExpanded={isExpanded}
                          onToggle={() => toggleProjectExpand(p.id)}
                          onManage={(projId) => onOpenProjectsModal(projId)}
                        />

                        {isExpanded && (
                          <div style={{ paddingLeft: '14px', borderLeft: `1px solid ${theme.slate200}`, marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {diags.length === 0 ? (
                              <div style={{ padding: '4px 8px', fontSize: 'var(--fs-xs)', color: theme.slate500 }}>
                                No drawings
                              </div>
                            ) : (
                              diags.map(d => {
                                const isActive = activeDiagram?.id === d.id;
                                const isHighlighted = highlightedDiagramId === d.id;
                                return (
                                  <DiagramRow 
                                    key={d.id}
                                    diagram={d}
                                    isActive={isActive}
                                    isHighlighted={isHighlighted}
                                    onClick={() => setHighlightedDiagramId(d.id)}
                                    onOpen={() => handleLoadCloudDiagram(d.id, p)}
                                    onToggleLock={() => handleToggleLock(d)}
                                    onDelete={(e) => handleDeleteDiagram(e, d.id, d.title)}
                                    currentUser={currentUser}
                                  />
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Standalone Drawings */}
                  {standaloneList.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', marginTop: '10px', gap: '4px' }}>
                      <div style={{ fontSize: 'var(--fs-xs)', fontWeight: '700', textTransform: 'uppercase', color: theme.slate500, marginBottom: '2px', letterSpacing: '0.04em' }}>
                        Standalone drawings
                      </div>
                      {standaloneList.map(d => {
                        const isActive = activeDiagram?.id === d.id;
                        const isHighlighted = highlightedDiagramId === d.id;
                        return (
                          <DiagramRow 
                            key={d.id}
                            diagram={d}
                            isActive={isActive}
                            isHighlighted={isHighlighted}
                            onClick={() => setHighlightedDiagramId(d.id)}
                            onOpen={() => handleLoadCloudDiagram(d.id, null)}
                            onToggleLock={() => handleToggleLock(d)}
                            onDelete={(e) => handleDeleteDiagram(e, d.id, d.title)}
                            currentUser={currentUser}
                          />
                        );
                      })}
                    </div>
                  )}

                  {projectsList.length === 0 && standaloneList.length === 0 && !loadingFiles && (
                    <div style={{ padding: '12px', textAlign: 'center', fontSize: 'var(--fs-xs)', color: theme.slate500 }}>
                      No cloud drawings found.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
