import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { notify } from '../../utils/dialogs';

const smallButtonStyle = { height: '20px', fontSize: 'var(--fs-xs)', padding: '0 6px', borderRadius: '4px', backgroundColor: 'var(--color-surface-muted)', border: '1px solid var(--color-border)' };

/**
 * The pipe classes a project allows, and whether manual pipe diameters are allowed.
 * Owners (canEdit) change them and save with PUT /api/projects/{id}; other members see the same list read-only.
 * project: { id, allowed_pipe_classes, allow_custom_pipes } with allowed_pipe_classes
 *   undefined = not loaded yet, null = all classes allowed, [] = none (entries are class ids or older class codes).
 * onSaved(patch): after a save, with only the saved fields ({ allowed_pipe_classes } or { allow_custom_pipes }),
 *   so the caller can update the project it holds in state.
 * The caller supplies the card around it.
 */
export default function AllowedPipeClassesEditor({
  project,
  canEdit = false,
  onSaved,
  loadFailed = false,
  onRetry,
  title = 'Available Pipe Classes',
  titleSize = 'var(--fs-xs)',
}) {
  const [pipeClasses, setPipeClasses] = useState([]);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const fetchPipeClasses = useCallback(async () => {
    try {
      const res = await axios.get('/api/pipe-classes');
      setPipeClasses(res.data);
    } catch {
      console.warn('Failed to load pipe classes catalog.');
    }
  }, []);

  useEffect(() => {
    fetchPipeClasses();
  }, [fetchPipeClasses]);

  // undefined: the saved list has not arrived yet; null: all allowed; []: none
  const loaded = project?.allowed_pipe_classes !== undefined;
  const editable = canEdit && loaded;

  const save = async (body, patchOf, failMessage) => {
    setSaving(true);
    try {
      const res = await axios.put(`/api/projects/${project.id}`, body);
      if (onSaved) onSaved(patchOf(res.data));
    } catch {
      notify(failMessage, 'error');
    } finally {
      setSaving(false);
    }
  };
  const patchAllowed = (data) => ({ allowed_pipe_classes: data.allowed_pipe_classes });

  const handleTogglePipeClass = async (classId) => {
    if (!project || !editable) return;
    // Allow-lists may hold class codes (older projects); toggle on ids so both forms are handled
    const currentAllowed = project.allowed_pipe_classes
      ? pipeClasses
        .filter(c => project.allowed_pipe_classes.includes(c.id) || project.allowed_pipe_classes.includes(c.code))
        .map(c => c.id)
      : pipeClasses.map(c => c.id);
    const nextAllowed = currentAllowed.includes(classId)
      ? currentAllowed.filter(id => id !== classId)
      : [...currentAllowed, classId];
    const isAllSelected = pipeClasses.length > 0 && nextAllowed.length === pipeClasses.length;
    await save(
      { allowed_pipe_classes: isAllSelected ? null : nextAllowed },
      patchAllowed,
      'Failed to update the project pipe classes.'
    );
  };

  const handleSetAllPipeClasses = (enableAll) => {
    if (!project || !editable) return;
    return save(
      { allowed_pipe_classes: enableAll ? null : [] },
      patchAllowed,
      'Failed to update the project pipe classes.'
    );
  };

  const handleSetAllowCustomPipes = (allow) => {
    if (!project || !editable) return;
    if ((project.allow_custom_pipes !== false) === allow) return;
    return save(
      { allow_custom_pipes: allow },
      (data) => ({ allow_custom_pipes: data.allow_custom_pipes !== false }),
      'Failed to update custom dimensions setting.'
    );
  };

  const customDisabled = !editable || saving;
  const customOn = project?.allow_custom_pipes !== false;
  const segmentStyle = (active) => ({
    padding: '2px 10px',
    fontSize: 'var(--fs-xs)',
    fontWeight: '700',
    borderRadius: '4px',
    border: 'none',
    cursor: canEdit ? 'pointer' : 'default',
    backgroundColor: active ? 'var(--color-brand-dark)' : 'transparent',
    color: active ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
    boxShadow: active ? 'var(--shadow-sm)' : 'none',
    transition: 'all 0.15s ease'
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} data-testid="allowed-pipe-classes-editor">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, color: 'var(--color-primary-text)', fontSize: titleSize, fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {title}
        </h3>
        {editable && (
          <div style={{ display: 'flex', gap: '4px' }}>
            <button type="button" onClick={() => handleSetAllPipeClasses(true)} disabled={saving} className="btn-secondary" style={smallButtonStyle}>
              All
            </button>
            <button type="button" onClick={() => handleSetAllPipeClasses(false)} disabled={saving} className="btn-secondary" style={smallButtonStyle}>
              None
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
        <p style={{ margin: 0, fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
          {loadFailed
            ? "Could not load this project's settings."
            : !loaded
            ? 'Loading project pipe classes…'
            : !project.allowed_pipe_classes
            ? 'All pipe classes are active for this project.'
            : `${project.allowed_pipe_classes.length} of ${pipeClasses.length} pipe classes enabled.`}
        </p>
        {loadFailed && onRetry && (
          <button type="button" onClick={onRetry} className="btn-secondary" style={smallButtonStyle}>
            Retry
          </button>
        )}
      </div>

      {/* Pipe class search filter */}
      <div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter pipe classes by code or name..."
          aria-label="Filter pipe classes"
          className="form-input"
          style={{ width: '100%', height: '28px', fontSize: 'var(--fs-xs)', padding: '0 8px' }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '200px', overflowY: 'auto', paddingRight: '4px' }}>
        {pipeClasses.length === 0 ? (
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)', textAlign: 'center', padding: '12px' }}>
            Loading pipe classes...
          </div>
        ) : (
          pipeClasses
            .filter(pc => {
              if (!search.trim()) return true;
              const q = search.toLowerCase();
              return (
                pc.code.toLowerCase().includes(q) ||
                pc.name.toLowerCase().includes(q) ||
                (pc.material_grade && pc.material_grade.toLowerCase().includes(q))
              );
            })
            .map(pc => {
              const isAllowed = loaded && (!project.allowed_pipe_classes || project.allowed_pipe_classes.includes(pc.id) || project.allowed_pipe_classes.includes(pc.code));
              return (
                <label
                  key={pc.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    backgroundColor: isAllowed ? 'var(--color-surface-muted)' : 'transparent',
                    border: `1px solid ${isAllowed ? 'var(--color-border)' : 'transparent'}`,
                    fontSize: 'var(--fs-xs)',
                    color: isAllowed ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
                    cursor: canEdit ? 'pointer' : 'default'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isAllowed}
                    disabled={!editable || saving}
                    onChange={() => handleTogglePipeClass(pc.id)}
                    style={{ cursor: canEdit ? 'pointer' : 'default' }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontWeight: '600' }}>
                      <span style={{ color: 'var(--color-primary-text)', marginRight: '4px' }}>[{pc.code}]</span>
                      {pc.name}
                    </span>
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
                      {pc.rating_class} • {pc.material_grade} • ε={pc.roughness_mm}mm
                    </span>
                  </div>
                </label>
              );
            })
        )}
      </div>

      {/* Allow Manual / Custom Dimensions Toggle */}
      <div style={{
        marginTop: '6px',
        paddingTop: '10px',
        borderTop: '1px solid var(--color-border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div>
          <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '600', color: 'var(--color-text-primary)', display: 'block' }}>
            Custom Dimensions
          </span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-secondary)' }}>
            Allow manual pipe diameters
          </span>
        </div>
        <div style={{ display: 'flex', gap: '4px', backgroundColor: 'var(--color-surface-muted)', padding: '2px', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
          <button type="button" onClick={() => handleSetAllowCustomPipes(true)} disabled={customDisabled} style={segmentStyle(customOn)}>
            Yes
          </button>
          <button type="button" onClick={() => handleSetAllowCustomPipes(false)} disabled={customDisabled} style={segmentStyle(!customOn)}>
            No
          </button>
        </div>
      </div>
    </div>
  );
}
