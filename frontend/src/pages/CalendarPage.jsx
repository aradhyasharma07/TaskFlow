// ==============================================================================
// Phase 9B.5: Redesigned Academic Calendar Page (Monthly & Weekly Views)
// File: frontend/src/pages/CalendarPage.jsx
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react';
import { useTasks } from '../context/TaskContext';
import TaskForm from '../components/TaskForm';
import { Alert, Badge, EmptyState, LoadingSpinner, Modal } from '../components/ui';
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
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
      setFormOpen(false);
      return true;
    }
    return false;
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteTask(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="dashboard-stack">
      <section className="panel-card calendar-toolbar">
        <div className="calendar-nav-group">
          <button
            type="button"
            className="btn-icon"
            onClick={() => handleNavigate(-1)}
            aria-label={viewMode === 'month' ? 'Previous month' : 'Previous week'}
          >
            <ChevronLeft size={16} />
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleToday}>
            Today
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => handleNavigate(1)}
            aria-label={viewMode === 'month' ? 'Next month' : 'Next week'}
          >
            <ChevronRight size={16} />
          </button>
          <h2 className="calendar-period-title">{headerLabel}</h2>
        </div>

        <div className="calendar-view-toggle" role="group" aria-label="Calendar view mode">
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'month' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('month')}
          >
            Month
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'week' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('week')}
          >
            Week
          </button>
        </div>
      </section>

      {error && (
        <Alert variant="error">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchTasks}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      <div className="calendar-layout">
        <section className="panel-card calendar-grid-card">
          <div className="calendar-weekdays">
            {WEEKDAY_NAMES.map((day) => (
              <div key={day} className="calendar-weekday-cell">{day}</div>
            ))}
          </div>

          {loading ? (
            <LoadingSpinner label="Loading calendar deadlines..." />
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
                    aria-label={`${formatDisplayDate(day.key)}, ${dayTasks.length} tasks`}
                  >
                    <div className="calendar-day-header">
                      <span className={`calendar-day-number ${isToday ? 'today-dot' : ''}`}>
                        {day.date.getDate()}
                      </span>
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

        <aside className="panel-card calendar-details-panel">
          <div className="card-header-row" style={{ marginBottom: '1rem' }}>
            <div>
              <h3 className="dashboard-section-title">
                {formatDisplayDate(selectedDateKey)}
              </h3>
              <span className="compact-task-meta">
                {selectedDayTasks.length} {selectedDayTasks.length === 1 ? 'task' : 'tasks'} scheduled
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
            >
              <Plus size={14} aria-hidden="true" />
              Add Task
            </button>
          </div>

          {selectedDayTasks.length === 0 ? (
            <EmptyState
              icon={CalendarIcon}
              title="No tasks on this date"
              description={`No deadlines scheduled for ${formatDisplayDate(selectedDateKey)}.`}
              action={
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setEditingTask(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus size={14} aria-hidden="true" /> Schedule Task
                </button>
              }
            />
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
                        {task.completed && <Check size={13} strokeWidth={2.8} />}
                      </button>
                      <div className="compact-task-info">
                        <p className={`compact-task-title ${task.completed ? 'completed' : ''}`}>
                          {task.title}
                        </p>
                        <div className="calendar-detail-badges">
                          <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                            {(task.priority || 'medium').toUpperCase()}
                          </span>
                          {overdue && <Badge variant="danger">Overdue</Badge>}
                        </div>
                      </div>
                    </div>
                    <div className="calendar-detail-actions">
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => {
                          setEditingTask(task);
                          setFormOpen(true);
                        }}
                        aria-label={`Edit "${task.title}"`}
                        title="Edit task"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon task-delete-icon-btn"
                        onClick={() => setDeleteTarget(task)}
                        aria-label={`Delete "${task.title}"`}
                        title="Delete task"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      <Modal
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditingTask(null); }}
        title={editingTask ? 'Edit Scheduled Task' : `New Task for ${formatDisplayDate(selectedDateKey)}`}
      >
        <TaskForm
          inModal
          onSaveTask={handleSaveCalendarTask}
          editingTask={editingTask || { title: '', description: '', priority: 'medium', dueDate: selectedDateKey }}
          onCancelEdit={() => {
            setEditingTask(null);
            setFormOpen(false);
          }}
        />
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Task"
      >
        <p className="dashboard-section-sub" style={{ marginBottom: '1.25rem' }}>
          Delete <strong>{deleteTarget?.title}</strong>? This action cannot be undone.
        </p>
        <div className="task-form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete Task'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
