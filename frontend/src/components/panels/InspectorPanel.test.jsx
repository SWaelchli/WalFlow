import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import InspectorPanel from './InspectorPanel';
import { UnitProvider } from '../../context/UnitContext';
import { UNIT_SYSTEMS } from '../../utils/converters';

vi.mock('axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })) } }));

afterEach(cleanup);

const renderInspector = (props = {}) => render(
  <UnitProvider initialUnitSystem={UNIT_SYSTEMS.METRIC}>
    <InspectorPanel onUpdate={vi.fn()} onDelete={vi.fn()} onCollapse={vi.fn()} setActiveTab={vi.fn()} cases={[]} allNodes={[]} allEdges={[]} {...props} />
  </UnitProvider>
);

describe('inspector header', () => {
  it('Collapse inspector calls onCollapse and does not delete', () => {
    const node = { id: 'n1', type: 'tank', position: { x: 0, y: 0 }, data: { label: 'T-1' } };
    const onCollapse = vi.fn();
    const onDelete = vi.fn();
    renderInspector({ node, effectiveNode: node, onDelete, onCollapse, allNodes: [node] });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse inspector' }));
    expect(onCollapse).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('renders empty state with collapse button and no item actions when nothing is selected', () => {
    renderInspector();
    expect(screen.getByText('No item selected')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse inspector' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Setup' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Results' })).toBeNull();
  });

  it('renders multi-selection state and hides item actions even when a node is passed', () => {
    const node = { id: 'n1', type: 'tank', position: { x: 0, y: 0 }, data: { label: 'T-1' } };
    renderInspector({ node, effectiveNode: node, selectionCount: 3, allNodes: [node] });
    expect(screen.getByRole('heading', { name: '3 items selected' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse inspector' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Setup' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Results' })).toBeNull();
  });

  it('clicking the single-item title button calls onLocate with node id and kind', () => {
    const node = { id: 'n1', type: 'tank', position: { x: 0, y: 0 }, data: { label: 'T-1' } };
    const onLocate = vi.fn();
    renderInspector({ node, effectiveNode: node, onLocate, allNodes: [node] });
    fireEvent.click(screen.getByRole('button', { name: 'Locate T-1 on canvas' }));
    expect(onLocate).toHaveBeenCalledTimes(1);
    expect(onLocate).toHaveBeenCalledWith('n1', 'Node');
  });
});
