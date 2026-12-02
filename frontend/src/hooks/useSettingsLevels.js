import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { BUILTIN_SOLVER_SETTINGS, SOLVER_KEYS } from '../utils/settingsLevels';
import { DEFAULT_THEME } from '../utils/theme';

const LOCAL_KEY = 'walflow_global_solver';

const readLocalSolver = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    if (raw && typeof raw === 'object') return { ...BUILTIN_SOLVER_SETTINGS, ...raw };
  } catch { /* storage not accessible or corrupt: use the defaults */ }
  return { ...BUILTIN_SOLVER_SETTINGS };
};

const writeLocalSolver = (solver) => {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(solver)); } catch { /* ignore */ }
};

const onlySolver = (obj) => Object.fromEntries(SOLVER_KEYS.filter(k => obj?.[k] !== undefined).map(k => [k, obj[k]]));

/**
 * Global (user) and project settings.
 * Global settings live in the database for logged-in users and in localStorage otherwise; a local
 * preference moves to the database on the first login. The unit system and the theme are display preferences only.
 */
export default function useSettingsLevels({ isAuthenticated, activeProjectId, unitSystem, setUnitSystem, pressureBasis, setPressureBasis, flowUnit, setFlowUnit, theme = DEFAULT_THEME, setTheme }) {
  const [userSolver, setUserSolver] = useState(readLocalSolver);
  const [loadedProject, setLoadedProject] = useState({ id: null, settings: null });
  const syncedRef = useRef(false);
  const unitSystemRef = useRef(unitSystem);
  const displayRef = useRef({ pressure_basis: pressureBasis, flow_unit: flowUnit, theme });
  const userSolverRef = useRef(userSolver);
  const lastUnitRef = useRef(`${unitSystem}|${pressureBasis}|${flowUnit}|${theme}`);
  useEffect(() => {
    unitSystemRef.current = unitSystem;
    displayRef.current = { pressure_basis: pressureBasis, flow_unit: flowUnit, theme };
    userSolverRef.current = userSolver;
  }, [unitSystem, userSolver, pressureBasis, flowUnit, theme]);

  // Load (or migrate) the user's global settings when logging in
  useEffect(() => {
    syncedRef.current = false;
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await axios.get('/api/settings');
        if (cancelled) return;
        if (data.stored) {
          setUserSolver({ ...BUILTIN_SOLVER_SETTINGS, ...data.solver });
          // The loaded values are already stored: mark them as persisted so applying them does not PUT them back
          lastUnitRef.current = `${data.unit_system || unitSystemRef.current}|${data.pressure_basis || displayRef.current.pressure_basis}|${data.flow_unit || displayRef.current.flow_unit}|${data.theme || displayRef.current.theme}`;
          if (data.unit_system) setUnitSystem(data.unit_system);
          if (data.pressure_basis) setPressureBasis(data.pressure_basis);
          if (data.flow_unit) setFlowUnit(data.flow_unit);
          if (data.theme && setTheme) setTheme(data.theme);
        } else {
          await axios.put('/api/settings', { unit_system: unitSystemRef.current, ...displayRef.current, solver: onlySolver(readLocalSolver()) });
        }
        if (!cancelled) syncedRef.current = true;
      } catch {
        // the server is not reachable: keep working with the local values
      }
    })();
    return () => { cancelled = true; };
  }, [isAuthenticated, setUnitSystem, setPressureBasis, setFlowUnit, setTheme]);

  const persistUser = useCallback((solver, unit) => {
    if (!isAuthenticated || !syncedRef.current) return;
    axios.put('/api/settings', { unit_system: unit, ...displayRef.current, solver: onlySolver(solver) }).catch(() => {});
  }, [isAuthenticated]);

  const updateUserSolver = useCallback((patch) => {
    const next = { ...userSolverRef.current, ...patch };
    userSolverRef.current = next;
    setUserSolver(next);
    writeLocalSolver(next);
    persistUser(next, unitSystemRef.current);
  }, [persistUser]);

  // Display preference changes (unit system, pressure basis, flow unit, theme) are stored with the user
  useEffect(() => {
    const key = `${unitSystem}|${pressureBasis}|${flowUnit}|${theme}`;
    if (lastUnitRef.current === key) return;
    lastUnitRef.current = key;
    persistUser(userSolver, unitSystem);
  }, [unitSystem, pressureBasis, flowUnit, theme, userSolver, persistUser]);

  // Project settings follow the open project
  useEffect(() => {
    if (!isAuthenticated || !activeProjectId) return undefined;
    let cancelled = false;
    axios.get(`/api/projects/${activeProjectId}`)
      .then(({ data }) => { if (!cancelled) setLoadedProject({ id: activeProjectId, settings: data.settings || null }); })
      .catch(() => { if (!cancelled) setLoadedProject({ id: activeProjectId, settings: null }); });
    return () => { cancelled = true; };
  }, [isAuthenticated, activeProjectId]);
  const projectSettings = isAuthenticated && activeProjectId && loadedProject.id === activeProjectId ? loadedProject.settings : null;

  /** Owner only (the server enforces it). Resolves to the saved settings, or rejects with the server error. */
  const updateProjectSettings = useCallback(async (next) => {
    const { data } = await axios.put(`/api/projects/${activeProjectId}`, { settings: next });
    setLoadedProject({ id: activeProjectId, settings: data.settings || next });
    return data.settings || next;
  }, [activeProjectId]);

  return {
    userSettings: { unit_system: unitSystem, pressure_basis: pressureBasis, flow_unit: flowUnit, theme, solver: userSolver },
    updateUserSolver,
    projectSettings,
    updateProjectSettings,
  };
}
