import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  LogOut,
  Menu,
  QrCode,
  Settings,
  Shield,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { BrandMark } from './BrandMark';
import { PopFloatingPopup } from './PopFloatingPopup';
import { Button } from './UI';

export function Layout({ children }) {
  const { profile, signOut, toast, clearToast, platformSettings } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const isAdmin = profile && ['admin', 'superadmin'].includes(profile.role);

  const navItems = profile
    ? [
        { to: '/dashboard', label: 'Dashboard' },
        { to: '/qr', label: 'HEYO QR' },
        { to: '/pop', label: 'HEYO POP' },
        { to: '/privacy', label: 'Privacy' },
        { to: '/activity', label: 'Activity' },
        ...(isAdmin ? [{ to: '/admin', label: 'Admin' }] : []),
      ]
    : [
        { to: '/scan', label: 'Scan QR' },
        { to: '/help', label: 'Help & FAQ' },
        { to: '/contact', label: 'Contact' },
      ];

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-heyo-canvas text-heyo-ink">
      {/* Skip link for keyboard & screen-reader accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-heyo-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Maintenance banner for admins when active */}
      {platformSettings.maintenance_mode && isAdmin && (
        <div className="bg-amber-900 px-4 py-2 text-center text-xs font-medium text-amber-50">
          Maintenance Mode is ACTIVE for regular visitors. You have access because you are signed in as {profile.role}.{' '}
          <Link to="/admin" className="underline font-semibold">
            Manage in Admin
          </Link>
        </div>
      )}

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-heyo-border/80 bg-heyo-canvas/90 backdrop-blur-md">
        <div className="heyo-container flex h-16 items-center justify-between gap-4">
          <Link to={profile ? '/dashboard' : '/'} className="shrink-0" aria-label="heyo. home">
            <BrandMark size="sm" />
          </Link>

          {/* Desktop nav */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-heyo-sand text-heyo-ink font-semibold'
                      : 'text-heyo-muted hover:text-heyo-ink hover:bg-heyo-sand/60'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop actions */}
          <div className="hidden md:flex items-center gap-2.5">
            {heyoApi.mode === 'local-demo' && (
              <span
                title="Running in local preview mode. Add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY in .env for live Supabase."
                className="rounded-full border border-heyo-border bg-heyo-surface px-2.5 py-1 text-[11px] font-medium text-heyo-muted"
              >
                Local Preview
              </span>
            )}
            {profile ? (
              <>
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-2 rounded-xl border border-heyo-border bg-heyo-surface px-3 py-1.5 text-xs font-semibold text-heyo-ink hover:bg-heyo-sand"
                >
                  <Settings className="h-3.5 w-3.5 text-heyo-muted" />
                  <span>@{profile.username}</span>
                </Link>
                <Button variant="ghost" size="sm" onClick={handleSignOut} aria-label="Log out">
                  <LogOut className="h-4 w-4" />
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-heyo-ink hover:bg-heyo-sand"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-2xl bg-heyo-coral px-4 py-2 text-sm font-semibold text-white shadow-soft hover:bg-heyo-coralHover transition-colors"
                >
                  Create profile
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-xl border border-heyo-border bg-heyo-surface text-heyo-ink"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden border-t border-heyo-border bg-heyo-surface overflow-hidden"
            >
              <div className="heyo-container py-4 space-y-2">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-heyo-sand text-heyo-ink font-semibold' : 'text-heyo-muted'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
                {profile ? (
                  <div className="pt-2 border-t border-heyo-border flex items-center justify-between gap-2">
                    <Link
                      to="/settings"
                      onClick={() => setMobileOpen(false)}
                      className="text-xs font-semibold text-heyo-ink px-2 py-1"
                    >
                      Settings (@{profile.username})
                    </Link>
                    <Button variant="secondary" size="sm" onClick={handleSignOut}>
                      Log out
                    </Button>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-heyo-border flex gap-2">
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className="flex-1 rounded-xl border border-heyo-border py-2.5 text-center text-sm font-semibold"
                    >
                      Log in
                    </Link>
                    <Link
                      to="/signup"
                      onClick={() => setMobileOpen(false)}
                      className="flex-1 rounded-xl bg-heyo-coral py-2.5 text-center text-sm font-semibold text-white"
                    >
                      Sign up
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main content */}
      <main id="main-content" className="flex-1">
        {children}
      </main>

      {/* Interactive Floating HEYO POP Notification & Popup */}
      <PopFloatingPopup />

      {/* Global Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            role="status"
            className="fixed top-20 right-4 sm:right-6 z-50 max-w-sm"
          >
            <div
              className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-float ${
                toast.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-heyo-sage/25 bg-heyo-surface text-heyo-ink'
              }`}
            >
              {toast.type === 'error' ? (
                <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-heyo-sage shrink-0" />
              )}
              <span className="flex-1">{toast.message}</span>
              <button
                type="button"
                onClick={clearToast}
                className="text-xs text-heyo-muted hover:text-heyo-ink"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="border-t border-heyo-border bg-heyo-surface/70 mt-16">
        <div className="heyo-container py-10">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <BrandMark size="sm" showTagline />
              <p className="text-xs leading-relaxed text-heyo-muted max-w-xs">
                Not a dating app. Not noisy social media. Just a calm, privacy-first bridge to start real-life conversations.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                How it works
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/qr" className="text-heyo-ink/80 hover:text-heyo-coral">
                    HEYO QR Generator
                  </Link>
                </li>
                <li>
                  <Link to="/scan" className="text-heyo-ink/80 hover:text-heyo-coral">
                    Scan a QR Token
                  </Link>
                </li>
                <li>
                  <Link to="/pop" className="text-heyo-ink/80 hover:text-heyo-coral">
                    HEYO POP Nearby
                  </Link>
                </li>
                <li>
                  <Link to="/help" className="text-heyo-ink/80 hover:text-heyo-coral">
                    Help & FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Privacy & Trust
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/privacy-policy" className="text-heyo-ink/80 hover:text-heyo-coral">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="text-heyo-ink/80 hover:text-heyo-coral">
                    Terms & Conditions
                  </Link>
                </li>
                <li>
                  <Link to="/cookies" className="text-heyo-ink/80 hover:text-heyo-coral">
                    Cookie Policy
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="text-heyo-ink/80 hover:text-heyo-coral">
                    Contact & Safety
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Your Space
              </h3>
              <ul className="mt-3 space-y-2 text-sm">
                {profile ? (
                  <>
                    <li>
                      <Link to="/dashboard" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Dashboard
                      </Link>
                    </li>
                    <li>
                      <Link to="/profile/edit" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Edit Profile
                      </Link>
                    </li>
                    <li>
                      <Link to="/privacy" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Sharing Permissions
                      </Link>
                    </li>
                    <li>
                      <Link to="/u/liam_walks_slow" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Example Public Card
                      </Link>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <Link to="/signup" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Create an account
                      </Link>
                    </li>
                    <li>
                      <Link to="/login" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Log in
                      </Link>
                    </li>
                    <li>
                      <Link to="/u/liam_walks_slow" className="text-heyo-ink/80 hover:text-heyo-coral">
                        Example Public Card
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-heyo-border pt-6 text-xs text-heyo-muted">
            <p>© {new Date().getFullYear()} heyo. — Everyone deserves an easier way to say hello.</p>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1">
                <Shield className="h-3.5 w-3.5 text-heyo-sage" /> Private by default
              </span>
              <span className="inline-flex items-center gap-1">
                <QrCode className="h-3.5 w-3.5 text-heyo-coral" /> Ephemeral tokens
              </span>
              <span className="inline-flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5 text-heyo-sage" /> Mutual consent
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
