// ==============================================================================
// Phase 9B.2: Premium Student Registration Page
// File: frontend/src/pages/RegisterPage.jsx
// ==============================================================================

import React, { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../layouts/AuthLayout';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { Alert } from '../components/ui';

export default function RegisterPage({ darkMode, toggleTheme }) {
  const { startRegister, startGoogleLogin } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const passwordLongEnough = password.length >= 6;
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    if (name.trim().length < 2 || name.trim().length > 80) {
      setError('Full name must be between 2 and 80 characters.');
      return;
    }
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!passwordLongEnough) {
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
    <AuthLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <div className="auth-card-header">
        <h1 className="auth-heading">Create your account</h1>
        <p className="auth-subheading">
          Start managing your coursework. We will verify your email with a 6-digit OTP.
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
        <span>or register with email</span>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="regName">Full Name</label>
          <div className="auth-input-wrap">
            <User size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="regName"
              type="text"
              className="form-input auth-input-with-icon"
              placeholder="Enter your full name"
              autoComplete="name"
              value={name}
              onChange={(e) => { setName(e.target.value); setError(''); }}
              disabled={loading}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="regEmail">Email Address</label>
          <div className="auth-input-wrap">
            <Mail size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="regEmail"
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

        <div className="form-row">
          <div className="form-group">
            <label className="form-label" htmlFor="regPassword">Password</label>
            <div className="auth-input-wrap">
              <Lock size={16} className="auth-input-icon" aria-hidden="true" />
              <input
                id="regPassword"
                type={showPassword ? 'text' : 'password'}
                className="form-input auth-input-with-icon auth-input-with-toggle"
                placeholder="Min 6 characters"
                autoComplete="new-password"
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

          <div className="form-group">
            <label className="form-label" htmlFor="regConfirmPassword">Confirm Password</label>
            <div className="auth-input-wrap">
              <Lock size={16} className="auth-input-icon" aria-hidden="true" />
              <input
                id="regConfirmPassword"
                type={showConfirm ? 'text' : 'password'}
                className="form-input auth-input-with-icon auth-input-with-toggle"
                placeholder="Re-enter password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }}
                disabled={loading}
              />
              <button
                type="button"
                className="auth-pw-toggle"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                tabIndex={-1}
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        </div>

        <div className="auth-pw-hints">
          <span className={`auth-pw-hint ${passwordLongEnough ? 'met' : ''}`}>
            <Check size={13} aria-hidden="true" /> At least 6 characters
          </span>
          {confirmPassword && (
            <span className={`auth-pw-hint ${passwordsMatch ? 'met' : 'unmet'}`}>
              <Check size={13} aria-hidden="true" /> {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
            </span>
          )}
        </div>

        <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading}>
          {loading ? (
            <>
              <Loader2 size={16} className="ui-spinner" aria-hidden="true" />
              Creating Account...
            </>
          ) : (
            <>
              Create Account &amp; Verify Email
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="auth-footer-text">
        Already have an account?{' '}
        <Link to="/login" className="auth-link">Sign In</Link>
      </p>
    </AuthLayout>
  );
}
