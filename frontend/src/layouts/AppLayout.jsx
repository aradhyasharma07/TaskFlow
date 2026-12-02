// ==============================================================================
// Phase 4: Authenticated Application Layout (Sidebar, Mobile Nav, Top Header)
// File: frontend/src/layouts/AppLayout.jsx
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import { useNotifications } from '../context/NotificationContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: '🏠', end: true },
  { to: '/tasks', label: 'My Tasks', icon: '📋' },
  { to: '/calendar', label: 'Calendar', icon: '📅' },
  { to: '/history', label: 'History', icon: '🕒' },
  { to: '/analytics', label: 'Analytics', icon: '📊' },
  { to: '/reports', label: 'Reports', icon: '📄' },
  { to: '/focus', label: 'Focus Zone', icon: '⏱️' },
  { to: '/notifications', label: 'Notifications', icon: '🔔' },
  { to: '/assistant', label: 'AI Planner', icon: '✨' },
  { to: '/settings', label: 'Settings', icon: '⚙️' }
];

const ROUTE_TITLES = {
  '/': 'Dashboard',
  '/tasks': 'My Tasks',
  '/calendar': 'Calendar',
  '/history': 'Activity History',
  '/analytics': 'Analytics',
  '/reports': 'Task Reports & Export',
  '/focus': 'Focus Zone',
  '/notifications': 'Notifications',
  '/assistant': 'AI Smart Study Planner',
  '/settings': 'Settings'
};

export default function AppLayout({ darkMode, toggleTheme }) {
  const { user, logout } = useAuth();
  const { toast, clearTasks } = useTasks();
  const { unreadCount } = useNotifications();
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

  const handleLogout = () => {
    clearTasks();
    logout();
  };

  const pageTitle = ROUTE_TITLES[location.pathname] || 'TaskFlow';
  const userInitial = (user?.name || user?.email || 'S').charAt(0).toUpperCase();

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`app-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Main Navigation">
        <div className="sidebar-brand">
          <div className="sidebar-brand-left">
            <span className="sidebar-logo-icon" aria-hidden="true">📋</span>
            {!sidebarCollapsed && <span className="sidebar-logo-text">TaskFlow</span>}
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              title={sidebarCollapsed ? item.label : undefined}
            >
              <span className="sidebar-link-icon" aria-hidden="true">{item.icon}</span>
              {!sidebarCollapsed && <span className="sidebar-link-label">{item.label}</span>}
              {item.to === '/notifications' && unreadCount > 0 && (
                <span className="nav-unread-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </NavLink>
          ))}

          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              title={sidebarCollapsed ? 'Admin Panel' : undefined}
            >
              <span className="sidebar-link-icon" aria-hidden="true">🛡️</span>
              {!sidebarCollapsed && <span className="sidebar-link-label">Admin Panel</span>}
            </NavLink>
          )}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-link sidebar-logout-link"
            onClick={handleLogout}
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
              aria-label="Open navigation menu"
            >
              ☰
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="topbar-icon-btn topbar-bell-btn"
              onClick={() => navigate('/notifications')}
              aria-label={`Notifications (${unreadCount} unread)`}
              title="Notifications"
            >
              🔔
              {unreadCount > 0 && (
                <span className="topbar-bell-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </button>

            <button
              type="button"
              className="topbar-icon-btn"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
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
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="topbar-avatar-img"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="topbar-avatar-fallback">{userInitial}</span>
                )}
                <span className="profile-trigger-name">{user?.name || 'Student'}</span>
                <span className="profile-caret" aria-hidden="true">▾</span>
              </button>

              {profileMenuOpen && (
                <div className="profile-dropdown" role="menu">
                  <div className="profile-dropdown-header">
                    <p className="profile-dropdown-name">{user?.name || 'Student'}</p>
                    <p className="profile-dropdown-email">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    className="profile-dropdown-item"
                    role="menuitem"
                    onClick={() => navigate('/settings')}
                  >
                    ⚙️ Settings
                  </button>
                  <button
                    type="button"
                    className="profile-dropdown-item profile-dropdown-danger"
                    role="menuitem"
                    onClick={handleLogout}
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

      {toast && (
        <div
          className={`toast-popup toast-${toast.type}`}
          role="status"
        >
          {toast.type === 'success' ? '✅' : toast.type === 'error' ? '⚠️' : 'ℹ️'} {toast.message}
        </div>
      )}
    </div>
  );
}
