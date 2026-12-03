// ==============================================================================
// Phase 5B + Final Redesign: Protected Admin Layout (App Sidebar 1 Style & Aurora)
// File: frontend/src/layouts/AdminLayout.jsx
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Sun,
  Users
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuroraBackground from '../components/AuroraBackground';

const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Admin Overview', icon: Shield, end: true },
  { to: '/admin/users', label: 'Manage Users', icon: Users }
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
  const [sidebarUserMenuOpen, setSidebarUserMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const sidebarUserMenuRef = useRef(null);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileMenuOpen(false);
    setSidebarUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (sidebarUserMenuRef.current && !sidebarUserMenuRef.current.contains(e.target)) {
        setSidebarUserMenuOpen(false);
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

      <aside className={`app-sidebar app-sidebar-pro ${mobileNavOpen ? 'open' : ''}`} aria-label="Admin Navigation">
        <div className="sidebar-brand">
          <div className="sidebar-brand-left">
            <span className="sidebar-brand-mark" aria-hidden="true">
              <Shield size={16} strokeWidth={2.2} />
            </span>
            {!sidebarCollapsed && (
              <div className="sidebar-brand-text">
                <span className="sidebar-logo-text">TaskFlow</span>
                <span className="sidebar-brand-subtitle">Admin Workspace</span>
              </div>
            )}
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-group">
            {!sidebarCollapsed && <p className="sidebar-group-label">Administration</p>}
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                  title={sidebarCollapsed ? item.label : undefined}
                  data-tooltip={sidebarCollapsed ? item.label : undefined}
                >
                  <span className="sidebar-link-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={1.85} />
                  </span>
                  {!sidebarCollapsed && <span className="sidebar-link-label">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>

          <div className="sidebar-group">
            {!sidebarCollapsed && <p className="sidebar-group-label">Workspace</p>}
            <NavLink
              to="/"
              className="sidebar-link"
              title={sidebarCollapsed ? 'Student Workspace' : undefined}
              data-tooltip={sidebarCollapsed ? 'Student Workspace' : undefined}
            >
              <span className="sidebar-link-icon" aria-hidden="true">
                <LayoutDashboard size={16} strokeWidth={1.85} />
              </span>
              {!sidebarCollapsed && <span className="sidebar-link-label">Student Workspace</span>}
            </NavLink>
          </div>
        </nav>

        <div className="sidebar-collapse-row">
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} strokeWidth={1.85} /> : <PanelLeftClose size={16} strokeWidth={1.85} />}
            {!sidebarCollapsed && <span>Collapse</span>}
          </button>
        </div>

        <div className="sidebar-footer" ref={sidebarUserMenuRef}>
          {sidebarUserMenuOpen && (
            <div className="sidebar-user-dropdown" role="menu" aria-label="Account menu">
              <div className="sidebar-user-dropdown-header">
                <p className="sidebar-user-dropdown-name">{user?.name || 'Admin'}</p>
                <p className="sidebar-user-dropdown-email">{user?.email}</p>
              </div>
              <button
                type="button"
                className="sidebar-user-dropdown-item"
                role="menuitem"
                onClick={() => {
                  setSidebarUserMenuOpen(false);
                  navigate('/');
                }}
              >
                <LayoutDashboard size={14} aria-hidden="true" />
                <span>Student Workspace</span>
              </button>
              <button
                type="button"
                className="sidebar-user-dropdown-item sidebar-user-dropdown-danger"
                role="menuitem"
                onClick={logout}
              >
                <LogOut size={14} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          )}

          <button
            type="button"
            className="sidebar-user-btn"
            onClick={() => setSidebarUserMenuOpen((prev) => !prev)}
            aria-expanded={sidebarUserMenuOpen}
            aria-haspopup="menu"
            title={sidebarCollapsed ? `${user?.name || 'Admin'} (Administrator)` : undefined}
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name || 'Admin avatar'}
                className="sidebar-user-avatar"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="sidebar-user-avatar-fallback">{userInitial}</span>
            )}
            {!sidebarCollapsed && (
              <>
                <div className="sidebar-user-meta">
                  <span className="sidebar-user-name">{user?.name || 'Admin'}</span>
                  <span className="sidebar-user-role">Administrator</span>
                </div>
                <ChevronsUpDown size={14} className="sidebar-user-caret" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </aside>

      <div className="app-main-area">
        <AuroraBackground darkMode={darkMode} />

        <header className="topbar topbar-pro">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Open admin menu"
            >
              <Menu size={19} />
            </button>
            <div className="topbar-heading-group">
              <span className="topbar-breadcrumb">TaskFlow / Administration</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h1 className="topbar-title">{pageTitle}</h1>
                <span className="admin-role-pill">ADMIN</span>
              </div>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {darkMode ? <Sun size={17} /> : <Moon size={17} />}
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
                <ChevronDown size={14} className="profile-caret" aria-hidden="true" />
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
                    <LayoutDashboard size={15} aria-hidden="true" /> Student Workspace
                  </button>
                  <button
                    type="button"
                    className="profile-dropdown-item profile-dropdown-danger"
                    role="menuitem"
                    onClick={logout}
                  >
                    <LogOut size={15} aria-hidden="true" /> Logout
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
