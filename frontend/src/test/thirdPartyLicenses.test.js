// @vitest-environment node
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { LICENSE_FILE_NAME, packageOf, buildNotice } from '../../build/thirdPartyLicenses.js';

describe('third-party licence plugin', () => {
  it('writes the file the About link points to', () => {
    expect(LICENSE_FILE_NAME).toBe('third-party-licenses.txt');
  });

  it.each([
    ['plain_posix', '/app/node_modules/classcat/src/index.js', { name: 'classcat', dir: '/app/node_modules/classcat' }],
    ['scoped', '/app/node_modules/@xyflow/react/dist/esm/index.js', { name: '@xyflow/react', dir: '/app/node_modules/@xyflow/react' }],
    [
      'nested_node_modules_takes_innermost',
      '/app/node_modules/@xyflow/react/node_modules/zustand/esm/index.mjs',
      { name: 'zustand', dir: '/app/node_modules/@xyflow/react/node_modules/zustand' },
    ],
    [
      'windows_backslashes',
      'C:\\app\\node_modules\\@xyflow\\react\\dist\\index.js',
      { name: '@xyflow/react', dir: 'C:/app/node_modules/@xyflow/react' },
    ],
    ['query_and_null_prefix', '\0/app/node_modules/react/index.js?commonjs-proxy', { name: 'react', dir: '/app/node_modules/react' }],
    ['app_code', '/app/src/App.jsx', null],
    ['vite_cache_dir', '/app/node_modules/.vite/deps/x.js', null],
  ])('packageOf %s', (_id, moduleId, expected) => {
    expect(packageOf(moduleId)).toEqual(expected);
  });

  it('notice of a real package holds name, version, licence and licence text', () => {
    const dir = fileURLToPath(new URL('../../node_modules/classcat', import.meta.url));
    const meta = JSON.parse(fs.readFileSync(`${dir}/package.json`, 'utf8'));
    const notice = buildNotice([dir]);
    expect(notice).toContain(`classcat ${meta.version}`);
    expect(notice).toContain('License: MIT');
    expect(notice).toContain('Permission is hereby granted');
  });
});
