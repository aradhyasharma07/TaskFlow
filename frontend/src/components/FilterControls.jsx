// ==============================================================================
// Phase 9B.4: Compact Search, Filter & Sort Toolbar
// File: frontend/src/components/FilterControls.jsx
// ==============================================================================

import React from 'react';
import { Search } from 'lucide-react';

export default function FilterControls({
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  sortBy,
  setSortBy
}) {
  return (
    <section className="panel-card tasks-filter-bar" aria-label="Search and Filter Tasks">
      <div className="tasks-filter-grid">
        <div className="tasks-search-col">
          <label className="form-label" htmlFor="reactSearch">Search</label>
          <div className="auth-input-wrap">
            <Search size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="reactSearch"
              type="text"
              className="form-input auth-input-with-icon"
              placeholder="Search by title or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="form-label" htmlFor="reactFilter">Status</label>
          <select
            id="reactFilter"
            className="form-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Tasks</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="reactSort">Sort By</label>
          <select
            id="reactSort"
            className="form-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="priority">Priority (High → Low)</option>
            <option value="dueDate">Due Date (Earliest)</option>
            <option value="alphabetical">Title (A - Z)</option>
          </select>
        </div>
      </div>
    </section>
  );
}
