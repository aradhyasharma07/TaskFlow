// ==============================================================================
// Phase 9B.7: Redesigned AI Smart Study Planner Page
// File: frontend/src/pages/AIPlannerPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Clock,
  Coffee,
  History,
  Hourglass,
  Layers,
  ListOrdered,
  Loader2,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getTodayKey } from '../utils/dateUtils';
import StatsCard from '../components/StatsCard';
import { Alert, Badge, EmptyState, LoadingSpinner } from '../components/ui';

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
        setActivePlan((prev) => prev || (data.items.length > 0 ? data.items[0] : null));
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
    if (generating) return;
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

  const isLatestPlan = Boolean(activePlan && history[0] && activePlan._id === history[0]._id);

  return (
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h2 className="dashboard-welcome-title">AI Smart Study Planner</h2>
            {activePlan && (
              <Badge
                variant={activePlan.mode === 'ml-assisted' ? 'success' : 'info'}
                title={`Model: ${activePlan.modelVersion}`}
              >
                {activePlan.mode === 'ml-assisted'
                  ? `ML-Assisted (${activePlan.trainingSamples} samples)`
                  : `Heuristic Mode (${activePlan.trainingSamples}/5 ML samples)`}
              </Badge>
            )}
          </div>
          <p className="dashboard-welcome-subtitle">
            Prioritizes your pending tasks by deadline urgency, priority, and completed focus history to build a time-boxed schedule.
          </p>
        </div>
      </section>

      {/* Configuration Panel */}
      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '1rem' }}>
          <h3 className="dashboard-section-title">Planner Configuration</h3>
          {activePlan && (
            <Badge variant={isLatestPlan ? 'primary' : 'neutral'}>
              {isLatestPlan ? 'Latest Plan' : 'Saved Historical Plan'}
            </Badge>
          )}
        </div>

        {error && (
          <Alert variant="error" className="auth-alert-gap">
            {error}
          </Alert>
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

          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary" disabled={generating}>
              {generating ? (
                <>
                  <Loader2 size={16} className="ui-spinner" aria-hidden="true" />
                  Generating Smart Plan...
                </>
              ) : (
                <>
                  <Sparkles size={16} aria-hidden="true" />
                  Generate Smart Study Plan
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {!activePlan && !loadingHistory && (
        <section className="panel-card">
          <EmptyState
            icon={Sparkles}
            title="No study plan generated yet"
            description="Enter your available study time above and generate a personalized study schedule from your tasks."
          />
        </section>
      )}

      {activePlan && (
        <>
          <section className="analytics-stats-grid" aria-label="Study Plan Summary">
            <StatsCard icon={Clock} label="Planned Time" value={`${activePlan.totalPlannedMinutes}m`} type="total" />
            <StatsCard icon={BookOpen} label="Study Time" value={`${activePlan.totalStudyMinutes}m`} type="completed" />
            <StatsCard icon={Coffee} label="Breaks" value={`${activePlan.totalBreakMinutes}m`} type="percentage" />
            <StatsCard icon={Layers} label="Total Workload" value={`${activePlan.totalEstimatedWorkloadMinutes}m`} type="pending" />
            <StatsCard icon={Hourglass} label="Unscheduled" value={`${activePlan.unscheduledMinutes}m`} type="overdue" />
          </section>

          {Array.isArray(activePlan.warnings) && activePlan.warnings.length > 0 && (
            <section className="panel-card ai-warnings-card">
              <div className="dashboard-card-title-group" style={{ marginBottom: '0.75rem' }}>
                <AlertTriangle size={17} style={{ color: 'var(--color-danger)' }} aria-hidden="true" />
                <h3 className="dashboard-section-title">Deadline Risk Warnings</h3>
              </div>
              <ul className="compact-task-list">
                {activePlan.warnings.map((w, i) => (
                  <li key={`${w.task_id}-${i}`} className="ai-warning-item">
                    <Badge variant={w.level === 'critical' ? 'danger' : 'warning'}>
                      {w.level === 'critical' ? 'CRITICAL' : 'HIGH RISK'}
                    </Badge>
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="dashboard-two-col">
            {/* Schedule Timeline */}
            <section className="panel-card">
              <div className="dashboard-card-title-group" style={{ marginBottom: '1rem' }}>
                <CalendarClock size={17} className="dashboard-card-icon" aria-hidden="true" />
                <h3 className="dashboard-section-title">Schedule Timeline</h3>
              </div>

              {activePlan.schedule.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No pending tasks to schedule"
                  description="Add tasks in My Tasks to generate a study schedule."
                />
              ) : (
                <ul className="history-timeline">
                  {activePlan.schedule.map((block, idx) => {
                    const isBreak = block.type === 'break';
                    return (
                      <li
                        key={`${block.type}-${idx}`}
                        className={`history-item ${isBreak ? 'ai-break-block' : ''}`}
                      >
                        <div className="history-item-icon" aria-hidden="true">
                          {isBreak ? <Coffee size={16} /> : <BookOpen size={16} />}
                        </div>
                        <div className="history-item-body">
                          <div className="history-item-top">
                            <Badge variant={isBreak ? 'neutral' : 'info'}>
                              {block.start_minute}m – {block.end_minute}m ({block.duration_minutes}m)
                            </Badge>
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
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Ranked Task Order & Unscheduled */}
            <div className="dashboard-stack">
              <section className="panel-card">
                <div className="dashboard-card-title-group" style={{ marginBottom: '1rem' }}>
                  <ListOrdered size={17} className="dashboard-card-icon" aria-hidden="true" />
                  <h3 className="dashboard-section-title">Recommended Task Order</h3>
                </div>

                {activePlan.rankedTasks.length === 0 ? (
                  <EmptyState
                    icon={ListOrdered}
                    title="No pending tasks"
                    description="Create pending tasks to see AI urgency rankings."
                  />
                ) : (
                  <ul className="compact-task-list">
                    {activePlan.rankedTasks.map((t, idx) => (
                      <li key={t.task_id} className="compact-task-item" style={{ alignItems: 'flex-start' }}>
                        <div className="compact-task-info">
                          <p className="compact-task-title">
                            #{idx + 1} {t.title}
                          </p>
                          <p className="compact-task-meta" style={{ marginTop: '3px' }}>
                            Est: {t.remaining_minutes}m remaining · Score: {t.priority_score}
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
                <section className="panel-card">
                  <div className="dashboard-card-title-group" style={{ marginBottom: '0.85rem' }}>
                    <Hourglass size={16} style={{ color: 'var(--color-warning)' }} aria-hidden="true" />
                    <h3 className="dashboard-section-title">Unscheduled Workload</h3>
                  </div>
                  <ul className="compact-task-list">
                    {activePlan.unscheduledTasks.map((u) => (
                      <li key={u.task_id} className="compact-task-item">
                        <span className="compact-task-title">{u.title}</span>
                        <Badge variant="warning">{u.unscheduled_minutes}m remaining</Badge>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}

      {/* Saved Plan History */}
      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '1rem' }}>
          <div className="dashboard-card-title-group">
            <History size={16} className="dashboard-card-icon" aria-hidden="true" />
            <h3 className="dashboard-section-title">Saved Study Plans</h3>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fetchHistory}
            disabled={loadingHistory}
          >
            <RefreshCw size={13} className={loadingHistory ? 'ui-spinner' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>

        {loadingHistory ? (
          <LoadingSpinner label="Loading plan history..." />
        ) : history.length === 0 ? (
          <EmptyState
            icon={History}
            title="No saved plans yet"
            description="Generated study plans are saved here for quick reference."
          />
        ) : (
          <ul className="compact-task-list">
            {history.map((h) => {
              const isSelected = activePlan?._id === h._id;
              return (
                <li
                  key={h._id}
                  className={`compact-task-item ${isSelected ? 'ai-history-selected' : ''}`}
                >
                  <div className="compact-task-info">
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
                      {' · '}Model: {h.modelVersion}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setActivePlan(h)}
                  >
                    {isSelected ? 'Viewing' : 'View'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
