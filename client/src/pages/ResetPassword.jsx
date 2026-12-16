import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api';
import { PublicHeader } from '../components/Layouts';
import { BusyButton, ErrorBanner, FieldError, PageLoader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { isStrongPassword, passwordChecks } from '../utils/validation';

export default function ResetPassword() {
  const { hash } = useLocation();
  // Keyed by the link, so opening a different one in the same tab starts fresh.
  return <ResetForm key={hash} token={new URLSearchParams(hash.slice(1)).get('token')} />;
}

function ResetForm({ token }) {
  const { ready, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [badLink, setBadLink] = useState(!token);
  const [busy, setBusy] = useState(false);

  // Wait for a saved session to load, so clearing it on success can't be undone.
  if (!ready) return <PageLoader label="Checking your session" />;

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!isStrongPassword(form.password)) found.password = 'Your password needs to meet every rule below.';
    if (form.confirm !== form.password) found.confirm = "The passwords don't match.";
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) {
      document.getElementById(`reset-${Object.keys(found)[0]}`)?.focus();
      return;
    }

    setBusy(true);
    try {
      await authApi.resetPassword(token, form.password);
      logout();
      navigate('/login', { replace: true, state: { passwordReset: true } });
    } catch (err) {
      if (err.status === 400 && !err.fields?.password) setBadLink(true);
      else if (err.fields?.password) setErrors({ password: err.fields.password });
      else setFormError(err.message);
      setBusy(false);
    }
  };

  const field = (name, label, describedBy) => (
    <div className="field">
      <label htmlFor={`reset-${name}`} className="field__label">
        {label}
      </label>
      <input
        id={`reset-${name}`}
        className="input"
        type="password"
        value={form[name]}
        onChange={set(name)}
        autoComplete="new-password"
        aria-invalid={Boolean(errors[name])}
        aria-describedby={[describedBy, errors[name] && `reset-${name}-error`].filter(Boolean).join(' ') || undefined}
      />
      <FieldError id={`reset-${name}-error`} message={errors[name]} />
    </div>
  );

  return (
    <div className="public">
      <PublicHeader />
      <main id="main" className="auth-page">
        {badLink ? (
          <div className="card auth-card">
            <div className="auth-card__head">
              <h1 className="page-title">Link not valid</h1>
            </div>
            <ErrorBanner message="This reset link is invalid or has expired." />
            <Link to="/forgot-password" className="btn btn--primary btn--block btn--large">
              Request a new link
            </Link>
          </div>
        ) : (
          <form className="card auth-card" onSubmit={handleSubmit} noValidate>
            <div className="auth-card__head">
              <h1 className="page-title">Set a new password</h1>
              <p className="muted">You&apos;ll use it the next time you log in.</p>
            </div>

            <ErrorBanner message={formError} />

            {field('password', 'New password', 'reset-password-rules')}
            <ul id="reset-password-rules" className="rules">
              {passwordChecks(form.password).map((c) => (
                <li key={c.text} className={c.ok ? 'rules__item rules__item--ok' : 'rules__item'}>
                  <span aria-hidden="true">{c.ok ? '✓' : '•'}</span>
                  {c.text}
                  <span className="visually-hidden">{c.ok ? ' (done)' : ' (not yet)'}</span>
                </li>
              ))}
            </ul>
            {field('confirm', 'Confirm new password')}

            <BusyButton type="submit" busy={busy} busyLabel="Saving" className="btn btn--primary btn--block btn--large">
              Save new password
            </BusyButton>
          </form>
        )}
      </main>
    </div>
  );
}
