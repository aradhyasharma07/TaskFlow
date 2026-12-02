// ==============================================================================
// Phase 9B.4: Modern Task Item Card
// File: frontend/src/components/TaskCard.jsx
// ==============================================================================

import React, { useRef } from 'react';
import { Calendar, Check, ExternalLink, Paperclip, Pencil, Trash2, Upload } from 'lucide-react';
import { Badge } from './ui';
import { formatDisplayDate, getTodayKey } from '../utils/dateUtils';

export default function TaskCard({
  task,
  onToggleComplete,
  onEdit,
  onDelete,
  onUploadAttachment,
  onViewAttachment
}) {
  const fileInputRef = useRef(null);

  const priority = task.priority || 'medium';
  const isCompleted = Boolean(task.completed);
  const todayKey = getTodayKey();
  const isOverdue = Boolean(!isCompleted && task.dueDate && task.dueDate < todayKey);
  const formattedDate = formatDisplayDate(task.dueDate);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file && onUploadAttachment) {
      onUploadAttachment(task.id, file);
    }
    e.target.value = '';
  };

  const attachmentName = task.attachment
    ? task.attachment.split('_').slice(2).join('_') || 'Attachment'
    : '';

  return (
    <article className={`task-row-card ${isCompleted ? 'is-completed' : ''} ${isOverdue ? 'is-overdue' : ''}`}>
      <div className="task-row-main">
        <button
          type="button"
          className={`quick-check-btn task-row-checkbox ${isCompleted ? 'checked' : ''}`}
          onClick={() => onToggleComplete(task.id, !isCompleted)}
          aria-label={isCompleted ? `Mark "${task.title}" as pending` : `Mark "${task.title}" as completed`}
          title={isCompleted ? 'Mark pending' : 'Mark completed'}
        >
          {isCompleted && <Check size={13} strokeWidth={2.8} />}
        </button>

        <div className="task-row-content">
          <div className="task-row-title-line">
            <h3 className={`task-row-title ${isCompleted ? 'completed' : ''}`}>
              {task.title}
            </h3>
            <div className="task-row-badges">
              <span className={`priority-badge priority-${priority}`}>
                {priority.toUpperCase()}
              </span>
              {isCompleted ? (
                <Badge variant="success">Completed</Badge>
              ) : isOverdue ? (
                <Badge variant="danger">Overdue</Badge>
              ) : (
                <Badge variant="info">Pending</Badge>
              )}
            </div>
          </div>

          {task.description && (
            <p className="task-row-desc">{task.description}</p>
          )}

          <div className="task-row-meta">
            <span className={`task-row-meta-item ${isOverdue ? 'text-danger' : ''}`}>
              <Calendar size={13} aria-hidden="true" />
              {task.dueDate ? `Due ${formattedDate}` : 'No due date'}
            </span>

            {task.attachment && (
              <button
                type="button"
                className="task-attachment-link"
                onClick={() => onViewAttachment && onViewAttachment(task)}
              >
                <Paperclip size={13} aria-hidden="true" />
                <span>{attachmentName}</span>
                <ExternalLink size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="task-row-actions">
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: 'none' }}
          onChange={handleFileChange}
          accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => fileInputRef.current && fileInputRef.current.click()}
          title={task.attachment ? 'Replace attached file' : 'Attach file'}
        >
          <Upload size={13} aria-hidden="true" />
          <span>{task.attachment ? 'Replace' : 'Attach'}</span>
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={() => onEdit(task)}
          aria-label={`Edit "${task.title}"`}
          title="Edit task"
        >
          <Pencil size={15} />
        </button>

        <button
          type="button"
          className="btn-icon task-delete-icon-btn"
          onClick={() => onDelete(task)}
          aria-label={`Delete "${task.title}"`}
          title="Delete task"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </article>
  );
}
