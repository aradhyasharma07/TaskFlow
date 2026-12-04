import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckSquare,
  CloudOff,
  ExternalLink,
  KeyRound,
  Mail,
  Sparkles
} from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

const TROUBLESHOOTING_TOPICS = [
  {
    icon: KeyRound,
    title: 'Login Problems',
    tips: [
      'Verify that your email address and password match your registered account.',
      'If you originally registered with Google Sign-In, use the Google button to sign in.',
      'Repeated failed login or OTP attempts trigger a temporary rate limit—wait a few minutes before retrying.'
    ]
  },
  {
    icon: Mail,
    title: 'OTP Delivery Delays',
    tips: [
      'Check your Spam or Promotions folder for the 6-digit verification email.',
      'Wait for the 60-second resend cooldown before requesting a new code.',
      'If using a self-hosted instance with Gmail OAuth in Testing mode, refresh tokens expire every 7 days and must be re-issued.'
    ]
  },
  {
    icon: AlertCircle,
    title: 'Google Sign-In Issues',
    tips: [
      'Ensure popups and third-party Google Identity scripts are not blocked by browser extensions.',
      'Remember that Google Sign-In still requires completing the 6-digit email OTP step.'
    ]
  },
  {
    icon: CheckSquare,
    title: 'Task Management & Attachments',
    tips: [
      'Ensure attachment files stay within the configured maximum file size (default 2 MB).',
      'On free-tier ephemeral hosting, local file uploads are cleared after a container restart or redeployment.'
    ]
  },
  {
    icon: Sparkles,
    title: 'AI Service Availability',
    tips: [
      'When running locally, make sure the Python FastAPI service in ai-service/ is running on port 8000 with matching AI_SERVICE_API_KEY.',
      'If the AI service is temporarily unreachable, retry generating the plan once the service wakes up.'
    ]
  },
  {
    icon: CloudOff,
    title: 'Free Hosting Cold Starts',
    tips: [
      'On Render free tier, inactive services sleep automatically. Allow 30–60 seconds on the first request for the server to wake.',
      'When Redis is not configured or unreachable, TaskFlow safely falls back to in-memory rate limiting.'
    ]
  }
];

export default function SupportPage({ darkMode, toggleTheme }) {
  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">Help &amp; Support</span>
        <h1 className="public-title">Troubleshooting &amp; Support</h1>
        <p className="public-lead">
          Practical solutions for common authentication, OTP, task, AI planner, and free-hosting
          questions.
        </p>
      </section>

      <div className="public-card-grid public-grid-2">
        {TROUBLESHOOTING_TOPICS.map((topic) => {
          const Icon = topic.icon;
          return (
            <article key={topic.title} className="panel-card public-card">
              <div className="public-card-icon">
                <Icon size={19} aria-hidden="true" />
              </div>
              <h2 className="public-card-title">{topic.title}</h2>
              <ul className="public-bullet-list">
                {topic.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Found a reproducible bug?</h2>
          <p className="public-card-text">
            Report issues directly on the TaskFlow GitHub repository or review the README setup guide.
          </p>
        </div>
        <div className="public-cta-actions">
          <a
            href="https://github.com/aradhyasharma07/TaskFlow/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            Open GitHub Issues
            <ExternalLink size={14} aria-hidden="true" />
          </a>
          <Link to="/contact" className="btn btn-primary">
            Contact Info
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
