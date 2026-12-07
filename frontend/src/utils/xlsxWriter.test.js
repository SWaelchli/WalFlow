import { describe, it, expect } from 'vitest';
import { buildXlsx, numericValue, columnName, sheetNames } from './xlsxWriter';
import { readZip, zipText } from '../test/zipRead';

describe('workbook parts', () => {
  const xlsx = buildXlsx([
    { name: 'Pipes', headers: ['A'], rows: [['x']] },
    { name: 'Pipes', headers: ['B'], rows: [['y']] },
    { name: 'Cases', headers: ['C'], rows: [] },
  ]);

  it('holds the parts Excel needs, one sheet part per table', () => {
    expect(readZip(xlsx).map((e) => e.name).sort()).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml',
      'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml',
    ]);
  });

  it('lists the sheets by unique name and links each to its part', () => {
    const book = zipText(xlsx, 'xl/workbook.xml');
    expect([...book.matchAll(/<sheet name="([^"]+)" sheetId="(\d)" r:id="rId(\d)"/g)].map((m) => m.slice(1))).toEqual([
      ['Pipes', '1', '1'], ['Pipes (2)', '2', '2'], ['Cases', '3', '3'],
    ]);
    const rels = zipText(xlsx, 'xl/_rels/workbook.xml.rels');
    [1, 2, 3].forEach((i) => {
      expect(rels).toContain(`Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"`);
    });
    const types = zipText(xlsx, '[Content_Types].xml');
    [1, 2, 3].forEach((i) => expect(types).toContain(`/xl/worksheets/sheet${i}.xml`));
  });
});

describe('sheetNames', () => {
  it.each([
    ['invalid characters become spaces', ['a/b:c?'], ['a b c']],
    ['truncated to 31 characters', ['x'.repeat(40)], ['x'.repeat(31)]],
    ['empty names are numbered', ['', null, '///'], ['Sheet1', 'Sheet2', 'Sheet3']],
    ['duplicates ignore case', ['Pipes', 'pipes', 'PIPES'], ['Pipes', 'pipes (2)', 'PIPES (3)']],
    ['a suffix never pushes a long name past 31', ['y'.repeat(31), 'y'.repeat(31)], ['y'.repeat(31), `${'y'.repeat(27)} (2)`]],
    ['no apostrophe at the ends', ["'Tank'"], ['Tank']],
  ])('%s', (_n, input, expected) => {
    const out = sheetNames(input);
    expect(out).toEqual(expected);
    out.forEach((n) => expect(n.length).toBeLessThanOrEqual(31));
  });
});

describe('columnName', () => {
  it.each([[0, 'A'], [25, 'Z'], [26, 'AA'], [51, 'AZ'], [52, 'BA'], [701, 'ZZ'], [702, 'AAA']])('index %i is %s', (i, name) => {
    expect(columnName(i)).toBe(name);
  });
});

describe('numericValue', () => {
  it.each([
    [12, 12], [0, 0], ['12', 12], ['-3.5', -3.5], ['+5', 5], ['.5', 0.5], ['0.5', 0.5], ['1e3', 1000], [' 7 ', 7],
    ['007', null], ['-007', null], ['1,5', null], ['12 bar', null], ['—', null], ['', null], ['Infinity', null],
    ['1e999', null], [NaN, null], [Infinity, null], [null, null], [undefined, null], [true, null],
  ])('%j gives %j', (value, expected) => {
    expect(numericValue(value)).toBe(expected);
  });
});

describe('cells', () => {
  const sheetOf = (headers, row) => zipText(buildXlsx([{ name: 'T', headers, rows: [row] }]), 'xl/worksheets/sheet1.xml');
  const cellOf = (xml, ref) => xml.match(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>.*?</c>)`))?.[0];

  it.each([
    ['a number', 12.5, '<c r="A2"><v>12.5</v></c>'],
    ['a numeric string', '3.25', '<c r="A2"><v>3.25</v></c>'],
    ['a leading-zero code', '007', '<c r="A2" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>'],
    ['a number with a unit', '2.5 bar', '<c r="A2" t="inlineStr"><is><t xml:space="preserve">2.5 bar</t></is></c>'],
    ['a formula-like text stays text', '=1+1', '<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>'],
    ['markup characters are escaped', 'a<b & "c" \'d\'', '<c r="A2" t="inlineStr"><is><t xml:space="preserve">a&lt;b &amp; &quot;c&quot; &apos;d&apos;</t></is></c>'],
    ['control characters are dropped', 'a\u0001b', '<c r="A2" t="inlineStr"><is><t xml:space="preserve">ab</t></is></c>'],
  ])('%s', (_n, value, expected) => {
    expect(cellOf(sheetOf(['H'], [value]), 'A2')).toBe(expected);
  });

  it('a blank value writes no cell, so the next one keeps its own column letter', () => {
    const xml = sheetOf(['A', 'B', 'C'], ['', null, 'z']);
    expect(cellOf(xml, 'A2')).toBeUndefined();
    expect(cellOf(xml, 'B2')).toBeUndefined();
    expect(cellOf(xml, 'C2')).toContain('>z<');
  });

  it('a numeric header stays text and is bold', () => {
    expect(cellOf(sheetOf(['2024'], []), 'A1')).toBe('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">2024</t></is></c>');
  });
});
