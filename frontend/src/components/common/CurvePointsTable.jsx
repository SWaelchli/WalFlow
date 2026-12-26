import React, { useRef, useState, useEffect } from 'react';
import { ClipboardIcon, PlusIcon, SortIcon, CrossIcon } from '../symbols/IconLibrary';

/**
 * Compact editable 2-column table for curve datasheet points (reusable across Pump & Valve curves).
 * Rows are `{ x, y }` strings or numbers in the currently selected display units.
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
  errors = [],
  warnings = [],
  pasteNotice = null,
  addLabel = 'Add point',
  disabled = false,
}) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const focusRowIdxRef = useRef(null);
  const xInputRefs = useRef([]);

  useEffect(() => {
    const idx = focusRowIdxRef.current;
    if (idx !== null && xInputRefs.current[idx]) {
      xInputRefs.current[idx].focus();
      focusRowIdxRef.current = null;
    }
  }, [rows.length]);

  const handleCellChange = (idx, key, val) => {
    const next = rows.map((r, i) => (i === idx ? { ...r, [key]: val } : r));
    onChangeRows(next);
  };

  const handleRemove = (idx) => {
    const next = rows.filter((_, i) => i !== idx);
    onChangeRows(next);
  };

  const handleAdd = (focusNew = true) => {
    const next = [...rows, { x: '', y: '' }];
    if (focusNew) focusRowIdxRef.current = next.length - 1;
    onChangeRows(next);
  };

  const handleKeyDownY = (idx, e) => {
    if (e.key === 'Enter' && idx === rows.length - 1 && !disabled) {
      e.preventDefault();
      handleAdd(true);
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
          onPasteRows(text);
          setPasteOpen(false);
          setPasteText('');
          return;
        }
      } catch {
        // Fall through to inline paste box when clipboard permission is unavailable
      }
    }
    setPasteOpen((prev) => !prev);
  };

  const handleApplyPaste = () => {
    if (pasteText.trim() && onPasteRows) {
      onPasteRows(pasteText);
    }
    setPasteText('');
    setPasteOpen(false);
  };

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
            className="btn-secondary btn-compact"
            onClick={onSort}
            disabled={disabled || rows.length < 2}
            title="Sort points by ascending flow"
          >
            <SortIcon size={12} />
            Sort
          </button>
        )}
      </div>

      {pasteOpen && (
        <div className="curve-points-paste-box">
          <textarea
            className="curve-points-paste-textarea"
            rows={4}
            placeholder={`Paste two columns (${xLabel}, ${yLabel}) from Excel or a datasheet…`}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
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
                      onChange={(e) => onXUnitChange?.(e.target.value)}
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
                      onChange={(e) => onYUnitChange?.(e.target.value)}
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
            {rows.map((row, idx) => (
              <tr key={idx}>
                <td>
                  <input
                    ref={(el) => { xInputRefs.current[idx] = el; }}
                    type="number"
                    step="any"
                    inputMode="decimal"
                    className="curve-points-input"
                    aria-label={`${xLabel} point ${idx + 1}`}
                    value={row.x}
                    onChange={(e) => handleCellChange(idx, 'x', e.target.value)}
                    onPaste={handleInputPaste}
                    disabled={disabled}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    className="curve-points-input"
                    aria-label={`${yLabel} point ${idx + 1}`}
                    value={row.y}
                    onChange={(e) => handleCellChange(idx, 'y', e.target.value)}
                    onKeyDown={(e) => handleKeyDownY(idx, e)}
                    onPaste={handleInputPaste}
                    disabled={disabled}
                  />
                </td>
                <td className="curve-points-actions-col">
                  <button
                    type="button"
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
            ))}
            {rows.length === 0 && (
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
