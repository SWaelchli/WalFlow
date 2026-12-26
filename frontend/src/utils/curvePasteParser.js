// Parser for pasted 2-column numeric tables (Excel, PDF datasheets, CSV/TSV).
// Reusable across curve editors (pump curve, valve curve).

const TOKEN_NUMERIC_RE = /^[+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Parse a single numeric token, respecting the detected decimal separator.
 * When `decimalComma` is true, '.' is treated as thousands separator and ',' as decimal.
 * When `decimalComma` is false, ',' is treated as thousands separator and '.' as decimal.
 */
function parseNumberToken(raw, decimalComma) {
  const s = raw.trim().replace(/\u00a0/g, '').replace(/\s+/g, '');
  if (!s || !TOKEN_NUMERIC_RE.test(s)) return null;

  let normalized;
  if (decimalComma) {
    // European: "1.200,5" -> "1200.5", "45,5" -> "45.5"
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',') && s.includes('.')) {
    // Mixed: infer from the rightmost separator ("1,200.5" vs "1.200,5")
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      normalized = s.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    // Single comma without dot: thousands separator if exactly 3 digits follow every comma
    if (/^[+-]?\d{1,3}(?:,\d{3})+$/.test(s)) {
      normalized = s.replace(/,/g, '');
    } else {
      normalized = s.replace(',', '.');
    }
  } else {
    normalized = s;
  }

  const val = Number(normalized);
  return Number.isFinite(val) ? val : null;
}

/** Split a line using the dominant delimiter: tab, semicolon, comma (if not decimal comma), or whitespace. */
function splitLine(line, delimiter) {
  if (delimiter === '\t') return line.split('\t').map((p) => p.trim()).filter((p) => p.length > 0);
  if (delimiter === ';') return line.split(';').map((p) => p.trim()).filter((p) => p.length > 0);
  if (delimiter === ',') return line.split(',').map((p) => p.trim()).filter((p) => p.length > 0);
  return line.trim().split(/\s+/).filter((p) => p.length > 0);
}

/**
 * Inspect non-empty lines to pick a consistent delimiter and decimal convention.
 * Distinguishes "12,5; 40,2" (semicolon + decimal comma) from "12.5, 40.2" (comma + dot decimal).
 */
function detectFormat(lines) {
  let hasTab = false;
  let hasSemicolon = false;
  let hasComma = false;
  let hasDot = false;

  for (const line of lines) {
    if (line.includes('\t')) hasTab = true;
    if (line.includes(';')) hasSemicolon = true;
    if (/\d,\d/.test(line) || /,\s/.test(line)) hasComma = true;
    if (/\d\.\d/.test(line)) hasDot = true;
  }

  if (hasTab) {
    const decimalComma = hasComma && !hasDot;
    return { delimiter: '\t', decimalComma };
  }
  if (hasSemicolon) {
    const decimalComma = hasComma && !hasDot;
    return { delimiter: ';', decimalComma };
  }

  // No tab or semicolon: check whether comma separates columns or acts as decimal separator
  if (hasComma) {
    // If lines look like "12.5, 40.2" or have comma followed by space between numbers, comma is delimiter
    const looksLikeCommaDelim = lines.some((l) => /^[+-]?\d+(?:\.\d+)?\s*,\s*[+-]?\d+(?:\.\d+)?/.test(l.trim()));
    if (looksLikeCommaDelim && hasDot) {
      return { delimiter: ',', decimalComma: false };
    }
    // If multiple spaces separate tokens that contain decimal commas (e.g. "12,5  40,2"), whitespace delimiter
    const looksLikeSpaceWithDecComma = lines.some((l) => /^[+-]?\d+,\d+\s+[+-]?\d+,\d+/.test(l.trim()));
    if (looksLikeSpaceWithDecComma) {
      return { delimiter: 'ws', decimalComma: true };
    }
    // Two integer-like parts separated by comma: "10, 50" -> comma delimiter
    const looksLikeSimpleCsv = lines.some((l) => /^[+-]?\d+\s*,\s*[+-]?\d+(?:\s*,|$)/.test(l.trim()));
    if (looksLikeSimpleCsv) {
      return { delimiter: ',', decimalComma: false };
    }
    return { delimiter: 'ws', decimalComma: true };
  }

  return { delimiter: 'ws', decimalComma: false };
}

/**
 * Parse a single user-entered decimal string (dot or comma decimal separator).
 * Returns `null` when blank, a finite number when valid, or `NaN` when unparseable.
 */
export function parseDecimalString(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  const s = String(raw).trim().replace(/\u00a0/g, '').replace(/\s+/g, '');
  if (!s) return null;
  const v = parseNumberToken(s, false);
  return v !== null && Number.isFinite(v) ? v : NaN;
}

/**
 * Parse pasted two-column numeric text.
 *
 * Returns:
 * - `rows`: array of `{ x, y }` numeric pairs
 * - `skippedHeaders`: count of non-empty non-numeric header/text rows skipped before the first numeric row
 * - `extraColumnsDropped`: max number of extra numeric columns dropped from any row
 *   (e.g. pasting Q | H | Eff | NPSHr yields `extraColumnsDropped: 2`)
 * - `errors`: array of human-readable parse error messages
 */
export function parseTwoColumnPaste(text) {
  const rows = [];
  let skippedHeaders = 0;
  let extraColumnsDropped = 0;
  const errors = [];

  if (typeof text !== 'string' || !text.trim()) {
    return { rows, skippedHeaders, extraColumnsDropped, errors };
  }

  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows, skippedHeaders, extraColumnsDropped, errors };
  }

  const { delimiter, decimalComma } = detectFormat(lines);
  let seenNumericRow = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const parts = splitLine(line, delimiter);
    const nums = [];
    let hasNonNumeric = false;

    for (const part of parts) {
      const n = parseNumberToken(part, decimalComma);
      if (n !== null) {
        nums.push(n);
      } else if (nums.length === 0) {
        hasNonNumeric = true;
      }
    }

    if (nums.length >= 2) {
      seenNumericRow = true;
      rows.push({ x: nums[0], y: nums[1] });
      const dropped = nums.length - 2;
      if (dropped > extraColumnsDropped) extraColumnsDropped = dropped;
    } else if (hasNonNumeric || nums.length === 0) {
      if (!seenNumericRow) {
        skippedHeaders += 1;
      } else {
        errors.push(`Line ${i + 1}: ignored non-numeric row ("${line}")`);
      }
    } else {
      errors.push(`Line ${i + 1}: expected at least 2 numbers ("${line}")`);
    }
  }

  return { rows, skippedHeaders, extraColumnsDropped, errors };
}

/**
 * Inspect a header line for recognizable pump curve flow/head unit tokens.
 * Returns `{ flowUnit?: 'lmin'|'m3h'|'ls'|'gpm', headUnit?: 'm'|'ft' }`.
 */
export function detectPumpHeaderUnits(headerLine) {
  const result = {};
  if (typeof headerLine !== 'string' || !headerLine.trim()) return result;

  const lower = headerLine.toLowerCase();

  if (/(?:m3\s*\/\s*h|m³\s*\/\s*h|m\^3\s*\/\s*h|m3h)/.test(lower)) {
    result.flowUnit = 'm3h';
  } else if (/(?:l\s*\/\s*min|lpm|l\/m\b)/.test(lower)) {
    result.flowUnit = 'lmin';
  } else if (/(?:l\s*\/\s*s|lps\b)/.test(lower)) {
    result.flowUnit = 'ls';
  } else if (/(?:\bgpm\b|gal\s*\/\s*min|usgpm)/.test(lower)) {
    result.flowUnit = 'gpm';
  }

  // Head unit: match standalone tokens in brackets/parens or separated by whitespace/delimiters
  if (/(?:\[\s*ft\s*\]|\(\s*ft\s*\)|\bft\b|\bfeet\b|\bfoot\b)/.test(lower)) {
    result.headUnit = 'ft';
  } else if (/(?:\[\s*m\s*\]|\(\s*m\s*\)|(?:head|h)\s*[,;\t ]+\s*m\b|\bm\s*$)/.test(lower)) {
    result.headUnit = 'm';
  }

  return result;
}
