// ==============================================================================
// Phase 4: React SPA Root with Nested Routes, AuthProvider & TaskProvider
// File: frontend/src/App.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TaskProvider } from './context/TaskContext';
import { ProtectedRoute, PublicOnlyRoute, AdminRoute } from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import AdminLayout from './layouts/AdminLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OtpVerifyPage from './pages/OtpVerifyPage';
import DashboardPage from './pages/DashboardPage';
import TasksPage from './pages/TasksPage';
import CalendarPage from './pages/CalendarPage';
import HistoryPage from './pages/HistoryPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminUsersPage from './pages/AdminUsersPage';
import PlaceholderPage from './pages/PlaceholderPage';

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('taskflow_theme') === 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('taskflow_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const toggleTheme = () => setDarkMode((prev) => !prev);
  const routerBase = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/';

  return (
    <AuthProvider>
      <BrowserRouter basename={routerBase}>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage darkMode={darkMode} toggleTheme={toggleTheme} />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage darkMode={darkMode} toggleTheme={toggleTheme} />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/verify-otp"
            element={<OtpVerifyPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <TaskProvider>
                  <AppLayout darkMode={darkMode} toggleTheme={toggleTheme} />
                </TaskProvider>
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route
              path="focus"
              element={
                <PlaceholderPage
                  icon="⏱️"
                  title="Focus Zone (Pomodoro)"
                  phaseLabel="Scheduled for Phase 6"
                  description="Stay focused with customizable Pomodoro study intervals linked directly to your tasks."
                />
              }
            />
            <Route
              path="notifications"
              element={
                <PlaceholderPage
                  icon="🔔"
                  title="Notifications Center"
                  phaseLabel="Scheduled for Phase 6"
                  description="Receive real-time deadline reminders and task synchronization alerts."
                />
              }
            />
            <Route
              path="assistant"
              element={
                <PlaceholderPage
                  icon="✨"
                  title="AI Study Assistant"
                  phaseLabel="Scheduled for Phase 7"
                  description="Break down complex coursework into actionable subtasks and generate study plans."
                />
              }
            />
            <Route
              path="settings"
              element={<SettingsPage darkMode={darkMode} setThemeMode={setDarkMode} />}
            />
          </Route>

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout darkMode={darkMode} toggleTheme={toggleTheme} />
              </AdminRoute>
            }
          >
            <Route index element={<AdminDashboardPage />} />
            <Route path="users" element={<AdminUsersPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
