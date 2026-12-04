import React from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CheckSquare,
  ShieldCheck,
  Sparkles,
  Timer,
  UserPlus
} from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: UserPlus,
    title: 'Register or Sign In with Google',
    desc: 'Create an account with email and password or continue with Google Sign-In on the TaskFlow authentication screen.'
  },
  {
    step: '02',
    icon: ShieldCheck,
    title: 'Verify Your 6-Digit Email OTP',
    desc: 'Every login and registration issues a short-lived 6-digit OTP sent to your email. Entering the verified code unlocks an OTP-verified session token.'
  },
  {
    step: '03',
    icon: CheckSquare,
    title: 'Create Tasks & Attach Materials',
    desc: 'Add assignments with priorities and due dates, attach supporting files, and track upcoming deadlines on your Calendar.'
  },
  {
    step: '04',
    icon: Timer,
    title: 'Run Pomodoro Focus Sessions',
    desc: 'Use Focus Zone to work in timed study blocks. Completed sessions are logged to your history and trigger real-time completion notifications.'
  },
  {
    step: '05',
    icon: Sparkles,
    title: 'Generate an AI Smart Study Plan',
    desc: 'Provide your available study minutes and preferred block/break lengths. The FastAPI planner ranks pending tasks and schedules study blocks using your focus history.'
  },
  {
    step: '06',
    icon: BarChart3,
    title: 'Review Analytics & Export Reports',
    desc: 'Monitor completion trends in Analytics, inspect your Activity History, and download CSV or PDF task summary reports.'
  }
];

export default function HowItWorksPage({ darkMode, toggleTheme }) {
  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <section className="public-hero">
        <span className="public-eyebrow">Workflow</span>
        <h1 className="public-title">How TaskFlow works from sign-in to study plan</h1>
        <p className="public-lead">
          A clear, six-step workflow connecting verified authentication, task tracking, focus timing,
          and AI-assisted study scheduling.
        </p>
      </section>

      <div className="public-card-grid public-grid-2">
        {WORKFLOW_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.step} className="panel-card public-card">
              <div className="public-step-top">
                <div className="public-card-icon">
                  <Icon size={19} aria-hidden="true" />
                </div>
                <span className="public-step-badge">Step {item.step}</span>
              </div>
              <h2 className="public-card-title">{item.title}</h2>
              <p className="public-card-text">{item.desc}</p>
            </article>
          );
        })}
      </div>

      <section className="public-cta-strip panel-card">
        <div>
          <h2 className="public-card-title">Need step-by-step instructions?</h2>
          <p className="public-card-text">
            Read the User Guide for detailed instructions on each TaskFlow screen.
          </p>
        </div>
        <div className="public-cta-actions">
          <Link to="/user-guide" className="btn btn-secondary">
            Open User Guide
          </Link>
          <Link to="/register" className="btn btn-primary">
            Create Account
          </Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
