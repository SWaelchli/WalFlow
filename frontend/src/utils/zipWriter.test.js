import { describe, it, expect } from 'vitest';
import { crc32, createZip } from './zipWriter';
import { readZip } from '../test/zipRead';

const bytesOf = (s) => new TextEncoder().encode(s);

describe('crc32', () => {
  it.each([
    ['empty', '', 0],
    ['check value of the CRC-32 standard', '123456789', 0xcbf43926],
    ['one byte', 'a', 0xe8b7be43],
    ['a sentence', 'The quick brown fox jumps over the lazy dog', 0x414fa339],
  ])('%s', (_n, text, expected) => {
    expect(crc32(bytesOf(text))).toBe(expected);
  });
});

describe('createZip', () => {
  const binary = Uint8Array.from([0, 255, 10, 13, 128]);
  const modified = new Date(2024, 0, 15, 13, 30, 10);
  const zip = createZip([
    { name: 'a.txt', data: 'hello' },
    { name: 'données/ü-€.csv', data: binary },
    { name: 'empty.txt', data: '' },
  ], modified);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

  it('starts with a local header and ends with the end-of-central-directory record that counts the entries', () => {
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.length - 12, true)).toBe(3);
    // the central directory ends where the end record starts
    expect(view.getUint32(zip.length - 6, true) + view.getUint32(zip.length - 10, true)).toBe(zip.length - 22);
  });

  it('keeps names (non-ASCII ones flagged UTF-8), stored bytes, sizes and CRCs', () => {
    const entries = readZip(zip);
    expect(entries.map((e) => e.name)).toEqual(['a.txt', 'données/ü-€.csv', 'empty.txt']);
    entries.forEach((e) => {
      expect(e.method).toBe(0);
      expect(e.flags & 0x0800).toBe(0x0800);
      expect(e.size).toBe(e.bytes.length);
    });
    expect([...entries[0].bytes]).toEqual([...bytesOf('hello')]);
    expect([...entries[1].bytes]).toEqual([...binary]);
    expect(entries[2].size).toBe(0);
    expect(entries.map((e) => e.crc)).toEqual([0x3610a686, crc32(binary), 0]);
  });

  it('stamps the local time in MS-DOS fields', () => {
    expect(view.getUint16(10, true)).toBe((13 << 11) | (30 << 5) | 5);
    expect(view.getUint16(12, true)).toBe((44 << 9) | (1 << 5) | 15);
  });
});
