// ==============================================================================
// Phase 2D: Student Login Page (Email/Password + Google Sign-In -> Mandatory OTP)
// File: frontend/src/pages/LoginPage.jsx
// ==============================================================================

import React, { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function LoginPage({ darkMode, toggleTheme }) {
  const { startLogin, startGoogleLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      await startLogin({ email: email.trim(), password });
      navigate('/verify-otp');
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = useCallback(
    async (idToken) => {
      setError('');
      setLoading(true);
      try {
        await startGoogleLogin(idToken);
        navigate('/verify-otp');
      } catch (err) {
        setError(err.message || 'Google Sign-In failed. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [startGoogleLogin, navigate]
  );

  const handleGoogleError = useCallback((msg) => {
    setError(msg);
  }, []);

  return (
    <div className="auth-page">
      {toggleTheme && (
        <button
          type="button"
          className="auth-theme-toggle"
          onClick={toggleTheme}
          aria-label="Toggle Light/Dark Theme"
        >
          {darkMode ? '☀️' : '🌙'}
        </button>
      )}
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">📋</div>
          <h1 className="auth-title">Welcome back to TaskFlow</h1>
          <p className="auth-subtitle">
            Sign in to access your student workspace. Email OTP verification is required.
          </p>
        </div>

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="loginEmail">Email Address</label>
            <input
              id="loginEmail"
              type="email"
              className="form-input"
              placeholder="student@college.edu"
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }}
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="loginPassword">Password</label>
            <input
              id="loginPassword"
              type="password"
              className="form-input"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(''); }}
              disabled={loading}
            />
          </div>

          <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading}>
            {loading ? 'Sending Verification Code...' : 'Sign In with Email OTP'}
          </button>
        </form>

        <div className="auth-divider">
          <span>or continue with</span>
        </div>

        <GoogleSignInButton
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
          disabled={loading}
        />

        <p className="auth-footer-text">
          New to TaskFlow?{' '}
          <Link to="/register" className="auth-link">Create a student account</Link>
        </p>
      </div>
    </div>
  );
}
