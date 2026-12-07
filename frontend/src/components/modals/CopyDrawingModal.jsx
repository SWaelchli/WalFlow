import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { CrossIcon } from '../symbols/IconLibrary';
import { modalA11yRef } from '../../hooks/useModalA11y';

const labelStyle = { display: 'block', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)', fontWeight: '600', marginBottom: 'var(--space-sm)' };

/**
 * Make a copy of a saved drawing (POST /api/diagrams/{id}/copy).
 * source: { id, title, project_id, hasUnsavedChanges }. onCopied(newDiagram, project) opens the copy.
 */
const CopyDrawingModal = ({ isOpen, onClose, source, onCopied }) => {
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [copying, setCopying] = useState(false);
  const [error, setError] = useState('');

  const sourceId = source?.id;
  const sourceTitle = source?.title;
  const sourceProjectId = source?.project_id;

  useEffect(() => {
    if (!isOpen || !sourceId) return undefined;
    let cancelled = false;
    setTitle(`Copy of ${sourceTitle || ''}`);
    setProjectId(sourceProjectId || '');
    setError('');
    setLoadingProjects(true);
    axios.get('/api/projects')
      .then((res) => {
        if (cancelled) return;
        setProjects(res.data);
        // A project the user does not belong to cannot be the target
        if (sourceProjectId && !res.data.some((p) => p.id === sourceProjectId)) setProjectId('');
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load your projects.');
      })
      .finally(() => {
        if (!cancelled) setLoadingProjects(false);
      });
    return () => { cancelled = true; };
  }, [isOpen, sourceId, sourceTitle, sourceProjectId]);

  if (!isOpen || !source) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = title.trim();
    if (!name) return;
    setCopying(true);
    setError('');
    let created;
    try {
      const res = await axios.post(`/api/diagrams/${source.id}/copy`, {
        title: name,
        project_id: projectId || null,
      });
      created = res.data;
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Failed to make a copy.');
      setCopying(false);
      return;
    }
    // The copy exists now: a failure while opening it must not invite a second copy
    const project = projects.find((p) => p.id === projectId) || null;
    try {
      await onCopied(created, project);
    } catch (err) {
      console.error('Failed to open the copy:', err);
    } finally {
      setCopying(false);
      onClose();
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-container" ref={modalA11yRef} aria-busy={copying} style={{ maxWidth: '480px' }}>
        <div className="modal-header">
          <h3 className="modal-title">Make a copy</h3>
          <button onClick={onClose} className="modal-close-btn" title="Close" aria-label="Close">
            <CrossIcon size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 'var(--space-xl)', display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
          {source.hasUnsavedChanges && (
            <div role="note" style={{
              color: 'var(--color-info-text)',
              fontSize: 'var(--fs-sm)',
              padding: 'var(--space-md) var(--space-lg)',
              backgroundColor: 'var(--color-info-tint)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-info-border)'
            }}>
              The copy is made from the last saved version.
            </div>
          )}

          {error && (
            <div role="alert" style={{
              color: 'var(--color-danger-text)',
              fontSize: 'var(--fs-sm)',
              padding: 'var(--space-md) var(--space-lg)',
              backgroundColor: 'var(--color-danger-tint)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-danger)'
            }}>
              {error}
            </div>
          )}

          <div>
            <label htmlFor="copy-drawing-name" style={labelStyle}>Name</label>
            <input
              id="copy-drawing-name"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-input"
              style={{ width: '100%', height: 'var(--control-h)', fontSize: 'var(--fs-base)' }}
              required
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="copy-drawing-project" style={labelStyle}>Project</label>
            <select
              id="copy-drawing-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={loadingProjects}
              className="form-select"
              style={{ width: '100%', height: 'var(--control-h)', fontSize: 'var(--fs-base)' }}
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-md)' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              style={{ fontSize: 'var(--fs-sm)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={copying || !title.trim()}
              className="btn-primary"
              style={{ fontSize: 'var(--fs-sm)', fontWeight: '700' }}
            >
              {copying ? 'Copying…' : 'Create copy'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CopyDrawingModal;
