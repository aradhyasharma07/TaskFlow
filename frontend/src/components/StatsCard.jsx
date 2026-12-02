// ==============================================================================
// Phase 9B.3: Redesigned Statistic Card Component (supports Lucide icons & JSX)
// File: frontend/src/components/StatsCard.jsx
// ==============================================================================

import React from 'react';

export default function StatsCard({
  icon: IconOrNode,
  label,
  title,
  value,
  subtitle,
  type = 'total'
}) {
  const displayLabel = label || title;
  const isComponent =
    typeof IconOrNode === 'function' ||
    (typeof IconOrNode === 'object' && IconOrNode !== null && !React.isValidElement(IconOrNode));

  return (
    <div className="stat-card stat-card-modern">
      <div className="stat-card-top">
        <span className="stat-label">{displayLabel}</span>
        {IconOrNode && (
          <div className={`stat-icon stat-icon-sm stat-icon-${type}`} aria-hidden="true">
            {isComponent ? <IconOrNode size={18} strokeWidth={2} /> : IconOrNode}
          </div>
        )}
      </div>
      <div className="stat-card-bottom">
        <p className="stat-value tabular-nums">{value}</p>
        {subtitle && <span className="stat-subtitle">{subtitle}</span>}
      </div>
    </div>
  );
}
