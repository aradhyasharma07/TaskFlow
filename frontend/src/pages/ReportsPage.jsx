// ==============================================================================
// Phase 9B.6: Redesigned Task Reports & Export Page (CSV & PDF)
// File: frontend/src/pages/ReportsPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  ListTodo,
  Loader2,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getTodayKey } from '../utils/dateUtils';
import StatsCard from '../components/StatsCard';
import { Alert, Badge, EmptyState, LoadingSpinner } from '../components/ui';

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
    <div className="dashboard-stack">
      {/* Header & Export Actions */}
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">Task Reports &amp; Export</h2>
          <p className="dashboard-welcome-subtitle">
            Filter tasks, review live completion metrics, and download CSV spreadsheets or PDF reports.
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleDownload('csv')}
            disabled={loading || Boolean(downloading)}
          >
            {downloading === 'csv' ? (
              <>
                <Loader2 size={15} className="ui-spinner" aria-hidden="true" />
                Exporting CSV...
              </>
            ) : (
              <>
                <FileSpreadsheet size={15} aria-hidden="true" />
                Download CSV
              </>
            )}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleDownload('pdf')}
            disabled={loading || Boolean(downloading)}
          >
            {downloading === 'pdf' ? (
              <>
                <Loader2 size={15} className="ui-spinner" aria-hidden="true" />
                Generating PDF...
              </>
            ) : (
              <>
                <Download size={15} aria-hidden="true" />
                Download PDF
              </>
            )}
          </button>
        </div>
      </section>

      {/* Filter Panel */}
      <section className="panel-card" aria-label="Report Filters">
        <div className="card-header-row" style={{ marginBottom: '0.85rem' }}>
          <h3 className="dashboard-section-title">Report Filters</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetFilters}>
            <RotateCcw size={13} aria-hidden="true" />
            Reset Filters
          </button>
        </div>

        <div className="reports-filter-grid">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="report-status">Status</label>
            <select
              id="report-status"
              className="form-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All Tasks</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="overdue">Overdue</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="report-priority">Priority</label>
            <select
              id="report-priority"
              className="form-select"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="report-from">Due From</label>
            <input
              id="report-from"
              type="date"
              className="form-input"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="report-to">Due To</label>
            <input
              id="report-to"
              type="date"
              className="form-input"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
      </section>

      {error && (
        <Alert variant="error">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchSummary}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      {/* Summary Metric Cards */}
      <section className="stats-grid" aria-label="Report Metrics">
        <StatsCard icon={ListTodo} label="Total Tasks" value={stats.totalTasks} type="total" />
        <StatsCard
          icon={CheckCircle2}
          label="Completed"
          value={stats.completedTasks}
          subtitle={`${stats.completionPercentage}% rate`}
          type="completed"
        />
        <StatsCard icon={Clock} label="Pending" value={stats.pendingTasks} type="pending" />
        <StatsCard icon={AlertTriangle} label="Overdue" value={stats.overdueTasks} type="overdue" />
      </section>

      {/* Completion Rate & Priority Distribution */}
      <div className="dashboard-two-col">
        <section className="panel-card">
          <div className="progress-header">
            <div>
              <h3 className="dashboard-section-title">Filtered Completion Rate</h3>
              <p className="dashboard-section-sub">
                {stats.completedTasks} of {stats.totalTasks} matching tasks completed
              </p>
            </div>
            <Badge variant={stats.completionPercentage >= 75 ? 'success' : 'primary'}>
              {stats.completionPercentage}%
            </Badge>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={stats.completionPercentage}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${stats.completionPercentage}%` }} />
          </div>
        </section>

        <section className="panel-card">
          <h3 className="dashboard-section-title" style={{ marginBottom: '0.85rem' }}>
            Priority Breakdown
          </h3>
          <div className="priority-bars-list" style={{ gap: '0.75rem' }}>
            {[
              { key: 'high', label: 'High', cls: 'bar-high' },
              { key: 'medium', label: 'Medium', cls: 'bar-medium' },
              { key: 'low', label: 'Low', cls: 'bar-low' }
            ].map(({ key, label, cls }) => {
              const count = stats.priorityDistribution[key] || 0;
              const pct = stats.totalTasks === 0 ? 0 : Math.round((count / stats.totalTasks) * 100);
              return (
                <div key={key} className="priority-bar-row">
                  <div className="priority-bar-header" style={{ marginBottom: '4px', fontSize: '0.84rem' }}>
                    <span>{label}</span>
                    <span>{count} ({pct}%)</span>
                  </div>
                  <div className="progress-track" style={{ height: '7px' }}>
                    <div className={`progress-fill ${cls}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Filtered Task Preview Table */}
      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '1rem' }}>
          <h3 className="dashboard-section-title">Filtered Task Preview ({tasks.length})</h3>
        </div>

        {summary?.truncated && (
          <Alert variant="warning" className="auth-alert-gap">
            Report results are capped at {tasks.length} tasks. Apply narrower status, priority, or due-date filters to view or export all matching records.
          </Alert>
        )}

        {loading ? (
          <LoadingSpinner label="Loading report preview..." />
        ) : tasks.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No matching tasks"
            description="No tasks match your selected report filters."
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetFilters}>
                Reset Filters
              </button>
            }
          />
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
                      <td style={{ maxWidth: '340px' }}>
                        <strong className="table-task-title">{task.title}</strong>
                        {task.description && (
                          <div className="dashboard-section-sub" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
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
