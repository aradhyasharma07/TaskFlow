// ==============================================================================
// Phase 6: Real-Time Notifications Context (REST + Socket.IO)
// File: frontend/src/context/NotificationContext.jsx
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

function getTodayKeyLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function NotificationProvider({ children }) {
  const { user, token, logout } = useAuth();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);

  const socketRef = useRef(null);

  const fetchUnreadCount = useCallback(async () => {
    if (!token) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await fetch('/api/notifications/unread-count', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(Number(data.unreadCount) || 0);
    } catch {
      // Ignore transient poll errors
    }
  }, [token, logout]);

  const fetchNotifications = useCallback(
    async ({ page = 1, limit = 15, unreadOnly = false } = {}) => {
      if (!token) {
        setNotifications([]);
        setUnreadCount(0);
        return;
      }

      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        unreadOnly: String(unreadOnly),
        today: getTodayKeyLocal()
      });

      try {
        const res = await fetch(`/api/notifications?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status === 401) {
          logout();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Failed to load notifications (${res.status})`);
        setNotifications(data.items || []);
        setUnreadCount(Number(data.unreadCount) || 0);
        if (data.pagination) setPagination(data.pagination);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [token, logout]
  );

  // Initial load & account reset
  useEffect(() => {
    setNotifications([]);
    setUnreadCount(0);
    setError('');
    if (token && user?.id) {
      fetchNotifications({ page: 1, limit: 15 });
    }
  }, [user?.id, token, fetchNotifications]);

  // Socket.IO connection lifecycle
  useEffect(() => {
    if (!token || !user?.id) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      return;
    }

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      fetchUnreadCount();
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', () => {
      setSocketConnected(false);
    });

    socket.on('notification:new', ({ notification, unreadCount: nextUnread }) => {
      if (typeof nextUnread === 'number') setUnreadCount(nextUnread);
      if (notification) {
        setNotifications((prev) => {
          if (prev.some((n) => n._id === notification._id)) return prev;
          return [notification, ...prev];
        });
      }
    });

    socket.on('notification:updated', ({ id, read, unreadCount: nextUnread }) => {
      if (typeof nextUnread === 'number') setUnreadCount(nextUnread);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, read } : n))
      );
    });

    socket.on('notification:read_all', ({ unreadCount: nextUnread }) => {
      setUnreadCount(typeof nextUnread === 'number' ? nextUnread : 0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    });

    socket.on('notification:deleted', ({ id, unreadCount: nextUnread }) => {
      if (typeof nextUnread === 'number') setUnreadCount(nextUnread);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [token, user?.id, fetchUnreadCount]);

  const markAsRead = useCallback(
    async (id) => {
      if (!token) return;
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to mark notification as read');
      setUnreadCount(Number(data.unreadCount) || 0);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    },
    [token, logout]
  );

  const markAllAsRead = useCallback(async () => {
    if (!token) return;
    const res = await fetch('/api/notifications/read-all', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      logout();
      return;
    }
    if (!res.ok) throw new Error('Failed to mark all notifications as read');
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [token, logout]);

  const deleteNotification = useCallback(
    async (id) => {
      if (!token) return;
      const res = await fetch(`/api/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete notification');
      setUnreadCount(Number(data.unreadCount) || 0);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
    },
    [token, logout]
  );

  const value = {
    notifications,
    unreadCount,
    pagination,
    loading,
    error,
    socketConnected,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification
  };

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return ctx;
}
