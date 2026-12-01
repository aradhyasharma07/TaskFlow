// ==============================================================================
// Phase 3: Protected Student Task Dashboard Page (User-Isolated)
// File: frontend/src/pages/DashboardPage.jsx
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Header from '../components/Header';
import StatsCard from '../components/StatsCard';
import StudyTip from '../components/StudyTip';
import TaskForm from '../components/TaskForm';
import FilterControls from '../components/FilterControls';
import TaskCard from '../components/TaskCard';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage({ darkMode, toggleTheme }) {
  const { user, token, logout } = useAuth();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingTask, setEditingTask] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const authHeaders = useMemo(() => {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [token]);

  const handleUnauthorized = useCallback(
    (res) => {
      if (res.status === 401) {
        setTasks([]);
        setEditingTask(null);
        logout();
        return true;
      }
      return false;
    },
    [logout]
  );

  const fetchTasks = useCallback(async () => {
    if (!token) {
      setTasks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/tasks', { headers: authHeaders });
      if (handleUnauthorized(res)) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to fetch tasks`);
      const data = await res.json();
      setTasks(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, authHeaders, handleUnauthorized]);

  // Clear task state on account change or logout, then fetch for active user
  useEffect(() => {
    setTasks([]);
    setEditingTask(null);
    setError(null);
    fetchTasks();
  }, [user?.id, token, fetchTasks]);

  const handleLogout = useCallback(() => {
    setTasks([]);
    setEditingTask(null);
    setError(null);
    logout();
  }, [logout]);

  const handleSaveTask = async (taskData) => {
    try {
      if (editingTask) {
        const res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ ...taskData, completed: editingTask.completed })
        });
        if (handleUnauthorized(res)) return;
        if (!res.ok) throw new Error('Failed to update task');
        const updated = await res.json();
        setTasks((prev) => prev.map((t) => (t.id === editingTask.id ? updated : t)));
        setEditingTask(null);
        showToast('Task updated successfully!', 'success');
      } else {
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify(taskData)
        });
        if (handleUnauthorized(res)) return;
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to create task');
        }
        const created = await res.json();
        setTasks((prev) => [created, ...prev]);
        showToast('Task added successfully!', 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleComplete = async (taskId, newStatus) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          title: task.title,
          description: task.description,
          priority: task.priority,
          dueDate: task.dueDate,
          completed: newStatus
        })
      });

      if (handleUnauthorized(res)) return;
      if (!res.ok) throw new Error('Failed to update completion status');
      const updated = await res.json();
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      showToast(newStatus ? 'Task completed!' : 'Task marked as pending', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      if (handleUnauthorized(res)) return;
      if (!res.ok) throw new Error('Failed to delete task');
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      showToast('Task deleted successfully', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUploadAttachment = async (taskId, file) => {
    const formData = new FormData();
    formData.append('attachment', file);

    try {
      showToast('Uploading attachment...', 'info');
      const res = await fetch(`/api/tasks/${taskId}/upload`, {
        method: 'POST',
        headers: authHeaders,
        body: formData
      });

      if (handleUnauthorized(res)) return;
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to upload attachment');
      }

      const result = await res.json();
      setTasks((prev) => prev.map((t) => (t.id === taskId ? result.task : t)));
      showToast('Attachment uploaded successfully!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleViewAttachment = async (task) => {
    try {
      const res = await fetch(`/api/tasks/${task.id}/attachment`, {
        headers: authHeaders
      });
      if (handleUnauthorized(res)) return;
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to load attachment');
      }

      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!win) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = task.attachment?.split('_').slice(2).join('_') || 'attachment';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filteredTasks = useMemo(() => {
    const searchLower = search.toLowerCase().trim();

    const filtered = tasks.filter((task) => {
      const matchesSearch =
        (task.title || '').toLowerCase().includes(searchLower) ||
        (task.description || '').toLowerCase().includes(searchLower);

      let matchesStatus = true;
      if (statusFilter === 'pending') matchesStatus = !task.completed;
      if (statusFilter === 'completed') matchesStatus = Boolean(task.completed);

      return matchesSearch && matchesStatus;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'newest') return (b.id || 0) - (a.id || 0);
      if (sortBy === 'oldest') return (a.id || 0) - (b.id || 0);
      if (sortBy === 'alphabetical') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'priority') {
        const rank = { high: 3, medium: 2, low: 1 };
        return (rank[b.priority] || 2) - (rank[a.priority] || 2);
      }
      return 0;
    });
  }, [tasks, search, statusFilter, sortBy]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, pending, percentage };
  }, [tasks]);

  return (
    <div>
      <Header
        darkMode={darkMode}
        toggleTheme={toggleTheme}
        user={user}
        onLogout={handleLogout}
      />

      <main className="main-content">
        <div className="container">
          <StudyTip />

          <section>
            <h2 className="section-title">📊 Task Overview</h2>
            <div className="stats-grid">
              <StatsCard icon="📋" label="Total Tasks" value={stats.total} type="total" />
              <StatsCard icon="✓" label="Completed" value={stats.completed} type="completed" />
              <StatsCard icon="⏳" label="Pending" value={stats.pending} type="pending" />
              <StatsCard icon="📈" label="Completion %" value={`${stats.percentage}%`} type="percentage" />
            </div>
          </section>

          <TaskForm
            onSaveTask={handleSaveTask}
            editingTask={editingTask}
            onCancelEdit={() => setEditingTask(null)}
          />

          <FilterControls
            search={search}
            setSearch={setSearch}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            sortBy={sortBy}
            setSortBy={setSortBy}
          />

          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 className="section-title" style={{ margin: 0 }}>
                📋 Your Tasks ({filteredTasks.length})
              </h2>
              <button
                className="btn"
                onClick={fetchTasks}
                style={{ padding: '4px 10px', fontSize: '0.8rem', background: 'var(--color-bg-tertiary)' }}
              >
                🔄 Refresh
              </button>
            </div>

            {loading && (
              <div style={{ textAlign: 'center', padding: '30px' }}>
                <p>⏳ Loading tasks from backend...</p>
              </div>
            )}

            {error && (
              <div style={{ padding: '16px', background: 'var(--color-danger-light)', color: 'var(--color-danger)', borderRadius: '8px' }}>
                <p>⚠️ Error: {error}</p>
                <button className="btn btn-primary" onClick={fetchTasks} style={{ marginTop: '8px', padding: '4px 12px', fontSize: '0.8rem' }}>
                  Retry
                </button>
              </div>
            )}

            {!loading && !error && filteredTasks.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--color-text-secondary)' }}>
                <span style={{ fontSize: '2.5rem' }}>📝</span>
                <h3 style={{ marginTop: '8px' }}>No tasks found</h3>
                <p>Add a new task above or adjust your search filter.</p>
              </div>
            )}

            {!loading && !error && filteredTasks.map((task) => (
              <TaskCard
                key={task.id || task._id}
                task={task}
                onToggleComplete={handleToggleComplete}
                onEdit={(t) => { setEditingTask(t); window.scrollTo({ top: 350, behavior: 'smooth' }); }}
                onDelete={handleDeleteTask}
                onUploadAttachment={handleUploadAttachment}
                onViewAttachment={handleViewAttachment}
              />
            ))}
          </section>

          <section className="card" style={{ marginTop: '10px' }}>
            <h2 className="section-title">Meet Our Team</h2>
            <div style={{ display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <a href="/team/aradhya/index.html" style={{ color: 'var(--color-primary)' }}>👤 Aradhya</a>
              <a href="/team/aaryan/index.html" style={{ color: 'var(--color-primary)' }}>👤 Aaryan</a>
              <a href="/team/gunit/index.html" style={{ color: 'var(--color-primary)' }}>👤 Gunit</a>
            </div>
          </section>
        </div>
      </main>

      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            background: 'var(--color-bg)',
            color: 'var(--color-text-primary)',
            padding: '12px 20px',
            borderRadius: '8px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
            borderLeft: `5px solid ${toast.type === 'success' ? '#10b981' : toast.type === 'error' ? '#ef4444' : '#3b82f6'}`,
            zIndex: 1000
          }}
        >
          {toast.type === 'success' ? '✅' : toast.type === 'error' ? '⚠️' : 'ℹ️'} {toast.message}
        </div>
      )}
    </div>
  );
}
