import { describe, it, expect } from 'vitest';
import { parseTwoColumnPaste, detectPumpHeaderUnits, parseDecimalString } from './curvePasteParser';

describe('parseDecimalString', () => {
  it.each([
    ['10.05', 10.05],
    ['77,8', 77.8],
    ['1,200.5', 1200.5],
    ['1.200,5', 1200.5],
    ['', null],
    ['   ', null],
  ])('parses %j as %j', (raw, expected) => {
    expect(parseDecimalString(raw)).toBe(expected);
  });

  it('returns NaN for unparseable text', () => {
    expect(Number.isNaN(parseDecimalString('abc'))).toBe(true);
  });
});

describe('parseTwoColumnPaste', () => {
  it.each([
    ['tab', '0\t77.8\n10\t74.5\n20\t68.0', [{ x: 0, y: 77.8 }, { x: 10, y: 74.5 }, { x: 20, y: 68 }]],
    ['semicolon', '0;77.8\n10;74.5\n20;68.0', [{ x: 0, y: 77.8 }, { x: 10, y: 74.5 }, { x: 20, y: 68 }]],
    ['comma', '0, 77.8\n10, 74.5\n20, 68.0', [{ x: 0, y: 77.8 }, { x: 10, y: 74.5 }, { x: 20, y: 68 }]],
    ['multi-space', '0   77.8\n10   74.5\n20   68.0', [{ x: 0, y: 77.8 }, { x: 10, y: 74.5 }, { x: 20, y: 68 }]],
    ['european decimal comma with semicolon', '12,5; 48,2\n25,0; 41,7', [{ x: 12.5, y: 48.2 }, { x: 25, y: 41.7 }]],
    ['european decimal comma with spaces', '12,5  48,2\n25,0  41,7', [{ x: 12.5, y: 48.2 }, { x: 25, y: 41.7 }]],
    ['thousands comma with tab', '1,200.5\t45.0\n2,400.0\t32.5', [{ x: 1200.5, y: 45 }, { x: 2400, y: 32.5 }]],
  ])('parses %s delimited values', (_name, input, expected) => {
    const res = parseTwoColumnPaste(input);
    expect(res.errors).toEqual([]);
    expect(res.rows).toEqual(expected);
  });

  it('skips non-numeric header lines and drops extra vendor table columns', () => {
    const text = [
      'Flow (m3/h)\tHead (m)\tEff (%)\tNPSHr (m)',
      '0\t77.8\t0\t1.5',
      '20\t68.0\t71.2\t2.1',
      '30\t59.1\t76.0\t2.8',
    ].join('\n');
    const res = parseTwoColumnPaste(text);
    expect(res.errors).toEqual([]);
    expect(res.skippedHeaders).toBe(1);
    expect(res.extraColumnsDropped).toBe(2);
    expect(res.rows).toEqual([
      { x: 0, y: 77.8 },
      { x: 20, y: 68.0 },
      { x: 30, y: 59.1 },
    ]);
  });

  it('returns empty rows for blank input and reports malformed single-number rows', () => {
    expect(parseTwoColumnPaste('   \n\t  ')).toEqual({
      rows: [], skippedHeaders: 0, extraColumnsDropped: 0, errors: [],
    });
    const res = parseTwoColumnPaste('10\t50\n25\n30\t35');
    expect(res.rows).toEqual([{ x: 10, y: 50 }, { x: 30, y: 35 }]);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toMatch(/Line 2/);
  });

  it('reports a mid-table non-numeric row as an error instead of a skipped header', () => {
    const res = parseTwoColumnPaste('Flow\tHead\n0\t77.8\nbad line\n20\t68.0');
    expect(res.skippedHeaders).toBe(1);
    expect(res.rows).toEqual([{ x: 0, y: 77.8 }, { x: 20, y: 68.0 }]);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toMatch(/Line 3.*bad line/);
  });
});

describe('detectPumpHeaderUnits', () => {
  it.each([
    ['Flow [m³/h]\tHead [m]', { flowUnit: 'm3h', headUnit: 'm' }],
    ['Q (m3/h); H (ft); Eff (%)', { flowUnit: 'm3h', headUnit: 'ft' }],
    ['Flow L/min, Head (m)', { flowUnit: 'lmin', headUnit: 'm' }],
    ['Flow [L/s] Head [ft]', { flowUnit: 'ls', headUnit: 'ft' }],
    ['GPM\tfeet', { flowUnit: 'gpm', headUnit: 'ft' }],
    ['', {}],
  ])('detects units from %j', (header, expected) => {
    expect(detectPumpHeaderUnits(header)).toEqual(expected);
  });
});
