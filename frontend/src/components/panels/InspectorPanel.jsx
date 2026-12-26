import React from 'react';
import { confirmDialog } from '../../utils/dialogs';
import SetupPanel from './SetupPanel';
import ResultsPanel from '../details/ResultsPanel';
import { TrashIcon, CaseIcon, CaretRightIcon, InspectorPaneIcon } from '../symbols/IconLibrary';
import { componentLabel } from '../../constants/componentLabels';

export default function InspectorPanel({
  node,
  edge,
  effectiveNode,
  effectiveEdge,
  selectionCount = 0,
  onLocate,
  onUpdate,
  onUpdateEdge,
  onDelete,
  onDeleteEdge,
  onCollapse,
  heatmapActive,
  cases,
  activeCaseId,
  onResetCaseOverride,
  allNodes,
  allEdges,
  unmitigatedTelemetry,
  availablePipeClasses = [],
  catalogPipeClasses = [],
  projectRulesLoaded = true,
  allowCustomPipes = true,
  activeTab = 'setup',
  setActiveTab
}) {
  const collapseButton = (
    <button
      type="button"
      className="icon-btn"
      aria-label="Collapse inspector"
      title="Collapse inspector"
      onClick={onCollapse}
    >
      <CaretRightIcon size={14} />
    </button>
  );

  // State 1: Multiple items selected on the canvas
  if (selectionCount > 1) {
    return (
      <div className="inspector">
        <div className="inspector-header">
          <div className="inspector-title">
            <h3 className="inspector-name">{selectionCount} items selected</h3>
            <span className="inspector-type">Multiple selection</span>
          </div>
          {collapseButton}
        </div>
        <div className="inspector-body">
          <div className="inspector-empty">
            <InspectorPaneIcon size={24} />
            <strong className="inspector-empty-title">Multiple items selected</strong>
            <p>Select a single component or pipe to inspect its setup and results. Use Edit commands or Delete to act on all selected items.</p>
          </div>
        </div>
      </div>
    );
  }

  const isNode = !!node;
  const item = node || edge;

  // State 2: Nothing inspected
  if (!item) {
    return (
      <div className="inspector">
        <div className="inspector-header">
          <div className="inspector-title">
            <h3 className="inspector-name">Inspector</h3>
          </div>
          {collapseButton}
        </div>
        <div className="inspector-body">
          <div className="inspector-empty">
            <InspectorPaneIcon size={24} />
            <strong className="inspector-empty-title">No item selected</strong>
            <p>Click a component or pipe on the canvas to view its setup and results.</p>
          </div>
        </div>
      </div>
    );
  }

  // State 3: Single inspected item
  const id = item.id;
  const type = item.type;
  const data = item.data || {};

  const label = isNode
    ? (data.label || type.toUpperCase().replace('_', ' '))
    : (data.label && !String(data.label).startsWith('reactflow__edge-') ? data.label : 'Pipe');
  const typeText = componentLabel(type, { isEdge: !isNode });

  const handleDelete = async () => {
    const itemLabel = isNode ? (data.label || `node ${type}`) : (label || 'connection');
    const ok = await confirmDialog({
      title: isNode ? 'Delete component?' : 'Delete pipe?',
      message: `Delete ${itemLabel}?`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    if (isNode) onDelete(id);
    else onDeleteEdge(id);
  };

  return (
    <div className="inspector">
      <div className="inspector-header">
        {onLocate ? (
          <button
            type="button"
            className="inspector-title inspector-title-btn"
            title="Locate on canvas"
            aria-label={`Locate ${label} on canvas`}
            onClick={() => onLocate(id, isNode ? 'Node' : 'Connection')}
          >
            <h3 className="inspector-name" title={label}>{label}</h3>
            <span className="inspector-type">{typeText}</span>
          </button>
        ) : (
          <div className="inspector-title">
            <h3 className="inspector-name" title={label}>{label}</h3>
            <span className="inspector-type">{typeText}</span>
          </div>
        )}
        <button
          type="button"
          onClick={handleDelete}
          className="btn-danger-ghost btn-compact inspector-delete"
        >
          <TrashIcon size={12} />
          Delete
        </button>
        {collapseButton}
      </div>

      <div className="inspector-tabs">
        <button
          type="button"
          onClick={() => setActiveTab('setup')}
          className={`inspector-tab${activeTab === 'setup' ? ' active' : ''}`}
        >
          <CaseIcon size={12} />
          Setup
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('results')}
          className={`inspector-tab${activeTab === 'results' ? ' active' : ''}`}
        >
          Results
        </button>
      </div>

      <div className="inspector-body">
        {activeTab === 'setup' ? (
          <SetupPanel
            node={node}
            edge={edge}
            onUpdate={onUpdate}
            onUpdateEdge={onUpdateEdge}
            onDelete={onDelete}
            onDeleteEdge={onDeleteEdge}
            heatmapActive={heatmapActive}
            cases={cases}
            activeCaseId={activeCaseId}
            onResetCaseOverride={onResetCaseOverride}
            availablePipeClasses={availablePipeClasses}
            catalogPipeClasses={catalogPipeClasses}
            projectRulesLoaded={projectRulesLoaded}
            allowCustomPipes={allowCustomPipes}
            allNodes={allNodes}
            allEdges={allEdges}
            inline={true}
          />
        ) : (
          <ResultsPanel
            selectedNode={effectiveNode}
            selectedEdge={effectiveEdge}
            allNodes={allNodes}
            allEdges={allEdges}
            unmitigatedTelemetry={unmitigatedTelemetry}
          />
        )}
      </div>
    </div>
  );
}
