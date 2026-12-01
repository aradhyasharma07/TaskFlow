// ==============================================================================
// Phase 4: Account & Theme Settings Page
// File: frontend/src/pages/SettingsPage.jsx
// ==============================================================================

import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';

export default function SettingsPage({ darkMode, setThemeMode }) {
  const { user, logout } = useAuth();
  const { clearTasks } = useTasks();

  const handleLogout = () => {
    clearTasks();
    logout();
  };

  return (
    <div className="page-stack">
      <section className="card">
        <h2 className="section-title">Account Information</h2>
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
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Appearance</h2>
        <p className="settings-helper">
          Choose how TaskFlow looks on this device. Your preference is saved automatically.
        </p>
        <div className="theme-selector-row">
          <button
            type="button"
            className={`theme-option-btn ${!darkMode ? 'active' : ''}`}
            onClick={() => setThemeMode(false)}
          >
            ☀️ Light Theme
          </button>
          <button
            type="button"
            className={`theme-option-btn ${darkMode ? 'active' : ''}`}
            onClick={() => setThemeMode(true)}
          >
            🌙 Dark Theme
          </button>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Session</h2>
        <p className="settings-helper">
          Signing out clears your active session and cached task state from this browser.
        </p>
        <button type="button" className="btn btn-cancel" onClick={handleLogout}>
          Sign Out of TaskFlow
        </button>
      </section>
    </div>
  );
}
