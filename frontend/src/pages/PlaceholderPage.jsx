// ==============================================================================
// Phase 4: Scheduled Future-Phase Feature Placeholder Page
// File: frontend/src/pages/PlaceholderPage.jsx
// ==============================================================================

import React from 'react';
import { Link } from 'react-router-dom';

export default function PlaceholderPage({ icon, title, phaseLabel, description }) {
  return (
    <div className="page-stack">
      <div className="card placeholder-card">
        <div className="placeholder-icon" aria-hidden="true">{icon}</div>
        <span className="placeholder-badge">{phaseLabel}</span>
        <h2 className="placeholder-title">{title}</h2>
        <p className="placeholder-description">{description}</p>
        <div className="placeholder-actions">
          <Link to="/" className="btn btn-primary">
            Back to Dashboard
          </Link>
          <Link to="/tasks" className="btn btn-secondary">
            Go to My Tasks
          </Link>
        </div>
      </div>
    </div>
  );
}
