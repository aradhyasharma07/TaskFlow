// ==============================================================================
// Phase 9B.8: Redesigned Admin Dashboard Overview Page
// File: frontend/src/pages/AdminDashboardPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Globe, Mail, RefreshCw, Shield, UserCheck, Users, UserX } from 'lucide-react';
import StatsCard from '../components/StatsCard';
import { Alert, EmptyState, LoadingSpinner } from '../components/ui';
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

  const studentPct = stats?.totalUsers ? Math.round((stats.studentUsers / stats.totalUsers) * 100) : 0;
  const adminPct = stats?.totalUsers ? Math.round((stats.adminUsers / stats.totalUsers) * 100) : 0;

  return (
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">Administrator Overview</h2>
          <p className="dashboard-welcome-subtitle">
            Monitor registered accounts, authentication providers, and active status across TaskFlow.
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button type="button" className="btn btn-secondary" onClick={fetchStats} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'ui-spinner' : ''} aria-hidden="true" />
            Refresh Stats
          </button>
          <Link to="/admin/users" className="btn btn-primary">
            <Users size={15} aria-hidden="true" />
            Manage Users
          </Link>
        </div>
      </section>

      {error && (
        <Alert variant="error">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchStats}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      {loading ? (
        <section className="panel-card">
          <LoadingSpinner label="Loading administrator statistics..." />
        </section>
      ) : !error && !stats ? (
        <section className="panel-card">
          <EmptyState
            icon={Shield}
            title="No administrator statistics available"
            description="Click Refresh Stats to query the latest user counts."
          />
        </section>
      ) : !error && stats && (
        <>
          <section className="analytics-stats-grid" aria-label="User Statistics">
            <StatsCard icon={Users} label="Total Users" value={stats.totalUsers} type="total" />
            <StatsCard icon={UserCheck} label="Active Users" value={stats.activeUsers} type="completed" />
            <StatsCard icon={UserX} label="Inactive Users" value={stats.inactiveUsers} type="overdue" />
            <StatsCard icon={Globe} label="Google Users" value={stats.googleUsers} type="percentage" />
            <StatsCard icon={Mail} label="Email / Password" value={stats.localUsers} type="pending" />
          </section>

          <section className="panel-card">
            <h3 className="dashboard-section-title" style={{ marginBottom: '1rem' }}>
              Role Breakdown
            </h3>
            <div className="priority-bars-list">
              <div className="priority-bar-row">
                <div className="priority-bar-header">
                  <span>Students</span>
                  <span>{stats.studentUsers} ({studentPct}%)</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${studentPct}%` }} />
                </div>
              </div>
              <div className="priority-bar-row">
                <div className="priority-bar-header">
                  <span>Administrators</span>
                  <span>{stats.adminUsers} ({adminPct}%)</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill bar-high" style={{ width: `${adminPct}%` }} />
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
