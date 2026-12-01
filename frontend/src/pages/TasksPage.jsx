// ==============================================================================
// Phase 4: Full Task Management Page (My Tasks)
// File: frontend/src/pages/TasksPage.jsx
// ==============================================================================

import React, { useState, useMemo } from 'react';
import TaskForm from '../components/TaskForm';
import FilterControls from '../components/FilterControls';
import TaskCard from '../components/TaskCard';
import { useTasks } from '../context/TaskContext';

export default function TasksPage() {
  const {
    tasks,
    loading,
    error,
    fetchTasks,
    saveTask,
    toggleComplete,
    deleteTask,
    uploadAttachment,
    viewAttachment
  } = useTasks();

  const [editingTask, setEditingTask] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  const handleSave = async (taskData) => {
    const saved = await saveTask(taskData, editingTask);
    if (saved && editingTask) {
      setEditingTask(null);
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

  return (
    <div className="page-stack">
      <TaskForm
        onSaveTask={handleSave}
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
        <div className="card-header-row" style={{ marginBottom: '16px' }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            📋 Your Tasks ({filteredTasks.length})
          </h2>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchTasks}
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
          >
            ↻ Refresh
          </button>
        </div>

        {loading && (
          <div className="empty-state-box">
            <p>⏳ Loading your tasks...</p>
          </div>
        )}

        {error && (
          <div className="auth-alert auth-alert-error">
            <p>⚠️ Error: {error}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={fetchTasks}
              style={{ marginTop: '8px', padding: '6px 14px', fontSize: '0.85rem' }}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && filteredTasks.length === 0 && (
          <div className="empty-state-box">
            <span style={{ fontSize: '2.5rem' }} aria-hidden="true">📝</span>
            <h3 style={{ marginTop: '8px' }}>No tasks found</h3>
            <p>Add a new task above or adjust your search and filter criteria.</p>
          </div>
        )}

        {!loading && !error && filteredTasks.map((task) => (
          <TaskCard
            key={task.id || task._id}
            task={task}
            onToggleComplete={toggleComplete}
            onEdit={(t) => {
              setEditingTask(t);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDelete={deleteTask}
            onUploadAttachment={uploadAttachment}
            onViewAttachment={viewAttachment}
          />
        ))}
      </section>
    </div>
  );
}
