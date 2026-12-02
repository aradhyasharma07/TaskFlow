// ==============================================================================
// Phase 8: AI Smart Study Planner Page
// File: frontend/src/pages/AIPlannerPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getTodayKey } from '../utils/dateUtils';
import StatsCard from '../components/StatsCard';

export default function AIPlannerPage() {
  const { token, logout } = useAuth();

  const [availableMinutes, setAvailableMinutes] = useState(120);
  const [preferredBlockMinutes, setPreferredBlockMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);

  const [activePlan, setActivePlan] = useState(null);
  const [history, setHistory] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    if (!token) return;
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/v1/ai/history?limit=6', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.items)) {
        setHistory(data.items);
        if (!activePlan && data.items.length > 0) {
          setActivePlan(data.items[0]);
        }
      }
    } catch {
      // Ignore transient history error
    } finally {
      setLoadingHistory(false);
    }
  }, [token, logout]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleGeneratePlan = async (e) => {
    e.preventDefault();
    setError('');
    setGenerating(true);

    try {
      const res = await fetch('/api/v1/ai/generate-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          availableMinutes: Number(availableMinutes),
          preferredBlockMinutes: Number(preferredBlockMinutes),
          breakMinutes: Number(breakMinutes),
          today: getTodayKey()
        })
      });

      if (res.status === 401) {
        logout();
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to generate study plan (${res.status})`);
      }

      setActivePlan(data.plan);
      setHistory((prev) => [data.plan, ...prev].slice(0, 6));
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="page-stack">
      {/* Configuration Card */}
      <section className="card">
        <div className="card-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 className="section-title" style={{ margin: 0 }}>✨ Smart Study Planner</h2>
            <p className="compact-task-meta" style={{ fontSize: '0.88rem', marginTop: '4px' }}>
              Generates a time-boxed study schedule from your pending tasks, deadlines, and completed focus history.
            </p>
          </div>
          {activePlan && (
            <span
              className={`history-badge ${activePlan.mode === 'ml-assisted' ? 'history-badge-success' : 'history-badge-info'}`}
              title={`Model: ${activePlan.modelVersion}`}
            >
              {activePlan.mode === 'ml-assisted'
                ? `ML-Assisted (${activePlan.trainingSamples} samples)`
                : `Heuristic Mode (${activePlan.trainingSamples}/5 ML samples)`}
            </span>
          )}
        </div>

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleGeneratePlan}>
          <div className="controls-container">
            <div>
              <label className="form-label" htmlFor="aiAvailTime">Available Study Time (min)</label>
              <input
                id="aiAvailTime"
                type="number"
                min={10}
                max={720}
                className="form-input"
                value={availableMinutes}
                onChange={(e) => setAvailableMinutes(e.target.value)}
                disabled={generating}
              />
            </div>

            <div>
              <label className="form-label" htmlFor="aiBlockTime">Preferred Study Block (min)</label>
              <input
                id="aiBlockTime"
                type="number"
                min={10}
                max={120}
                className="form-input"
                value={preferredBlockMinutes}
                onChange={(e) => setPreferredBlockMinutes(e.target.value)}
                disabled={generating}
              />
            </div>

            <div>
              <label className="form-label" htmlFor="aiBreakTime">Break Duration (min)</label>
              <input
                id="aiBreakTime"
                type="number"
                min={0}
                max={30}
                className="form-input"
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
                disabled={generating}
              />
            </div>
          </div>

          <div style={{ marginTop: '16px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" disabled={generating}>
              {generating ? 'Generating Smart Plan...' : '✨ Generate Smart Study Plan'}
            </button>
          </div>
        </form>
      </section>

      {/* Active Plan Display */}
      {!activePlan && !loadingHistory && (
        <section className="card empty-state-box">
          <span style={{ fontSize: '2.4rem' }} aria-hidden="true">🧠</span>
          <h3 style={{ marginTop: '8px' }}>No study plan generated yet</h3>
          <p>Select your available study time above and click Generate Smart Study Plan.</p>
        </section>
      )}

      {activePlan && (
        <>
          <section className="analytics-stats-grid">
            <StatsCard icon="⏱️" label="Planned Time" value={`${activePlan.totalPlannedMinutes}m`} type="total" />
            <StatsCard icon="📚" label="Study Time" value={`${activePlan.totalStudyMinutes}m`} type="completed" />
            <StatsCard icon="☕" label="Breaks" value={`${activePlan.totalBreakMinutes}m`} type="percentage" />
            <StatsCard icon="📦" label="Total Workload" value={`${activePlan.totalEstimatedWorkloadMinutes}m`} type="pending" />
            <StatsCard icon="⏳" label="Unscheduled" value={`${activePlan.unscheduledMinutes}m`} type="overdue" />
          </section>

          {Array.isArray(activePlan.warnings) && activePlan.warnings.length > 0 && (
            <section className="card ai-warnings-card">
              <h3 className="section-title" style={{ marginBottom: '10px' }}>⚠️ Deadline Risk Warnings</h3>
              <ul className="compact-task-list">
                {activePlan.warnings.map((w, i) => (
                  <li key={`${w.task_id}-${i}`} className="ai-warning-item">
                    <span className={`history-badge ${w.level === 'critical' ? 'history-badge-danger' : 'history-badge-warning'}`}>
                      {w.level === 'critical' ? 'CRITICAL' : 'HIGH RISK'}
                    </span>
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="dashboard-two-col">
            {/* Schedule Timeline */}
            <section className="card">
              <h3 className="section-title">🗓️ Personalized Schedule Timeline</h3>
              {activePlan.schedule.length === 0 ? (
                <div className="compact-empty-state">
                  No pending tasks to schedule. Add tasks in My Tasks to build a schedule.
                </div>
              ) : (
                <ul className="history-timeline">
                  {activePlan.schedule.map((block, idx) => (
                    <li
                      key={`${block.type}-${idx}`}
                      className={`history-item ${block.type === 'break' ? 'ai-break-block' : ''}`}
                    >
                      <div className="history-item-icon" aria-hidden="true">
                        {block.type === 'break' ? '☕' : '📘'}
                      </div>
                      <div className="history-item-body">
                        <div className="history-item-top">
                          <span className={`history-badge ${block.type === 'break' ? 'history-badge-neutral' : 'history-badge-info'}`}>
                            {block.start_minute}m – {block.end_minute}m ({block.duration_minutes}m)
                          </span>
                          {block.priority && (
                            <span className={`priority-badge priority-${block.priority}`}>
                              {block.priority.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <p className="history-title">{block.title}</p>
                        <p className="compact-task-meta" style={{ marginTop: '4px' }}>
                          {block.explanation}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Ranked Task Order & Unscheduled */}
            <div className="page-stack">
              <section className="card">
                <h3 className="section-title">🎯 Recommended Task Order</h3>
                {activePlan.rankedTasks.length === 0 ? (
                  <div className="compact-empty-state">No pending tasks found.</div>
                ) : (
                  <ul className="compact-task-list">
                    {activePlan.rankedTasks.map((t, idx) => (
                      <li key={t.task_id} className="compact-task-item" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <p className="compact-task-title">
                            #{idx + 1} {t.title}
                          </p>
                          <p className="compact-task-meta" style={{ marginTop: '3px' }}>
                            Est: {t.remaining_minutes}m remaining • Score: {t.priority_score}
                          </p>
                          <p className="compact-task-meta" style={{ marginTop: '4px' }}>
                            {t.explanation}
                          </p>
                        </div>
                        <span className={`priority-badge priority-${t.priority || 'medium'}`}>
                          {(t.priority || 'medium').toUpperCase()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {Array.isArray(activePlan.unscheduledTasks) && activePlan.unscheduledTasks.length > 0 && (
                <section className="card">
                  <h3 className="section-title">⏳ Unscheduled Workload</h3>
                  <ul className="compact-task-list">
                    {activePlan.unscheduledTasks.map((u) => (
                      <li key={u.task_id} className="compact-task-item">
                        <span className="compact-task-title">{u.title}</span>
                        <span className="history-badge history-badge-warning">
                          {u.unscheduled_minutes}m remaining
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}

      {/* Plan History */}
      <section className="card">
        <div className="card-header-row" style={{ marginBottom: '12px' }}>
          <h3 className="section-title" style={{ margin: 0 }}>🕒 Recent Study Plans</h3>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={fetchHistory}
          >
            ↻ Refresh
          </button>
        </div>

        {loadingHistory ? (
          <p className="muted-state-text">Loading plan history...</p>
        ) : history.length === 0 ? (
          <p className="muted-state-text">No saved study plans yet.</p>
        ) : (
          <ul className="compact-task-list">
            {history.map((h) => (
              <li key={h._id} className="compact-task-item">
                <div>
                  <p className="compact-task-title">
                    {h.totalPlannedMinutes}m planned ({h.schedule?.length || 0} blocks) —{' '}
                    <span style={{ textTransform: 'capitalize' }}>{h.mode}</span>
                  </p>
                  <span className="compact-task-meta">
                    {new Date(h.createdAt).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit'
                    })}
                    {' • '}Model: {h.modelVersion}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-edit"
                  onClick={() => setActivePlan(h)}
                >
                  View
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
