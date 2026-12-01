// ==============================================================================
// Phase 2D: Application Header with Authenticated User Profile & Logout
// File: frontend/src/components/Header.jsx
// ==============================================================================

import React from 'react';

export default function Header({ darkMode, toggleTheme, user, onLogout }) {
  return (
    <header className="header">
      <div className="container">
        <div className="header-content">
          <div>
            <h1 className="app-title">TaskFlow</h1>
            <p className="app-description">
              Student Task Management System — React &amp; Vite
            </p>
          </div>

          <div className="header-actions">
            {user && (
              <div className="user-pill" title={user.email}>
                {user.avatar ? (
                  <img src={user.avatar} alt={user.name} className="user-avatar-img" referrerPolicy="no-referrer" />
                ) : (
                  <span className="user-avatar-fallback">
                    {(user.name || user.email || 'S').charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="user-pill-info">
                  <span className="user-pill-name">{user.name}</span>
                  <span className="user-pill-email">{user.email}</span>
                </div>
              </div>
            )}

            <a href="/" className="header-nav-link">
              ← Vanilla UI
            </a>

            {onLogout && (
              <button
                type="button"
                className="header-logout-btn"
                onClick={onLogout}
              >
                Logout
              </button>
            )}

            <button
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              title="Toggle Light/Dark Theme"
            >
              {darkMode ? '☀️' : '🌙'}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
