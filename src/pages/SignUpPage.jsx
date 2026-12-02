import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateEmail, validateUsername } from '../utils/validation';
import { Alert, Button, Card } from '../components/UI';

export function SignUpPage() {
  const { signUp, notify } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const usernameCheck = validateUsername(username, { allowReserved: false });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const emailRes = validateEmail(email);
    if (!emailRes.valid) return setError(emailRes.error);
    if (!usernameCheck.valid) return setError(usernameCheck.error);
    if (password.length < 8) return setError('Password must be at least 8 characters.');

    setSubmitting(true);
    try {
      await signUp({
        email: emailRes.email,
        password,
        username: usernameCheck.normalized,
        displayName,
      });
      notify('Welcome to heyo.! Your profile starts private by default.');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="heyo-container py-12 sm:py-16">
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center space-y-2">
          <h1 className="font-display text-3xl font-bold text-heyo-ink">Create your heyo. card</h1>
          <p className="text-sm text-heyo-muted">
            Everything starts private. You decide what is shared and when.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && <Alert type="error">{error}</Alert>}

            <div>
              <label htmlFor="signup-username" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Unique Username (min 7 characters)
              </label>
              <div className="mt-1.5 flex items-center rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 focus-within:border-heyo-coral">
                <span className="font-mono text-sm text-heyo-muted">@</span>
                <input
                  id="signup-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="maya_quietcoffee"
                  className="w-full bg-transparent px-2 py-2.5 font-mono text-sm text-heyo-ink focus:outline-none"
                  required
                />
              </div>
              <p
                className={`mt-1.5 text-xs ${
                  username && !usernameCheck.valid ? 'text-red-600' : 'text-heyo-muted'
                }`}
              >
                {username
                  ? usernameCheck.valid
                    ? `Available format: @${usernameCheck.normalized}`
                    : usernameCheck.error
                  : '1–6 character handles are reserved for superadmin assignment. Lowercase letters, numbers, underscores.'}
              </p>
            </div>

            <div>
              <label htmlFor="signup-display-name" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Display Name
              </label>
              <input
                id="signup-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Maya Lin"
                maxLength={60}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm text-heyo-ink focus:border-heyo-coral focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Email
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm text-heyo-ink focus:border-heyo-coral focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Password (min 8 characters)
              </label>
              <input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm text-heyo-ink focus:border-heyo-coral focus:outline-none"
                required
              />
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Creating account...' : 'Create private account'}
            </Button>

            <div className="rounded-2xl bg-heyo-sageSoft/70 p-3 text-xs text-heyo-ink flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-heyo-sage shrink-0 mt-0.5" />
              <span>
                By signing up you agree to our{' '}
                <Link to="/terms" className="underline font-medium">
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy-policy" className="underline font-medium">
                  Privacy Policy
                </Link>
                . Private Mode is turned ON by default.
              </span>
            </div>
          </form>
        </Card>

        <p className="text-center text-sm text-heyo-muted">
          Already have a card?{' '}
          <Link to="/login" className="font-semibold text-heyo-coral hover:underline">
            Log in
          </Link>
        </p>

        <div className="flex items-center justify-center gap-1.5 text-xs text-heyo-muted">
          <Lock className="h-3.5 w-3.5" />
          Backend PostgreSQL constraints enforce username length & uniqueness.
        </div>
      </div>
    </div>
  );
}
