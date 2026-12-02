// ==============================================================================
// Phase 9B.4: Redesigned My Tasks Page (Modal Create/Edit & Confirm Delete)
// File: frontend/src/pages/TasksPage.jsx
// ==============================================================================

import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ListTodo, Plus, RefreshCw } from 'lucide-react';
import TaskForm from '../components/TaskForm';
import FilterControls from '../components/FilterControls';
import TaskCard from '../components/TaskCard';
import { Alert, Badge, EmptyState, LoadingSpinner, Modal } from '../components/ui';
import { useTasks } from '../context/TaskContext';
import { getTodayKey } from '../utils/dateUtils';

export default function TasksPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const {
    tasks,
    loading,
    error,
    stats,
    fetchTasks,
    saveTask,
    toggleComplete,
    deleteTask,
    uploadAttachment,
    viewAttachment
  } = useTasks();

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  useEffect(() => {
    if (!taskId || loading || tasks.length === 0) return;
    const match = tasks.find(
      (t) => String(t._id) === String(taskId) || String(t.id) === String(taskId)
    );
    if (match) {
      setEditingTask(match);
      setFormModalOpen(true);
    }
  }, [taskId, tasks, loading]);

  const todayKey = getTodayKey();
  const overdueCount = useMemo(
    () => tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < todayKey).length,
    [tasks, todayKey]
  );

  const handleOpenNew = () => {
    setEditingTask(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    setFormModalOpen(true);
  };

  const handleCloseForm = () => {
    setFormModalOpen(false);
    setEditingTask(null);
    if (taskId) {
      navigate('/tasks', { replace: true });
    }
  };

  const handleSave = async (taskData) => {
    const saved = await saveTask(taskData, editingTask);
    if (saved) {
      handleCloseForm();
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

  const filteredTasks = useMemo(() => {
    const searchLower = search.toLowerCase().trim();

    const filtered = tasks.filter((task) => {
      const matchesSearch =
        (task.title || '').toLowerCase().includes(searchLower) ||
        (task.description || '').toLowerCase().includes(searchLower);

      let matchesStatus = true;
      if (statusFilter === 'pending') matchesStatus = !task.completed;
      if (statusFilter === 'completed') matchesStatus = Boolean(task.completed);
      if (statusFilter === 'overdue') {
        matchesStatus = Boolean(!task.completed && task.dueDate && task.dueDate < todayKey);
      }

      return matchesSearch && matchesStatus;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'newest') return (b.id || 0) - (a.id || 0);
      if (sortBy === 'oldest') return (a.id || 0) - (b.id || 0);
      if (sortBy === 'alphabetical') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'dueDate') {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (sortBy === 'priority') {
        const rank = { high: 3, medium: 2, low: 1 };
        return (rank[b.priority] || 2) - (rank[a.priority] || 2);
      }
      return 0;
    });
  }, [tasks, search, statusFilter, sortBy, todayKey]);

  return (
    <div className="dashboard-stack">
      {/* Modern Header */}
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">My Tasks</h2>
          <div className="tasks-header-badges">
            <Badge variant="neutral">{stats.total} Total</Badge>
            <Badge variant="info">{stats.pending} Pending</Badge>
            <Badge variant="success">{stats.completed} Completed</Badge>
            {overdueCount > 0 && <Badge variant="danger">{overdueCount} Overdue</Badge>}
          </div>
        </div>

        <div className="dashboard-header-actions">
          <button type="button" className="btn btn-secondary" onClick={fetchTasks} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'ui-spinner' : ''} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={handleOpenNew}>
            <Plus size={16} aria-hidden="true" />
            New Task
          </button>
        </div>
      </section>

      <FilterControls
        search={search}
        setSearch={setSearch}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        sortBy={sortBy}
        setSortBy={setSortBy}
      />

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

      <section className="panel-card">
        <div className="card-header-row" style={{ marginBottom: '1rem' }}>
          <h3 className="dashboard-section-title">
            Tasks ({filteredTasks.length})
          </h3>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading your tasks..." />
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={ListTodo}
            title={tasks.length === 0 ? 'No tasks yet' : 'No matching tasks'}
            description={
              tasks.length === 0
                ? 'Create your first task to start organizing coursework and deadlines.'
                : 'Try adjusting your search query or status filter.'
            }
            action={
              tasks.length === 0 ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleOpenNew}>
                  <Plus size={14} aria-hidden="true" /> Create First Task
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { setSearch(''); setStatusFilter('all'); }}
                >
                  Clear Filters
                </button>
              )
            }
          />
        ) : (
          <div className="task-rows-list">
            {filteredTasks.map((task) => (
              <TaskCard
                key={task.id || task._id}
                task={task}
                onToggleComplete={toggleComplete}
                onEdit={handleOpenEdit}
                onDelete={(t) => setDeleteTarget(t)}
                onUploadAttachment={uploadAttachment}
                onViewAttachment={viewAttachment}
              />
            ))}
          </div>
        )}
      </section>

      {/* Create / Edit Modal */}
      <Modal
        open={formModalOpen}
        onClose={handleCloseForm}
        title={editingTask ? 'Edit Task' : 'Create New Task'}
      >
        <TaskForm
          inModal
          onSaveTask={handleSave}
          editingTask={editingTask}
          onCancelEdit={handleCloseForm}
        />
      </Modal>

      {/* Accessible Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Task"
      >
        <p className="dashboard-section-sub" style={{ marginBottom: '1.25rem' }}>
          Are you sure you want to delete <strong>{deleteTarget?.title}</strong>? This action cannot be undone.
        </p>
        <div className="task-form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirmDelete}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete Task'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
