import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../api';
import { PublicHeader } from '../components/Layouts';
import { BusyButton, ErrorBanner, FieldError } from '../components/ui';
import { EMAIL_PATTERN } from '../utils/validation';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    let found = '';
    if (!email.trim()) found = 'Enter your email address.';
    else if (!EMAIL_PATTERN.test(email.trim())) found = 'Enter a full email address, like name@example.com.';
    setError(found);
    setFormError('');
    if (found) {
      document.getElementById('forgot-email')?.focus();
      return;
    }

    setBusy(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.fields?.email || '');
      if (!err.fields?.email) setFormError(err.message);
    }
    setBusy(false);
  };

  return (
    <div className="public">
      <PublicHeader />
      <main id="main" className="auth-page">
        {sent ? (
          <div className="card auth-card">
            <div className="auth-card__head" role="status">
              <h1 className="page-title">Check your email</h1>
              <p className="muted">
                If an account exists for that email, we have sent a reset link. It lasts 30 minutes. If you don&apos;t
                see it, check your spam folder.
              </p>
            </div>
            <p className="auth-card__switch">
              <Link to="/login">Back to log in</Link>
            </p>
          </div>
        ) : (
          <form className="card auth-card" onSubmit={handleSubmit} noValidate>
            <div className="auth-card__head">
              <h1 className="page-title">Forgot your password?</h1>
              <p className="muted">Enter your account email and we&apos;ll send you a link to set a new one.</p>
            </div>

            <ErrorBanner message={formError} />

            <div className="field">
              <label htmlFor="forgot-email" className="field__label">
                Email
              </label>
              <input
                id="forgot-email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'forgot-email-error' : undefined}
              />
              <FieldError id="forgot-email-error" message={error} />
            </div>

            <BusyButton
              type="submit"
              busy={busy}
              busyLabel="Sending"
              className="btn btn--primary btn--block btn--large"
            >
              Send reset link
            </BusyButton>

            <p className="auth-card__switch">
              <Link to="/login">Back to log in</Link>
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
