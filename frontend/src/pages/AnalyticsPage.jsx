// ==============================================================================
// Phase 5: Productivity Analytics Page (Real MongoDB Aggregations)
// File: frontend/src/pages/AnalyticsPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import StatsCard from '../components/StatsCard';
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

  return (
    <div className="page-stack">
      <section className="card analytics-controls-card">
        <div className="analytics-range-buttons">
          {[
            { id: '7d', label: '7 Days' },
            { id: '30d', label: '30 Days' },
            { id: '90d', label: '90 Days' },
            { id: 'all', label: 'All Time' },
            { id: 'custom', label: 'Custom' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`theme-option-btn ${range === opt.id ? 'active' : ''}`}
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

      {loading && <div className="card empty-state-box">⏳ Calculating productivity analytics...</div>}

      {error && (
        <div className="auth-alert auth-alert-error">
          <p>⚠️ {error}</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: '8px', padding: '6px 12px', fontSize: '0.85rem' }} onClick={fetchAnalytics}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="analytics-stats-grid">
            <StatsCard icon="📋" label="Total Tasks" value={summary.total} type="total" />
            <StatsCard icon="✓" label="Completed" value={summary.completed} type="completed" />
            <StatsCard icon="⏳" label="Pending" value={summary.pending} type="pending" />
            <StatsCard icon="⚠️" label="Overdue" value={summary.overdue} type="overdue" />
            <StatsCard icon="📈" label="Completion Rate" value={`${summary.completionRate}%`} type="percentage" />
          </section>

          <div className="dashboard-two-col">
            {/* Priority Distribution */}
            <section className="card">
              <h3 className="section-title">Priority Distribution</h3>
              {summary.total === 0 ? (
                <div className="compact-empty-state">No tasks yet to analyze priority distribution.</div>
              ) : (
                <div className="priority-bars-list">
                  {[
                    { key: 'high', label: 'High Priority', cls: 'bar-high' },
                    { key: 'medium', label: 'Medium Priority', cls: 'bar-medium' },
                    { key: 'low', label: 'Low Priority', cls: 'bar-low' }
                  ].map(({ key, label, cls }) => {
                    const count = priorities[key]?.total || 0;
                    const pct = summary.total === 0 ? 0 : Math.round((count / summary.total) * 100);
                    return (
                      <div key={key} className="priority-bar-row">
                        <div className="priority-bar-header">
                          <span>{label}</span>
                          <span>{count} ({pct}%)</span>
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

            {/* Completion Trend Chart */}
            <section className="card">
              <div className="card-header-row">
                <h3 className="section-title" style={{ margin: 0 }}>Completion Trend</h3>
                <div className="calendar-view-toggle">
                  <button
                    type="button"
                    className={`theme-option-btn ${trendMode === 'daily' ? 'active' : ''}`}
                    style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                    onClick={() => setTrendMode('daily')}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    className={`theme-option-btn ${trendMode === 'monthly' ? 'active' : ''}`}
                    style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                    onClick={() => setTrendMode('monthly')}
                  >
                    Monthly
                  </button>
                </div>
              </div>

              {trendSeries.length === 0 ? (
                <div className="compact-empty-state">
                  No task completion events recorded in this date range yet.
                </div>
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
          </div>
        </>
      )}
    </div>
  );
}
