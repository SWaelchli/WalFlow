// Results export: the tables of the results panel for every operating case, as CSV files in a zip or as an Excel
// workbook. The table builders are pure (plain inputs, { name, headers, rows } out) and read their rows and cells
// through utils/resultRows.js, the same functions the tabs use. This module is loaded on demand.
import { buildCsv, sanitizeFileSegment } from './csvExport';
import { createZip } from './zipWriter';
import { buildXlsx } from './xlsxWriter';
import { mToFt } from './converters';
import { shutInCsvValue } from './stagnant';
import { effectiveForcedState } from './case_resolver';
import { INSTRUMENT_VARIABLES, ALARM_KEYS, instrumentUnit, effectiveBasis, convertBasis, limitToDisplay } from './instrumentReadings';
import {
  buildResultRows, casesMatrixRows, CAVITATION_TEXT, FORCED_STATE_LABELS, reliefTypeLabel, reliefRatingLabel,
  reliefResultText, reliefSummaryCells, storedBasisOf, locationText, measurementReading,
} from './resultRows';

const DASH = '—';
const ALARM_HEADERS = { alarm_ll: 'LL', alarm_l: 'L', alarm_h: 'H', alarm_hh: 'HH' };

// A missing value is shown as a dash in the panel and is an empty cell in the export
const blank = (text) => (text === DASH || text === undefined || text === null ? '' : text);

const caseId = (c) => c.id || c.case_id;
const caseHeader = (c) => `${c.name || c.case_name || ''}${c.is_base ? ' (Base)' : ''}`;
const telemetryOfCase = (c) => (type, item) => (type === 'node' ? c.telemetry?.nodes?.[item.id] : c.telemetry?.edges?.[item.id]);

/**
 * Pipes (kind 'pipes') or Equipment (kind 'equipment') table: the case name first, then the columns of the panel's list.
 * Every case gets its rows, case by case, in list order (`manualOrder`); values are read from that case's results and
 * formatted for it. input = { cases, nodes, edges, manualOrder, labels, isImperial, fmt, pipeSummary }.
 */
export function buildRowsTable(kind, input) {
  const { cases, nodes, edges, manualOrder, labels, isImperial, fmt, pipeSummary } = input;
  const isPipes = kind === 'pipes';
  const headers = ['Case', 'Type', 'Name', ...(isPipes ? ['From', 'To'] : []), `Flow [${labels.flow}]`, ...(isPipes ? [] : [`Mass Flow [${labels.massFlow}]`]), `Velocity [${labels.velocity}]`, `ΔP [${labels.pressureDiff}]`, `P Start [${labels.pressureAbs}]`, `P End [${labels.pressureAbs}]`, `Temp [${labels.temperature}]`];
  if (isPipes) headers.push('NPS / Size', 'Schedule', 'Pipe Class', `Length [${labels.length}]`);
  headers.push('Shut in');
  const rows = [];
  cases.forEach((c) => {
    const pressure = fmt.formatPressureFor(c);
    buildResultRows({ manualOrder, nodes, edges, kind: isPipes ? 'edge' : 'node', telemetryOf: telemetryOfCase(c) }).forEach((i) => {
      const flowCell = i.massFlow != null ? '' : blank(fmt.formatFlowM3s(i.flow));
      const row = [
        c.name || c.case_name || '', i.displayType, i.label, ...(isPipes ? [i.from, i.to] : []),
        flowCell, ...(isPipes ? [] : [i.massFlow != null ? blank(fmt.formatMassFlow(i.massFlow)) : '']),
        blank(fmt.formatVelocity(i.velocity)), blank(fmt.formatDiffPressure(i.dp, 3)),
        blank(pressure(i.pStart)), blank(pressure(i.pEnd)), blank(fmt.formatTemperatureK(i.temp)),
      ];
      if (isPipes) {
        const sum = pipeSummary(i.item.data);
        row.push(sum.size, sum.schedule, sum.pipeClass, isImperial ? mToFt(i.length, 2) : i.length);
      }
      // 'yes' for a fully shut-in pipe or component; a component shut in on one side names that side
      row.push(i.shutIn ? 'yes' : shutInCsvValue(telemetryOfCase(c)(i.type, i.item)));
      rows.push(row);
    });
  });
  return { name: isPipes ? 'Pipes' : 'Equipment', headers, rows };
}

/** Operating cases matrix: one row per metric, one column per case. input = { cases, fmt: { labels, ... } }. */
export function buildCasesTable({ cases, fmt }) {
  const headers = ['Performance Metric', ...cases.map(caseHeader)];
  const rows = casesMatrixRows(cases, fmt).map((r) => [
    r.label,
    ...r.cells.map((cell) => (r.kind === 'cavitation' ? blank(CAVITATION_TEXT[cell.status]) : blank(cell.text))),
  ]);
  return { name: 'Cases', headers, rows };
}

/**
 * Relief matrix: one row per relief device (its state in each case, with the result of the case), then the summary rows.
 * No relief devices in the diagram gives a table without rows. input = { cases, nodes, activeCaseId, telemetryUnmitigated,
 * labels, fmt }.
 */
export function buildReliefTable({ cases, nodes, activeCaseId, telemetryUnmitigated, labels, fmt }) {
  const devices = nodes.filter(n => n.type === 'pressure_safety_valve' || n.type === 'psv' || n.type === 'rupture_disc');
  const headers = ['Relief Equipment Tag', 'Equipment Type', 'Set / Burst Rating', ...cases.map(caseHeader)];
  if (devices.length === 0) return { name: 'Relief', headers, rows: [] };
  const deviceLabel = (id) => devices.find(d => d.id === id)?.data?.label || id;

  const rows = devices.map((dev) => [
    dev.data?.label || dev.id,
    reliefTypeLabel(dev),
    reliefRatingLabel(dev, fmt.formatPressureGauge),
    ...cases.map((c) => [
      FORCED_STATE_LABELS[effectiveForcedState(cases, nodes, caseId(c), dev.id)] || '',
      reliefResultText(c.telemetry?.relief?.devices?.[dev.id], { formatPressure: fmt.formatPressureFor(c), unit: labels.pressureAbs }),
    ].filter(Boolean).join(' | ')),
  ]);

  const summary = cases.map((c) => reliefSummaryCells(c, {
    devices, formatPressureFor: fmt.formatPressureFor, formatFlow: fmt.formatFlow, deviceLabel,
    unmitigatedTelemetry: caseId(c) === activeCaseId ? (telemetryUnmitigated || c.telemetry_unmitigated) : c.telemetry_unmitigated,
  }));
  const peakText = ({ value, note }) => (value === DASH ? (note || '') : (note ? `${value} (${note})` : value));
  const summaryRow = (label, pick) => [label, '', '', ...summary.map(s => blank(pick(s)))];
  rows.push(
    summaryRow(`Relieved system pressure [${labels.pressureAbs}]`, s => s.relieved),
    summaryRow(`Peak system pressure [${labels.pressureAbs}]`, s => peakText(s.peak)),
    summaryRow(`Unmitigated peak pressure [${labels.pressureAbs}]`, s => s.unmitigated),
    summaryRow('First relief opening', s => s.firstOpening),
    summaryRow(`Total Relief Flow [${labels.flow}]`, s => s.totalFlow),
  );
  return { name: 'Relief', headers, rows };
}

/**
 * Measurements matrix: one row per instrument with its limits and its reading in every case (the alarm state first when
 * one is reached). input = { cases, nodes, edges, telemetryMode, globalSettings, pressureBasis, atmosphericPa,
 * isImperial, flowUnit }.
 */
export function buildMeasurementsTable(input) {
  const { cases, nodes, edges, isImperial, flowUnit, pressureBasis, atmosphericPa } = input;
  const headers = ['Instrument Tag', 'Variable', 'Location', ...ALARM_KEYS.map(k => ALARM_HEADERS[k]), ...cases.map(caseHeader)];
  const rows = nodes.filter(n => n.type === 'instrument').map((inst) => {
    const data = inst.data || {};
    const variable = data.variable || 'P';
    const basis = effectiveBasis(data, pressureBasis);
    const unit = instrumentUnit(variable, basis, isImperial, flowUnit);
    return [
      data.label || inst.id,
      `${(INSTRUMENT_VARIABLES[variable] || INSTRUMENT_VARIABLES.P).name} [${unit}]`,
      locationText(inst, nodes, edges) || 'Not wired',
      ...ALARM_KEYS.map(key => limitToDisplay(variable, variable === 'P' ? convertBasis(data[key], storedBasisOf(data), basis, atmosphericPa) : data[key], isImperial, flowUnit)),
      ...cases.map((c) => {
        const r = measurementReading({ inst, c, nodes, edges, telemetryMode: input.telemetryMode, globalSettings: input.globalSettings, pressureBasis, atmosphericPa, isImperial, flowUnit });
        if (r.text === DASH) return '';
        return `${r.state ? `${r.state} ` : ''}${r.text}${r.unit && r.unit !== unit ? ` ${r.unit}` : ''}`;
      }),
    ];
  });
  return { name: 'Measurements', headers, rows };
}

/** The five tables in the order of the panel's tabs: Pipes, Equipment, Cases, Relief, Measurements. */
export function buildResultsTables(input) {
  const fmt = { ...input.fmt, labels: input.labels, isImperial: input.isImperial };
  const shared = { ...input, fmt };
  return [
    buildRowsTable('pipes', shared),
    buildRowsTable('equipment', shared),
    buildCasesTable(shared),
    buildReliefTable(shared),
    buildMeasurementsTable(shared),
  ];
}

/** Zip of one CSV file per table (pipes.csv, equipment.csv, ...), as bytes. */
export function buildCsvZip(tables, modified) {
  return createZip(tables.map(t => ({ name: `${t.name.toLowerCase()}.csv`, data: buildCsv(t.headers, t.rows) })), modified);
}

/** `walflow_export_<project>.<ext>`; without a usable project name `walflow_export.<ext>`. */
export function buildExportFileName(projectName, ext) {
  const segment = sanitizeFileSegment(projectName);
  return segment ? `walflow_export_${segment}.${ext}` : `walflow_export.${ext}`;
}

const MIME = {
  zip: 'application/zip',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function download(bytes, fileName, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  link.click();
  URL.revokeObjectURL(url);
}

/** Builds the tables and downloads them: format 'zip' (CSV files) or 'xlsx'. */
export function exportResults(format, input, projectName) {
  const tables = buildResultsTables(input);
  const bytes = format === 'xlsx' ? buildXlsx(tables) : buildCsvZip(tables);
  download(bytes, buildExportFileName(projectName, format), MIME[format]);
}
