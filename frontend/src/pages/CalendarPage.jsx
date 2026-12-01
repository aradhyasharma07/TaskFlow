// ==============================================================================
// Phase 5: Academic Calendar Page (Monthly & Weekly Views)
// File: frontend/src/pages/CalendarPage.jsx
// ==============================================================================

import React, { useState, useMemo } from 'react';
import { useTasks } from '../context/TaskContext';
import TaskForm from '../components/TaskForm';
import {
  getTodayKey,
  parseLocalDateKey,
  formatDisplayDate,
  isOverdueDate,
  getMonthGridDays,
  getWeekDays
} from '../utils/dateUtils';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarPage() {
  const { tasks, loading, error, fetchTasks, saveTask, toggleComplete, deleteTask } = useTasks();

  const todayKey = getTodayKey();
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week'
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(() => getTodayKey());
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const key = task.dueDate.trim();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    }
    return map;
  }, [tasks]);

  const calendarDays = useMemo(() => {
    if (viewMode === 'week') {
      return getWeekDays(cursorDate);
    }
    return getMonthGridDays(cursorDate.getFullYear(), cursorDate.getMonth());
  }, [viewMode, cursorDate]);

  const selectedDayTasks = useMemo(() => {
    return tasksByDate.get(selectedDateKey) || [];
  }, [tasksByDate, selectedDateKey]);

  const headerLabel = useMemo(() => {
    if (viewMode === 'month') {
      return cursorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
    const week = getWeekDays(cursorDate);
    const first = week[0].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const last = week[6].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${first} – ${last}`;
  }, [viewMode, cursorDate]);

  const handleNavigate = (direction) => {
    setCursorDate((prev) => {
      if (viewMode === 'month') {
        return new Date(prev.getFullYear(), prev.getMonth() + direction, 1);
      }
      return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction * 7);
    });
  };

  const handleToday = () => {
    const now = new Date();
    setCursorDate(now);
    setSelectedDateKey(getTodayKey());
  };

  const handleSelectDate = (key) => {
    setSelectedDateKey(key);
    setEditingTask(null);
    const parsed = parseLocalDateKey(key);
    if (parsed && viewMode === 'month' && parsed.getMonth() !== cursorDate.getMonth()) {
      setCursorDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  };

  const handleSaveCalendarTask = async (taskData) => {
    const saved = await saveTask(
      { ...taskData, dueDate: taskData.dueDate || selectedDateKey },
      editingTask
    );
    if (saved) {
      setEditingTask(null);
      setShowCreateForm(false);
    }
  };

  return (
    <div className="page-stack">
      <section className="card calendar-toolbar">
        <div className="calendar-nav-group">
          <button type="button" className="btn btn-secondary calendar-nav-btn" onClick={() => handleNavigate(-1)}>
            ← Prev
          </button>
          <button type="button" className="btn btn-secondary calendar-nav-btn" onClick={handleToday}>
            Today
          </button>
          <button type="button" className="btn btn-secondary calendar-nav-btn" onClick={() => handleNavigate(1)}>
            Next →
          </button>
          <h2 className="calendar-period-title">{headerLabel}</h2>
        </div>

        <div className="calendar-view-toggle" role="group" aria-label="Calendar view mode">
          <button
            type="button"
            className={`theme-option-btn ${viewMode === 'month' ? 'active' : ''}`}
            onClick={() => setViewMode('month')}
          >
            Month
          </button>
          <button
            type="button"
            className={`theme-option-btn ${viewMode === 'week' ? 'active' : ''}`}
            onClick={() => setViewMode('week')}
          >
            Week
          </button>
        </div>
      </section>

      {error && (
        <div className="auth-alert auth-alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>⚠️ {error}</span>
          <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.85rem' }} onClick={fetchTasks}>
            Retry
          </button>
        </div>
      )}

      <div className="calendar-layout">
        <section className="card calendar-grid-card">
          <div className="calendar-weekdays">
            {WEEKDAY_NAMES.map((day) => (
              <div key={day} className="calendar-weekday-cell">{day}</div>
            ))}
          </div>

          {loading ? (
            <div className="empty-state-box">⏳ Loading calendar deadlines...</div>
          ) : (
            <div className={`calendar-cells-grid ${viewMode === 'week' ? 'week-mode' : ''}`}>
              {calendarDays.map((day) => {
                const dayTasks = tasksByDate.get(day.key) || [];
                const isToday = day.key === todayKey;
                const isSelected = day.key === selectedDateKey;
                const hasOverdue = dayTasks.some((t) => isOverdueDate(t.dueDate, t.completed));

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => handleSelectDate(day.key)}
                    className={[
                      'calendar-day-cell',
                      !day.inCurrentMonth ? 'outside-month' : '',
                      isToday ? 'is-today' : '',
                      isSelected ? 'is-selected' : '',
                      hasOverdue ? 'has-overdue' : ''
                    ].filter(Boolean).join(' ')}
                  >
                    <div className="calendar-day-header">
                      <span className="calendar-day-number">{day.date.getDate()}</span>
                      {dayTasks.length > 0 && (
                        <span className="calendar-day-count">{dayTasks.length}</span>
                      )}
                    </div>

                    <div className="calendar-day-items">
                      {dayTasks.slice(0, viewMode === 'week' ? 5 : 2).map((t) => (
                        <span
                          key={t.id || t._id}
                          className={[
                            'calendar-task-pill',
                            `priority-${t.priority || 'medium'}`,
                            t.completed ? 'completed' : '',
                            isOverdueDate(t.dueDate, t.completed) ? 'overdue' : ''
                          ].filter(Boolean).join(' ')}
                          title={t.title}
                        >
                          {t.completed ? '✓ ' : ''}
                          {t.title}
                        </span>
                      ))}
                      {dayTasks.length > (viewMode === 'week' ? 5 : 2) && (
                        <span className="calendar-more-label">
                          +{dayTasks.length - (viewMode === 'week' ? 5 : 2)} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="card calendar-details-panel">
          <div className="card-header-row">
            <div>
              <h3 className="section-title" style={{ margin: 0 }}>
                {formatDisplayDate(selectedDateKey)}
              </h3>
              <span className="compact-task-meta">
                {selectedDayTasks.length} {selectedDayTasks.length === 1 ? 'task' : 'tasks'} scheduled
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '8px 12px', fontSize: '0.85rem' }}
              onClick={() => {
                setEditingTask(null);
                setShowCreateForm((prev) => !prev);
              }}
            >
              {showCreateForm ? 'Close' : '+ Add Task'}
            </button>
          </div>

          {selectedDayTasks.length === 0 ? (
            <div className="compact-empty-state">
              <p>No tasks due on {formatDisplayDate(selectedDateKey)}.</p>
            </div>
          ) : (
            <ul className="compact-task-list">
              {selectedDayTasks.map((task) => {
                const overdue = isOverdueDate(task.dueDate, task.completed);
                return (
                  <li key={task.id || task._id} className="calendar-detail-item">
                    <div className="recent-task-left">
                      <button
                        type="button"
                        className={`quick-check-btn ${task.completed ? 'checked' : ''}`}
                        onClick={() => toggleComplete(task.id, !task.completed)}
                        aria-label={task.completed ? 'Mark pending' : 'Mark complete'}
                      >
                        {task.completed ? '✓' : ''}
                      </button>
                      <div>
                        <p className={`compact-task-title ${task.completed ? 'completed' : ''}`}>
                          {task.title}
                        </p>
                        <div className="calendar-detail-badges">
                          <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                            {(task.priority || 'medium').toUpperCase()}
                          </span>
                          {overdue && <span className="overdue-badge">OVERDUE</span>}
                        </div>
                      </div>
                    </div>
                    <div className="calendar-detail-actions">
                      <button
                        type="button"
                        className="btn-edit"
                        onClick={() => {
                          setShowCreateForm(false);
                          setEditingTask(task);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-delete"
                        onClick={() => deleteTask(task.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {(showCreateForm || editingTask) && (
        <TaskForm
          onSaveTask={handleSaveCalendarTask}
          editingTask={editingTask || { title: '', description: '', priority: 'medium', dueDate: selectedDateKey }}
          onCancelEdit={() => {
            setEditingTask(null);
            setShowCreateForm(false);
          }}
        />
      )}
    </div>
  );
}
