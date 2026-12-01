// ==============================================================================
// Phase 2D: React Authentication Context
// File: frontend/src/context/AuthContext.jsx
//
// SECURITY:
//   - Full-access JWT is stored ONLY after successful email OTP verification.
//   - Pending OTP challenge state is stored in sessionStorage (never localStorage)
//     and cleared immediately on verification, logout, or cancellation.
//   - Session restoration validates stored JWT against GET /api/auth/me on mount.
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  registerUser,
  loginUser,
  googleLogin,
  verifyOtp,
  resendOtp,
  fetchCurrentUser
} from '../api/authApi';

const ACCESS_TOKEN_KEY = 'taskflow_access_token';
const PENDING_OTP_KEY = 'taskflow_pending_otp';

const AuthContext = createContext(null);

export function maskEmail(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) return 'your email';
  const [local, domain] = email.split('@');
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

function loadStoredPendingOtp() {
  try {
    const raw = sessionStorage.getItem(PENDING_OTP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.otpSessionToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePendingOtp(data) {
  if (!data) {
    sessionStorage.removeItem(PENDING_OTP_KEY);
    return;
  }
  sessionStorage.setItem(PENDING_OTP_KEY, JSON.stringify(data));
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(ACCESS_TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem(ACCESS_TOKEN_KEY)));
  const [pendingOtp, setPendingOtpState] = useState(() => loadStoredPendingOtp());

  const setPendingOtp = useCallback((nextPending) => {
    setPendingOtpState(nextPending);
    savePendingOtp(nextPending);
  }, []);

  const clearPendingOtp = useCallback(() => {
    setPendingOtp(null);
  }, [setPendingOtp]);

  const logout = useCallback(() => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(PENDING_OTP_KEY);
    setToken(null);
    setUser(null);
    setPendingOtpState(null);
  }, []);

  // Restore authenticated session on mount via GET /api/auth/me
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const savedToken = localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!savedToken) {
        if (active) setAuthLoading(false);
        return;
      }

      try {
        const res = await fetchCurrentUser(savedToken);
        if (active && res.user) {
          setUser(res.user);
          setToken(savedToken);
        }
      } catch {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const createPendingFromResponse = useCallback(
    (res, purpose) => {
      const now = Date.now();
      const expirySeconds = Number(res.expiresInSeconds) || 300;
      const cooldownSeconds = Number(res.resendCooldownSeconds) || 60;
      const email = res.user?.email || '';

      const pending = {
        otpSessionToken: res.otpSessionToken,
        email,
        maskedEmail: maskEmail(email),
        purpose,
        expiresAtMs: now + expirySeconds * 1000,
        resendAvailableAtMs: now + cooldownSeconds * 1000
      };
      setPendingOtp(pending);
      return pending;
    },
    [setPendingOtp]
  );

  const startRegister = useCallback(
    async ({ name, email, password }) => {
      const res = await registerUser({ name, email, password });
      return createPendingFromResponse(res, 'register');
    },
    [createPendingFromResponse]
  );

  const startLogin = useCallback(
    async ({ email, password }) => {
      const res = await loginUser({ email, password });
      return createPendingFromResponse(res, 'login');
    },
    [createPendingFromResponse]
  );

  const startGoogleLogin = useCallback(
    async (idToken) => {
      const res = await googleLogin(idToken);
      return createPendingFromResponse(res, 'google');
    },
    [createPendingFromResponse]
  );

  const completeOtpVerification = useCallback(
    async (otp) => {
      if (!pendingOtp?.otpSessionToken) {
        throw new Error('Verification session expired. Please sign in again.');
      }

      const res = await verifyOtp({
        otpSessionToken: pendingOtp.otpSessionToken,
        otp
      });

      localStorage.setItem(ACCESS_TOKEN_KEY, res.token);
      setToken(res.token);
      setUser(res.user);
      clearPendingOtp();
      return res.user;
    },
    [pendingOtp, clearPendingOtp]
  );

  const resendOtpCode = useCallback(async () => {
    if (!pendingOtp?.otpSessionToken) {
      throw new Error('Verification session expired. Please sign in again.');
    }

    const res = await resendOtp({ otpSessionToken: pendingOtp.otpSessionToken });
    const now = Date.now();
    const expirySeconds = Number(res.expiresInSeconds) || 300;
    const cooldownSeconds = Number(res.resendCooldownSeconds) || 60;

    const updated = {
      ...pendingOtp,
      otpSessionToken: res.otpSessionToken || pendingOtp.otpSessionToken,
      expiresAtMs: now + expirySeconds * 1000,
      resendAvailableAtMs: now + cooldownSeconds * 1000
    };
    setPendingOtp(updated);
    return updated;
  }, [pendingOtp, setPendingOtp]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    authLoading,
    pendingOtp,
    startRegister,
    startLogin,
    startGoogleLogin,
    completeOtpVerification,
    resendOtpCode,
    clearPendingOtp,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
