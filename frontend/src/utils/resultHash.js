// Results are stored per case together with a hash of the inputs they were solved from.
// When the current inputs hash differently, the results are labelled as out of date.

// Fields that do not influence the solution (appearance, notes, display units, runtime callbacks).
const IGNORED_DATA_KEYS = new Set([
  'telemetry', 'onRotate', 'onChange', 'hasCaseOverrides', 'rotation', 'label',
  'title', 'text', 'fontSize',
]);
// Instrument bubbles only read results; they and the signal lines into them are not solver input
const IGNORED_NODE_TYPES = new Set(['text_bubble', 'note', 'instrument']);
const IGNORED_GLOBAL_KEYS = new Set(['unit_system']);

export const stableStringify = (value) => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).filter(k => typeof value[k] !== 'function' && value[k] !== undefined).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
};

// cyrb53: small non-cryptographic 53-bit string hash
const hashString = (str) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

const pickData = (data, ignored) => {
  const out = {};
  Object.keys(data || {}).forEach(k => { if (!ignored.has(k)) out[k] = data[k]; });
  return out;
};

// Nodes and pipes are replaced on every drag frame, selection change and measurement, while their data object stays
// the same, so the signature is cached per data object (together with the identity fields it also contains, which
// are compared on lookup); a case hash after such a change then costs one node instead of the whole diagram.
// Data objects are replaced, never mutated in place.
const nodeSignatures = new WeakMap();
const edgeSignatures = new WeakMap();
const signatureOf = (store, item, keys, build) => {
  const holder = item.data && typeof item.data === 'object' ? item.data : null;
  const cache = holder ? store.get(holder) : null;
  if (cache) {
    for (let i = 0; i < cache.keys.length; i += 1) {
      if (cache.keys[i] !== keys[i]) return signatureFresh(store, holder, keys, build, item);
    }
    return cache.sig;
  }
  return signatureFresh(store, holder, keys, build, item);
};
const signatureFresh = (store, holder, keys, build, item) => {
  const sig = stableStringify(build(item));
  if (holder) store.set(holder, { keys, sig });
  return sig;
};

/** Hash of everything the solver sees for one case: components, pipes, global settings and that case's overrides. */
export const computeCaseInputHash = ({ nodes = [], edges = [], globalSettings = {}, cases = [] }, caseId) => {
  const c = cases.find(x => x.id === caseId);
  const nodePart = nodes
    .filter(n => !IGNORED_NODE_TYPES.has(n.type))
    .map(n => signatureOf(nodeSignatures, n, [n.id, n.type], () =>[n.id, n.type, pickData(n.data, IGNORED_DATA_KEYS)]));
  const ignoredIds = new Set(nodes.filter(n => IGNORED_NODE_TYPES.has(n.type)).map(n => n.id));
  const edgePart = edges
    .filter(e => !ignoredIds.has(e.target))
    .map(e => signatureOf(edgeSignatures, e, [e.id, e.source, e.target, e.sourceHandle ?? null, e.targetHandle ?? null], () =>[e.id, e.source, e.target, e.sourceHandle ?? null, e.targetHandle ?? null, pickData(e.data, IGNORED_DATA_KEYS)]));
  const payload = [
    nodePart.join(','),
    edgePart.join(','),
    stableStringify(pickData(globalSettings, IGNORED_GLOBAL_KEYS)),
    stableStringify(c && !c.is_base ? (c.overrides || null) : null),
  ].join('|');
  return hashString(payload);
};

/** { [caseId]: hash } for every case. */
export const computeCaseInputHashes = (graph) => {
  const out = {};
  (graph.cases || []).forEach(c => { out[c.id] = computeCaseInputHash(graph, c.id); });
  return out;
};

/** A case holds results that were solved from other inputs than the current ones. */
export const isCaseResultStale = (c, currentHashes) => {
  if (!c || !(c.telemetry || c.kpis)) return false;
  return c.result_hash !== currentHashes?.[c.id];
};
