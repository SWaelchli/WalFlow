import { FILE_FORMAT_VERSION, APP_VERSION } from '../constants';
import { DEFAULT_DRAWING_SETTINGS } from './settingsLevels';
import { DEFAULT_BASE_CASE } from '../constants/case_constants';

// Simulation results live only in memory (per case). They are never written to files, drafts, cloud
// saves or solver messages; a diagram is re-solved after loading.
export const CASE_RESULT_KEYS = ['telemetry', 'telemetry_unmitigated', 'telemetry_peak', 'kpis', 'stats', 'result_hash', '_scalingInfo'];
export const NODE_RUNTIME_KEYS = ['telemetry', 'onRotate', 'onChange', 'hasCaseOverrides'];
export const EDGE_RUNTIME_KEYS = ['telemetry'];

const omit = (obj, keys) => {
  if (!obj) return obj;
  const out = { ...obj };
  keys.forEach(k => { delete out[k]; });
  return out;
};

export const stripCaseResults = (c) => omit(c, CASE_RESULT_KEYS);
export const stripNodeRuntime = (n) => ({ ...n, data: omit(n.data, NODE_RUNTIME_KEYS) });
export const stripEdgeRuntime = (e) => ({ ...e, data: omit(e.data, EDGE_RUNTIME_KEYS) });

/** Nodes, edges and cases without results or runtime-only fields (what a file or solver message may carry). */
export const stripResults = ({ nodes = [], edges = [], cases = [] }) => ({
  nodes: nodes.map(stripNodeRuntime),
  edges: edges.map(stripEdgeRuntime),
  cases: cases.map(stripCaseResults),
});

/** Graph payload for the solver (WebSocket update/run, batch). */
export const toSolverGraph = ({ nodes, edges, globalSettings, cases, activeCaseId }) => {
  const clean = stripResults({ nodes, edges, cases });
  return {
    nodes: clean.nodes,
    edges: clean.edges,
    global_settings: globalSettings,
    cases: clean.cases,
    active_case_id: activeCaseId,
  };
};

// Only a text note has a size of its own (React Flow writes it to node.width/height); every other node sizes itself
// from its content, and a stored size would pin it. Version 11 files kept the note size in style.width/height.
const SIZED_NODE_TYPE = 'text_bubble';
const toPixels = (v) => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return isFiniteNumber(n) && n > 0 ? n : undefined;
};
export const normalizeNodeSize = (node) => {
  if (!node || typeof node !== 'object') return node;
  const { width, height, ...rest } = node;
  delete rest.positionAbsolute;
  delete rest.measured;
  if (node.type !== SIZED_NODE_TYPE) return rest;
  const { width: styleWidth, height: styleHeight, ...style } = node.style || {};
  const w = toPixels(width) ?? toPixels(styleWidth);
  const h = toPixels(height) ?? toPixels(styleHeight);
  if (w !== undefined) rest.width = w;
  if (h !== undefined) rest.height = h;
  if (node.style) rest.style = style;
  return rest;
};

/** Content of a .wlf file, a cloud save or a local draft (without results). */
export const serializeDiagram = ({ nodes, edges, globalSettings, cases, activeCaseId }, extra = {}) => {
  const clean = stripResults({ nodes, edges, cases });
  return {
    version: FILE_FORMAT_VERSION,
    app_version: APP_VERSION,
    format: 'walflow',
    created_at: new Date().toISOString(),
    active_case_id: activeCaseId,
    cases: clean.cases,
    nodes: clean.nodes.map(normalizeNodeSize),
    edges: clean.edges,
    globalSettings,
    ...extra,
  };
};

/** An empty drawing with default settings and one base case. */
export const blankDiagram = () => serializeDiagram({
  nodes: [],
  edges: [],
  globalSettings: { ...DEFAULT_DRAWING_SETTINGS },
  cases: [DEFAULT_BASE_CASE],
  activeCaseId: 'case_base',
});

/**
 * One version check for every load path (import, drop, example, cloud, project, draft).
 * Older formats are intentionally not converted. Returns an error message, or null when the file is accepted.
 */
export const checkFormatVersion = (data) => {
  const found = data && typeof data === 'object' && data.version != null ? String(data.version) : null;
  if (found === FILE_FORMAT_VERSION) return null;
  return `This file uses format ${found ?? 'unknown (no version)'}, but this version of WalFlow needs format ${FILE_FORMAT_VERSION}. `
    + 'Older files are not converted; please re-create the diagram or open it with a matching WalFlow release.';
};

const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);

const NODE_KEYS = ['id', 'type', 'position', 'positionAbsolute', 'width', 'height', 'dragging', 'data', 'style'];
const EDGE_KEYS = ['id', 'source', 'target', 'sourceHandle', 'targetHandle', 'type', 'label', 'animated', 'data', 'style'];
const SIZE_RE = /^\d+(\.\d+)?(px)?$/;
const NUMERIC_RE = /^\d+(\.\d+)?$/;
const COLOR_RE = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|var\(--[\w-]+\))$/i;
const DASH_RE = /^[\d.,\s]+$/;

const isSize = (v) => isFiniteNumber(v) || (typeof v === 'string' && SIZE_RE.test(v));
const isNumeric = (v) => isFiniteNumber(v) || (typeof v === 'string' && NUMERIC_RE.test(v));
const isDash = (v) => isFiniteNumber(v) || (typeof v === 'string' && DASH_RE.test(v));

const pickStyle = (style, rules) => {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return undefined;
  const out = {};
  Object.entries(rules).forEach(([key, ok]) => {
    if (Object.prototype.hasOwnProperty.call(style, key) && ok(style[key])) out[key] = style[key];
  });
  return out;
};

const NODE_STYLE_RULES = { width: isSize, height: isSize };
const EDGE_STYLE_RULES = {
  stroke: (v) => typeof v === 'string' && COLOR_RE.test(v),
  strokeWidth: isNumeric,
  strokeDasharray: isDash,
};

const sanitizeElement = (el, keys, styleRules) => {
  const out = {};
  if (!el || typeof el !== 'object') return out;
  keys.forEach((k) => {
    if (!Object.prototype.hasOwnProperty.call(el, k)) return;
    const v = el[k];
    if (k === 'width' || k === 'height') { if (isFiniteNumber(v)) out[k] = v; }
    else if (k === 'positionAbsolute') { if (v && isFiniteNumber(v.x) && isFiniteNumber(v.y)) out[k] = { x: v.x, y: v.y }; }
    else if (k === 'dragging' || k === 'animated') { if (typeof v === 'boolean') out[k] = v; }
    else if (k === 'label') { if (typeof v === 'string') out[k] = v; }
    else if (k === 'style') { const s = pickStyle(v, styleRules); if (s) out[k] = s; }
    else out[k] = v;
  });
  return out;
};

/**
 * Keeps only the node and pipe fields the canvas needs, so a crafted file cannot set other ReactFlow
 * props (CSS, class names, visibility). `data` passes through untouched. Returns new objects.
 */
export const sanitizeDiagramElements = ({ nodes = [], edges = [] } = {}) => ({
  nodes: nodes.map((n) => normalizeNodeSize(sanitizeElement(n, NODE_KEYS, NODE_STYLE_RULES))),
  edges: edges.map((e) => sanitizeElement(e, EDGE_KEYS, EDGE_STYLE_RULES)),
});

/**
 * Structural check of a diagram before it reaches the canvas.
 * Returns a list of problems (empty when the diagram is usable).
 */
export const validateDiagramStructure = (data, knownNodeTypes = null) => {
  const problems = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['The file is not a WalFlow diagram (expected a JSON object).'];
  }
  if (!Array.isArray(data.nodes)) problems.push('"nodes" is missing or is not a list.');
  if (!Array.isArray(data.edges)) problems.push('"edges" is missing or is not a list.');
  if (problems.length) return problems;

  const ids = new Set();
  data.nodes.forEach((n, i) => {
    const where = `Node #${i + 1}`;
    if (!n || typeof n !== 'object') { problems.push(`${where} is not an object.`); return; }
    if (typeof n.id !== 'string' || !n.id) problems.push(`${where} has no id.`);
    else if (ids.has(n.id)) problems.push(`Node id "${n.id}" appears more than once.`);
    else ids.add(n.id);
    if (typeof n.type !== 'string') problems.push(`${where} (${n.id ?? '?'}) has no type.`);
    else if (knownNodeTypes && !knownNodeTypes.has(n.type)) problems.push(`${where} (${n.id ?? '?'}) has an unknown type "${n.type}".`);
    if (!n.position || !isFiniteNumber(n.position.x) || !isFiniteNumber(n.position.y)) {
      problems.push(`${where} (${n.id ?? '?'}) has no valid position.`);
    }
    if (n.data != null && (typeof n.data !== 'object' || Array.isArray(n.data))) {
      problems.push(`${where} (${n.id ?? '?'}) has invalid data.`);
    }
  });

  data.edges.forEach((e, i) => {
    const where = `Pipe #${i + 1}`;
    if (!e || typeof e !== 'object') { problems.push(`${where} is not an object.`); return; }
    if (!ids.has(e.source)) problems.push(`${where} (${e.id ?? '?'}) starts at an unknown component "${e.source}".`);
    if (!ids.has(e.target)) problems.push(`${where} (${e.id ?? '?'}) ends at an unknown component "${e.target}".`);
  });

  if (data.cases != null && !Array.isArray(data.cases)) problems.push('"cases" is not a list.');
  if (data.globalSettings != null && (typeof data.globalSettings !== 'object' || Array.isArray(data.globalSettings))) {
    problems.push('"globalSettings" is not an object.');
  }
  return problems;
};

/**
 * Combined gate for a diagram that is about to be loaded: format version first, then structure.
 * Returns { ok: true } or { ok: false, message }.
 */
export const checkDiagramFile = (data, knownNodeTypes = null) => {
  const versionError = checkFormatVersion(data);
  if (versionError) return { ok: false, message: versionError };
  const problems = validateDiagramStructure(data, knownNodeTypes);
  if (problems.length) {
    const shown = problems.slice(0, 5).map(p => `• ${p}`).join('\n');
    const more = problems.length > 5 ? `\n…and ${problems.length - 5} more.` : '';
    return { ok: false, message: `This file cannot be loaded:\n${shown}${more}` };
  }
  return { ok: true };
};
