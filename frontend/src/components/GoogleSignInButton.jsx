// ==============================================================================
// Phase 2D: Google Identity Services Sign-In Button
// File: frontend/src/components/GoogleSignInButton.jsx
// ==============================================================================

import React, { useEffect, useRef, useState } from 'react';

export default function GoogleSignInButton({ onCredential, onError, disabled = false }) {
  const containerRef = useRef(null);
  const [gsiReady, setGsiReady] = useState(false);
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

  useEffect(() => {
    if (!clientId) return;

    let cancelled = false;
    let attempts = 0;

    const tryInit = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      if (gsi && containerRef.current) {
        try {
          gsi.initialize({
            client_id: clientId,
            callback: (response) => {
              if (response?.credential) {
                onCredential(response.credential);
              } else if (onError) {
                onError('Google Sign-In did not return a credential.');
              }
            }
          });

          containerRef.current.innerHTML = '';
          gsi.renderButton(containerRef.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            width: 320
          });
          setGsiReady(true);
        } catch (err) {
          if (onError) onError(err.message || 'Failed to initialize Google Sign-In.');
        }
        return;
      }

      if (attempts < 25) {
        attempts += 1;
        setTimeout(tryInit, 200);
      }
    };

    tryInit();
    return () => {
      cancelled = true;
    };
  }, [clientId, onCredential, onError]);

  if (!clientId) {
    return (
      <div className="auth-info-note">
        Google Sign-In is unavailable: <code>VITE_GOOGLE_CLIENT_ID</code> is not configured.
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        opacity: disabled ? 0.6 : 1,
        pointerEvents: disabled ? 'none' : 'auto'
      }}
    >
      <div ref={containerRef} style={{ minHeight: '44px' }} />
      {!gsiReady && (
        <span style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
          Loading Google Sign-In...
        </span>
      )}
    </div>
  );
}
