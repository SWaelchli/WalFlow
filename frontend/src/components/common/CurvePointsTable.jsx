import React, { useRef, useState, useEffect } from 'react';
import { ClipboardIcon, PlusIcon, SortIcon, CrossIcon } from '../symbols/IconLibrary';
import { parseDecimalString } from '../../utils/curvePasteParser';

const serializeRows = (rows) => JSON.stringify(
  (rows || []).map((r) => [r?.x ?? '', r?.y ?? ''])
);

const isInvalidCell = (raw) => {
  if (raw === '' || raw === null || raw === undefined) return false;
  return Number.isNaN(parseDecimalString(raw));
};

/**
 * Compact editable 2-column table for curve datasheet points (reusable across Pump & Valve curves).
 * Maintains local string drafts so typing (including dot/comma decimals) is never clobbered mid-edit.
 */
export default function CurvePointsTable({
  rows = [],
  onChangeRows,
  xLabel = 'X',
  yLabel = 'Y',
  xUnitOptions = [],
  yUnitOptions = [],
  selectedXUnit,
  selectedYUnit,
  onXUnitChange,
  onYUnitChange,
  onPasteRows,
  onSort,
  onClear,
  isUnsorted = false,
  errors = [],
  warnings = [],
  pasteNotice = null,
  addLabel = 'Add point',
  disabled = false,
}) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const incomingKey = serializeRows(rows);
  const [lastSyncedKey, setLastSyncedKey] = useState(incomingKey);
  const [draftRows, setDraftRows] = useState(() => rows.map((r) => ({ x: String(r?.x ?? ''), y: String(r?.y ?? '') })));

  // Sync local drafts when parent rows change externally (render-time pattern avoids setState-in-effect)
  if (incomingKey !== lastSyncedKey) {
    setLastSyncedKey(incomingKey);
    setDraftRows(rows.map((r) => ({ x: String(r?.x ?? ''), y: String(r?.y ?? '') })));
  }

  const focusTargetRef = useRef(null);
  const xInputRefs = useRef([]);
  const yInputRefs = useRef([]);
  const pasteTextareaRef = useRef(null);

  useEffect(() => {
    const target = focusTargetRef.current;
    if (!target) return;
    const refArr = target.col === 'y' ? yInputRefs.current : xInputRefs.current;
    const el = refArr[target.idx];
    if (el) {
      el.focus();
      el.select?.();
      focusTargetRef.current = null;
    }
  }, [draftRows.length]);

  useEffect(() => {
    if (pasteOpen && pasteTextareaRef.current) {
      pasteTextareaRef.current.focus();
    }
  }, [pasteOpen]);

  const commitRows = (nextRows) => {
    const nextKey = serializeRows(nextRows);
    setLastSyncedKey(nextKey);
    setDraftRows(nextRows);
    onChangeRows?.(nextRows);
  };

  const commitIfDirty = (nextRows = draftRows) => {
    const nextKey = serializeRows(nextRows);
    if (nextKey !== lastSyncedKey) {
      commitRows(nextRows);
    }
  };

  const handleCellChange = (idx, key, val) => {
    setDraftRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [key]: val } : r)));
  };

  const handleRemove = (idx) => {
    const next = draftRows.filter((_, i) => i !== idx);
    commitRows(next);
  };

  const handleAdd = (focusNew = true) => {
    const next = [...draftRows, { x: '', y: '' }];
    if (focusNew) focusTargetRef.current = { idx: next.length - 1, col: 'x' };
    commitRows(next);
  };

  const handleKeyDownX = (idx, e) => {
    if (e.key === 'Enter' && !disabled) {
      e.preventDefault();
      e.stopPropagation();
      commitIfDirty();
      const yEl = yInputRefs.current[idx];
      if (yEl) {
        yEl.focus();
        yEl.select?.();
      }
    }
  };

  const handleKeyDownY = (idx, e) => {
    if (e.key === 'Enter' && !disabled) {
      e.preventDefault();
      e.stopPropagation();
      if (idx < draftRows.length - 1) {
        commitIfDirty();
        const nextX = xInputRefs.current[idx + 1];
        if (nextX) {
          nextX.focus();
          nextX.select?.();
        }
      } else {
        const next = [...draftRows, { x: '', y: '' }];
        focusTargetRef.current = { idx: next.length - 1, col: 'x' };
        commitRows(next);
      }
    }
  };

  const handleInputPaste = (e) => {
    if (!onPasteRows || disabled) return;
    const text = e.clipboardData?.getData('text/plain') || '';
    if (/[\t;\n]/.test(text)) {
      e.preventDefault();
      onPasteRows(text);
    }
  };

  const handlePasteButton = async () => {
    if (!onPasteRows || disabled) return;
    if (navigator.clipboard?.readText) {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          const applied = onPasteRows(text);
          if (applied === true) {
            setPasteOpen(false);
            setPasteText('');
            return;
          }
        }
      } catch {
        // Fall through to inline paste box when clipboard permission is unavailable
      }
    }
    setPasteOpen(true);
  };

  const handleApplyPaste = () => {
    if (pasteText.trim() && onPasteRows) {
      onPasteRows(pasteText);
    }
    setPasteText('');
    setPasteOpen(false);
  };

  const handlePasteKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setPasteText('');
      setPasteOpen(false);
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (pasteText.trim()) handleApplyPaste();
    }
  };

  const allBlank = draftRows.length === 0
    || draftRows.every((r) => !String(r.x ?? '').trim() && !String(r.y ?? '').trim());

  return (
    <div className="curve-points-editor">
      <div className="curve-points-toolbar">
        {onPasteRows && (
          <button
            type="button"
            className="btn-secondary btn-compact"
            onClick={handlePasteButton}
            disabled={disabled}
            title="Paste two columns from a spreadsheet or datasheet"
          >
            <ClipboardIcon size={12} />
            Paste
          </button>
        )}
        <button
          type="button"
          className="btn-secondary btn-compact"
          onClick={() => handleAdd(true)}
          disabled={disabled}
        >
          <PlusIcon size={12} />
          {addLabel}
        </button>
        {onSort && (
          <button
            type="button"
            className={`btn-secondary btn-compact${isUnsorted ? ' curve-points-sort-active' : ''}`}
            onClick={() => { commitIfDirty(); onSort(); }}
            disabled={disabled || draftRows.length < 2}
            title="Sort points by ascending flow"
          >
            <SortIcon size={12} />
            Sort
          </button>
        )}
        {onClear && (
          <button
            type="button"
            className="btn-secondary btn-compact"
            onClick={onClear}
            disabled={disabled || allBlank}
            title="Clear all points"
          >
            Clear
          </button>
        )}
      </div>

      {isUnsorted && (
        <div className="curve-points-warning" role="status">
          Points are out of order — click Sort.
        </div>
      )}

      {pasteOpen && (
        <div className="curve-points-paste-box">
          <textarea
            ref={pasteTextareaRef}
            className="curve-points-paste-textarea"
            rows={4}
            placeholder={`Paste two columns (${xLabel}, ${yLabel}) from Excel or a datasheet…`}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            onKeyDown={handlePasteKeyDown}
            aria-label="Paste curve points"
          />
          <div className="curve-points-paste-actions">
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick={() => { setPasteText(''); setPasteOpen(false); }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary btn-compact"
              onClick={handleApplyPaste}
              disabled={!pasteText.trim()}
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {pasteNotice && (
        <div className="curve-points-notice" role="status">
          {pasteNotice}
        </div>
      )}

      <div className="curve-points-table-wrap">
        <table className="curve-points-table">
          <thead>
            <tr>
              <th scope="col">
                <div className="curve-points-col-head">
                  <span>{xLabel}</span>
                  {xUnitOptions.length > 0 && (
                    <select
                      className="curve-points-unit-select"
                      aria-label={`${xLabel} unit`}
                      value={selectedXUnit}
                      onChange={(e) => { commitIfDirty(); onXUnitChange?.(e.target.value); }}
                      disabled={disabled}
                    >
                      {xUnitOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  )}
                </div>
              </th>
              <th scope="col">
                <div className="curve-points-col-head">
                  <span>{yLabel}</span>
                  {yUnitOptions.length > 0 && (
                    <select
                      className="curve-points-unit-select"
                      aria-label={`${yLabel} unit`}
                      value={selectedYUnit}
                      onChange={(e) => { commitIfDirty(); onYUnitChange?.(e.target.value); }}
                      disabled={disabled}
                    >
                      {yUnitOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  )}
                </div>
              </th>
              <th scope="col" className="curve-points-actions-col" aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {draftRows.map((row, idx) => {
              const xBad = isInvalidCell(row.x);
              const yBad = isInvalidCell(row.y);
              return (
                <tr key={idx}>
                  <td>
                    <input
                      ref={(el) => { xInputRefs.current[idx] = el; }}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className={`curve-points-input${xBad ? ' curve-points-input-invalid' : ''}`}
                      aria-label={`${xLabel} point ${idx + 1}`}
                      aria-invalid={xBad || undefined}
                      value={row.x}
                      onChange={(e) => handleCellChange(idx, 'x', e.target.value)}
                      onBlur={() => commitIfDirty()}
                      onKeyDown={(e) => handleKeyDownX(idx, e)}
                      onPaste={handleInputPaste}
                      disabled={disabled}
                    />
                  </td>
                  <td>
                    <input
                      ref={(el) => { yInputRefs.current[idx] = el; }}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className={`curve-points-input${yBad ? ' curve-points-input-invalid' : ''}`}
                      aria-label={`${yLabel} point ${idx + 1}`}
                      aria-invalid={yBad || undefined}
                      value={row.y}
                      onChange={(e) => handleCellChange(idx, 'y', e.target.value)}
                      onBlur={() => commitIfDirty()}
                      onKeyDown={(e) => handleKeyDownY(idx, e)}
                      onPaste={handleInputPaste}
                      disabled={disabled}
                    />
                  </td>
                  <td className="curve-points-actions-col">
                    <button
                      type="button"
                      tabIndex={-1}
                      className="curve-points-remove-btn"
                      onClick={() => handleRemove(idx)}
                      disabled={disabled}
                      aria-label={`Remove point ${idx + 1}`}
                      title="Remove point"
                    >
                      <CrossIcon size={12} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {draftRows.length === 0 && (
              <tr>
                <td colSpan={3} className="curve-points-empty">
                  No points yet. Click {addLabel} or Paste.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {errors.length > 0 && (
        <div className="curve-points-messages" role="alert">
          {errors.map((msg, i) => (
            <div key={i} className="curve-points-error">{msg}</div>
          ))}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="curve-points-messages" role="status">
          {warnings.map((msg, i) => (
            <div key={i} className="curve-points-warning">{msg}</div>
          ))}
        </div>
      )}
    </div>
  );
}
