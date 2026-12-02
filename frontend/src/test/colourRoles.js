// The colour roles table of design-system/walflow/MASTER.md ("Colour Roles: Text on Background"), as token lists.
// Shared by the contrast test (designDocs.test.js) and the role guard (styleGuard.test.js), so the doc, the contrast
// check and the guard cannot drift apart.

// `-secondary` after `--color-text-primary` means `--color-text-secondary`: try the prefixes of the previous full
// token until the result is a declared token. `name*` stands for every declared token starting with `name`.
function expandCell(cell, declared) {
  const out = [];
  let previous = null;
  const problems = [];
  for (const [, raw] of cell.matchAll(/`([^`]+)`/g)) {
    if (raw.endsWith('*')) {
      const stem = raw.slice(0, -1);
      const matches = declared.filter((n) => n.startsWith(stem));
      if (matches.length === 0) problems.push(`${raw} matches no token`);
      out.push(...matches);
      continue;
    }
    let name = raw;
    if (!raw.startsWith('--')) {
      const parts = previous ? previous.split('-').slice(2) : [];   // ['color', 'text', 'primary']
      name = null;
      for (let n = parts.length; n >= 1 && !name; n -= 1) {
        const candidate = `--${parts.slice(0, n).join('-')}${raw}`;
        if (declared.includes(candidate)) name = candidate;
      }
      if (!name) { problems.push(`${raw} after ${previous} is no declared token`); continue; }
    } else {
      previous = raw;
    }
    if (!declared.includes(name)) problems.push(`${name} is not a declared token`);
    out.push(name);
  }
  return { tokens: out, problems };
}

/** `{ text, background, fill, line, problems }`: the token names of each role row of the MASTER.md table. */
export function parseColourRoles(md, declared) {
  const start = md.indexOf('### Colour Roles: Text on Background');
  if (start < 0) return { problems: ['no "Colour Roles: Text on Background" section'] };
  const section = md.slice(start, md.indexOf('\n---', start) < 0 ? undefined : md.indexOf('\n---', start));
  const roles = { problems: [] };
  for (const role of ['Text', 'Background', 'Fill', 'Line']) {
    const row = section.split(/\r?\n/).find((l) => l.startsWith(`| **${role}**`));
    if (!row) { roles.problems.push(`no ${role} row`); continue; }
    const { tokens, problems } = expandCell(row.split('|')[2], declared);
    roles[role.toLowerCase()] = tokens;
    roles.problems.push(...problems);
  }
  return roles;
}
