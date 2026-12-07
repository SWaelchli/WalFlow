import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import BaseNode from './BaseNode';

afterEach(cleanup);

const on = { stagnant: true };
const renderNode = (telemetry) => render(
  <ReactFlowProvider>
    <BaseNode id="n" selected={false} data={{ label: 'N', telemetry }}><div /></BaseNode>
  </ReactFlowProvider>
);

describe('SHUT IN badge on the canvas node', () => {
  it.each([
    ['fully shut in', { inlets: [on], outlets: [on] }, true],
    ['fully shut in, ports shape', { ports: [on, on] }, true],
    ['only one side shut in', { inlets: [on], outlets: [{}] }, false],
    ['not shut in', { inlets: [{}], outlets: [{}] }, false],
    ['no results', undefined, false],
  ])('%s', (_n, telemetry, shown) => {
    renderNode(telemetry);
    expect(screen.queryByText('SHUT IN') !== null).toBe(shown);
  });
});
