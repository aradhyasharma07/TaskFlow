// ==============================================================================
// Phase 5B: Admin Manage Users Page
// File: frontend/src/pages/AdminUsersPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';

export default function AdminUsersPage() {
  const { user: currentUser, token, logout } = useAuth();

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false
  });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  // Add Student Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [adding, setAdding] = useState(false);

  // Edit User Modal state
  const [editingUser, setEditingUser] = useState(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('student');
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchUsers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');

    const params = new URLSearchParams({
      page: String(page),
      limit: '10'
    });
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter !== 'all') params.set('role', roleFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (providerFilter !== 'all') params.set('authProvider', providerFilter);

    try {
      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to load users (${res.status})`);
      setUsers(data.users || []);
      setPagination(data.pagination || pagination);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, page, search, roleFilter, statusFilter, providerFilter, logout]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleAddUser = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (newName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Name must be at least 2 characters long.' });
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(newEmail.trim())) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: 'Password must be at least 6 characters long.' });
      return;
    }

    setAdding(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword
        })
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create user');

      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setShowAddForm(false);
      setFeedback({ type: 'success', text: data.message || 'Student account created.' });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setAdding(false);
    }
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setEditName(u.name || '');
    setEditRole(u.role || 'student');
    setEditActive(u.isActive !== false);
    setFeedback(null);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: editName.trim(),
          role: editRole,
          isActive: editActive
        })
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update user');

      setEditingUser(null);
      setFeedback({ type: 'success', text: 'User updated successfully.' });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (u) => {
    setFeedback(null);
    const nextActive = !(u.isActive !== false);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ isActive: nextActive })
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update account status');

      setFeedback({
        type: 'success',
        text: `User ${u.email} ${nextActive ? 'activated' : 'deactivated'}.`
      });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleDeleteUser = async (u) => {
    if (
      !window.confirm(
        `Delete user "${u.email}" and all of their tasks, attachments, and activity logs? This cannot be undone.`
      )
    ) {
      return;
    }

    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');

      setFeedback({ type: 'success', text: `Deleted user ${u.email} and associated data.` });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="page-stack">
      {feedback && (
        <div
          className={`auth-alert ${feedback.type === 'error' ? 'auth-alert-error' : 'auth-alert-info'}`}
          role="status"
        >
          {feedback.type === 'error' ? '⚠️ ' : '✓ '}
          {feedback.text}
        </div>
      )}

      {/* Search, Filters & Add Student Button */}
      <section className="card">
        <div className="card-header-row" style={{ marginBottom: '14px' }}>
          <h2 className="section-title" style={{ margin: 0 }}>Directory Filters</h2>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '8px 14px', fontSize: '0.88rem' }}
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm ? 'Close Form' : '+ Add Student'}
          </button>
        </div>

        <div className="admin-filters-grid">
          <div>
            <label className="form-label" htmlFor="adminSearch">Search</label>
            <input
              id="adminSearch"
              type="text"
              className="form-input"
              placeholder="Name or email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="adminRoleFilter">Role</label>
            <select
              id="adminRoleFilter"
              className="form-select"
              value={roleFilter}
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
            >
              <option value="all">All Roles</option>
              <option value="student">Student</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="adminStatusFilter">Status</label>
            <select
              id="adminStatusFilter"
              className="form-select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="adminProviderFilter">Provider</label>
            <select
              id="adminProviderFilter"
              className="form-select"
              value={providerFilter}
              onChange={(e) => { setProviderFilter(e.target.value); setPage(1); }}
            >
              <option value="all">All Providers</option>
              <option value="local">Email &amp; Password</option>
              <option value="google">Google Sign-In</option>
            </select>
          </div>
        </div>
      </section>

      {/* Add Student Form */}
      {showAddForm && (
        <section className="card">
          <h3 className="section-title">Add Student Account</h3>
          <p className="settings-helper">
            Created accounts require email OTP verification on sign-in. Passwords are never emailed.
          </p>
          <form onSubmit={handleAddUser}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="adminNewName">Full Name</label>
                <input
                  id="adminNewName"
                  type="text"
                  className="form-input"
                  placeholder="Enter full name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  disabled={adding}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="adminNewEmail">Email Address</label>
                <input
                  id="adminNewEmail"
                  type="email"
                  className="form-input"
                  placeholder="student@university.edu"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  disabled={adding}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="adminNewPass">Initial Password</label>
              <input
                id="adminNewPass"
                type="password"
                className="form-input"
                placeholder="Minimum 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={adding}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {adding ? 'Creating...' : 'Create Student Account'}
            </button>
          </form>
        </section>
      )}

      {/* Users Table */}
      <section className="card">
        <div className="card-header-row" style={{ marginBottom: '14px' }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            Users ({pagination.total})
          </h2>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={fetchUsers}
          >
            ↻ Refresh
          </button>
        </div>

        {loading && <div className="empty-state-box">⏳ Loading users...</div>}

        {error && (
          <div className="auth-alert auth-alert-error">
            <p>⚠️ {error}</p>
            <button type="button" className="btn btn-primary" style={{ marginTop: '8px', padding: '6px 12px', fontSize: '0.85rem' }} onClick={fetchUsers}>
              Retry
            </button>
          </div>
        )}

        {!loading && !error && users.length === 0 && (
          <div className="empty-state-box">
            <p>No users match the selected search or filter criteria.</p>
          </div>
        )}

        {!loading && !error && users.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Provider</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = String(u.id) === String(currentUser?.id);
                  const active = u.isActive !== false;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="admin-user-cell">
                          <span className="admin-user-name">
                            {u.name} {isSelf && <small className="admin-self-tag">(You)</small>}
                          </span>
                          <span className="admin-user-email">{u.email}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`history-badge ${u.role === 'admin' ? 'history-badge-info' : 'history-badge-neutral'}`}>
                          {u.role}
                        </span>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{u.authProvider}</td>
                      <td>
                        <span className={`history-badge ${active ? 'history-badge-success' : 'history-badge-danger'}`}>
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button type="button" className="btn-edit" onClick={() => openEditModal(u)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-edit"
                            disabled={isSelf}
                            onClick={() => handleToggleActive(u)}
                            title={isSelf ? 'Cannot deactivate yourself' : undefined}
                          >
                            {active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="btn-delete"
                            disabled={isSelf}
                            onClick={() => handleDeleteUser(u)}
                            title={isSelf ? 'Cannot delete yourself' : undefined}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && pagination.totalPages > 1 && (
          <div className="pagination-row">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!pagination.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← Previous
            </button>
            <span className="pagination-info">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!pagination.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next →
            </button>
          </div>
        )}
      </section>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="editUserModalTitle">
          <div className="card modal-card">
            <h3 id="editUserModalTitle" className="section-title">
              Edit User ({editingUser.email})
            </h3>
            <form onSubmit={handleSaveEdit}>
              <div className="form-group">
                <label className="form-label" htmlFor="editUserName">Full Name</label>
                <input
                  id="editUserName"
                  type="text"
                  className="form-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  disabled={savingEdit}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="editUserRole">Role</label>
                  <select
                    id="editUserRole"
                    className="form-select"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    disabled={savingEdit || String(editingUser.id) === String(currentUser?.id)}
                  >
                    <option value="student">student</option>
                    <option value="admin">admin</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="editUserActive">Account Status</label>
                  <select
                    id="editUserActive"
                    className="form-select"
                    value={editActive ? 'active' : 'inactive'}
                    onChange={(e) => setEditActive(e.target.value === 'active')}
                    disabled={savingEdit || String(editingUser.id) === String(currentUser?.id)}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingUser(null)}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
