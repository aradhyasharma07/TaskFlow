// ==============================================================================
// Phase 4: Authenticated User-Specific Task Context
// File: frontend/src/context/TaskContext.jsx
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from './AuthContext';

const TaskContext = createContext(null);

export function TaskProvider({ children }) {
  const { user, token, logout } = useAuth();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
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
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, authHeaders, handleUnauthorized]);

  useEffect(() => {
    setTasks([]);
    setError(null);
    fetchTasks();
  }, [user?.id, token, fetchTasks]);

  const saveTask = useCallback(
    async (taskData, editingTask = null) => {
      try {
        if (editingTask) {
          const res = await fetch(`/api/tasks/${editingTask.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({ ...taskData, completed: editingTask.completed })
          });
          if (handleUnauthorized(res)) return null;
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || 'Failed to update task');
          }
          const updated = await res.json();
          setTasks((prev) => prev.map((t) => (t.id === editingTask.id ? updated : t)));
          showToast('Task updated successfully!', 'success');
          return updated;
        }

        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify(taskData)
        });
        if (handleUnauthorized(res)) return null;
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Failed to create task');
        }
        const created = await res.json();
        setTasks((prev) => [created, ...prev]);
        showToast('Task added successfully!', 'success');
        return created;
      } catch (err) {
        showToast(err.message, 'error');
        throw err;
      }
    },
    [authHeaders, handleUnauthorized, showToast]
  );

  const toggleComplete = useCallback(
    async (taskId, newStatus) => {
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
    },
    [tasks, authHeaders, handleUnauthorized, showToast]
  );

  const deleteTask = useCallback(
    async (taskId) => {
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
    },
    [authHeaders, handleUnauthorized, showToast]
  );

  const uploadAttachment = useCallback(
    async (taskId, file) => {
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
    },
    [authHeaders, handleUnauthorized, showToast]
  );

  const viewAttachment = useCallback(
    async (task) => {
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
    },
    [authHeaders, handleUnauthorized, showToast]
  );

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, pending, percentage };
  }, [tasks]);

  const clearTasks = useCallback(() => {
    setTasks([]);
    setError(null);
  }, []);

  const value = {
    tasks,
    loading,
    error,
    toast,
    stats,
    showToast,
    fetchTasks,
    saveTask,
    toggleComplete,
    deleteTask,
    uploadAttachment,
    viewAttachment,
    clearTasks
  };

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}

export function useOptionalTasks() {
  return useContext(TaskContext);
}

export function useTasks() {
  const ctx = useContext(TaskContext);
  if (!ctx) {
    throw new Error('useTasks must be used within a TaskProvider');
  }
  return ctx;
}
