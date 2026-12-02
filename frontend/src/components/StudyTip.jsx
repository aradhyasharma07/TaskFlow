// ==============================================================================
// Phase 9B.3: Refined Daily Study Tip Widget
// File: frontend/src/components/StudyTip.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';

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
    <section className="panel-card study-tip-modern">
      <div className="study-tip-header">
        <div className="study-tip-title-wrap">
          <span className="study-tip-badge-icon" aria-hidden="true">
            <Lightbulb size={16} strokeWidth={2} />
          </span>
          <div>
            <p className="study-tip-label">Daily Study Tip</p>
            {category && <span className="study-tip-category">{category}</span>}
          </div>
        </div>
        <button
          type="button"
          onClick={fetchTip}
          disabled={loading}
          className="btn-secondary btn-sm"
          aria-label="Fetch new study tip"
        >
          <RefreshCw size={13} className={loading ? 'ui-spinner' : ''} aria-hidden="true" />
          New Tip
        </button>
      </div>
      <p className="study-tip-text">
        {loading ? 'Loading study tip...' : `"${tip}"`}
      </p>
    </section>
  );
}
