// ==============================================================================
// Phase 4: Student Productivity Dashboard Overview Page
// File: frontend/src/pages/DashboardPage.jsx
// ==============================================================================

import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import StatsCard from '../components/StatsCard';
import StudyTip from '../components/StudyTip';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';

export default function DashboardPage() {
  const { user } = useAuth();
  const { tasks, loading, error, stats, fetchTasks, toggleComplete } = useTasks();

  const upcomingDeadlines = useMemo(() => {
    return tasks
      .filter((t) => !t.completed && t.dueDate)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 5);
  }, [tasks]);

  const recentTasks = useMemo(() => {
    return [...tasks]
      .sort((a, b) => (b.id || 0) - (a.id || 0))
      .slice(0, 5);
  }, [tasks]);

  return (
    <div className="page-stack">
      {/* Welcome & Quick Actions */}
      <section className="card dashboard-hero">
        <div>
          <h2 className="dashboard-hero-title">
            Welcome back, {user?.name || 'Student'}
          </h2>
          <p className="dashboard-hero-subtitle">
            Here is your live task progress and upcoming academic deadlines.
          </p>
        </div>
        <div className="dashboard-quick-actions">
          <Link to="/tasks" className="btn btn-primary">
            + Manage Tasks
          </Link>
          <Link to="/settings" className="btn btn-secondary">
            ⚙️ Settings
          </Link>
        </div>
      </section>

      {/* Real User-Specific Stats */}
      <section>
        <div className="stats-grid">
          <StatsCard icon="📋" label="Total Tasks" value={stats.total} type="total" />
          <StatsCard icon="✓" label="Completed" value={stats.completed} type="completed" />
          <StatsCard icon="⏳" label="Pending" value={stats.pending} type="pending" />
          <StatsCard icon="📈" label="Completion Rate" value={`${stats.percentage}%`} type="percentage" />
        </div>
      </section>

      {/* Completion Progress Bar */}
      <section className="card">
        <div className="progress-header">
          <h3 className="section-title" style={{ margin: 0 }}>Overall Completion Progress</h3>
          <span className="progress-percent-label">{stats.completed} of {stats.total} completed ({stats.percentage}%)</span>
        </div>
        <div className="progress-track" role="progressbar" aria-valuenow={stats.percentage} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${stats.percentage}%` }} />
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="auth-alert auth-alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>⚠️ {error}</span>
          <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.85rem' }} onClick={fetchTasks}>
            Retry
          </button>
        </div>
      )}

      {/* Upcoming Deadlines & Recent Tasks Grid */}
      <div className="dashboard-two-col">
        <section className="card">
          <div className="card-header-row">
            <h3 className="section-title" style={{ margin: 0 }}>📅 Upcoming Deadlines</h3>
            <Link to="/tasks" className="auth-link" style={{ fontSize: '0.85rem' }}>View all →</Link>
          </div>

          {loading ? (
            <p className="muted-state-text">Loading deadlines...</p>
          ) : upcomingDeadlines.length === 0 ? (
            <div className="compact-empty-state">
              <p>No pending tasks with due dates.</p>
              <Link to="/tasks" className="auth-link">Add a task with a deadline</Link>
            </div>
          ) : (
            <ul className="compact-task-list">
              {upcomingDeadlines.map((task) => (
                <li key={task.id || task._id} className="compact-task-item">
                  <div>
                    <p className="compact-task-title">{task.title}</p>
                    <span className="compact-task-meta">
                      Due {new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                  <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                    {(task.priority || 'medium').toUpperCase()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-header-row">
            <h3 className="section-title" style={{ margin: 0 }}>🕒 Recent Tasks</h3>
            <Link to="/tasks" className="auth-link" style={{ fontSize: '0.85rem' }}>Open My Tasks →</Link>
          </div>

          {loading ? (
            <p className="muted-state-text">Loading recent tasks...</p>
          ) : recentTasks.length === 0 ? (
            <div className="compact-empty-state">
              <p>You have not created any tasks yet.</p>
              <Link to="/tasks" className="auth-link">Create your first task</Link>
            </div>
          ) : (
            <ul className="compact-task-list">
              {recentTasks.map((task) => (
                <li key={task.id || task._id} className="compact-task-item">
                  <div className="recent-task-left">
                    <button
                      type="button"
                      className={`quick-check-btn ${task.completed ? 'checked' : ''}`}
                      onClick={() => toggleComplete(task.id, !task.completed)}
                      aria-label={task.completed ? 'Mark task as pending' : 'Mark task as completed'}
                      title={task.completed ? 'Mark pending' : 'Mark completed'}
                    >
                      {task.completed ? '✓' : ''}
                    </button>
                    <div>
                      <p className={`compact-task-title ${task.completed ? 'completed' : ''}`}>
                        {task.title}
                      </p>
                      <span className="compact-task-meta">
                        {task.completed ? 'Completed' : 'Pending'}
                      </span>
                    </div>
                  </div>
                  <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                    {(task.priority || 'medium').toUpperCase()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <StudyTip />
    </div>
  );
}
