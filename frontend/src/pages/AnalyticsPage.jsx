// ==============================================================================
// Phase 9B.5: Redesigned Productivity Analytics Page
// File: frontend/src/pages/AnalyticsPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  ListTodo,
  RefreshCw,
  TrendingUp
} from 'lucide-react';
import StatsCard from '../components/StatsCard';
import { Alert, Badge, EmptyState, LoadingSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getTodayKey, formatDisplayDate } from '../utils/dateUtils';

export default function AnalyticsPage() {
  const { token, logout } = useAuth();

  const [range, setRange] = useState('30d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [trendMode, setTrendMode] = useState('daily'); // 'daily' | 'monthly'
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');

    const params = new URLSearchParams({
      range,
      today: getTodayKey()
    });
    if (range === 'custom') {
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
    }

    try {
      const res = await fetch(`/api/analytics?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load analytics (${res.status})`);
      }
      setAnalytics(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, range, startDate, endDate, logout]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const summary = analytics?.summary || { total: 0, completed: 0, pending: 0, overdue: 0, completionRate: 0 };
  const priorities = analytics?.priorityDistribution || {
    high: { total: 0, completed: 0, pending: 0 },
    medium: { total: 0, completed: 0, pending: 0 },
    low: { total: 0, completed: 0, pending: 0 }
  };

  const trendSeries = trendMode === 'monthly'
    ? (analytics?.monthlyTrend || []).map((m) => ({ label: m.month, count: m.count }))
    : (analytics?.dailyTrend || []).map((d) => ({
        label: formatDisplayDate(d.date, { month: 'short', day: 'numeric' }),
        count: d.count
      }));

  const maxTrendCount = Math.max(1, ...trendSeries.map((pt) => pt.count));

  // SVG Donut ring metrics
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const completionOffset =
    ringCircumference - (Math.min(100, Math.max(0, summary.completionRate)) / 100) * ringCircumference;

  return (
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">Productivity Analytics</h2>
          <p className="dashboard-welcome-subtitle">
            Real-time task completion rates, priority breakdown, and historical trends.
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button type="button" className="btn btn-secondary" onClick={fetchAnalytics} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'ui-spinner' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      <section className="panel-card analytics-controls-card">
        <div className="analytics-range-buttons" role="group" aria-label="Date range">
          {[
            { id: '7d', label: '7 Days' },
            { id: '30d', label: '30 Days' },
            { id: '90d', label: '90 Days' },
            { id: 'all', label: 'All Time' },
            { id: 'custom', label: 'Custom Range' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`btn btn-sm ${range === opt.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setRange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="form-row" style={{ marginTop: '14px' }}>
            <div>
              <label className="form-label" htmlFor="analyticsStart">From</label>
              <input
                id="analyticsStart"
                type="date"
                className="form-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="analyticsEnd">To</label>
              <input
                id="analyticsEnd"
                type="date"
                className="form-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        )}
      </section>

      {error && (
        <Alert variant="error">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchAnalytics}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      {loading ? (
        <section className="panel-card">
          <LoadingSpinner label="Calculating productivity analytics..." />
        </section>
      ) : !error && (
        <>
          <section className="analytics-stats-grid" aria-label="Analytics Summary">
            <StatsCard icon={ListTodo} label="Total Tasks" value={summary.total} type="total" />
            <StatsCard icon={CheckCircle2} label="Completed" value={summary.completed} type="completed" />
            <StatsCard icon={Clock} label="Pending" value={summary.pending} type="pending" />
            <StatsCard icon={AlertTriangle} label="Overdue" value={summary.overdue} type="overdue" />
            <StatsCard icon={TrendingUp} label="Completion Rate" value={`${summary.completionRate}%`} type="percentage" />
          </section>

          <div className="dashboard-two-col">
            {/* Completion Rate & Status Breakdown */}
            <section className="panel-card">
              <div className="card-header-row" style={{ marginBottom: '1rem' }}>
                <h3 className="dashboard-section-title">Completion &amp; Status Breakdown</h3>
                <Badge variant={summary.completionRate >= 70 ? 'success' : 'primary'}>
                  {summary.completionRate}% Complete
                </Badge>
              </div>

              {summary.total === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No task data in range"
                  description="Create tasks to view completion and status breakdowns."
                />
              ) : (
                <div className="analytics-donut-layout">
                  <div className="analytics-donut-wrap">
                    <svg viewBox="0 0 120 120" className="analytics-donut-svg" aria-hidden="true">
                      <circle
                        cx="60"
                        cy="60"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--color-bg-tertiary)"
                        strokeWidth="10"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--color-primary)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={completionOffset}
                        transform="rotate(-90 60 60)"
                      />
                    </svg>
                    <div className="analytics-donut-center">
                      <span className="analytics-donut-value">{summary.completionRate}%</span>
                      <span className="analytics-donut-label">Done</span>
                    </div>
                  </div>

                  <div className="analytics-legend-list">
                    <div className="analytics-legend-item">
                      <span className="legend-dot" style={{ background: 'var(--color-success)' }} />
                      <span>Completed</span>
                      <strong>{summary.completed}</strong>
                    </div>
                    <div className="analytics-legend-item">
                      <span className="legend-dot" style={{ background: 'var(--color-info)' }} />
                      <span>Pending (On Track)</span>
                      <strong>{Math.max(0, summary.pending - summary.overdue)}</strong>
                    </div>
                    <div className="analytics-legend-item">
                      <span className="legend-dot" style={{ background: 'var(--color-danger)' }} />
                      <span>Overdue</span>
                      <strong>{summary.overdue}</strong>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Priority Distribution */}
            <section className="panel-card">
              <div className="card-header-row" style={{ marginBottom: '1rem' }}>
                <h3 className="dashboard-section-title">Priority Distribution</h3>
              </div>
              {summary.total === 0 ? (
                <EmptyState
                  icon={ListTodo}
                  title="No tasks to analyze"
                  description="Tasks grouped by High, Medium, and Low priority will appear here."
                />
              ) : (
                <div className="priority-bars-list">
                  {[
                    { key: 'high', label: 'High Priority', cls: 'bar-high' },
                    { key: 'medium', label: 'Medium Priority', cls: 'bar-medium' },
                    { key: 'low', label: 'Low Priority', cls: 'bar-low' }
                  ].map(({ key, label, cls }) => {
                    const row = priorities[key] || { total: 0, completed: 0, pending: 0 };
                    const count = row.total || 0;
                    const pct = summary.total === 0 ? 0 : Math.round((count / summary.total) * 100);
                    return (
                      <div key={key} className="priority-bar-row">
                        <div className="priority-bar-header">
                          <span>{label}</span>
                          <span>
                            {count} ({pct}%) · {row.completed || 0} done
                          </span>
                        </div>
                        <div className="progress-track">
                          <div className={`progress-fill ${cls}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Completion Trend Chart */}
          <section className="panel-card">
            <div className="card-header-row" style={{ marginBottom: '1rem' }}>
              <div>
                <h3 className="dashboard-section-title">Completion Trend</h3>
                <p className="dashboard-section-sub">Tasks completed over time</p>
              </div>
              <div className="calendar-view-toggle" role="group" aria-label="Trend granularity">
                <button
                  type="button"
                  className={`btn btn-sm ${trendMode === 'daily' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTrendMode('daily')}
                >
                  Daily
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${trendMode === 'monthly' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTrendMode('monthly')}
                >
                  Monthly
                </button>
              </div>
            </div>

            {trendSeries.length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="No completion activity yet"
                description="No task completion events were recorded in this date range."
              />
            ) : (
              <div className="trend-chart-container" role="img" aria-label="Task completion trend chart">
                {trendSeries.map((point) => {
                  const heightPct = Math.max(8, Math.round((point.count / maxTrendCount) * 100));
                  return (
                    <div key={point.label} className="trend-bar-col" title={`${point.label}: ${point.count} completed`}>
                      <span className="trend-bar-value">{point.count}</span>
                      <div className="trend-bar-track">
                        <div className="trend-bar-fill" style={{ height: `${heightPct}%` }} />
                      </div>
                      <span className="trend-bar-label">{point.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
