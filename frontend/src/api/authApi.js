// ==============================================================================
// Phase 2D: Authentication API Client
// File: frontend/src/api/authApi.js
// ==============================================================================

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = data.code;
    err.retryAfterSeconds = data.retryAfterSeconds;
    throw err;
  }

  return data;
}

export function registerUser({ name, email, password }) {
  return requestJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password })
  });
}

export function loginUser({ email, password }) {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export function googleLogin(idToken) {
  return requestJson('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken })
  });
}

export function verifyOtp({ otpSessionToken, otp }) {
  return requestJson('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ otpSessionToken, otp })
  });
}

export function resendOtp({ otpSessionToken }) {
  return requestJson('/api/auth/resend-otp', {
    method: 'POST',
    body: JSON.stringify({ otpSessionToken })
  });
}

export function fetchCurrentUser(token) {
  return requestJson('/api/auth/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
}
