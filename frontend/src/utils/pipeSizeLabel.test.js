import { describe, it, expect } from 'vitest';
import { npsLabel, pipeSummaryText } from './pipeSizeLabel';

const CS01 = { id: 'pc-cs01', code: 'CS01', roughness_mm: 0.046, sizes: [{ dn: 50, nps: '2', od_mm: 60.3, wt_mm: 3.91, sch: 'STD' }] };

describe('npsLabel', () => {
  it.each([
    ['ASME size in inches', 50, undefined, '2"'],
    ['fractional NPS', 40, undefined, '1 1/2"'],
    ['size missing from the catalogue falls back to DN', 7, undefined, 'DN7'],
    ['DIN catalogue has no NPS', 50, 'DIN_EN_PIPE_SCHEDULES', 'DN50'],
  ])('%s', (_name, dn, std, expected) => {
    expect(npsLabel(dn, std)).toBe(expected);
  });
});

describe('pipeSummaryText', () => {
  it.each([
    ['manual standard pipe', { diameter_m: 0.05248 }, [], { size: '2"', schedule: 'STD', pipeClass: 'Custom / Manual' }],
    ['custom inner diameter has no size or schedule', { diameter_m: 0.1 }, [], { size: 'Custom ID', schedule: '', pipeClass: 'Custom / Manual' }],
    ['pipe class shows its code', { pipe_class_id: 'pc-cs01', standardDn: 50, standardSch: 'STD', diameter_m: 0.05248 }, [CS01], { size: '2"', schedule: 'STD', pipeClass: 'CS01' }],
  ])('%s', (_name, data, classes, expected) => {
    expect(pipeSummaryText(data, undefined, classes)).toEqual(expected);
  });
});
