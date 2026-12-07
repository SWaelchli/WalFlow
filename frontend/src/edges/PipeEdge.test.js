import { describe, it, expect } from 'vitest';
import { getHeatmapColor } from './PipeEdge';

const NEUTRAL = 'var(--color-brand-ink)';
const pipe = (stagnant) => ({
  diameter_m: 0.05,
  telemetry: {
    inlets: [{ pressure: 5e5, temperature: 330, flow_rate: 1e-3, stagnant }],
    outlets: [{ pressure: 4e5, temperature: 330, flow_rate: 1e-3 }],
  },
});

describe('getHeatmapColor for a shut-in pipe', () => {
  it.each(['pressure', 'temperature'])('is the neutral pipe colour in %s mode', (mode) => {
    expect(getHeatmapColor(pipe(true), mode)).toBe(NEUTRAL);
    expect(getHeatmapColor({ ...pipe(true), selected: true }, mode)).toBe('var(--color-primary)');
    expect(getHeatmapColor(pipe(false), mode)).toMatch(/^hsl\(/);
  });

  it.each(['volumeflow', 'velocity'])('keeps the heatmap colour in %s mode', (mode) => {
    expect(getHeatmapColor(pipe(true), mode)).toMatch(/^hsl\(/);
  });
});
