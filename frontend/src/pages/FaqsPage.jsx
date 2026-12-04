import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

const FAQ_ITEMS = [
  {
    q: 'Why does TaskFlow require a 6-digit email OTP on every login?',
    a: 'TaskFlow enforces mandatory two-step verification for both email/password logins and Google Sign-In. Your session JWT is only issued with otpVerified: true after you confirm the 6-digit code sent to your registered email.'
  },
  {
    q: 'Can I sign in with my Google account?',
    a: 'Yes. Click Continue with Google on the Login or Register page. After Google verifies your identity, TaskFlow sends a 6-digit OTP to your email to complete sign-in.'
  },
  {
    q: 'How does the AI Smart Study Planner estimate task durations?',
    a: 'The Python FastAPI service inspects your pending tasks and past focus session observations. When enough completed history samples are available, a Ridge regression model assists duration estimation; otherwise, deterministic priority and description heuristics are used.'
  },
  {
    q: 'Where can I switch between Light and Dark mode?',
    a: 'On the public login/info screens, use the theme button in the top-right corner. Inside the authenticated workspace, open the bottom-left sidebar profile menu, select Settings, and choose Light Theme or Dark Theme.'
  },
  {
    q: 'How do I check my notifications without leaving my current page?',
    a: 'Click the bell icon in the top header bar to open the right-side Notification Drawer. It updates in real time via Socket.IO and lets you filter unread alerts, mark items as read, or delete notifications.'
  },
  {
    q: 'Why can the first page load on the live website take a few seconds?',
    a: 'TaskFlow is hosted on Render free tier, which puts inactive web services to sleep. The first request after an idle period triggers a cold start before normal responsiveness resumes.'
  },
  {
    q: 'Are uploaded task attachments stored permanently on free hosting?',
    a: 'Attachments are currently stored on the server local uploads directory via Multer. On ephemeral free-tier containers such as Render, local uploads are cleared when the service restarts or redeploys.'
  },
  {
    q: 'What license is TaskFlow released under?',
    a: 'TaskFlow is open-source software licensed under the MIT License.'
  }
];

export default function FaqsPage({ darkMode, toggleTheme }) {
  const [openIndex, setOpenIndex] = useState(0);

  const toggleItem = (idx) => {
    setOpenIndex((prev) => (prev === idx ? -1 : idx));
  };

  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">FAQs</span>
        <h1 className="public-title">Frequently Asked Questions</h1>
        <p className="public-lead">
          Answers to common questions about authentication, AI study planning, notifications, and
          hosting behavior.
        </p>
      </section>

      <div className="public-faq-list" role="region" aria-label="Frequently Asked Questions">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          const panelId = `faq-panel-${idx}`;
          const buttonId = `faq-button-${idx}`;
          return (
            <div key={item.q} className={`panel-card public-faq-item ${isOpen ? 'open' : ''}`}>
              <button
                id={buttonId}
                type="button"
                className="public-faq-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(idx)}
              >
                <span className="public-faq-question">{item.q}</span>
                <ChevronDown
                  size={18}
                  className={`public-faq-chevron ${isOpen ? 'rotated' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {isOpen && (
                <div id={panelId} role="region" aria-labelledby={buttonId} className="public-faq-answer">
                  <p>{item.a}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Need troubleshooting help?</h2>
          <p className="public-card-text">
            Visit Help &amp; Support for solutions to login, OTP, Google Sign-In, and hosting issues.
          </p>
        </div>
        <div className="public-cta-actions">
          <Link to="/support" className="btn btn-primary">
            Go to Help &amp; Support
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
