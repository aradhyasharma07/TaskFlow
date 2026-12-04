import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ExternalLink, FolderGit2, MessageSquareText, UserCheck } from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

export default function ContactPage({ darkMode, toggleTheme }) {
  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">Contact</span>
        <h1 className="public-title">Project Maintainer &amp; Channels</h1>
        <p className="public-lead">
          Reach the TaskFlow maintainer through the verified GitHub repository and issue tracker.
        </p>
      </section>

      <div className="public-card-grid public-grid-2">
        <article className="panel-card public-card">
          <div className="public-card-icon">
            <UserCheck size={19} aria-hidden="true" />
          </div>
          <h2 className="public-card-title">Maintainer &amp; Contributors</h2>
          <p className="public-card-text">
            TaskFlow is maintained by <strong>Aradhya Sharma</strong> (
            <a
              href="https://github.com/aradhyasharma07"
              target="_blank"
              rel="noopener noreferrer"
              className="public-inline-link"
            >
              @aradhyasharma07
            </a>
            ) with contributors Aradhya, Aaryan, and Gunit.
          </p>
          <p className="public-card-text" style={{ marginTop: '0.6rem' }}>
            Note: No public support email address or LinkedIn profile is configured in the
            repository. Please use the verified GitHub channels below for inquiries or bug reports.
          </p>
        </article>

        <article className="panel-card public-card">
          <div className="public-card-icon">
            <FolderGit2 size={19} aria-hidden="true" />
          </div>
          <h2 className="public-card-title">Verified Repository Links</h2>
          <div className="public-contact-links">
            <a
              href="https://github.com/aradhyasharma07/TaskFlow"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary public-contact-btn"
            >
              <FolderGit2 size={16} aria-hidden="true" />
              <span>GitHub Repository</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/aradhyasharma07/TaskFlow/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary public-contact-btn"
            >
              <MessageSquareText size={16} aria-hidden="true" />
              <span>GitHub Issues &amp; Bug Reports</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/aradhyasharma07/TaskFlow#readme"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary public-contact-btn"
            >
              <BookOpen size={16} aria-hidden="true" />
              <span>Project Documentation</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Ready to get started?</h2>
          <p className="public-card-text">
            Return to the TaskFlow sign-in screen or review the troubleshooting guide.
          </p>
        </div>
        <div className="public-cta-actions">
          <Link to="/support" className="btn btn-secondary">
            Help &amp; Support
          </Link>
          <Link to="/login" className="btn btn-primary">
            Sign In
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
