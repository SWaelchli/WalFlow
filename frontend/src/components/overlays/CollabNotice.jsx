// Non-blocking notice for co-editing events (a co-editor saved, a save was refused, the lock was released).
// Replaces the blocking window.confirm / alert dialogs.
export default function CollabNotice({ notice, onDismiss }) {
  if (!notice) return null;
  const canReload = notice.kind === 'diagram_updated' || notice.kind === 'stale';

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: '24px',
        left: '50%',
        transform: 'translateX(-50%)',
        maxWidth: 'min(560px, calc(100vw - 32px))',
        backgroundColor: 'var(--color-surface)',
        color: 'var(--color-text-primary)',
        border: '1px solid var(--color-border)',
        borderLeft: '4px solid var(--color-primary)',
        borderRadius: '12px',
        padding: '12px 14px',
        fontSize: 'var(--fs-base)',
        lineHeight: 1.4,
        boxShadow: 'var(--shadow-lg)',
        zIndex: 'var(--z-toast)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      }}
    >
      <span style={{ flex: 1 }}>{notice.message}</span>
      {canReload && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            backgroundColor: 'var(--color-brand-dark)', color: 'var(--color-text-inverse)', border: 'none', borderRadius: '8px',
            padding: '6px 12px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
          }}
        >
          Reload
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        style={{
          backgroundColor: 'var(--color-surface-muted)', color: 'var(--color-text-primary)', border: '1px solid var(--color-border)', borderRadius: '8px',
          padding: '6px 10px', fontWeight: 600, cursor: 'pointer',
        }}
      >
        Dismiss
      </button>
    </div>
  );
}
