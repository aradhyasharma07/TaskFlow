// ==============================================================================
// Phase 2D: Student Registration Page (Email/Password + Google -> Mandatory OTP)
// File: frontend/src/pages/RegisterPage.jsx
// ==============================================================================

import React, { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function RegisterPage({ darkMode, toggleTheme }) {
  const { startRegister, startGoogleLogin } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2 || name.trim().length > 80) {
      setError('Full name must be between 2 and 80 characters.');
      return;
    }
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await startRegister({ name: name.trim(), email: email.trim(), password });
      navigate('/verify-otp');
    } catch (err) {
      setError(err.message || 'Unable to register. Please try again.');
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
        setError(err.message || 'Google Sign-Up failed. Please try again.');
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
          <div className="auth-logo">🎓</div>
          <h1 className="auth-title">Create your TaskFlow account</h1>
          <p className="auth-subtitle">
            Organize assignments and deadlines. We will verify your email with a 6-digit OTP.
          </p>
        </div>

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="regName">Full Name</label>
            <input
              id="regName"
              type="text"
              className="form-input"
              placeholder="Enter full name"
              autoComplete="name"
              value={name}
              onChange={(e) => { setName(e.target.value); setError(''); }}
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="regEmail">Email Address</label>
            <input
              id="regEmail"
              type="email"
              className="form-input"
              placeholder="you@university.edu"
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }}
              disabled={loading}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="regPassword">Password</label>
              <input
                id="regPassword"
                type="password"
                className="form-input"
                placeholder="Min 6 characters"
                autoComplete="new-password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(''); }}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="regConfirmPassword">Confirm Password</label>
              <input
                id="regConfirmPassword"
                type="password"
                className="form-input"
                placeholder="Re-enter password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }}
                disabled={loading}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading}>
            {loading ? 'Creating Account & Sending OTP...' : 'Create Account'}
          </button>
        </form>

        <div className="auth-divider">
          <span>or sign up with</span>
        </div>

        <GoogleSignInButton
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
          disabled={loading}
        />

        <p className="auth-footer-text">
          Already have an account?{' '}
          <Link to="/login" className="auth-link">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
