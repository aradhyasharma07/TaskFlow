// ==============================================================================
// Phase 9B.2: Premium Six-Digit Email OTP Verification Page
// File: frontend/src/pages/OtpVerifyPage.jsx
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../layouts/AuthLayout';
import { Alert, Badge } from '../components/ui';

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
    if (verifying) return;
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

  const purposeLabel =
    pendingOtp.purpose === 'register'
      ? 'Registration'
      : pendingOtp.purpose === 'google'
        ? 'Google Sign-In'
        : 'Sign-In';

  return (
    <AuthLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <div className="auth-card-header">
        <div className="otp-header-badge">
          <ShieldCheck size={20} aria-hidden="true" />
        </div>
        <h1 className="auth-heading">Verify your email</h1>
        <p className="auth-subheading">
          Enter the 6-digit code sent to <strong>{pendingOtp.maskedEmail}</strong>
        </p>
      </div>

      <div className="otp-meta-row">
        <Badge variant={isExpired ? 'danger' : 'primary'}>
          <Clock size={12} aria-hidden="true" />
          {isExpired ? 'Code Expired' : `Expires in ${formatCountdown(expiryRemainingSec)}`}
        </Badge>
        <Badge variant="neutral">{purposeLabel}</Badge>
      </div>

      {error && (
        <Alert variant="error" className="auth-alert-gap">
          {error}
        </Alert>
      )}
      {info && (
        <Alert variant="success" className="auth-alert-gap">
          {info}
        </Alert>
      )}

      <form onSubmit={handleVerify} noValidate>
        <div className="otp-digit-grid" onPaste={handlePaste} role="group" aria-label="6-digit verification code">
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => { inputRefs.current[idx] = el; }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              className={`otp-digit-box ${digit ? 'filled' : ''}`}
              value={digit}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              aria-label={`Digit ${idx + 1} of 6`}
              disabled={verifying || resending}
            />
          ))}
        </div>

        <button
          type="submit"
          className="btn btn-primary auth-submit-btn"
          disabled={verifying || resending || isExpired || otpValue.length < 6}
        >
          {verifying ? (
            <>
              <Loader2 size={16} className="ui-spinner" aria-hidden="true" />
              Verifying Code...
            </>
          ) : (
            'Verify & Open Workspace'
          )}
        </button>
      </form>

      <div className="otp-actions-footer">
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={handleResend}
          disabled={resendCooldownSec > 0 || resending || verifying}
        >
          <RefreshCw size={14} className={resending ? 'ui-spinner' : ''} aria-hidden="true" />
          {resending
            ? 'Sending New Code...'
            : resendCooldownSec > 0
              ? `Resend code in ${resendCooldownSec}s`
              : 'Resend Verification Code'}
        </button>

        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={handleCancel}
          disabled={verifying || resending}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Sign In
        </button>
      </div>
    </AuthLayout>
  );
}
