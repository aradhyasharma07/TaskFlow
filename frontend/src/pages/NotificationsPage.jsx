// ==============================================================================
// Backward-Compatible /notifications Route Redirect to Workspace Drawer
// File: frontend/src/pages/NotificationsPage.jsx
// ==============================================================================

import React from 'react';
import { Navigate } from 'react-router-dom';

export default function NotificationsPage() {
  return <Navigate to="/" replace state={{ openNotifications: true }} />;
}
