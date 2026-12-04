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
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="public-footer-social-btn"
                aria-label="TaskFlow GitHub Repository"
                title="GitHub Repository"
              >
                <FolderGit2 size={17} aria-hidden="true" />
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
