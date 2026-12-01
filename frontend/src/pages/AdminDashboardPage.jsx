// ==============================================================================
// Phase 5B: Admin Dashboard Overview Page
// File: frontend/src/pages/AdminDashboardPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import StatsCard from '../components/StatsCard';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboardPage() {
  const { token, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStats = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to load admin stats (${res.status})`);
      setStats(data.stats);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return (
    <div className="page-stack">
      <section className="card dashboard-hero">
        <div>
          <h2 className="dashboard-hero-title">Administrator Overview</h2>
          <p className="dashboard-hero-subtitle">
            Monitor registered student accounts, sign-in providers, and account status across TaskFlow.
          </p>
        </div>
        <div className="dashboard-quick-actions">
          <Link to="/admin/users" className="btn btn-primary">
            👥 Manage Users
          </Link>
          <button type="button" className="btn btn-secondary" onClick={fetchStats}>
            ↻ Refresh Stats
          </button>
        </div>
      </section>

      {loading && <div className="card empty-state-box">⏳ Loading administrator statistics...</div>}

      {error && (
        <div className="auth-alert auth-alert-error">
          <p>⚠️ {error}</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: '8px', padding: '6px 12px', fontSize: '0.85rem' }} onClick={fetchStats}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && stats && (
        <>
          <section className="analytics-stats-grid">
            <StatsCard icon="👥" label="Total Users" value={stats.totalUsers} type="total" />
            <StatsCard icon="✓" label="Active Users" value={stats.activeUsers} type="completed" />
            <StatsCard icon="⛔" label="Inactive Users" value={stats.inactiveUsers} type="overdue" />
            <StatsCard icon="🔵" label="Google Users" value={stats.googleUsers} type="percentage" />
            <StatsCard icon="✉️" label="Email / Password" value={stats.localUsers} type="pending" />
          </section>

          <section className="card">
            <h3 className="section-title">Role Breakdown</h3>
            <div className="settings-details-grid">
              <div className="settings-detail-item">
                <span className="settings-detail-label">Students</span>
                <span className="settings-detail-value">{stats.studentUsers}</span>
              </div>
              <div className="settings-detail-item">
                <span className="settings-detail-label">Administrators</span>
                <span className="settings-detail-value">{stats.adminUsers}</span>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
