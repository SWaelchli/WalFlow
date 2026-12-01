import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

// Writes third-party-licenses.txt next to the built app: the name, version, licence and licence text of every npm
// package that ends up in the bundle. MIT, ISC, BSD and similar licences require their notice to go with every copy.

export const LICENSE_FILE_NAME = 'third-party-licenses.txt';

const LICENSE_FILE_RE = /^(licen[cs]e|copying|notice)([.-][\w.-]+)?$/i;

const HEADER = `WälFlow third-party software notices

WälFlow is licensed under the PolyForm Noncommercial License 1.0.0. That licence covers only WälFlow's own code.
The components listed below are bundled with WälFlow and remain under their own licences, which are reproduced here.
`;

/** Package root directory and name for a module path inside node_modules, or null for app code. */
export function packageOf(moduleId) {
  const file = moduleId.replace(/^\0/, '').split('?')[0].replace(/\\/g, '/');
  const marker = '/node_modules/';
  const at = file.lastIndexOf(marker);
  if (at < 0) return null;
  const rest = file.slice(at + marker.length).split('/');
  const name = rest[0].startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0];
  if (!name || name.startsWith('.')) return null;
  return { name, dir: `${file.slice(0, at + marker.length)}${name}` };
}

function readPackage(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const license = typeof meta.license === 'string' ? meta.license
    : meta.license?.type || (Array.isArray(meta.licenses) ? meta.licenses.map((l) => l.type || l).join(' OR ') : 'UNKNOWN');
  const texts = fs.readdirSync(dir)
    .filter((f) => LICENSE_FILE_RE.test(f) && fs.statSync(path.join(dir, f)).isFile())
    .sort()
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').trim());
  return { name: meta.name, version: meta.version, license, texts };
}

/** The notice text for a list of package directories. */
export function buildNotice(dirs) {
  const seen = new Map();
  [...dirs].forEach((dir) => {
    const pkg = readPackage(dir);
    const key = `${pkg.name}@${pkg.version}`;
    if (!seen.has(key)) seen.set(key, pkg);
  });
  const pkgs = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  const rule = '-'.repeat(80);
  const body = pkgs.map((p) => [
    rule,
    `${p.name} ${p.version}`,
    `License: ${p.license}`,
    '',
    p.texts.length ? p.texts.join('\n\n') : '(The package ships no licence file; its package.json states the licence above.)',
  ].join('\n'));
  return `${HEADER}\n${pkgs.length} components:\n${pkgs.map((p) => `  ${p.name} ${p.version} (${p.license})`).join('\n')}\n\n${body.join('\n\n')}\n`;
}

/** Package directories of the runtime dependencies in package.json and everything they depend on (dev server only). */
function dependencyDirs(root) {
  const dirs = new Set();
  const visit = (name, fromDir) => {
    let dir = fromDir;
    while (dir && !fs.existsSync(path.join(dir, 'node_modules', name, 'package.json'))) {
      const up = path.dirname(dir);
      dir = up === dir ? null : up;
    }
    if (!dir) return;
    const pkgDir = path.join(dir, 'node_modules', name);
    if (dirs.has(pkgDir)) return;
    dirs.add(pkgDir);
    const meta = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
    Object.keys(meta.dependencies || {}).forEach((dep) => visit(dep, pkgDir));
  };
  const app = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  Object.keys(app.dependencies || {}).forEach((dep) => visit(dep, root));
  return dirs;
}

/**
 * Vite plugin: adds third-party-licenses.txt to the build output (packages in the bundle). The dev server answers the
 * same path with the runtime dependencies of package.json, as there is no bundle yet.
 */
export default function thirdPartyLicenses() {
  let root = process.cwd();
  return {
    name: 'walflow-third-party-licenses',
    configResolved(config) { root = config.root; },
    configureServer(server) {
      server.middlewares.use(`/${LICENSE_FILE_NAME}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(buildNotice(dependencyDirs(root)));
      });
    },
    generateBundle() {
      const dirs = new Set();
      for (const id of this.getModuleIds()) {
        const pkg = packageOf(id);
        if (pkg && fs.existsSync(path.join(pkg.dir, 'package.json'))) dirs.add(pkg.dir);
      }
      this.emitFile({ type: 'asset', fileName: LICENSE_FILE_NAME, source: buildNotice(dirs) });
    },
  };
}
