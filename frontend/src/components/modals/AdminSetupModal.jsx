import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { CrownIcon, WarningIcon } from '../symbols/IconLibrary';

import { modalA11yRef } from '../../hooks/useModalA11y';
const AdminSetupModal = ({ isOpen, onClose }) => {
  const { setupFirstAdmin, adminStatus } = useAuth();
  const tokenRequired = Boolean(adminStatus?.setupTokenRequired);
  const [setupToken, setSetupToken] = useState('');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim() || (tokenRequired && !setupToken.trim())) {
      setError('Please fill in all fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      await setupFirstAdmin(username.trim(), password, tokenRequired ? setupToken.trim() : undefined);
      onClose();
    } catch (err) {
      const msg = err.response?.data?.detail || 'Failed to complete initial admin setup.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-container" ref={modalA11yRef} style={{ maxWidth: '460px' }}>
        {/* Header */}
        <div className="modal-header" style={{ padding: '24px 28px 18px 28px', flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-hover) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px var(--color-primary-glow)'
            }}>
              <CrownIcon size={22} color="var(--color-text-inverse)" />
            </div>
            <div>
              <h3 className="modal-title" style={{ fontSize: 'var(--fs-xl)' }}>
                First-Time Admin Setup
              </h3>
              <p style={{ margin: '2px 0 0 0', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-sm)' }}>
                Initialize system administrator account
              </p>
            </div>
          </div>
          <p style={{ margin: '8px 0 0 0', color: 'var(--color-text-primary)', fontSize: 'var(--fs-base)', lineHeight: '1.5' }}>
            No administrator user was found in the WalFlow database. Please create the initial Administrator account to secure system access.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: '24px 28px' }}>
          {error && (
            <div style={{
              backgroundColor: 'var(--color-danger-tint)',
              border: '1px solid var(--color-danger)',
              borderRadius: '10px',
              padding: '12px 14px',
              color: 'var(--color-danger-text)',
              fontSize: 'var(--fs-base)',
              marginBottom: '18px',
              lineHeight: '1.4'
            }}>
              <WarningIcon size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} />{error}
            </div>
          )}

          {tokenRequired && (
            <div style={{ marginBottom: '18px' }}>
              <label htmlFor="admin-setup-token" style={{ display: 'block', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)', fontWeight: '600', marginBottom: '6px' }}>
                Setup token
              </label>
              <input
                id="admin-setup-token"
                type="password"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                autoComplete="off"
                className="form-input"
                style={{
                  width: '100%',
                  height: '38px',
                  fontSize: 'var(--fs-md)'
                }}
                required
              />
              <p style={{ margin: '6px 0 0 0', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)' }}>
                The value of WALFLOW_ADMIN_SETUP_TOKEN on the server.
              </p>
            </div>
          )}

          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)', fontWeight: '600', marginBottom: '6px' }}>
              Admin username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="form-input"
              style={{
                width: '100%',
                height: '38px',
                fontSize: 'var(--fs-md)'
              }}
              required
            />
          </div>

          <div style={{ marginBottom: '18px' }}>
            <label style={{ display: 'block', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)', fontWeight: '600', marginBottom: '6px' }}>
              Admin password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder=""
              className="form-input"
              style={{
                width: '100%',
                height: '38px',
                fontSize: 'var(--fs-md)'
              }}
              required
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', color: 'var(--color-text-secondary)', fontSize: 'var(--fs-xs)', fontWeight: '600', marginBottom: '6px' }}>
              Confirm admin password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder=""
              className="form-input"
              style={{
                width: '100%',
                height: '38px',
                fontSize: 'var(--fs-md)'
              }}
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary"
            style={{
              width: '100%',
              height: '42px',
              borderRadius: '10px',
              fontSize: 'var(--fs-md)',
              fontWeight: '700',
              boxShadow: '0 4px 14px var(--color-primary-glow)'
            }}
          >
            {submitting ? 'Initializing Setup...' : 'Create Admin Account & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminSetupModal;
