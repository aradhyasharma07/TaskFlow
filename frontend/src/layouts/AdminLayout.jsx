// ==============================================================================
// Phase 5B + Final Redesign: Protected Admin Layout (App Sidebar 1 Style & Aurora)
// File: frontend/src/layouts/AdminLayout.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Users
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuroraBackground from '../components/AuroraBackground';
import SidebarProfileMenu from '../components/SidebarProfileMenu';
import LiquidGlassSurface from '../components/LiquidGlassSurface';

const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Admin Overview', icon: Shield, end: true },
  { to: '/admin/users', label: 'Manage Users', icon: Users }
];

const ADMIN_ROUTE_TITLES = {
  '/admin': 'Admin Dashboard',
  '/admin/users': 'Manage Users',
  '/admin/settings': 'Settings'
};

export default function AdminLayout({ darkMode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarLiquidStatus, setSidebarLiquidStatus] = useState({ active: false, engine: 'css-fallback' });
  const [topbarLiquidStatus, setTopbarLiquidStatus] = useState({ active: false, engine: 'css-fallback' });

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  const pageTitle = ADMIN_ROUTE_TITLES[location.pathname] || 'Admin Panel';
  const userInitial = (user?.name || user?.email || 'A').charAt(0).toUpperCase();

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <AuroraBackground darkMode={darkMode} />

      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-sidebar app-sidebar-pro ${mobileNavOpen ? 'open' : ''}${
          sidebarLiquidStatus.active ? ' sidebar-liquidgl-active' : ''
        }`}
        aria-label="Admin Navigation"
      >
        <LiquidGlassSurface
          enabled={true}
          darkMode={darkMode}
          darkTint="rgba(15, 23, 42, 0.78)"
          lightTint="rgba(255, 255, 255, 0.80)"
          snapshotSelector=".aurora-bg-layer"
          dynamicSelector=".aurora-canvas"
          targetClassName="sidebar-liquidgl-lens"
          onStatusChange={setSidebarLiquidStatus}
        />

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

        <div className="sidebar-footer">
          <SidebarProfileMenu
            user={user}
            roleLabel="Administrator"
            userInitial={userInitial}
            collapsed={sidebarCollapsed}
            actions={[
              {
                label: 'Student Workspace',
                icon: LayoutDashboard,
                onClick: () => navigate('/')
              },
              {
                label: 'Settings',
                icon: Settings,
                onClick: () => navigate('/admin/settings')
              }
            ]}
            onLogout={logout}
          />
        </div>
      </aside>

      <div className="app-main-area">
        <header className={`topbar topbar-pro${topbarLiquidStatus.active ? ' topbar-liquidgl-active' : ''}`}>
          <LiquidGlassSurface
            enabled={true}
            darkMode={darkMode}
            darkTint="rgba(15, 23, 42, 0.78)"
            lightTint="rgba(255, 255, 255, 0.80)"
            refraction={0.025}
            aberration={0.008}
            bevelDepth={0.12}
            bevelWidth={0.10}
            frost={7}
            snapshotSelector=".aurora-bg-layer"
            dynamicSelector=".aurora-canvas"
            targetClassName="topbar-liquidgl-lens"
            onStatusChange={setTopbarLiquidStatus}
          />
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
        </header>

        <main className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
