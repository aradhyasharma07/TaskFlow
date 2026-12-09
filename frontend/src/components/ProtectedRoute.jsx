// ==============================================================================
// Phase 2D: Route Guards (Protected & Public-Only Routes)
// File: frontend/src/components/ProtectedRoute.jsx
// ==============================================================================

import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <p className="auth-subtitle">Restoring your TaskFlow session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (location.pathname === '/') {
      return <Navigate to="/register" replace />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export function PublicOnlyRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <p className="auth-subtitle">Checking authentication status...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export function AdminRoute({ children }) {
  const { isAuthenticated, authLoading, user } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <p className="auth-subtitle">Verifying administrator access...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (location.pathname === '/') {
      return <Navigate to="/register" replace />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return children;
}
