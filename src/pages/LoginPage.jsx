import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KeyRound, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Alert, Button, Card } from '../components/UI';

export function LoginPage() {
  const { signIn, signInDemo, notify } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signIn({ email, password });
      notify('Welcome back!');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (role) => {
    setError('');
    setSubmitting(true);
    try {
      const data = await signInDemo(role);
      notify(`Signed in as @${data.profile.username} (${data.profile.role})`);
      navigate(role === 'user' ? '/dashboard' : '/admin', { replace: true });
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
          <h1 className="font-display text-3xl font-bold text-heyo-ink">Welcome back</h1>
          <p className="text-sm text-heyo-muted">Sign in to manage your intro card, QR codes, and POP settings.</p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert type="error">{error}</Alert>}

            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Email
              </label>
              <input
                id="login-email"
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
              <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm text-heyo-ink focus:border-heyo-coral focus:outline-none"
                required
              />
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              <LogIn className="h-4 w-4" />
              {submitting ? 'Signing in...' : 'Log in'}
            </Button>
          </form>

          {heyoApi.mode === 'local-demo' && (
            <div className="mt-6 border-t border-heyo-border pt-5 space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                <KeyRound className="h-3.5 w-3.5 text-heyo-coral" />
                Local Preview Demo Accounts
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Button variant="secondary" size="sm" onClick={() => handleDemo('user')} disabled={submitting}>
                  User (Maya)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleDemo('admin')} disabled={submitting}>
                  Admin
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleDemo('superadmin')} disabled={submitting}>
                  Superadmin
                </Button>
              </div>
              <p className="text-[11px] text-heyo-muted">
                Demo credentials only work when Supabase env vars are unset in local preview.
              </p>
            </div>
          )}
        </Card>

        <p className="text-center text-sm text-heyo-muted">
          New to heyo.?{' '}
          <Link to="/signup" className="font-semibold text-heyo-coral hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
