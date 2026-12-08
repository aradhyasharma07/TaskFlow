// ==============================================================================
// Phase 9B.7: Redesigned Account & Theme Settings Page
// File: frontend/src/pages/SettingsPage.jsx
// ==============================================================================

import React from 'react';
import { LogOut, Moon, ShieldCheck, Sun, User } from 'lucide-react';
import { Badge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useOptionalTasks } from '../context/TaskContext';

export default function SettingsPage({ darkMode, setThemeMode }) {
  const { user, logout } = useAuth();
  const taskContext = useOptionalTasks();

  const handleLogout = () => {
    taskContext?.clearTasks?.();
    logout();
  };

  return (
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">Settings</h2>
          <p className="dashboard-welcome-subtitle">
            View your verified account details and customize your workspace appearance.
          </p>
        </div>
      </section>

      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '1.1rem' }}>
          <div className="dashboard-card-title-group">
            <User size={17} className="dashboard-card-icon" aria-hidden="true" />
            <h3 className="dashboard-section-title">Account &amp; Profile</h3>
          </div>
          <Badge variant="neutral">Read-Only</Badge>
        </div>

        <div className="settings-profile-row">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="settings-avatar-img"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="settings-avatar-fallback">
              {(user?.name || user?.email || 'S').charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <p className="settings-name">{user?.name || 'Student'}</p>
            <p className="settings-email">{user?.email}</p>
          </div>
        </div>

        <div className="settings-details-grid">
          <div className="settings-detail-item">
            <span className="settings-detail-label">Sign-In Method</span>
            <span className="settings-detail-value">
              {user?.authProvider === 'google' ? 'Google Sign-In + Email OTP' : 'Email & Password + Email OTP'}
            </span>
          </div>
          <div className="settings-detail-item">
            <span className="settings-detail-label">Account Role</span>
            <span className="settings-detail-value" style={{ textTransform: 'capitalize' }}>
              {user?.role || 'student'}
            </span>
          </div>
          <div className="settings-detail-item">
            <span className="settings-detail-label">Security Verification</span>
            <span className="settings-detail-value" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={15} style={{ color: 'var(--color-success)' }} aria-hidden="true" />
              Mandatory Email OTP Active
            </span>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '0.5rem' }}>
          <h3 className="dashboard-section-title">Appearance</h3>
          <Badge variant="primary">{darkMode ? 'Dark Mode' : 'Light Mode'}</Badge>
        </div>
        <p className="settings-helper">
          Choose how TaskFlow looks on this device. Your preference is saved automatically.
        </p>
        <div className="theme-selector-row">
          <button
            type="button"
            className={`btn ${!darkMode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setThemeMode(false)}
          >
            <Sun size={16} aria-hidden="true" />
            Light Theme
          </button>
          <button
            type="button"
            className={`btn ${darkMode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setThemeMode(true)}
          >
            <Moon size={16} aria-hidden="true" />
            Dark Theme
          </button>
        </div>
      </section>

      <section className="panel-card">
        <h3 className="dashboard-section-title" style={{ marginBottom: '0.5rem' }}>Session</h3>
        <p className="settings-helper">
          Signing out clears your active session token and cached task state from this browser.
        </p>
        <button type="button" className="btn btn-danger" onClick={handleLogout}>
          <LogOut size={16} aria-hidden="true" />
          Log out
        </button>
      </section>
    </div>
  );
}
