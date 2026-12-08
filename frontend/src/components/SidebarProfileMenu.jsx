import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight, ChevronsUpDown, LogOut } from 'lucide-react';

const MENU_WIDTH = 255;

export default function SidebarProfileMenu({
  user,
  roleLabel,
  userInitial,
  collapsed = false,
  primaryAction,
  actions,
  onLogout
}) {
  const [open, setOpen] = useState(false);
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ left: 10, bottom: 72 });
  const [submenuPos, setSubmenuPos] = useState({ left: 273, top: 200, bottom: null });

  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const submenuRef = useRef(null);
  const accountRowRef = useRef(null);
  const closeSubmenuTimerRef = useRef(null);

  const clearSubmenuTimer = () => {
    if (closeSubmenuTimerRef.current) {
      clearTimeout(closeSubmenuTimerRef.current);
      closeSubmenuTimerRef.current = null;
    }
  };

  const scheduleSubmenuClose = () => {
    clearSubmenuTimer();
    closeSubmenuTimerRef.current = setTimeout(() => {
      setSubmenuOpen(false);
    }, 180);
  };

  const updatePositions = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - MENU_WIDTH - 8);
    const left = Math.min(Math.max(rect.left, 8), maxLeft);
    const bottom = Math.max(8, window.innerHeight - rect.top + 8);
    setMenuPos({ left, bottom });

    if (menuRef.current) {
      const mRect = menuRef.current.getBoundingClientRect();
      const canPlaceRight = mRect.right + 8 + MENU_WIDTH <= window.innerWidth - 8;
      if (canPlaceRight) {
        setSubmenuPos({
          left: mRect.right + 8,
          top: Math.max(8, mRect.top),
          bottom: null
        });
      } else {
        setSubmenuPos({
          left: Math.max(8, window.innerWidth - MENU_WIDTH - 8),
          top: null,
          bottom: Math.max(8, window.innerHeight - mRect.top + 8)
        });
      }
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setSubmenuOpen(false);
      clearSubmenuTimer();
      return undefined;
    }

    updatePositions();
    const rafId = requestAnimationFrame(updatePositions);

    window.addEventListener('resize', updatePositions);
    window.addEventListener('scroll', updatePositions, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePositions);
      window.removeEventListener('scroll', updatePositions, true);
    };
  }, [open, submenuOpen, updatePositions]);

  useEffect(() => {
    if (!open) return undefined;

    const handleOutsideMouseDown = (e) => {
      const target = e.target;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target) ||
        submenuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setSubmenuOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (submenuOpen) {
          setSubmenuOpen(false);
          accountRowRef.current?.focus();
        } else {
          setOpen(false);
          triggerRef.current?.focus();
        }
        return;
      }

      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')
      );
      if (items.length === 0) return;

      const currentIndex = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = items[(currentIndex + 1) % items.length];
        next?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = items[(currentIndex - 1 + items.length) % items.length];
        prev?.focus();
      } else if (e.key === 'ArrowRight' && document.activeElement === accountRowRef.current) {
        e.preventDefault();
        setSubmenuOpen(true);
      } else if (e.key === 'ArrowLeft' && submenuOpen) {
        e.preventDefault();
        setSubmenuOpen(false);
        accountRowRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, submenuOpen]);

  useEffect(() => {
    return () => clearSubmenuTimer();
  }, []);

  const menuActions = Array.isArray(actions) && actions.length > 0
    ? actions
    : primaryAction
      ? [primaryAction]
      : [];
  const displayName = user?.name || (roleLabel === 'Administrator' ? 'Admin' : 'Student');
  const displayEmail = user?.email || '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="sidebar-user-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={collapsed ? `${displayName} (${roleLabel})` : undefined}
      >
        {user?.avatar ? (
          <img
            src={user.avatar}
            alt={displayName}
            className="sidebar-user-avatar"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="sidebar-user-avatar-fallback">{userInitial}</span>
        )}
        {!collapsed && (
          <>
            <div className="sidebar-user-meta">
              <span className="sidebar-user-name">{displayName}</span>
              <span className="sidebar-user-role">{roleLabel}</span>
            </div>
            <ChevronsUpDown size={14} className="sidebar-user-caret" aria-hidden="true" />
          </>
        )}
      </button>

      {open &&
        createPortal(
          <div className="chatgpt-profile-portal-root">
            <div
              ref={menuRef}
              className="chatgpt-profile-menu"
              role="menu"
              aria-label="Account menu"
              style={{
                left: `${menuPos.left}px`,
                bottom: `${menuPos.bottom}px`
              }}
            >
              <button
                ref={accountRowRef}
                type="button"
                className={`chatgpt-menu-account-row ${submenuOpen ? 'active' : ''}`}
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={submenuOpen}
                onMouseEnter={() => {
                  clearSubmenuTimer();
                  setSubmenuOpen(true);
                }}
                onMouseLeave={scheduleSubmenuClose}
                onClick={() => {
                  clearSubmenuTimer();
                  setSubmenuOpen((prev) => !prev);
                }}
              >
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={displayName}
                    className="chatgpt-menu-avatar"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="chatgpt-menu-avatar-fallback">{userInitial}</span>
                )}
                <div className="chatgpt-menu-account-text">
                  <span className="chatgpt-menu-account-name">{displayName}</span>
                  <span className="chatgpt-menu-account-role">{roleLabel}</span>
                </div>
                <ChevronRight size={15} className="chatgpt-menu-chevron" aria-hidden="true" />
              </button>

              <div className="chatgpt-menu-divider" role="separator" />

              {menuActions.map((action) => {
                const ActionIcon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    className="chatgpt-menu-item"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      setSubmenuOpen(false);
                      action.onClick();
                    }}
                  >
                    <ActionIcon size={16} strokeWidth={1.85} className="chatgpt-menu-item-icon" aria-hidden="true" />
                    <span>{action.label}</span>
                  </button>
                );
              })}

              <div className="chatgpt-menu-divider" role="separator" />

              <button
                type="button"
                className="chatgpt-menu-item chatgpt-menu-item-danger"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  setSubmenuOpen(false);
                  onLogout();
                }}
              >
                <LogOut size={16} strokeWidth={1.85} className="chatgpt-menu-item-icon" aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>

            {submenuOpen && (
              <div
                ref={submenuRef}
                className="chatgpt-profile-submenu"
                role="menu"
                aria-label="Account details"
                style={{
                  left: `${submenuPos.left}px`,
                  top: submenuPos.top !== null ? `${submenuPos.top}px` : undefined,
                  bottom: submenuPos.bottom !== null ? `${submenuPos.bottom}px` : undefined
                }}
                onMouseEnter={clearSubmenuTimer}
                onMouseLeave={scheduleSubmenuClose}
              >
                {displayEmail && (
                  <div className="chatgpt-submenu-email" title={displayEmail}>
                    {displayEmail}
                  </div>
                )}
                <div className="chatgpt-submenu-account-card" role="menuitem" tabIndex={-1}>
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={displayName}
                      className="chatgpt-menu-avatar"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="chatgpt-menu-avatar-fallback">{userInitial}</span>
                  )}
                  <div className="chatgpt-menu-account-text">
                    <span className="chatgpt-menu-account-name">{displayName}</span>
                    <span className="chatgpt-menu-account-role">{roleLabel}</span>
                  </div>
                  <Check size={15} strokeWidth={2.2} className="chatgpt-submenu-check" aria-hidden="true" />
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
