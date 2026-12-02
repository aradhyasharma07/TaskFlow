// ==============================================================================
// Phase 9B.6: Redesigned Real-Time Notifications Center Page
// File: frontend/src/pages/NotificationsPage.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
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
  WifiOff
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import { Alert, Badge, EmptyState, LoadingSpinner } from '../components/ui';

const TYPE_META = {
  deadline_upcoming: { icon: Clock, label: 'Upcoming Deadline', variant: 'warning' },
  task_overdue: { icon: AlertTriangle, label: 'Overdue Task', variant: 'danger' },
  focus_completed: { icon: Timer, label: 'Focus Completed', variant: 'success' }
};

export default function NotificationsPage() {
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

  useEffect(() => {
    fetchNotifications({ page, limit: 15, unreadOnly });
  }, [page, unreadOnly, fetchNotifications]);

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
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h2 className="dashboard-welcome-title">Notifications</h2>
            <Badge variant={unreadCount > 0 ? 'primary' : 'neutral'}>
              {unreadCount} unread
            </Badge>
            <Badge variant={socketConnected ? 'success' : 'neutral'}>
              {socketConnected ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
              {socketConnected ? 'Live' : 'REST Sync'}
            </Badge>
          </div>
          <p className="dashboard-welcome-subtitle">
            Deadline reminders, overdue alerts, and focus completion updates.
          </p>
        </div>

        <div className="dashboard-header-actions">
          <div className="calendar-view-toggle" role="group" aria-label="Notification filter">
            <button
              type="button"
              className={`btn btn-sm ${!unreadOnly ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => { setUnreadOnly(false); setPage(1); }}
            >
              All
            </button>
            <button
              type="button"
              className={`btn btn-sm ${unreadOnly ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => { setUnreadOnly(true); setPage(1); }}
            >
              Unread
            </button>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={unreadCount === 0}
            onClick={handleMarkAll}
          >
            <CheckCheck size={14} aria-hidden="true" />
            Mark All Read
          </button>
        </div>
      </section>

      {(error || actionError) && (
        <Alert variant="error">{error || actionError}</Alert>
      )}

      <section className="panel-card">
        {loading ? (
          <LoadingSpinner label="Loading notifications..." />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="You are all caught up"
            description="Deadline alerts, overdue reminders, and completed focus sessions will appear here."
          />
        ) : (
          <ul className="history-timeline">
            {notifications.map((n) => {
              const meta = TYPE_META[n.type] || {
                icon: Bell,
                label: n.type,
                variant: 'info'
              };
              const Icon = meta.icon;
              return (
                <li key={n._id} className={`history-item ${!n.read ? 'notification-unread' : ''}`}>
                  <div className="history-item-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={2} />
                  </div>
                  <div className="history-item-body">
                    <div className="history-item-top">
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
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
                    <p className="history-title">{n.title}</p>
                    <p className="compact-task-meta" style={{ fontSize: '0.88rem', marginTop: '2px' }}>
                      {n.message}
                    </p>
                    <div className="notification-item-actions">
                      {!n.read && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleMarkRead(n._id)}>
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

        {!loading && pagination.totalPages > 1 && (
          <div className="pagination-row">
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
      </section>
    </div>
  );
}
