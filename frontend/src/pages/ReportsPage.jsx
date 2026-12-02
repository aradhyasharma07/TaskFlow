// ==============================================================================
// Phase 8A: Task Reports & Export Page (CSV & PDF)
// File: frontend/src/pages/ReportsPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getTodayKey } from '../utils/dateUtils';
import StatsCard from '../components/StatsCard';

function buildQueryParams({ status, priority, from, to }) {
  const params = new URLSearchParams();
  params.set('status', status);
  params.set('priority', priority);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  params.set('today', getTodayKey());
  return params.toString();
}

export default function ReportsPage() {
  const { token, logout } = useAuth();

  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  const fetchSummary = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const qs = buildQueryParams({ status, priority, from, to });
      const res = await fetch(`/api/v1/reports/summary?${qs}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401) {
        logout();
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load report (${res.status})`);
      }

      setSummary(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, logout, status, priority, from, to]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleDownload = async (format) => {
    if (!token || downloading) return;
    setDownloading(format);
    setError('');

    try {
      const qs = buildQueryParams({ status, priority, from, to });
      const res = await fetch(`/api/v1/reports/export/${format}?${qs}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401) {
        logout();
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to export ${format.toUpperCase()} (${res.status})`);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `taskflow-report-${getTodayKey()}.${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading('');
    }
  };

  const handleResetFilters = () => {
    setStatus('all');
    setPriority('all');
    setFrom('');
    setTo('');
  };

  const stats = summary?.stats || {
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
    completionPercentage: 0,
    priorityDistribution: { high: 0, medium: 0, low: 0 }
  };
  const tasks = summary?.tasks || [];
  const todayKey = getTodayKey();

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2>Task Reports & Export</h2>
          <p className="page-subtitle">
            Filter your tasks, review live completion metrics, and export CSV or PDF reports.
          </p>
        </div>
        <div className="reports-export-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleDownload('csv')}
            disabled={loading || Boolean(downloading)}
          >
            {downloading === 'csv' ? 'Exporting CSV...' : 'Download CSV'}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => handleDownload('pdf')}
            disabled={loading || Boolean(downloading)}
          >
            {downloading === 'pdf' ? 'Generating PDF...' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="panel-card" style={{ marginBottom: '1.25rem' }}>
        <div className="reports-filter-grid">
          <div className="form-group">
            <label htmlFor="report-status">Status</label>
            <select
              id="report-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All Tasks</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="report-priority">Priority</label>
            <select
              id="report-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="report-from">Due From</label>
            <input
              id="report-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="report-to">Due To</label>
            <input
              id="report-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>

          <div className="form-group reports-reset-wrap">
            <button type="button" className="btn-secondary" onClick={handleResetFilters}>
              Reset Filters
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {/* Statistics */}
      <div className="stats-grid" style={{ marginBottom: '1.25rem' }}>
        <StatsCard title="Filtered Tasks" value={stats.totalTasks} icon="📋" />
        <StatsCard
          title="Completed"
          value={stats.completedTasks}
          subtitle={`${stats.completionPercentage}% completion`}
          icon="✅"
        />
        <StatsCard title="Pending" value={stats.pendingTasks} icon="⏳" />
        <StatsCard title="Overdue" value={stats.overdueTasks} icon="⚠️" />
      </div>

      {/* Priority Breakdown */}
      <section className="panel-card" style={{ marginBottom: '1.25rem' }}>
        <div className="panel-header">
          <h3>Priority Breakdown</h3>
          <span className="badge-pill">
            High: {stats.priorityDistribution.high} · Medium: {stats.priorityDistribution.medium} · Low: {stats.priorityDistribution.low}
          </span>
        </div>
      </section>

      {/* Filtered Task Preview */}
      <section className="panel-card">
        <div className="panel-header">
          <h3>Filtered Task Preview ({tasks.length})</h3>
        </div>

        {summary?.truncated && (
          <div className="alert-error" role="status" style={{ marginBottom: '1rem' }}>
            Report results are capped at {tasks.length} tasks. Apply narrower status, priority, or due-date filters to view or export all matching records.
          </div>
        )}

        {loading ? (
          <p className="empty-state">Loading report preview...</p>
        ) : tasks.length === 0 ? (
          <p className="empty-state">No tasks match the selected filters.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => {
                  const isOverdue = !task.completed && task.dueDate && task.dueDate < todayKey;
                  const statusLabel = task.completed ? 'Completed' : isOverdue ? 'Overdue' : 'Pending';
                  const createdLabel = task.createdAt ? String(task.createdAt).slice(0, 10) : '-';
                  return (
                    <tr key={task._id || task.id}>
                      <td>
                        <strong>{task.title}</strong>
                        {task.description && (
                          <div className="page-subtitle" style={{ fontSize: '0.82rem' }}>
                            {task.description.length > 90
                              ? `${task.description.slice(0, 90)}...`
                              : task.description}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                          {(task.priority || 'medium').toUpperCase()}
                        </span>
                      </td>
                      <td>{task.dueDate || '-'}</td>
                      <td>
                        <span className={`status-pill ${statusLabel.toLowerCase()}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td>{createdLabel}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
