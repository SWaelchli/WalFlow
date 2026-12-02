import React from 'react';
import { confirmDialog } from '../../utils/dialogs';
import { readDraft, removeDraft } from '../../utils/draftStorage';

const buttonStyle = {
  background: 'var(--color-surface-muted)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)',
  padding: '8px 14px', fontSize: 'var(--fs-base)', fontWeight: 600, cursor: 'pointer',
};

/**
 * A render error no longer leaves a white screen. The user can reload (the last local draft is
 * restored), save the draft as a file, or discard the draft if it is what crashes the app.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled render error:', error, info?.componentStack);
  }

  exportDraft = () => {
    const raw = readDraft();
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'walflow-draft-recovered.wlf';
    link.click();
    URL.revokeObjectURL(url);
  };

  discardDraftAndReload = async () => {
    const ok = await confirmDialog({
      title: 'Discard local draft?',
      message: 'Discard the local draft and reload? Export it first if you want to keep it.',
      confirmLabel: 'Discard and reload',
      danger: true,
    });
    if (!ok) return;
    removeDraft();
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    const hasDraft = readDraft() != null;
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-surface-muted)', color: 'var(--color-text-primary)', padding: '16px' }}>
        <div style={{ maxWidth: 520, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 24 }}>
          <h1 style={{ fontSize: 'var(--fs-xl)', margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ fontSize: 'var(--fs-base)', color: 'var(--color-text-secondary)', margin: '0 0 12px' }}>
            WalFlow hit an unexpected error and could not draw this screen. {hasDraft ? 'Your last local draft is still stored in this browser.' : 'No local draft is stored in this browser.'}
          </p>
          <pre style={{ fontSize: 'var(--fs-xs)', background: 'var(--color-surface-muted)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 8, whiteSpace: 'pre-wrap', margin: '0 0 16px' }}>
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={{ ...buttonStyle, background: 'var(--color-brand-dark)', borderColor: 'var(--color-brand-dark)', color: 'var(--color-text-inverse)' }} onClick={() => window.location.reload()}>
              Reload{hasDraft ? ' and restore last draft' : ''}
            </button>
            {hasDraft && <button type="button" style={buttonStyle} onClick={this.exportDraft}>Export draft as file</button>}
            {hasDraft && (
              <button type="button" style={{ ...buttonStyle, background: 'var(--color-danger-tint)', borderColor: 'var(--color-danger-border)', color: 'var(--color-danger-text)' }} onClick={this.discardDraftAndReload}>
                Discard draft and reload
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
