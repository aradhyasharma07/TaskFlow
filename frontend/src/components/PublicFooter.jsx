import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUp,
  BookOpen,
  CheckSquare,
  ExternalLink,
  FolderGit2,
  HelpCircle,
  LifeBuoy,
  Mail,
  MessageSquareText
} from 'lucide-react';

const DOCS_URL = 'https://github.com/aradhyasharma07/TaskFlow#readme';
const REPO_URL = 'https://github.com/aradhyasharma07/TaskFlow';
const ISSUES_URL = 'https://github.com/aradhyasharma07/TaskFlow/issues';
const LICENSE_URL = 'https://github.com/aradhyasharma07/TaskFlow/blob/main/LICENSE';
const GITHUB_PROFILE_URL = 'https://github.com/aradhyasharma07';
const LINKEDIN_PROFILE_URL = 'https://www.linkedin.com/in/aradhyasharma07';

export default function PublicFooter() {
  const handleBackToTop = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    });
  };

  return (
    <footer className="public-footer" aria-label="TaskFlow Footer">
      <div className="public-footer-inner">
        <div className="public-footer-grid">
          {/* Column 1: TaskFlow Branding */}
          <div className="public-footer-brand-col">
            <Link to="/login" className="public-footer-brand-link">
              <span className="public-footer-logo" aria-hidden="true">
                <CheckSquare size={18} strokeWidth={2.2} />
              </span>
              <span className="public-footer-brand-name">TaskFlow</span>
            </Link>
            <p className="public-footer-description">
              Manage tasks, track deadlines, stay focused and plan your studies in one workspace.
            </p>
            <p className="public-footer-tagline">
              Plan smarter. Focus deeper. Achieve more.
            </p>
          </div>

          {/* Column 2: Quick Navigation */}
          <div className="public-footer-col">
            <h3 className="public-footer-heading">Quick Navigation</h3>
            <ul className="public-footer-links">
              <li>
                <Link to="/login" className="public-footer-link">Home</Link>
              </li>
              <li>
                <Link to="/about" className="public-footer-link">About Us</Link>
              </li>
              <li>
                <Link to="/features" className="public-footer-link">Features</Link>
              </li>
              <li>
                <Link to="/how-it-works" className="public-footer-link">How It Works</Link>
              </li>
              <li>
                <Link to="/contact" className="public-footer-link">Contact Us</Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div className="public-footer-col">
            <h3 className="public-footer-heading">Resources</h3>
            <ul className="public-footer-links">
              <li>
                <a
                  href={DOCS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="public-footer-link public-footer-link-icon"
                >
                  <span>Documentation</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              </li>
              <li>
                <Link to="/user-guide" className="public-footer-link public-footer-link-icon">
                  <BookOpen size={14} aria-hidden="true" />
                  <span>User Guide</span>
                </Link>
              </li>
              <li>
                <Link to="/faqs" className="public-footer-link public-footer-link-icon">
                  <HelpCircle size={14} aria-hidden="true" />
                  <span>FAQs</span>
                </Link>
              </li>
              <li>
                <Link to="/support" className="public-footer-link public-footer-link-icon">
                  <LifeBuoy size={14} aria-hidden="true" />
                  <span>Help &amp; Support</span>
                </Link>
              </li>
              <li>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="public-footer-link public-footer-link-icon"
                >
                  <FolderGit2 size={14} aria-hidden="true" />
                  <span>GitHub Repository</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact Us */}
          <div className="public-footer-col">
            <h3 className="public-footer-heading">Contact Us</h3>
            <p className="public-footer-contact-note">
              Maintained by Aradhya Sharma. Connect via the official repository or contact page.
            </p>
            <ul className="public-footer-links">
              <li>
                <Link to="/contact" className="public-footer-link public-footer-link-icon">
                  <Mail size={14} aria-hidden="true" />
                  <span>Contact &amp; Maintainer Info</span>
                </Link>
              </li>
              <li>
                <a
                  href={ISSUES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="public-footer-link public-footer-link-icon"
                >
                  <MessageSquareText size={14} aria-hidden="true" />
                  <span>GitHub Issues &amp; Feedback</span>
                </a>
              </li>
            </ul>
            <div className="public-footer-socials">
              <a
                href={GITHUB_PROFILE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="public-footer-social-btn public-footer-social-btn-github"
                aria-label="GitHub Profile"
                title="GitHub Profile"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
              </a>
              <a
                href={LINKEDIN_PROFILE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="public-footer-social-btn public-footer-social-btn-linkedin"
                aria-label="LinkedIn Profile"
                title="LinkedIn Profile"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        <div className="public-footer-bottom">
          <div className="public-footer-bottom-left">
            <span>&copy; 2026 TaskFlow</span>
            <span className="public-footer-dot" aria-hidden="true">&middot;</span>
            <a
              href={LICENSE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="public-footer-bottom-link"
            >
              MIT License
            </a>
            <span className="public-footer-dot" aria-hidden="true">&middot;</span>
            <span>Developed with dedication by the TaskFlow team.</span>
          </div>

          <button
            type="button"
            className="public-footer-top-btn"
            onClick={handleBackToTop}
            aria-label="Back to top"
          >
            <ArrowUp size={15} aria-hidden="true" />
            <span>Back to top</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
