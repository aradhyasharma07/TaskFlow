// ==============================================================================
// Phase 9B.3: Redesigned Student Productivity Dashboard Overview
// File: frontend/src/pages/DashboardPage.jsx
// ==============================================================================

import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  ListTodo,
  Plus,
  Sparkles,
  Timer,
  TrendingUp
} from 'lucide-react';
import StatsCard from '../components/StatsCard';
import StudyTip from '../components/StudyTip';
import { Alert, Badge, EmptyState, LoadingSpinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';
import { formatDisplayDate, getTodayKey } from '../utils/dateUtils';

export default function DashboardPage() {
  const { user } = useAuth();
  const { tasks, loading, error, stats, fetchTasks, toggleComplete } = useTasks();

  const todayKey = getTodayKey();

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

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });

  return (
    <div className="dashboard-stack">
      {/* Compact Modern Welcome Bar */}
      <section className="dashboard-header-bar">
        <div>
          <span className="dashboard-date-kicker">{todayFormatted}</span>
          <h2 className="dashboard-welcome-title">
            Welcome back, {user?.name || 'Student'}
          </h2>
          <p className="dashboard-welcome-subtitle">
            Track live progress, upcoming deadlines, and focus priorities.
          </p>
        </div>

        <div className="dashboard-header-actions">
          <Link to="/focus" className="btn btn-secondary">
            <Timer size={16} aria-hidden="true" />
            Focus Zone
          </Link>
          <Link to="/calendar" className="btn btn-secondary">
            <Calendar size={16} aria-hidden="true" />
            Calendar
          </Link>
          <Link to="/tasks" className="btn btn-primary">
            <Plus size={16} aria-hidden="true" />
            New Task
          </Link>
        </div>
      </section>

      {/* Error State */}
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

      {/* 4 Live Statistic Cards */}
      <section aria-label="Task Statistics">
        <div className="stats-grid">
          <StatsCard icon={ListTodo} label="Total Tasks" value={stats.total} type="total" />
          <StatsCard icon={CheckCircle2} label="Completed" value={stats.completed} type="completed" />
          <StatsCard icon={Clock} label="Pending" value={stats.pending} type="pending" />
          <StatsCard icon={TrendingUp} label="Completion Rate" value={`${stats.percentage}%`} type="percentage" />
        </div>
      </section>

      {/* Completion Progress Bar */}
      <section className="panel-card dashboard-progress-card">
        <div className="progress-header">
          <div>
            <h3 className="dashboard-section-title">Overall Completion Progress</h3>
            <p className="dashboard-section-sub">
              {stats.completed} of {stats.total} tasks completed
            </p>
          </div>
          <Badge variant={stats.percentage >= 75 ? 'success' : 'primary'}>
            {stats.percentage}%
          </Badge>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={stats.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-fill" style={{ width: `${stats.percentage}%` }} />
        </div>
      </section>

      {/* Balanced 2-Column Workspace Grid */}
      <div className="dashboard-main-grid">
        <div className="dashboard-primary-col">
          {/* Upcoming Deadlines */}
          <section className="panel-card">
            <div className="card-header-row">
              <div className="dashboard-card-title-group">
                <Calendar size={17} className="dashboard-card-icon" aria-hidden="true" />
                <h3 className="dashboard-section-title">Upcoming Deadlines</h3>
              </div>
              <Link to="/tasks" className="dashboard-inline-link">
                View all <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <LoadingSpinner label="Loading deadlines..." />
            ) : upcomingDeadlines.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No upcoming deadlines"
                description="Pending tasks with due dates will appear here automatically."
                action={
                  <Link to="/tasks" className="btn btn-secondary btn-sm">
                    <Plus size={14} aria-hidden="true" /> Add Task with Deadline
                  </Link>
                }
              />
            ) : (
              <ul className="compact-task-list">
                {upcomingDeadlines.map((task) => {
                  const isOverdue = task.dueDate && task.dueDate < todayKey;
                  return (
                    <li key={task.id || task._id} className="compact-task-item">
                      <div className="compact-task-info">
                        <p className="compact-task-title">{task.title}</p>
                        <div className="compact-task-meta-row">
                          <span className={`compact-task-meta ${isOverdue ? 'text-danger' : ''}`}>
                            Due {formatDisplayDate(task.dueDate)}
                          </span>
                          {isOverdue && <Badge variant="danger">Overdue</Badge>}
                        </div>
                      </div>
                      <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                        {(task.priority || 'medium').toUpperCase()}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent Tasks */}
          <section className="panel-card">
            <div className="card-header-row">
              <div className="dashboard-card-title-group">
                <ListTodo size={17} className="dashboard-card-icon" aria-hidden="true" />
                <h3 className="dashboard-section-title">Recent Tasks</h3>
              </div>
              <Link to="/tasks" className="dashboard-inline-link">
                Open My Tasks <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <LoadingSpinner label="Loading recent tasks..." />
            ) : recentTasks.length === 0 ? (
              <EmptyState
                icon={ListTodo}
                title="No tasks created yet"
                description="Create your first academic task to start tracking progress."
                action={
                  <Link to="/tasks" className="btn btn-primary btn-sm">
                    <Plus size={14} aria-hidden="true" /> Create First Task
                  </Link>
                }
              />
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
                        {task.completed && <Check size={13} strokeWidth={2.8} />}
                      </button>
                      <div className="compact-task-info">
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

        {/* Right Productivity Rail */}
        <aside className="dashboard-side-col" aria-label="Productivity Tools">
          {/* AI Planner Quick-Access Card */}
          <section className="panel-card dashboard-ai-card">
            <div className="dashboard-ai-header">
              <span className="dashboard-ai-icon" aria-hidden="true">
                <Sparkles size={18} strokeWidth={2} />
              </span>
              <Badge variant="primary">Smart Study Planner</Badge>
            </div>
            <h3 className="dashboard-section-title" style={{ marginBottom: '0.35rem' }}>
              AI Study Schedule
            </h3>
            <p className="dashboard-section-sub" style={{ marginBottom: '1rem' }}>
              Prioritize pending deadlines and generate a balanced study &amp; break plan based on your available time.
            </p>
            <Link to="/assistant" className="btn btn-primary" style={{ width: '100%' }}>
              <Sparkles size={15} aria-hidden="true" />
              Open AI Planner
            </Link>
          </section>

          {/* Quick Actions */}
          <section className="panel-card">
            <h3 className="dashboard-section-title" style={{ marginBottom: '0.75rem' }}>
              Quick Actions
            </h3>
            <div className="dashboard-quick-links">
              <Link to="/focus" className="dashboard-quick-link-item">
                <span className="dashboard-quick-link-left">
                  <Timer size={16} aria-hidden="true" />
                  <span>Start Focus Session</span>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/calendar" className="dashboard-quick-link-item">
                <span className="dashboard-quick-link-left">
                  <Calendar size={16} aria-hidden="true" />
                  <span>Open Academic Calendar</span>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/reports" className="dashboard-quick-link-item">
                <span className="dashboard-quick-link-left">
                  <FileText size={16} aria-hidden="true" />
                  <span>Export CSV / PDF Report</span>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <StudyTip />
        </aside>
      </div>
    </div>
  );
}
