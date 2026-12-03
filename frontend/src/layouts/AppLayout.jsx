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
  ChevronDown,
  ChevronsUpDown,
  FileText,
  History,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Timer
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import { useNotifications } from '../context/NotificationContext';
import NotificationDrawer from '../components/NotificationDrawer';
import AuroraBackground from '../components/AuroraBackground';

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
  },
  {
    label: 'System',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings }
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

export default function AppLayout({ darkMode, toggleTheme }) {
  const { user, logout } = useAuth();
  const { toast, clearTasks } = useTasks();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [sidebarUserMenuOpen, setSidebarUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const profileMenuRef = useRef(null);
  const sidebarUserMenuRef = useRef(null);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileMenuOpen(false);
    setSidebarUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.state?.openNotifications) {
      setNotificationsOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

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

  const handleLogout = () => {
    clearTasks();
    logout();
  };

  const routeMeta = ROUTE_META[location.pathname] || { group: 'Workspace', title: 'TaskFlow' };
  const userInitial = (user?.name || user?.email || 'S').charAt(0).toUpperCase();
  const roleLabel = user?.role === 'admin' ? 'Administrator' : 'Student';
  const showAurora = !location.pathname.startsWith('/settings');

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`app-sidebar app-sidebar-pro ${mobileNavOpen ? 'open' : ''}`} aria-label="Main Navigation">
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

        <div className="sidebar-footer" ref={sidebarUserMenuRef}>
          {sidebarUserMenuOpen && (
            <div className="sidebar-user-dropdown" role="menu" aria-label="Account menu">
              <div className="sidebar-user-dropdown-header">
                <p className="sidebar-user-dropdown-name">{user?.name || 'Student'}</p>
                <p className="sidebar-user-dropdown-email">{user?.email}</p>
              </div>
              <button
                type="button"
                className="sidebar-user-dropdown-item"
                role="menuitem"
                onClick={() => {
                  setSidebarUserMenuOpen(false);
                  navigate('/settings');
                }}
              >
                <Settings size={14} aria-hidden="true" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                className="sidebar-user-dropdown-item sidebar-user-dropdown-danger"
                role="menuitem"
                onClick={handleLogout}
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
            title={sidebarCollapsed ? `${user?.name || 'Student'} (${roleLabel})` : undefined}
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name || 'User avatar'}
                className="sidebar-user-avatar"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="sidebar-user-avatar-fallback">{userInitial}</span>
            )}
            {!sidebarCollapsed && (
              <>
                <div className="sidebar-user-meta">
                  <span className="sidebar-user-name">{user?.name || 'Student'}</span>
                  <span className="sidebar-user-role">{roleLabel}</span>
                </div>
                <ChevronsUpDown size={14} className="sidebar-user-caret" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </aside>

      <div className="app-main-area">
        {showAurora && <AuroraBackground darkMode={darkMode} />}

        <header className="topbar topbar-pro">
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
                <ChevronDown size={14} className="profile-caret" aria-hidden="true" />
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
                    <Settings size={15} aria-hidden="true" /> Settings
                  </button>
                  <button
                    type="button"
                    className="profile-dropdown-item profile-dropdown-danger"
                    role="menuitem"
                    onClick={handleLogout}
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
