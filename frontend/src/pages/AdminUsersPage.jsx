// ==============================================================================
// Phase 9B.8: Redesigned Admin Manage Users Page
// File: frontend/src/pages/AdminUsersPage.jsx
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { Alert, Badge, EmptyState, LoadingSpinner, Modal } from '../components/ui';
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

  // Add Student Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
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

  // Delete Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
    if (adding) return;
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
      setAddModalOpen(false);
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
    if (!editingUser || savingEdit) return;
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

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');

      setFeedback({ type: 'success', text: `Deleted user ${deleteTarget.email} and associated data.` });
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="dashboard-stack">
      <section className="dashboard-header-bar">
        <div>
          <h2 className="dashboard-welcome-title">Manage Users</h2>
          <p className="dashboard-welcome-subtitle">
            Search, filter, create student accounts, and manage roles or account status ({pagination.total} total).
          </p>
        </div>
        <div className="dashboard-header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => { setFeedback(null); setAddModalOpen(true); }}
          >
            <UserPlus size={15} aria-hidden="true" />
            Add Student
          </button>
        </div>
      </section>

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'error' : 'success'}>
          {feedback.text}
        </Alert>
      )}

      {/* Search & Filters */}
      <section className="panel-card" aria-label="User Directory Filters">
        <div className="admin-filters-grid">
          <div>
            <label className="form-label" htmlFor="adminUserSearch">Search</label>
            <div className="auth-input-wrap">
              <Search size={16} className="auth-input-icon" aria-hidden="true" />
              <input
                id="adminUserSearch"
                type="text"
                className="form-input auth-input-with-icon"
                placeholder="Search by name or email..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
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
              <option value="local">Email/Password</option>
              <option value="google">Google</option>
            </select>
          </div>
        </div>
      </section>

      {error && (
        <Alert variant="error">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchUsers}>
              Retry
            </button>
          </div>
        </Alert>
      )}

      {/* User Directory Table */}
      <section className="panel-card">
        {loading ? (
          <LoadingSpinner label="Loading user directory..." />
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No users found"
            description="Adjust your search query or filters to view matching accounts."
          />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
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
                  const initial = (u.name || u.email || 'U').charAt(0).toUpperCase();
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="admin-user-row">
                          {u.avatar ? (
                            <img src={u.avatar} alt={u.name} className="topbar-avatar-img" referrerPolicy="no-referrer" />
                          ) : (
                            <span className="topbar-avatar-fallback">{initial}</span>
                          )}
                          <div className="admin-user-cell">
                            <span className="admin-user-name">
                              {u.name} {isSelf && <Badge variant="primary">You</Badge>}
                            </span>
                            <span className="admin-user-email">{u.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge variant={u.role === 'admin' ? 'primary' : 'neutral'}>
                          {u.role.toUpperCase()}
                        </Badge>
                      </td>
                      <td>
                        <Badge variant="info">
                          {u.authProvider === 'google' ? 'Google' : 'Email'}
                        </Badge>
                      </td>
                      <td>
                        <Badge variant={active ? 'success' : 'danger'}>
                          {active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => openEditModal(u)}
                            aria-label={`Edit ${u.email}`}
                            title="Edit user"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isSelf}
                            onClick={() => handleToggleActive(u)}
                            title={isSelf ? 'Cannot deactivate your own account' : undefined}
                          >
                            {active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="btn-icon task-delete-icon-btn"
                            disabled={isSelf}
                            onClick={() => setDeleteTarget(u)}
                            aria-label={`Delete ${u.email}`}
                            title={isSelf ? 'Cannot delete your own account' : 'Delete user'}
                          >
                            <Trash2 size={14} />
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

        {!loading && pagination.totalPages > 1 && (
          <div className="pagination-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              Previous
            </button>
            <span className="pagination-info">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      {/* Add Student Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => !adding && setAddModalOpen(false)}
        title="Add Student Account"
      >
        <form onSubmit={handleAddUser}>
          <div className="form-group">
            <label className="form-label" htmlFor="addStudentName">Full Name</label>
            <input
              id="addStudentName"
              type="text"
              className="form-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              disabled={adding}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="addStudentEmail">Email</label>
            <input
              id="addStudentEmail"
              type="email"
              className="form-input"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              disabled={adding}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="addStudentPassword">Temporary Password</label>
            <input
              id="addStudentPassword"
              type="password"
              className="form-input"
              placeholder="Min 6 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={adding}
            />
          </div>
          <div className="task-form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setAddModalOpen(false)} disabled={adding}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {adding ? 'Creating...' : 'Create Student'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => !savingEdit && setEditingUser(null)}
        title={`Edit User: ${editingUser?.email || ''}`}
      >
        <form onSubmit={handleSaveEdit}>
          <div className="form-group">
            <label className="form-label" htmlFor="editUserName">Name</label>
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
                disabled={savingEdit || String(editingUser?.id) === String(currentUser?.id)}
                onChange={(e) => setEditRole(e.target.value)}
              >
                <option value="student">Student</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="editUserActive">Status</label>
              <select
                id="editUserActive"
                className="form-select"
                value={editActive ? 'active' : 'inactive'}
                disabled={savingEdit || String(editingUser?.id) === String(currentUser?.id)}
                onChange={(e) => setEditActive(e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="task-form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setEditingUser(null)} disabled={savingEdit}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete User Account"
      >
        <p className="dashboard-section-sub" style={{ marginBottom: '1.25rem' }}>
          Delete <strong>{deleteTarget?.email}</strong> and all associated tasks, attachments, focus sessions, notifications, study plans, and activity logs? This cannot be undone.
        </p>
        <div className="task-form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleConfirmDeleteUser} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete User'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
