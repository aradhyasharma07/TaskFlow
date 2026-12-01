// ==============================================================================
// Phase 6: Real-Time Notifications Center Page
// File: frontend/src/pages/NotificationsPage.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { useNotifications } from '../context/NotificationContext';

const TYPE_META = {
  deadline_upcoming: { icon: '⏰', label: 'Upcoming Deadline', badgeClass: 'history-badge-warning' },
  task_overdue: { icon: '⚠️', label: 'Overdue Task', badgeClass: 'history-badge-danger' },
  focus_completed: { icon: '⏱️', label: 'Focus Completed', badgeClass: 'history-badge-success' }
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
    <div className="page-stack">
      <section className="card calendar-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            Notifications ({unreadCount} unread)
          </h2>
          <span className={`history-badge ${socketConnected ? 'history-badge-success' : 'history-badge-neutral'}`}>
            {socketConnected ? '● Live' : '○ REST Sync'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`theme-option-btn ${!unreadOnly ? 'active' : ''}`}
            onClick={() => { setUnreadOnly(false); setPage(1); }}
          >
            All
          </button>
          <button
            type="button"
            className={`theme-option-btn ${unreadOnly ? 'active' : ''}`}
            onClick={() => { setUnreadOnly(true); setPage(1); }}
          >
            Unread
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '8px 14px', fontSize: '0.88rem' }}
            disabled={unreadCount === 0}
            onClick={handleMarkAll}
          >
            Mark All Read
          </button>
        </div>
      </section>

      {(error || actionError) && (
        <div className="auth-alert auth-alert-error">
          ⚠️ {error || actionError}
        </div>
      )}

      <section className="card">
        {loading && <div className="empty-state-box">⏳ Loading notifications...</div>}

        {!loading && notifications.length === 0 && (
          <div className="empty-state-box">
            <span style={{ fontSize: '2.2rem' }} aria-hidden="true">🔔</span>
            <h3 style={{ marginTop: '8px' }}>You are all caught up</h3>
            <p>Deadline alerts, overdue reminders, and completed focus sessions will appear here.</p>
          </div>
        )}

        {!loading && notifications.length > 0 && (
          <ul className="history-timeline">
            {notifications.map((n) => {
              const meta = TYPE_META[n.type] || {
                icon: '🔔',
                label: n.type,
                badgeClass: 'history-badge-info'
              };
              return (
                <li key={n._id} className={`history-item ${!n.read ? 'notification-unread' : ''}`}>
                  <div className="history-item-icon" aria-hidden="true">{meta.icon}</div>
                  <div className="history-item-body">
                    <div className="history-item-top">
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span className={`history-badge ${meta.badgeClass}`}>{meta.label}</span>
                        {!n.read && <span className="unread-dot-label">Unread</span>}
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
                        <button type="button" className="btn-edit" onClick={() => handleMarkRead(n._id)}>
                          Mark Read
                        </button>
                      )}
                      <button type="button" className="btn-delete" onClick={() => handleDelete(n._id)}>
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
              className="btn btn-secondary"
              disabled={!pagination.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← Previous
            </button>
            <span className="pagination-info">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!pagination.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next →
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
