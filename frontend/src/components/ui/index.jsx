// ==============================================================================
// Phase 9B.1: Shared Reusable UI Foundation Components
// File: frontend/src/components/ui/index.jsx
// ==============================================================================

import React, { useEffect } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Info,
  Loader2,
  X
} from 'lucide-react';

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const variantClass = `btn-${variant}`;
  const sizeClass = size === 'md' ? '' : `btn-${size}`;
  return (
    <button
      type={type}
      className={`btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ className = '', children, ...props }) {
  return (
    <div className={`panel-card ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function Badge({ variant = 'neutral', className = '', children, ...props }) {
  return (
    <span className={`ui-badge ui-badge-${variant} ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}

export function LoadingSpinner({ label = 'Loading...', size = 20, className = '' }) {
  return (
    <div className={`ui-loading-state ${className}`.trim()} role="status" aria-live="polite">
      <Loader2 size={size} className="ui-spinner" aria-hidden="true" />
      {label && <span>{label}</span>}
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = '',
  action = null,
  className = ''
}) {
  return (
    <div className={`ui-empty-state ${className}`.trim()}>
      <div className="ui-empty-state-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={1.8} />
      </div>
      <p className="ui-empty-state-title">{title}</p>
      {description && <p className="ui-empty-state-desc">{description}</p>}
      {action && <div style={{ marginTop: '0.5rem' }}>{action}</div>}
    </div>
  );
}

const ALERT_ICONS = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
  warning: AlertTriangle
};

export function Alert({ variant = 'info', className = '', children, ...props }) {
  const Icon = ALERT_ICONS[variant] || Info;
  return (
    <div
      className={`alert-${variant} ${className}`.trim()}
      role={variant === 'error' ? 'alert' : 'status'}
      {...props}
    >
      <Icon size={18} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
      <div style={{ flex: 1 }}>{children}</div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, className = '' }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className={`panel-card modal-card ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Dialog'}
      >
        {(title || onClose) && (
          <div className="panel-header" style={{ marginBottom: '1rem' }}>
            {title && <h3>{title}</h3>}
            {onClose && (
              <button
                type="button"
                className="btn-icon"
                onClick={onClose}
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
