// ==============================================================================
// Phase 9B.3 + Final Redesign: Application Shell (App Sidebar 1 Style & Aurora)
// File: frontend/src/layouts/AppLayout.jsx
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  FileText,
  History,
  Info,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Sparkles,
  Timer
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import { useNotifications } from '../context/NotificationContext';
import NotificationDrawer from '../components/NotificationDrawer';
import AuroraBackground from '../components/AuroraBackground';
import SidebarProfileMenu from '../components/SidebarProfileMenu';
import LiquidGlassSurface from '../components/LiquidGlassSurface';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
      { to: '/calendar', label: 'Calendar', icon: Calendar }
    ]
  },
  {
    label: 'Insights',
    items: [
      { to: '/history', label: 'History', icon: History },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/reports', label: 'Reports', icon: FileText }
    ]
  },
  {
    label: 'Productivity',
    items: [
      { to: '/focus', label: 'Focus Zone', icon: Timer },
      { to: '/assistant', label: 'AI Planner', icon: Sparkles }
    ]
  }
];

const ROUTE_META = {
  '/': { group: 'Workspace', title: 'Dashboard' },
  '/tasks': { group: 'Workspace', title: 'My Tasks' },
  '/calendar': { group: 'Workspace', title: 'Calendar' },
  '/history': { group: 'Insights', title: 'Activity History' },
  '/analytics': { group: 'Insights', title: 'Analytics' },
  '/reports': { group: 'Insights', title: 'Task Reports & Export' },
  '/focus': { group: 'Productivity', title: 'Focus Zone' },
  '/assistant': { group: 'Productivity', title: 'AI Smart Study Planner' },
  '/settings': { group: 'System', title: 'Settings' }
};

export default function AppLayout({ darkMode }) {
  const { user, logout } = useAuth();
  const { toast, clearTasks } = useTasks();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [sidebarLiquidStatus, setSidebarLiquidStatus] = useState({ active: false, engine: 'css-fallback' });
  const [topbarLiquidStatus, setTopbarLiquidStatus] = useState({ active: false, engine: 'css-fallback' });

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.state?.openNotifications) {
      setNotificationsOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const handleLogout = () => {
    clearTasks();
    logout();
  };

  const routeMeta = ROUTE_META[location.pathname] || { group: 'Workspace', title: 'TaskFlow' };
  const userInitial = (user?.name || user?.email || 'S').charAt(0).toUpperCase();
  const roleLabel = user?.role === 'admin' ? 'Administrator' : 'Student';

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
        aria-label="Main Navigation"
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
              <CheckSquare size={16} strokeWidth={2.2} />
            </span>
            {!sidebarCollapsed && (
              <div className="sidebar-brand-text">
                <span className="sidebar-logo-text">TaskFlow</span>
                <span className="sidebar-brand-subtitle">Student Workspace</span>
              </div>
            )}
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="sidebar-group">
              {!sidebarCollapsed && (
                <p className="sidebar-group-label">{group.label}</p>
              )}
              {group.items.map((item) => {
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
          ))}

          {user?.role === 'admin' && (
            <div className="sidebar-group">
              {!sidebarCollapsed && <p className="sidebar-group-label">Administration</p>}
              <NavLink
                to="/admin"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                title={sidebarCollapsed ? 'Admin Panel' : undefined}
                data-tooltip={sidebarCollapsed ? 'Admin Panel' : undefined}
              >
                <span className="sidebar-link-icon" aria-hidden="true">
                  <Shield size={16} strokeWidth={1.85} />
                </span>
                {!sidebarCollapsed && <span className="sidebar-link-label">Admin Panel</span>}
              </NavLink>
            </div>
          )}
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
            roleLabel={roleLabel}
            userInitial={userInitial}
            collapsed={sidebarCollapsed}
            primaryAction={{
              label: 'Settings',
              icon: Settings,
              onClick: () => navigate('/settings')
            }}
            onLogout={handleLogout}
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
              aria-label="Open navigation menu"
            >
              <Menu size={19} />
            </button>
            <div className="topbar-heading-group">
              <span className="topbar-breadcrumb">TaskFlow / {routeMeta.group}</span>
              <h1 className="topbar-title">{routeMeta.title}</h1>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn-icon topbar-bell-btn"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={notificationsOpen}
              aria-controls="notification-drawer"
              title="Notifications"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className="topbar-bell-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </button>
          </div>
        </header>

        <main className="workspace-content">
          <Outlet />
        </main>
      </div>

      <NotificationDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />

      {toast && (
        <div
          className={`toast-popup toast-${toast.type}`}
          role="status"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : toast.type === 'error' ? (
            <AlertTriangle size={16} aria-hidden="true" />
          ) : (
            <Info size={16} aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
