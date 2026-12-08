// ==============================================================================
// Phase 9B.2: Premium Student Login Page (Email/Password + Google -> OTP)
// File: frontend/src/pages/LoginPage.jsx
// ==============================================================================

import React, { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../layouts/AuthLayout';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { Alert } from '../components/ui';

export default function LoginPage({ darkMode, toggleTheme }) {
  const { startLogin, startGoogleLogin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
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
    <AuthLayout darkMode={darkMode} toggleTheme={toggleTheme} enableLiquidGlass={true}>
      <div className="auth-card-header">
        <h1 className="auth-heading">Welcome back</h1>
        <p className="auth-subheading">
          Sign in to your TaskFlow workspace. A 6-digit email OTP is required on every sign-in.
        </p>
      </div>

      {error && (
        <Alert variant="error" className="auth-alert-gap">
          {error}
        </Alert>
      )}

      <div className="auth-google-section">
        <GoogleSignInButton
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
          disabled={loading}
        />
      </div>

      <div className="auth-divider">
        <span>or continue with email</span>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="loginEmail">Email Address</label>
          <div className="auth-input-wrap">
            <Mail size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="loginEmail"
              type="email"
              className="form-input auth-input-with-icon"
              placeholder="student@university.edu"
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }}
              disabled={loading}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="loginPassword">Password</label>
          <div className="auth-input-wrap">
            <Lock size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="loginPassword"
              type={showPassword ? 'text' : 'password'}
              className="form-input auth-input-with-icon auth-input-with-toggle"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(''); }}
              disabled={loading}
            />
            <button
              type="button"
              className="auth-pw-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading}>
          {loading ? (
            <>
              <Loader2 size={16} className="ui-spinner" aria-hidden="true" />
              Sending Verification Code...
            </>
          ) : (
            <>
              Continue with Email OTP
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="auth-footer-text">
        New to TaskFlow?{' '}
        <Link to="/register" className="auth-link">Create a student account</Link>
      </p>
    </AuthLayout>
  );
}
