import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { CheckSquare, Moon, Sun } from 'lucide-react';
import PublicFooter from '../components/PublicFooter';

const PUBLIC_NAV_LINKS = [
  { to: '/about', label: 'About' },
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/user-guide', label: 'User Guide' },
  { to: '/faqs', label: 'FAQs' },
  { to: '/support', label: 'Support' },
  { to: '/contact', label: 'Contact' }
];

export default function PublicPageLayout({ darkMode, toggleTheme, children }) {
  return (
    <div className="public-page-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <Link to="/login" className="public-header-brand">
            <span className="public-footer-logo" aria-hidden="true">
              <CheckSquare size={17} strokeWidth={2.2} />
            </span>
            <span className="public-header-brand-text">TaskFlow</span>
          </Link>

          <nav className="public-header-nav" aria-label="Public Navigation">
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `public-header-link ${isActive ? 'active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="public-header-actions">
            {toggleTheme && (
              <button
                type="button"
                className="btn-icon"
                onClick={toggleTheme}
                aria-label="Toggle Light/Dark Theme"
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {darkMode ? <Sun size={17} /> : <Moon size={17} />}
              </button>
            )}
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="public-main">
        <div className="public-main-inner">{children}</div>
      </main>

      <PublicFooter />
    </div>
  );
}
