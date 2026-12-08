// ==============================================================================
// Phase 9B.2: Premium Split-Screen Authentication Layout
// File: frontend/src/layouts/AuthLayout.jsx
// ==============================================================================

import React, { useState } from 'react';
import {
  Bell,
  CheckSquare,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer
} from 'lucide-react';
import Grainient from '../components/Grainient';
import PublicFooter from '../components/PublicFooter';
import LiquidGlassSurface from '../components/LiquidGlassSurface';

const PLATFORM_HIGHLIGHTS = [
  {
    icon: CheckSquare,
    title: 'Structured Task & Deadline Tracking',
    desc: 'Organize priorities, attach coursework files, and export CSV or PDF reports.'
  },
  {
    icon: Timer,
    title: 'Focus Zone & Real-Time Reminders',
    desc: 'Stay on track with Pomodoro sessions, activity history, and live deadline alerts.'
  },
  {
    icon: Sparkles,
    title: 'AI Smart Study Planner',
    desc: 'Build realistic study schedules ranked by urgency and your available time.'
  },
  {
    icon: ShieldCheck,
    title: 'Verified Account Protection',
    desc: 'Protected with Google Sign-In and mandatory 6-digit email OTP verification.'
  }
];

export default function AuthLayout({ darkMode, toggleTheme, enableLiquidGlass = false, children }) {
  const [liquidStatus, setLiquidStatus] = useState({ active: false, engine: 'css-fallback' });

  return (
    <div className="public-auth-page-shell">
      <div className="auth-split-shell">
      <aside className="auth-showcase" aria-label="TaskFlow Platform Overview">
        <div className="auth-showcase-pattern" aria-hidden="true" />
        <div className="auth-showcase-inner">
          <div className="auth-showcase-brand">
            <span className="auth-showcase-logo">
              <CheckSquare size={22} strokeWidth={2.2} />
            </span>
            <span className="auth-showcase-name">TaskFlow</span>
          </div>

          <div className="auth-showcase-copy">
            <span className="auth-showcase-eyebrow">Student Productivity Workspace</span>
            <h2 className="auth-showcase-headline">
              Plan coursework, focus deeply, and meet every deadline.
            </h2>
            <p className="auth-showcase-lead">
              A focused academic workspace combining task management, study analytics,
              Pomodoro timing, and AI-assisted study planning.
            </p>
          </div>

          <ul className="auth-feature-list">
            {PLATFORM_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="auth-feature-item">
                  <span className="auth-feature-icon" aria-hidden="true">
                    <Icon size={18} strokeWidth={2} />
                  </span>
                  <div>
                    <p className="auth-feature-title">{item.title}</p>
                    <p className="auth-feature-desc">{item.desc}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="auth-showcase-footer">
            <Bell size={14} aria-hidden="true" />
            <span>Academic Productivity &amp; Security First</span>
          </div>
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-panel-bg" aria-hidden="true">
          <Grainient
            colors={['#090E1A', '#111827', '#5227FF', '#2563EB', '#7C3AED']}
            angle={55}
            flow={0.8}
            silk={0.35}
            grainAmount={0.015}
            type="linear"
            bands={1}
            softness={1}
            scale={1}
            speed={1}
            grainSize={1}
            grainAnimated={false}
            contrast={1}
            saturation={1}
            variation={0}
            interactive={true}
            stir={1}
            clickSwirl={true}
            intro={true}
            lightMode={!darkMode}
            dpr={1}
          />
        </div>

        <div className="auth-panel-topbar">
          <div className="auth-mobile-brand">
            <span className="auth-showcase-logo auth-showcase-logo-sm">
              <CheckSquare size={18} strokeWidth={2.2} />
            </span>
            <span className="auth-mobile-brand-name">TaskFlow</span>
          </div>

          {toggleTheme && (
            <button
              type="button"
              className="btn-icon auth-theme-btn"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          )}
        </div>

        <div className="auth-panel-body">
          <div
            className={`auth-form-card${enableLiquidGlass ? ' auth-form-card-liquidgl' : ''}${
              enableLiquidGlass && liquidStatus.active ? ' auth-form-card-liquidgl-active' : ''
            }`}
          >
            {enableLiquidGlass && (
              <LiquidGlassSurface
                enabled={true}
                darkMode={darkMode}
                snapshotSelector=".auth-panel-bg"
                dynamicSelector=".grainient-canvas"
                onStatusChange={setLiquidStatus}
              />
            )}
            <div className={enableLiquidGlass ? 'auth-form-card-content' : undefined}>
              {children}
            </div>
          </div>
        </div>
      </main>
      </div>
      <PublicFooter />
    </div>
  );
}
