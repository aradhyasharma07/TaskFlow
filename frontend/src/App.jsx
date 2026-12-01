// ==============================================================================
// Phase 4: React SPA Root with Nested Routes, AuthProvider & TaskProvider
// File: frontend/src/App.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TaskProvider } from './context/TaskContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OtpVerifyPage from './pages/OtpVerifyPage';
import DashboardPage from './pages/DashboardPage';
import TasksPage from './pages/TasksPage';
import SettingsPage from './pages/SettingsPage';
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
            <Route
              path="calendar"
              element={
                <PlaceholderPage
                  icon="📅"
                  title="Academic Calendar"
                  phaseLabel="Scheduled for Phase 5"
                  description="View upcoming assignment deadlines and exam schedules in monthly and weekly calendar views."
                />
              }
            />
            <Route
              path="history"
              element={
                <PlaceholderPage
                  icon="🕒"
                  title="Activity History"
                  phaseLabel="Scheduled for Phase 5"
                  description="Track your task creation, completion milestones, and account activity timeline."
                />
              }
            />
            <Route
              path="analytics"
              element={
                <PlaceholderPage
                  icon="📊"
                  title="Productivity Analytics"
                  phaseLabel="Scheduled for Phase 5"
                  description="Explore completion trends, priority distribution, and weekly study productivity insights."
                />
              }
            />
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

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
