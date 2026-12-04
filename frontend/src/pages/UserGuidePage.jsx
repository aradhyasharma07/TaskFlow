import React from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckSquare,
  FileText,
  Settings,
  ShieldCheck,
  Sparkles,
  Timer
} from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

const GUIDE_SECTIONS = [
  {
    icon: ShieldCheck,
    title: '1. Signing In & OTP Verification',
    steps: [
      'Open the Login page and sign in with your registered email/password or click Google Sign-In.',
      'Check your inbox for the 6-digit verification code and enter it on the Verify OTP screen.',
      'If the code expires after 5 minutes, use Resend OTP once the cooldown timer finishes.'
    ]
  },
  {
    icon: CheckSquare,
    title: '2. Managing Tasks & Attachments',
    steps: [
      'Navigate to My Tasks from the sidebar and click New Task to set a title, description, priority, and due date.',
      'Use search, status, and priority filters to narrow down your task list.',
      'Upload or download task attachments directly from the task actions (up to the configured file size limit).'
    ]
  },
  {
    icon: Calendar,
    title: '3. Tracking Deadlines on the Calendar',
    steps: [
      'Open Calendar to view tasks arranged by due date.',
      'Inspect upcoming and overdue items to plan which coursework needs immediate attention.'
    ]
  },
  {
    icon: Timer,
    title: '4. Running Focus Zone Sessions',
    steps: [
      'Open Focus Zone, select a focus preset or custom duration, and link a task if desired.',
      'Start the timer and complete the session to record focus minutes in your history and trigger a completion notification.'
    ]
  },
  {
    icon: Sparkles,
    title: '5. Using the AI Smart Study Planner',
    steps: [
      'Open AI Planner and enter your available study minutes, preferred study block length, and break duration.',
      'Click Generate Study Plan to receive a prioritized block schedule based on deadlines, priority, and past focus logs.',
      'Review previously generated plans in the planner history panel.'
    ]
  },
  {
    icon: FileText,
    title: '6. Exporting Reports & Checking Notifications',
    steps: [
      'Visit Reports to view summary metrics and download your tasks as a CSV or PDF file.',
      'Click the bell icon in the topbar at any time to open the Notification Drawer, filter unread alerts, or mark items as read.'
    ]
  },
  {
    icon: Settings,
    title: '7. Theme Preferences & Logging Out',
    steps: [
      'Open the bottom-left account menu in the sidebar and choose Settings.',
      'Switch between Light Theme and Dark Theme (saved automatically in your browser).',
      'Log out from either the bottom-left account menu or the Session section at the bottom of Settings.'
    ]
  }
];

export default function UserGuidePage({ darkMode, toggleTheme }) {
  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">Documentation</span>
        <h1 className="public-title">TaskFlow User Guide</h1>
        <p className="public-lead">
          Step-by-step instructions for navigating the workspace, managing assignments, running
          focus sessions, and configuring preferences.
        </p>
      </section>

      <div className="public-guide-list">
        {GUIDE_SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <section key={section.title} className="panel-card public-guide-card">
              <div className="public-section-header">
                <Icon size={18} aria-hidden="true" />
                <h2 className="public-card-title">{section.title}</h2>
              </div>
              <ol className="public-guide-steps">
                {section.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Still have questions?</h2>
          <p className="public-card-text">
            Check the Frequently Asked Questions or visit Help &amp; Support for troubleshooting steps.
          </p>
        </div>
        <div className="public-cta-actions">
          <Link to="/faqs" className="btn btn-secondary">
            <Bell size={16} aria-hidden="true" />
            View FAQs
          </Link>
          <Link to="/support" className="btn btn-primary">
            Help &amp; Support
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
