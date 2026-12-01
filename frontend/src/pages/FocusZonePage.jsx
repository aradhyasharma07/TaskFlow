// ==============================================================================
// Phase 6: Focus Zone (Pomodoro Timer & Persistent Session History)
// File: frontend/src/pages/FocusZonePage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback, useRef } from 'react';
import StatsCard from '../components/StatsCard';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';

const PRESETS = [
  { id: 'focus', label: 'Focus (25m)', minutes: 25 },
  { id: 'short_break', label: 'Short Break (5m)', minutes: 5 },
  { id: 'long_break', label: 'Long Break (15m)', minutes: 15 },
  { id: 'custom', label: 'Custom', minutes: 45 }
];

function formatTimer(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function generateClientSessionKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `focus_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function FocusZonePage() {
  const { user, token, logout } = useAuth();
  const { tasks, showToast } = useTasks();

  const storageKey = user?.id ? `taskflow_focus_timer_${user.id}` : null;

  const loadInitialTimer = () => {
    if (storageKey) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.mode && parsed.durationMinutes) {
            return parsed;
          }
        }
      } catch {
        // Ignore corrupt storage
      }
    }
    return {
      mode: 'focus',
      durationMinutes: 25,
      status: 'idle', // 'idle' | 'running' | 'paused'
      endTimeMs: null,
      remainingMs: 25 * 60 * 1000,
      startedAtIso: null,
      taskId: '',
      clientSessionKey: generateClientSessionKey()
    };
  };

  const [timerState, setTimerState] = useState(loadInitialTimer);
  const [customMinutes, setCustomMinutes] = useState(() =>
    timerState.mode === 'custom' ? timerState.durationMinutes : 45
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [stats, setStats] = useState({
    todayMinutes: 0,
    completedSessions: 0,
    weeklyMinutes: 0,
    totalMinutes: 0
  });
  const [sessions, setSessions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');

  const completingRef = useRef(false);

  // Persist timer state across navigation and browser refresh
  useEffect(() => {
    if (!storageKey) return;
    localStorage.setItem(storageKey, JSON.stringify(timerState));
  }, [storageKey, timerState]);

  const fetchFocusData = useCallback(async () => {
    if (!token) return;
    setLoadingHistory(true);
    setHistoryError('');
    try {
      const [statsRes, sessRes] = await Promise.all([
        fetch('/api/focus/stats', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/focus/sessions?limit=8', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      if (statsRes.status === 401 || sessRes.status === 401) {
        logout();
        return;
      }
      const statsData = await statsRes.json().catch(() => ({}));
      const sessData = await sessRes.json().catch(() => ({}));
      if (!statsRes.ok) throw new Error(statsData.error || 'Failed to load focus stats');
      if (!sessRes.ok) throw new Error(sessData.error || 'Failed to load focus sessions');
      if (statsData.stats) setStats(statsData.stats);
      setSessions(sessData.items || []);
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setLoadingHistory(false);
    }
  }, [token, logout]);

  useEffect(() => {
    fetchFocusData();
  }, [fetchFocusData]);

  const recordCompletedSession = useCallback(
    async (completedState) => {
      if (completingRef.current || !token) return;
      completingRef.current = true;
      try {
        const res = await fetch('/api/focus/sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            mode: completedState.mode,
            durationMinutes: completedState.durationMinutes,
            startedAt: completedState.startedAtIso,
            clientSessionKey: completedState.clientSessionKey,
            taskId: completedState.taskId || undefined
          })
        });

        if (res.status === 401) {
          logout();
          return;
        }

        if (res.ok) {
          showToast(`Focus session (${completedState.durationMinutes}m) completed!`, 'success');
          fetchFocusData();
        } else if (res.status !== 409) {
          const data = await res.json().catch(() => ({}));
          showToast(data.error || 'Could not save focus session', 'error');
        }
      } catch {
        showToast('Network error saving focus session', 'error');
      } finally {
        completingRef.current = false;
        setTimerState({
          mode: completedState.mode,
          durationMinutes: completedState.durationMinutes,
          status: 'idle',
          endTimeMs: null,
          remainingMs: completedState.durationMinutes * 60 * 1000,
          startedAtIso: null,
          taskId: completedState.taskId || '',
          clientSessionKey: generateClientSessionKey()
        });
      }
    },
    [token, logout, showToast, fetchFocusData]
  );

  // Tick every 500ms while running and trigger completion when timestamp elapses
  useEffect(() => {
    if (timerState.status !== 'running' || !timerState.endTimeMs) return;

    const checkTick = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= timerState.endTimeMs) {
        recordCompletedSession(timerState);
      }
    };

    checkTick();
    const interval = setInterval(checkTick, 500);
    return () => clearInterval(interval);
  }, [timerState, recordCompletedSession]);

  const remainingMs =
    timerState.status === 'running' && timerState.endTimeMs
      ? Math.max(0, timerState.endTimeMs - nowMs)
      : timerState.remainingMs;

  const handleSelectMode = (preset) => {
    if (timerState.status === 'running') return;
    const mins = preset.id === 'custom' ? Math.max(1, Math.min(180, Number(customMinutes) || 25)) : preset.minutes;
    setTimerState({
      mode: preset.id,
      durationMinutes: mins,
      status: 'idle',
      endTimeMs: null,
      remainingMs: mins * 60 * 1000,
      startedAtIso: null,
      taskId: timerState.taskId,
      clientSessionKey: generateClientSessionKey()
    });
  };

  const handleCustomDurationChange = (val) => {
    const parsed = Math.max(1, Math.min(180, parseInt(val, 10) || 1));
    setCustomMinutes(parsed);
    if (timerState.mode === 'custom' && timerState.status === 'idle') {
      setTimerState((prev) => ({
        ...prev,
        durationMinutes: parsed,
        remainingMs: parsed * 60 * 1000
      }));
    }
  };

  const handleStartOrResume = () => {
    const now = Date.now();
    const msToRun = timerState.status === 'paused' ? timerState.remainingMs : timerState.durationMinutes * 60 * 1000;
    setNowMs(now);
    setTimerState((prev) => ({
      ...prev,
      status: 'running',
      endTimeMs: now + msToRun,
      startedAtIso: prev.startedAtIso || new Date(now).toISOString()
    }));
  };

  const handlePause = () => {
    const now = Date.now();
    const left = timerState.endTimeMs ? Math.max(0, timerState.endTimeMs - now) : timerState.remainingMs;
    setTimerState((prev) => ({
      ...prev,
      status: 'paused',
      endTimeMs: null,
      remainingMs: left
    }));
  };

  const handleReset = () => {
    setTimerState((prev) => ({
      ...prev,
      status: 'idle',
      endTimeMs: null,
      remainingMs: prev.durationMinutes * 60 * 1000,
      startedAtIso: null,
      clientSessionKey: generateClientSessionKey()
    }));
  };

  const pendingTasks = tasks.filter((t) => !t.completed);

  return (
    <div className="page-stack">
      <section className="analytics-stats-grid">
        <StatsCard icon="⏱️" label="Today's Focus" value={`${stats.todayMinutes}m`} type="total" />
        <StatsCard icon="✓" label="Completed Sessions" value={stats.completedSessions} type="completed" />
        <StatsCard icon="📅" label="Weekly Focus" value={`${stats.weeklyMinutes}m`} type="percentage" />
        <StatsCard icon="🔥" label="Total Focus Time" value={`${stats.totalMinutes}m`} type="pending" />
      </section>

      <div className="dashboard-two-col">
        {/* Pomodoro Timer Card */}
        <section className="card focus-timer-card">
          <h2 className="section-title">Pomodoro Timer</h2>

          <div className="focus-presets-row">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={timerState.status === 'running'}
                className={`theme-option-btn ${timerState.mode === preset.id ? 'active' : ''}`}
                onClick={() => handleSelectMode(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {timerState.mode === 'custom' && (
            <div className="form-group" style={{ marginTop: '14px' }}>
              <label className="form-label" htmlFor="customFocusMins">Custom Duration (1–180 min)</label>
              <input
                id="customFocusMins"
                type="number"
                min={1}
                max={180}
                className="form-input"
                value={customMinutes}
                disabled={timerState.status !== 'idle'}
                onChange={(e) => handleCustomDurationChange(e.target.value)}
              />
            </div>
          )}

          <div className="focus-clock-display" aria-live="polite">
            {formatTimer(remainingMs)}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="focusTaskSelect">Link to Task (Optional)</label>
            <select
              id="focusTaskSelect"
              className="form-select"
              value={timerState.taskId}
              disabled={timerState.status === 'running'}
              onChange={(e) => setTimerState((prev) => ({ ...prev, taskId: e.target.value }))}
            >
              <option value="">No specific task</option>
              {pendingTasks.map((t) => (
                <option key={t._id || t.id} value={t._id || t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="focus-controls-row">
            {timerState.status !== 'running' ? (
              <button type="button" className="btn btn-primary" onClick={handleStartOrResume}>
                {timerState.status === 'paused' ? '▶ Resume' : '▶ Start Session'}
              </button>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={handlePause}>
                ⏸ Pause
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleReset}
              disabled={timerState.status === 'idle' && remainingMs === timerState.durationMinutes * 60 * 1000}
            >
              ↺ Reset
            </button>
          </div>
        </section>

        {/* Recent Session History */}
        <section className="card">
          <div className="card-header-row" style={{ marginBottom: '14px' }}>
            <h2 className="section-title" style={{ margin: 0 }}>Recent Sessions</h2>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.85rem' }}
              onClick={fetchFocusData}
            >
              ↻ Refresh
            </button>
          </div>

          {loadingHistory && <div className="compact-empty-state">⏳ Loading session history...</div>}

          {historyError && (
            <div className="auth-alert auth-alert-error">⚠️ {historyError}</div>
          )}

          {!loadingHistory && !historyError && sessions.length === 0 && (
            <div className="compact-empty-state">
              <p>No completed focus sessions yet.</p>
              <p style={{ fontSize: '0.85rem' }}>Start a timer to record your first session.</p>
            </div>
          )}

          {!loadingHistory && !historyError && sessions.length > 0 && (
            <ul className="compact-task-list">
              {sessions.map((s) => (
                <li key={s._id} className="compact-task-item">
                  <div>
                    <p className="compact-task-title">
                      {s.mode === 'short_break'
                        ? 'Short Break'
                        : s.mode === 'long_break'
                          ? 'Long Break'
                          : s.mode === 'custom'
                            ? 'Custom Focus'
                            : 'Focus Session'}{' '}
                      ({s.durationMinutes}m)
                    </p>
                    <span className="compact-task-meta">
                      {s.taskTitle ? `Task: ${s.taskTitle} • ` : ''}
                      {new Date(s.completedAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <span className="history-badge history-badge-success">Completed</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
