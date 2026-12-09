// ==============================================================================
// TaskFlow - Root Application Component
// Responsibilities: Client-side routing, authentication context,
// nested route configuration, and task state management.
// File: frontend/src/App.jsx
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TaskProvider } from './context/TaskContext';
import { NotificationProvider } from './context/NotificationContext';
import { ProtectedRoute, PublicOnlyRoute, AdminRoute } from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import AdminLayout from './layouts/AdminLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OtpVerifyPage from './pages/OtpVerifyPage';
import AboutPage from './pages/AboutPage';
import FeaturesPage from './pages/FeaturesPage';
import HowItWorksPage from './pages/HowItWorksPage';
import ContactPage from './pages/ContactPage';
import UserGuidePage from './pages/UserGuidePage';
import FaqsPage from './pages/FaqsPage';
import SupportPage from './pages/SupportPage';
import DashboardPage from './pages/DashboardPage';
import TasksPage from './pages/TasksPage';
import CalendarPage from './pages/CalendarPage';
import HistoryPage from './pages/HistoryPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ReportsPage from './pages/ReportsPage';
import FocusZonePage from './pages/FocusZonePage';
import NotificationsPage from './pages/NotificationsPage';
import AIPlannerPage from './pages/AIPlannerPage';
import SettingsPage from './pages/SettingsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminUsersPage from './pages/AdminUsersPage';

function ScrollToTopOnRouteChange() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('taskflow_theme') !== 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('taskflow_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const toggleTheme = () => setDarkMode((prev) => !prev);
  const routerBase =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/app' || window.location.pathname.startsWith('/app/'))
      ? '/app'
      : '/';

  return (
    <AuthProvider>
      <BrowserRouter basename={routerBase}>
        <ScrollToTopOnRouteChange />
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
            path="/about"
            element={<AboutPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />
          <Route
            path="/features"
            element={<FeaturesPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />
          <Route
            path="/how-it-works"
            element={<HowItWorksPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />
          <Route
            path="/contact"
            element={<ContactPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />
          <Route
            path="/user-guide"
            element={<UserGuidePage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />
          <Route
            path="/faqs"
            element={<FaqsPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />
          <Route
            path="/support"
            element={<SupportPage darkMode={darkMode} toggleTheme={toggleTheme} />}
          />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <TaskProvider>
                  <NotificationProvider>
                    <AppLayout darkMode={darkMode} toggleTheme={toggleTheme} />
                  </NotificationProvider>
                </TaskProvider>
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="tasks/:taskId" element={<TasksPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="focus" element={<FocusZonePage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="assistant" element={<AIPlannerPage />} />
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
