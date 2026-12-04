import React from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Calendar,
  CheckSquare,
  FileText,
  History,
  Shield,
  ShieldCheck,
  Sparkles,
  Timer
} from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

const FEATURES = [
  {
    icon: CheckSquare,
    title: 'Task Management & Priorities',
    desc: 'Create, search, filter, complete, edit, and delete user-isolated tasks with low, medium, and high priorities plus Multer file attachments.'
  },
  {
    icon: Calendar,
    title: 'Calendar & Deadlines',
    desc: 'Visualize upcoming coursework deadlines by date to spot busy weeks and overdue items early.'
  },
  {
    icon: Timer,
    title: 'Focus Zone & Pomodoro Timer',
    desc: 'Run configurable focus and break intervals that persist completed study sessions to MongoDB and emit completion notifications.'
  },
  {
    icon: History,
    title: 'Activity History & Analytics',
    desc: 'Review a persistent audit log of task and focus activity alongside completion rates and productivity metrics.'
  },
  {
    icon: Sparkles,
    title: 'AI Smart Study Planner',
    desc: 'FastAPI + scikit-learn microservice that estimates task durations (Ridge regression with heuristic fallback) and builds prioritized study blocks.'
  },
  {
    icon: FileText,
    title: 'CSV & PDF Reports',
    desc: 'Export task summaries in formula-safe CSV and formatted PDF documents generated with PDFKit.'
  },
  {
    icon: Bell,
    title: 'Real-Time Notification Drawer',
    desc: 'Live Socket.IO unread badge in the topbar that opens a blurred-backdrop slide-over drawer with All/Unread filters and mark-read controls.'
  },
  {
    icon: ShieldCheck,
    title: 'Google Sign-In & Mandatory Email OTP',
    desc: 'Supports email/password login and Google Sign-In, both protected by mandatory 6-digit HMAC-hashed email OTP verification.'
  },
  {
    icon: Shield,
    title: 'Role-Based Admin User Management',
    desc: 'Protected admin workspace for viewing system metrics and managing user accounts with MongoDB ACID transactions.'
  }
];

export default function FeaturesPage({ darkMode, toggleTheme }) {
  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">Platform Capabilities</span>
        <h1 className="public-title">Everything built into TaskFlow</h1>
        <p className="public-lead">
          Every capability below is implemented and connected to TaskFlow&apos;s React workspace,
          Express API, MongoDB storage, and FastAPI AI service.
        </p>
      </section>

      <div className="public-card-grid public-grid-3">
        {FEATURES.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className="panel-card public-card">
              <div className="public-card-icon">
                <Icon size={19} aria-hidden="true" />
              </div>
              <h2 className="public-card-title">{item.title}</h2>
              <p className="public-card-text">{item.desc}</p>
            </article>
          );
        })}
      </div>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Ready to see how the workflow fits together?</h2>
          <p className="public-card-text">
            Follow the end-to-end flow or jump straight into your workspace.
          </p>
        </div>
        <div className="public-cta-actions">
          <Link to="/how-it-works" className="btn btn-secondary">
            <BarChart3 size={16} aria-hidden="true" />
            How It Works
          </Link>
          <Link to="/login" className="btn btn-primary">
            Sign In
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
