import React, { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Timer,
  Trash2,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { Alert, Badge, EmptyState, LoadingSpinner } from './ui';

const TYPE_META = {
  deadline_upcoming: { icon: Clock, label: 'Upcoming Deadline', variant: 'warning' },
  task_overdue: { icon: AlertTriangle, label: 'Overdue Task', variant: 'danger' },
  focus_completed: { icon: Timer, label: 'Focus Completed', variant: 'success' }
};

export default function NotificationDrawer({ open, onClose }) {
  const {
    notifications,
    unreadCount,
    pagination,
    loading,
    error,
    socketConnected,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification
  } = useNotifications();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState('');

  const drawerRef = useRef(null);
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  // Fetch notifications when drawer opens or filter/page changes while open
  useEffect(() => {
    if (!open) return;
    fetchNotifications({ page, limit: 15, unreadOnly });
  }, [open, page, unreadOnly, fetchNotifications]);

  // Body scroll lock, Escape key, focus trapping & restoration
  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (closeBtnRef.current) {
      closeBtnRef.current.focus();
    } else if (drawerRef.current) {
      drawerRef.current.focus();
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleMarkRead = async (id) => {
    setActionError('');
    try {
      await markAsRead(id);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleMarkAll = async () => {
    setActionError('');
    try {
      await markAllAsRead();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleDelete = async (id) => {
    setActionError('');
    try {
      await deleteNotification(id);
    } catch (err) {
      setActionError(err.message);
    }
  };

  return (
    <div
      className="notification-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        id="notification-drawer"
        ref={drawerRef}
        className="notification-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-drawer-title"
        tabIndex={-1}
      >
        <div className="notification-drawer-header">
          <div className="notification-drawer-title-row">
            <h2 id="notification-drawer-title" className="notification-drawer-title">
              Notifications
            </h2>
            <Badge variant={unreadCount > 0 ? 'primary' : 'neutral'}>
              {unreadCount} unread
            </Badge>
          </div>

          <div className="notification-drawer-header-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={unreadCount === 0}
              onClick={handleMarkAll}
            >
              <CheckCheck size={14} aria-hidden="true" />
              Mark all as read
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              className="btn-icon notification-drawer-close"
              onClick={onClose}
              aria-label="Close notifications"
              title="Close notifications"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="notification-drawer-subbar">
          <div className="calendar-view-toggle" role="group" aria-label="Notification filter">
            <button
              type="button"
              className={`btn btn-sm ${!unreadOnly ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setUnreadOnly(false);
                setPage(1);
              }}
            >
              All
            </button>
            <button
              type="button"
              className={`btn btn-sm ${unreadOnly ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setUnreadOnly(true);
                setPage(1);
              }}
            >
              Unread
            </button>
          </div>

          <Badge variant={socketConnected ? 'success' : 'neutral'}>
            {socketConnected ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
            {socketConnected ? 'Live' : 'REST Sync'}
          </Badge>
        </div>

        <div className="notification-drawer-body">
          {(error || actionError) && (
            <Alert variant="error" className="notification-drawer-alert">
              {error || actionError}
            </Alert>
          )}

          {loading ? (
            <LoadingSpinner label="Loading notifications..." />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="You are all caught up"
              description="Deadline alerts, overdue reminders, and completed focus sessions will appear here."
            />
          ) : (
            <ul className="notification-drawer-list">
              {notifications.map((n) => {
                const meta = TYPE_META[n.type] || {
                  icon: Bell,
                  label: n.type,
                  variant: 'info'
                };
                const Icon = meta.icon;
                return (
                  <li
                    key={n._id}
                    className={`notification-drawer-item ${!n.read ? 'notification-unread' : ''}`}
                  >
                    <div className="notification-drawer-item-icon" aria-hidden="true">
                      <Icon size={15} strokeWidth={2} />
                    </div>
                    <div className="notification-drawer-item-content">
                      <div className="notification-drawer-item-meta">
                        <div className="notification-drawer-badges">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          {!n.read && <Badge variant="primary">Unread</Badge>}
                        </div>
                        <span className="history-time">
                          {new Date(n.createdAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <p className="notification-drawer-item-title">{n.title}</p>
                      <p className="notification-drawer-item-message">{n.message}</p>
                      <div className="notification-item-actions">
                        {!n.read && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleMarkRead(n._id)}
                          >
                            <Check size={13} aria-hidden="true" />
                            Mark Read
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm task-delete-icon-btn"
                          onClick={() => handleDelete(n._id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!loading && pagination.totalPages > 1 && (
          <div className="notification-drawer-footer">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              Previous
            </button>
            <span className="pagination-info">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
