// ==============================================================================
// Phase 9B.4: Modern Task Creation & Editing Form
// File: frontend/src/components/TaskForm.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { Alert } from './ui';

export default function TaskForm({ onSaveTask, editingTask, onCancelEdit, inModal = false }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPriority('medium');
    setDueDate('');
    setError('');
  };

  useEffect(() => {
    if (editingTask) {
      setTitle(editingTask.title || '');
      setDescription(editingTask.description || '');
      setPriority(editingTask.priority || 'medium');
      setDueDate(editingTask.dueDate || '');
      setError('');
    } else {
      resetForm();
    }
  }, [editingTask]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    if (title.trim().length < 2) {
      setError('Task title must be at least 2 characters long.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const ok = await onSaveTask({
        title: title.trim(),
        description: description.trim(),
        priority,
        dueDate
      });
      if (ok !== false && !editingTask) {
        resetForm();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <form onSubmit={handleSubmit} noValidate>
      {error && (
        <Alert variant="error" className="auth-alert-gap">
          {error}
        </Alert>
      )}

      <div className="form-group">
        <label className="form-label" htmlFor="taskTitle">
          Task Title <span style={{ color: 'var(--color-danger)' }}>*</span>
        </label>
        <input
          id="taskTitle"
          type="text"
          className="form-input"
          placeholder="e.g., Complete Algorithms Lab Report"
          value={title}
          onChange={(e) => { setTitle(e.target.value); setError(''); }}
          disabled={submitting}
        />
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="taskDescription">Description</label>
        <textarea
          id="taskDescription"
          className="form-textarea"
          placeholder="Add notes, syllabus topics, or submission details (optional)"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={submitting}
        />
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="taskPriority">Priority</label>
          <select
            id="taskPriority"
            className="form-select"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            disabled={submitting}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="taskDueDate">Due Date</label>
          <input
            id="taskDueDate"
            type="date"
            className="form-input"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            disabled={submitting}
          />
        </div>
      </div>

      <div className="task-form-actions">
        {onCancelEdit && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancelEdit}
            disabled={submitting}
          >
            <X size={15} aria-hidden="true" />
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 size={15} className="ui-spinner" aria-hidden="true" />
              Saving...
            </>
          ) : editingTask ? (
            <>
              <Check size={15} aria-hidden="true" />
              Save Changes
            </>
          ) : (
            <>
              <Plus size={15} aria-hidden="true" />
              Create Task
            </>
          )}
        </button>
      </div>
    </form>
  );

  if (inModal) return content;

  return (
    <section className="panel-card">
      <h2 className="dashboard-section-title" style={{ marginBottom: '1rem' }}>
        {editingTask ? 'Edit Task' : 'New Task'}
      </h2>
      {content}
    </section>
  );
}
