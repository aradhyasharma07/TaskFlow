// ==============================================================================
// Phase 4: Daily Study Tip Widget
// File: frontend/src/components/StudyTip.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';

export default function StudyTip() {
  const [tip, setTip] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchTip = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tips/daily');
      if (!res.ok) throw new Error('Failed to fetch study tip');
      const data = await res.json();
      setTip(data.data.tip);
      setCategory(data.data.category);
    } catch {
      setTip('Review your lecture notes within 24 hours to boost retention.');
      setCategory('Study Strategy');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTip();
  }, []);

  return (
    <div className="card study-tip-card">
      <div className="study-tip-body">
        <span className="study-tip-icon" aria-hidden="true">💡</span>
        <div>
          <p className="study-tip-label">Daily Study Tip</p>
          <p className="study-tip-text">
            {loading ? 'Loading study tip...' : `"${tip}"`}
          </p>
          {category && <small className="study-tip-category">{category}</small>}
        </div>
      </div>
      <button
        type="button"
        onClick={fetchTip}
        disabled={loading}
        className="btn btn-secondary study-tip-btn"
      >
        ↻ New Tip
      </button>
    </div>
  );
}
