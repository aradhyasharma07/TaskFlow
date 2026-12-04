import React from 'react';
import { Link } from 'react-router-dom';
import { Code2, ExternalLink, Layers, Target, Users } from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

const TECH_STACK = [
  { layer: 'Frontend', details: 'React 19, React Router v7, Vite 6, Tailwind CSS v4, Lucide React, Socket.IO Client' },
  { layer: 'Backend', details: 'Node.js, Express 5, Mongoose (MongoDB), Socket.IO, Helmet, CORS, Multer, PDFKit' },
  { layer: 'Auth & Email', details: 'JWT, bcryptjs, Google Auth Library, Nodemailer (SMTP), Brevo HTTPS API, Gmail REST API' },
  { layer: 'Caching & Rate Limiting', details: 'Redis (ioredis) with automatic in-memory fallback' },
  { layer: 'AI Microservice', details: 'Python, FastAPI, Uvicorn, Pydantic, scikit-learn (Ridge regression)' }
];

export default function AboutPage({ darkMode, toggleTheme }) {
  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">About TaskFlow</span>
        <h1 className="public-title">Built for focused student productivity</h1>
        <p className="public-lead">
          TaskFlow is an open-source student task management and productivity platform designed to
          keep coursework, deadlines, Pomodoro focus sessions, analytics, and AI-assisted study
          planning in one structured workspace.
        </p>
      </section>

      <div className="public-card-grid public-grid-2">
        <article className="panel-card public-card">
          <div className="public-card-icon">
            <Target size={19} aria-hidden="true" />
          </div>
          <h2 className="public-card-title">Purpose &amp; Objectives</h2>
          <p className="public-card-text">
            Students often juggle assignments across scattered notes, calendars, and timers. TaskFlow
            unifies user-isolated task tracking, deadline visibility, focus timing, activity history,
            and study schedule generation behind verified authentication.
          </p>
        </article>

        <article className="panel-card public-card">
          <div className="public-card-icon">
            <Users size={19} aria-hidden="true" />
          </div>
          <h2 className="public-card-title">Maintainer &amp; Contributors</h2>
          <p className="public-card-text">
            Maintained by <strong>Aradhya Sharma</strong> with contributions from{' '}
            <strong>Aradhya</strong>, <strong>Aaryan</strong>, and <strong>Gunit</strong>. Licensed
            under the{' '}
            <a
              href="https://github.com/aradhyasharma07/TaskFlow/blob/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="public-inline-link"
            >
              MIT License
            </a>
            .
          </p>
        </article>
      </div>

      <section className="panel-card public-section-card">
        <div className="public-section-header">
          <Layers size={19} aria-hidden="true" />
          <h2 className="public-card-title">Technology Stack</h2>
        </div>
        <div className="public-stack-list">
          {TECH_STACK.map((item) => (
            <div key={item.layer} className="public-stack-row">
              <span className="public-stack-label">{item.layer}</span>
              <span className="public-stack-value">{item.details}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Explore the source or open your workspace</h2>
          <p className="public-card-text">
            View the repository documentation on GitHub or sign in to start organizing your tasks.
          </p>
        </div>
        <div className="public-cta-actions">
          <a
            href="https://github.com/aradhyasharma07/TaskFlow"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            <Code2 size={16} aria-hidden="true" />
            GitHub Repository
            <ExternalLink size={14} aria-hidden="true" />
          </a>
          <Link to="/login" className="btn btn-primary">
            Sign In to TaskFlow
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
