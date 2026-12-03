import { useState, useCallback } from 'react';
import { askName } from '../utils/dialogs';
import { DEFAULT_BASE_CASE } from '../constants/case_constants';
import { updateCaseTelemetry, clearCaseTelemetry, updateCaseOverride, removeCaseOverride, duplicateCase } from '../utils/case_resolver';

/** Operating cases: list, active case, edits, overrides, and where solver results are stored. */
export function useOperatingCases({ nodes }) {
  // Operating Case Manager State
  const [cases, setCases] = useState([DEFAULT_BASE_CASE]);
  const [activeCaseId, setActiveCaseId] = useState('case_base');
  const [showReliefScenarios, setShowReliefScenarios] = useState(false);

  const handleAddCase = useCallback(async () => {
    const currentActiveCase = cases.find(c => c.id === activeCaseId) || cases[0] || DEFAULT_BASE_CASE;
    const name = await askName({
      title: 'New operating case',
      label: `Name (copies the settings of "${currentActiveCase.name}")`,
      initial: `Case ${cases.length + 1}`,
      confirmLabel: 'Create case',
    });
    if (!name) return;
    const newCase = duplicateCase(currentActiveCase, name);
    setCases(prev => [...prev, newCase]);
    setActiveCaseId(newCase.id);
  }, [cases, activeCaseId]);

  const handleRenameCase = useCallback((caseId, newName) => {
    setCases(prev => prev.map(c => c.id === caseId ? { ...c, name: newName } : c));
  }, []);

  const handleDeleteCase = useCallback((caseId) => {
    // The follow-up (new active case) is decided here, not inside the state updater
    const remaining = cases.filter(c => c.id !== caseId);
    setCases(remaining);
    if (activeCaseId === caseId) setActiveCaseId(remaining[0]?.id || 'case_base');
  }, [cases, activeCaseId]);

  const handleReorderCases = useCallback((fromIdx, toIdx) => {
    setCases(prev => {
      if (fromIdx <= 0 || toIdx <= 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const newCases = [...prev];
      const [moved] = newCases.splice(fromIdx, 1);
      newCases.splice(toIdx, 0, moved);
      return newCases;
    });
  }, []);

  const handleResetCaseOverride = useCallback((nodeId, propKey) => {
    setCases(prev => removeCaseOverride(prev, activeCaseId, nodeId, propKey));
  }, [activeCaseId]);

  const handleSetCaseOverride = useCallback((caseId, nodeId, propKey, value) => {
    const nodeObj = nodes.find(n => n.id === nodeId);
    const baseValue = nodeObj?.data?.[propKey];
    setCases(prev => updateCaseOverride(prev, caseId, nodeId, propKey, value, baseValue));
  }, [nodes]);

  const [batchStats, setBatchStats] = useState(null);

  // Outcome of the last run of each case, { [caseId]: { stats, at } }, for the status bar of the active case
  const [caseRuns, setCaseRuns] = useState({});
  const recordCaseRun = useCallback((caseId, stats) => {
    setCaseRuns(prev => ({ ...prev, [caseId]: { stats, at: new Date() } }));
  }, []);
  const resetCaseRuns = useCallback(() => {
    setCaseRuns({});
    setBatchStats(null);
  }, []);

  // Results from the solver (single run) and from the batch solve; stats are the solver statistics of that run
  const handleUpdateCaseTelemetry = useCallback((targetCaseId, telemetry, kpis, telemetryUnmitigated, telemetryPeak, resultHash, stats = null) => {
    setCases(prev => updateCaseTelemetry(prev, targetCaseId, telemetry, kpis, telemetryUnmitigated, telemetryPeak, resultHash));
    recordCaseRun(targetCaseId, stats || {});
  }, [recordCaseRun]);

  // A failed run: the case shows no results instead of the previous run's numbers, and remembers the failure
  const handleClearCaseTelemetry = useCallback((targetCaseId, error = null) => {
    setCases(prev => clearCaseTelemetry(prev, targetCaseId));
    recordCaseRun(targetCaseId, { success: false, error: error || 'The solver could not find a solution.' });
  }, [recordCaseRun]);

  // inputHashes: { caseId: hash } of the inputs the batch was sent with
  const handleBatchResultsTelemetry = useCallback((batchResults, inputHashes = {}) => {
    // A case that failed in the batch shows no results instead of its previous numbers
    const failedIds = batchResults.filter(b => b.status === 'error').map(b => b.case_id);
    setCases(prev => failedIds.reduce(clearCaseTelemetry, prev).map(c => {
      const match = batchResults.find(b => b.case_id === c.id);
      return (match && (match.telemetry || match.kpis))
        ? { 
            ...c, 
            telemetry: match.telemetry || c.telemetry, 
            telemetry_unmitigated: match.telemetry_unmitigated || c.telemetry_unmitigated,
            telemetry_peak: match.telemetry ? (match.telemetry_peak ?? null) : (c.telemetry_peak ?? null),
            kpis: match.kpis || c.kpis,
            result_hash: match.telemetry ? inputHashes[c.id] : c.result_hash
          } 
        : c;
    }));

    // The status bar follows the active case: each solved case gets its stats and time, a failed one its reason
    const at = new Date();
    setCaseRuns(prev => {
      const next = { ...prev };
      batchResults.forEach(r => {
        next[r.case_id] = {
          stats: r.status === 'error'
            ? { success: false, error: r.error_message || 'The solver could not find a solution.' }
            : (r.stats || {}),
          at,
        };
      });
      return next;
    });

    if (batchResults) {
      setBatchStats(batchResults.map(r => ({
        case_id: r.case_id,
        case_name: r.case_name,
        status: r.status,
        error_message: r.error_message,
        ...(r.stats || {})
      })));
    }
  }, []);

  return {
    cases, setCases, activeCaseId, setActiveCaseId, showReliefScenarios, setShowReliefScenarios,
    handleAddCase, handleRenameCase, handleDeleteCase, handleReorderCases, handleResetCaseOverride, handleSetCaseOverride,
    handleUpdateCaseTelemetry, handleClearCaseTelemetry, batchStats, handleBatchResultsTelemetry,
    caseRuns, resetCaseRuns,
  };
}

export default useOperatingCases;
