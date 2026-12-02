// ==============================================================================
// Phase 9B.5: Redesigned Persistent Activity History Page
// File: frontend/src/pages/HistoryPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Timer,
  Trash2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, EmptyState, LoadingSpinner } from '../components/ui';

const ACTION_META = {
  task_created: { icon: Plus, label: 'Task Created', variant: 'info' },
  task_updated: { icon: Pencil, label: 'Task Updated', variant: 'neutral' },
  task_completed: { icon: CheckCircle2, label: 'Task Completed', variant: 'success' },
  task_reopened: { icon: RotateCcw, label: 'Task Reopened', variant: 'warning' },
  task_deleted: { icon: Trash2, label: 'Task Deleted', variant: 'danger' },
  attachment_uploaded: { icon: Paperclip, label: 'Attachment Uploaded', variant: 'info' },
  login_verified: { icon: ShieldCheck, label: 'Verified Sign-In', variant: 'success' },
  focus_completed: { icon: Timer, label: 'Focus Session Completed', variant: 'primary' }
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

  const resetFilters = () => {
    setActionFilter('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  return (
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">Activity History</h2>
          <p className="dashboard-welcome-subtitle">
            Persistent audit trail of task actions, focus sessions, and verified sign-ins ({pagination.total} total).
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button type="button" className="btn btn-secondary" onClick={fetchHistory} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'ui-spinner' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '0.85rem' }}>
          <h3 className="dashboard-section-title">Filter Timeline</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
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
              <option value="focus_completed">Focus Session Completed</option>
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

      {error && (
        <Alert variant="error">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchHistory}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '1rem' }}>
          <h3 className="dashboard-section-title">Timeline ({pagination.total})</h3>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading activity history..." />
        ) : items.length === 0 ? (
          <EmptyState
            icon={History}
            title="No activity recorded"
            description="Task updates, completions, focus sessions, and verified sign-ins will appear here."
          />
        ) : (
          <ul className="history-timeline">
            {items.map((entry) => {
              const meta = ACTION_META[entry.action] || {
                icon: History,
                label: entry.action,
                variant: 'neutral'
              };
              const Icon = meta.icon;
              const timestamp = new Date(entry.createdAt).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
              });

              return (
                <li key={entry._id} className="history-item">
                  <div className="history-item-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={2} />
                  </div>
                  <div className="history-item-body">
                    <div className="history-item-top">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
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
                    ) : entry.action === 'focus_completed' ? (
                      <p className="history-title">
                        Completed {entry.metadata?.durationMinutes || ''}m {entry.metadata?.mode || 'focus'} session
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
