// ==============================================================================
// Phase 2D: Six-Digit Email OTP Verification Page
// File: frontend/src/pages/OtpVerifyPage.jsx
//
// FEATURES:
//   - 6-digit OTP inputs with auto-advance, backspace navigation, and paste support
//   - Masked email display
//   - Live expiry countdown and resend cooldown using backend-provided timings
//   - Replaces pending otpSessionToken on resend
//   - Clear loading and error states
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function OtpVerifyPage({ darkMode, toggleTheme }) {
  const {
    isAuthenticated,
    pendingOtp,
    completeOtpVerification,
    resendOtpCode,
    clearPendingOtp
  } = useAuth();
  const navigate = useNavigate();

  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const inputRefs = useRef([]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, []);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (!pendingOtp) {
    return <Navigate to="/login" replace />;
  }

  const expiryRemainingSec = Math.max(0, Math.ceil((pendingOtp.expiresAtMs - nowMs) / 1000));
  const resendCooldownSec = Math.max(0, Math.ceil((pendingOtp.resendAvailableAtMs - nowMs) / 1000));
  const isExpired = expiryRemainingSec <= 0;
  const otpValue = digits.join('');

  const handleDigitChange = (index, rawVal) => {
    const cleaned = rawVal.replace(/\D/g, '');
    setError('');
    setInfo('');

    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && index + i < 6; i++) {
        next[index + i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(5, index + cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);

    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setError('');
    setInfo('');

    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    const focusIdx = Math.min(5, pasted.length);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (isExpired) {
      setError('This verification code has expired. Please resend a new code or sign in again.');
      return;
    }

    if (!/^\d{6}$/.test(otpValue)) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }

    setVerifying(true);
    try {
      await completeOtpVerification(otpValue);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Verification failed. Please check the code and try again.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldownSec > 0 || resending || verifying) return;
    setError('');
    setInfo('');
    setResending(true);

    try {
      await resendOtpCode();
      setDigits(['', '', '', '', '', '']);
      setInfo('A new 6-digit verification code has been sent to your email.');
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(err.message || 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const handleCancel = () => {
    clearPendingOtp();
    navigate('/login', { replace: true });
  };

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
          <div className="auth-logo">🔐</div>
          <h1 className="auth-title">Verify your email</h1>
          <p className="auth-subtitle">
            Enter the 6-digit verification code sent to <strong>{pendingOtp.maskedEmail}</strong>
          </p>
        </div>

        <div className="otp-timers">
          <span className={`otp-timer-badge ${isExpired ? 'otp-timer-expired' : ''}`}>
            {isExpired ? 'Code Expired' : `Expires in ${formatCountdown(expiryRemainingSec)}`}
          </span>
          <span className="otp-purpose-badge">
            {pendingOtp.purpose === 'register'
              ? 'Registration'
              : pendingOtp.purpose === 'google'
                ? 'Google Sign-In'
                : 'Sign-In'}
          </span>
        </div>

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            ⚠️ {error}
          </div>
        )}

        {info && (
          <div className="auth-alert auth-alert-info" role="status">
            ℹ️ {info}
          </div>
        )}

        <form onSubmit={handleVerify}>
          <div className="otp-input-grid" onPaste={handlePaste}>
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => { inputRefs.current[idx] = el; }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                aria-label={`OTP digit ${idx + 1}`}
                className="otp-digit-input"
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                disabled={verifying || resending}
              />
            ))}
          </div>

          <button
            type="submit"
            className="btn btn-primary auth-submit-btn"
            disabled={verifying || resending || isExpired || otpValue.length !== 6}
          >
            {verifying ? 'Verifying Code...' : 'Verify & Continue'}
          </button>
        </form>

        <div className="otp-actions-row">
          <button
            type="button"
            className="auth-text-btn"
            onClick={handleResend}
            disabled={resendCooldownSec > 0 || resending || verifying}
          >
            {resending
              ? 'Resending...'
              : resendCooldownSec > 0
                ? `Resend code in ${resendCooldownSec}s`
                : 'Resend verification code'}
          </button>

          <button
            type="button"
            className="auth-text-btn"
            onClick={handleCancel}
            disabled={verifying || resending}
          >
            ← Back to Sign In
          </button>
        </div>
      </div>
    </div>
  );
}
