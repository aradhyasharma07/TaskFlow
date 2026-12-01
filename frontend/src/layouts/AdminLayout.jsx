// ==============================================================================
// Phase 5B: Separate Protected Admin Layout
// File: frontend/src/layouts/AdminLayout.jsx
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Admin Overview', icon: '🛡️', end: true },
  { to: '/admin/users', label: 'Manage Users', icon: '👥' }
];

const ADMIN_ROUTE_TITLES = {
  '/admin': 'Admin Dashboard',
  '/admin/users': 'Manage Users'
};

export default function AdminLayout({ darkMode, toggleTheme }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const pageTitle = ADMIN_ROUTE_TITLES[location.pathname] || 'Admin Panel';
  const userInitial = (user?.name || user?.email || 'A').charAt(0).toUpperCase();

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`app-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Admin Navigation">
        <div className="sidebar-brand">
          <div className="sidebar-brand-left">
            <span className="sidebar-logo-icon" aria-hidden="true">🛡️</span>
            {!sidebarCollapsed && <span className="sidebar-logo-text">TaskFlow Admin</span>}
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="sidebar-nav">
          {ADMIN_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              title={sidebarCollapsed ? item.label : undefined}
            >
              <span className="sidebar-link-icon" aria-hidden="true">{item.icon}</span>
              {!sidebarCollapsed && <span className="sidebar-link-label">{item.label}</span>}
            </NavLink>
          ))}

          <NavLink
            to="/"
            className="sidebar-link"
            title={sidebarCollapsed ? 'Student Workspace' : undefined}
          >
            <span className="sidebar-link-icon" aria-hidden="true">🏠</span>
            {!sidebarCollapsed && <span className="sidebar-link-label">Student Workspace</span>}
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-link sidebar-logout-link"
            onClick={logout}
            title={sidebarCollapsed ? 'Logout' : undefined}
          >
            <span className="sidebar-link-icon" aria-hidden="true">🚪</span>
            {!sidebarCollapsed && <span className="sidebar-link-label">Logout</span>}
          </button>
        </div>
      </aside>

      <div className="app-main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Open admin menu"
            >
              ☰
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
            <span className="admin-role-pill">ADMIN</span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="topbar-icon-btn"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
            >
              {darkMode ? '☀️' : '🌙'}
            </button>

            <div className="profile-menu-wrapper" ref={profileMenuRef}>
              <button
                type="button"
                className="profile-trigger-btn"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
              >
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name} className="topbar-avatar-img" referrerPolicy="no-referrer" />
                ) : (
                  <span className="topbar-avatar-fallback">{userInitial}</span>
                )}
                <span className="profile-trigger-name">{user?.name || 'Admin'}</span>
                <span className="profile-caret" aria-hidden="true">▾</span>
              </button>

              {profileMenuOpen && (
                <div className="profile-dropdown" role="menu">
                  <div className="profile-dropdown-header">
                    <p className="profile-dropdown-name">{user?.name || 'Admin'}</p>
                    <p className="profile-dropdown-email">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    className="profile-dropdown-item"
                    role="menuitem"
                    onClick={() => navigate('/')}
                  >
                    🏠 Student Workspace
                  </button>
                  <button
                    type="button"
                    className="profile-dropdown-item profile-dropdown-danger"
                    role="menuitem"
                    onClick={logout}
                  >
                    🚪 Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
