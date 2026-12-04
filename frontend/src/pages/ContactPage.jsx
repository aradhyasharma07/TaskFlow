import React, { useState, useRef } from 'react';
import { Loader2, Send } from 'lucide-react';
import PublicPageLayout from '../layouts/PublicPageLayout';
import { Alert } from '../components/ui';

const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:\s"]+@[^\s@<>()[\]\\,;:\s"]+\.[^\s@<>()[\]\\,;:\s"]{2,}$/;

const INITIAL_FORM = {
  name: '',
  email: '',
  subject: '',
  message: ''
};

export default function ContactPage({ darkMode, toggleTheme }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const inFlightRef = useRef(false);

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (error) setError('');
    if (successMsg) setSuccessMsg('');
  };

  const validateForm = () => {
    const name = form.name.trim();
    const email = form.email.trim();
    const subject = form.subject.trim();
    const message = form.message.trim();

    if (!name || name.length < 2 || name.length > 100) {
      return 'Please enter your name (2 to 100 characters).';
    }
    if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
      return 'Please enter a valid email address.';
    }
    if (!subject || subject.length < 3 || subject.length > 150) {
      return 'Please enter a subject (3 to 150 characters).';
    }
    if (!message || message.length < 10 || message.length > 2000) {
      return 'Please enter a message (10 to 2000 characters).';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (inFlightRef.current || submitting) return;

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          subject: form.subject.trim(),
          message: form.message.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Unable to send your message (${res.status}).`);
      }

      setSuccessMsg(
        data.confirmationSent
          ? 'Your message has been sent. A confirmation email has also been sent to your inbox.'
          : 'Your message has been received by the TaskFlow team.'
      );
      setForm(INITIAL_FORM);
    } catch (err) {
      setError(err.message || 'Unable to deliver your message right now. Please try again later.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <PublicPageLayout darkMode={darkMode} toggleTheme={toggleTheme}>
      <div className="public-contact-wrapper">
        <section className="public-contact-header">
          <h1 className="public-title">Contact Us</h1>
          <p className="public-lead">
            Have a question, suggestion or feedback? Send a message to the TaskFlow team.
          </p>
        </section>

        <section className="panel-card public-contact-form-card">
          {error && (
            <Alert variant="error" className="public-contact-alert">
              {error}
            </Alert>
          )}
          {successMsg && (
            <Alert variant="success" className="public-contact-alert">
              {successMsg}
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate className="public-contact-form">
            <div className="public-contact-row">
              <div className="form-group">
                <label htmlFor="contact-name" className="form-label">
                  Name
                </label>
                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  className="form-input"
                  placeholder="Your name"
                  value={form.name}
                  onChange={handleChange('name')}
                  maxLength={100}
                  required
                  disabled={submitting}
                  autoComplete="name"
                />
              </div>

              <div className="form-group">
                <label htmlFor="contact-email" className="form-label">
                  Email
                </label>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  className="form-input"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={handleChange('email')}
                  maxLength={254}
                  required
                  disabled={submitting}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="contact-subject" className="form-label">
                Subject
              </label>
              <input
                id="contact-subject"
                name="subject"
                type="text"
                className="form-input"
                placeholder="How can we help?"
                value={form.subject}
                onChange={handleChange('subject')}
                maxLength={150}
                required
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <div className="public-contact-label-row">
                <label htmlFor="contact-message" className="form-label">
                  Message
                </label>
                <span className="public-contact-char-count">
                  {form.message.length} / 2000
                </span>
              </div>
              <textarea
                id="contact-message"
                name="message"
                rows={5}
                className="form-input public-contact-textarea"
                placeholder="Write your message here..."
                value={form.message}
                onChange={handleChange('message')}
                maxLength={2000}
                required
                disabled={submitting}
              />
            </div>

            <div className="public-contact-actions">
              <button
                type="submit"
                className="btn btn-primary public-contact-submit"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="ui-spinner" aria-hidden="true" />
                    Sending message...
                  </>
                ) : (
                  <>
                    <Send size={16} aria-hidden="true" />
                    Send message
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      </div>
    </PublicPageLayout>
  );
}
