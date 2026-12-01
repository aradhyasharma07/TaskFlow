// ==============================================================================
// Phase 5: Persistent Activity History Page
// File: frontend/src/pages/HistoryPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';

const ACTION_META = {
  task_created: { icon: '➕', label: 'Task Created', badgeClass: 'history-badge-info' },
  task_updated: { icon: '✏️', label: 'Task Updated', badgeClass: 'history-badge-neutral' },
  task_completed: { icon: '✅', label: 'Task Completed', badgeClass: 'history-badge-success' },
  task_reopened: { icon: '↩️', label: 'Task Reopened', badgeClass: 'history-badge-warning' },
  task_deleted: { icon: '🗑️', label: 'Task Deleted', badgeClass: 'history-badge-danger' },
  attachment_uploaded: { icon: '📎', label: 'Attachment Uploaded', badgeClass: 'history-badge-info' },
  login_verified: { icon: '🔐', label: 'Verified Sign-In', badgeClass: 'history-badge-success' }
};

export default function HistoryPage() {
  const { token, logout } = useAuth();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false
  });
  const [actionFilter, setActionFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');

    const params = new URLSearchParams({
      page: String(page),
      limit: '12'
    });
    if (actionFilter !== 'all') params.set('action', actionFilter);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    try {
      const res = await fetch(`/api/history?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load activity history (${res.status})`);
      }
      setItems(data.items || []);
      setPagination(data.pagination || pagination);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, page, actionFilter, startDate, endDate, logout]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleFilterChange = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  return (
    <div className="page-stack">
      <section className="card">
        <div className="card-header-row" style={{ marginBottom: '14px' }}>
          <h2 className="section-title" style={{ margin: 0 }}>Filter Activity</h2>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={() => {
              setActionFilter('all');
              setStartDate('');
              setEndDate('');
              setPage(1);
            }}
          >
            Reset Filters
          </button>
        </div>

        <div className="controls-container">
          <div>
            <label className="form-label" htmlFor="historyActionFilter">Action Type</label>
            <select
              id="historyActionFilter"
              className="form-select"
              value={actionFilter}
              onChange={handleFilterChange(setActionFilter)}
            >
              <option value="all">All Activities</option>
              <option value="task_created">Task Created</option>
              <option value="task_updated">Task Updated</option>
              <option value="task_completed">Task Completed</option>
              <option value="task_reopened">Task Reopened</option>
              <option value="task_deleted">Task Deleted</option>
              <option value="attachment_uploaded">Attachment Uploaded</option>
              <option value="login_verified">Verified Sign-In</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="historyStartDate">From Date</label>
            <input
              id="historyStartDate"
              type="date"
              className="form-input"
              value={startDate}
              onChange={handleFilterChange(setStartDate)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="historyEndDate">To Date</label>
            <input
              id="historyEndDate"
              type="date"
              className="form-input"
              value={endDate}
              onChange={handleFilterChange(setEndDate)}
            />
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header-row" style={{ marginBottom: '16px' }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            🕒 Activity Timeline ({pagination.total})
          </h2>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={fetchHistory}
          >
            ↻ Refresh
          </button>
        </div>

        {loading && <div className="empty-state-box">⏳ Loading activity history...</div>}

        {error && (
          <div className="auth-alert auth-alert-error">
            <p>⚠️ {error}</p>
            <button type="button" className="btn btn-primary" style={{ marginTop: '8px', padding: '6px 12px', fontSize: '0.85rem' }} onClick={fetchHistory}>
              Retry
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="empty-state-box">
            <span style={{ fontSize: '2.2rem' }} aria-hidden="true">🕒</span>
            <h3 style={{ marginTop: '8px' }}>No activity recorded yet</h3>
            <p>Your task updates, completions, attachments, and verified sign-ins will appear here.</p>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <ul className="history-timeline">
            {items.map((entry) => {
              const meta = ACTION_META[entry.action] || {
                icon: '📌',
                label: entry.action,
                badgeClass: 'history-badge-neutral'
              };
              const timestamp = new Date(entry.createdAt).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
              });

              return (
                <li key={entry._id} className="history-item">
                  <div className="history-item-icon" aria-hidden="true">{meta.icon}</div>
                  <div className="history-item-body">
                    <div className="history-item-top">
                      <span className={`history-badge ${meta.badgeClass}`}>{meta.label}</span>
                      <span className="history-time">{timestamp}</span>
                    </div>
                    {entry.taskSnapshot?.title ? (
                      <p className="history-title">
                        {entry.taskSnapshot.title}
                        {entry.action === 'task_deleted' && (
                          <span className="history-deleted-tag"> (deleted)</span>
                        )}
                      </p>
                    ) : entry.action === 'login_verified' ? (
                      <p className="history-title">
                        Authenticated via {entry.metadata?.authProvider === 'google' ? 'Google Sign-In' : 'Email & Password'} + Email OTP
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!loading && !error && pagination.totalPages > 1 && (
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
