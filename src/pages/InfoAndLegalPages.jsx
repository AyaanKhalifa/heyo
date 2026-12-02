import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Compass,
  Cookie,
  FileText,
  HelpCircle,
  Mail,
  Send,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Alert, Button, Card } from '../components/UI';

const FAQS = [
  {
    q: 'Is HEYO a dating app or social network?',
    a: 'Neither. There is no swiping, follower count, or public feed. HEYO helps two people who are already near each other share selected conversation starters and interests comfortably.',
  },
  {
    q: 'Does my QR code contain my personal information?',
    a: 'No. Your QR code only encodes a random, unguessable token URL. When scanned, our server verifies that the token has not expired (10–120s) or been revoked, and returns only the fields you toggled on.',
  },
  {
    q: 'Why must normal usernames be at least 7 characters?',
    a: 'Short usernames (1 to 6 characters) are reserved exclusively for superadmin assignment (such as official partner events or system handles). All checks are enforced on the database backend.',
  },
  {
    q: 'Can administrators read everything in my account?',
    a: 'Administrators have strict role-based moderation tools (suspension, report triage, platform status) and do not get unrestricted browsing of private profiles. Furthermore, any Private Vault Note you encrypt in Edit Profile uses Web Crypto AES-256-GCM with your local passphrase—so neither admins nor the database can decrypt it.',
  },
  {
    q: 'How does HEYO POP avoid continuous GPS tracking?',
    a: 'HEYO POP never requests background GPS coordinates. In the web prototype it uses opt-in ephemeral aliases and optional venue labels; on native iOS/Android we plan Bluetooth Low Energy (BLE) rotating identifiers for ~10m local proximity.',
  },
];

export function HelpPage() {
  return (
    <div className="heyo-container py-10 sm:py-14 max-w-3xl space-y-8">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-coral">
          <HelpCircle className="h-4 w-4" /> Help & FAQ
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-heyo-ink">
          Questions, answered plainly.
        </h1>
      </div>

      <div className="space-y-4">
        {FAQS.map((item) => (
          <Card key={item.q} className="space-y-2">
            <h2 className="font-display text-lg font-bold text-heyo-ink">{item.q}</h2>
            <p className="text-sm leading-relaxed text-heyo-muted">{item.a}</p>
          </Card>
        ))}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 bg-heyo-sand/60">
        <div>
          <h2 className="font-display text-lg font-bold text-heyo-ink">Still need a hand?</h2>
          <p className="text-xs text-heyo-muted">Reach our privacy & safety team directly.</p>
        </div>
        <Link
          to="/contact"
          className="rounded-2xl bg-heyo-coral px-5 py-2.5 text-sm font-semibold text-white hover:bg-heyo-coralHover"
        >
          Contact us
        </Link>
      </Card>
    </div>
  );
}

export function ContactPage() {
  const { profile, notify } = useAuth();
  const [name, setName] = useState(profile?.display_name || '');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('privacy');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await heyoApi.submitContactMessage({ name, email, topic, message });
      setSent(true);
      notify('Message received. Thank you for reaching out.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="heyo-container py-10 sm:py-14 max-w-2xl space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-coral">
          <Mail className="h-4 w-4" /> Contact & Trust
        </span>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">Talk to the heyo. team</h1>
        <p className="text-sm text-heyo-muted">
          Questions about privacy, security disclosures, reserved community handles, or safety support.
        </p>
      </div>

      <Card>
        {sent ? (
          <Alert type="success" title="Thank you — we received your note">
            We keep contact submissions minimal and never add your email to marketing lists.
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert type="error">{error}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                  Reply Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-topic" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Topic
              </label>
              <select
                id="contact-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm"
              >
                <option value="privacy">Privacy or Data Deletion</option>
                <option value="security">Security Vulnerability Report</option>
                <option value="safety">Abuse or Safety Concern</option>
                <option value="general">General Feedback</option>
              </select>
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm"
                required
              />
            </div>

            <Button type="submit" disabled={busy}>
              <Send className="h-4 w-4" />
              {busy ? 'Sending...' : 'Send message'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="heyo-container py-10 sm:py-14 max-w-3xl space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-coral">
          <FileText className="h-4 w-4" /> Terms & Conditions
        </span>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">Terms of Service</h1>
        <p className="text-xs text-heyo-muted">Effective Date: December 1, 2026</p>
      </div>
      <Card className="space-y-4 text-sm leading-relaxed text-heyo-ink/90">
        <h2 className="font-display text-lg font-bold">1. Purpose & Respectful Conduct</h2>
        <p>
          HEYO is a consensual social introduction platform. Harassment, impersonation, automated scraping of QR tokens, unsolicited spam, or malicious links are strictly prohibited and may result in account suspension.
        </p>
        <h2 className="font-display text-lg font-bold">2. Usernames & Reserved Handles</h2>
        <p>
          Standard accounts must choose usernames of at least 7 characters. Usernames between 1 and 6 characters are reserved for superadmin assignment.
        </p>
        <h2 className="font-display text-lg font-bold">3. Links & Content</h2>
        <p>
          You are responsible for the text and <code className="font-mono">https://</code> internet links you add to your profile. HEYO supports text and publicly accessible URLs in this MVP.
        </p>
      </Card>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="heyo-container py-10 sm:py-14 max-w-3xl space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-sage">
          <ShieldCheck className="h-4 w-4" /> Privacy Policy
        </span>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">Honest Privacy Policy</h1>
        <p className="text-xs text-heyo-muted">Effective Date: December 1, 2026</p>
      </div>
      <Card className="space-y-4 text-sm leading-relaxed text-heyo-ink/90">
        <h2 className="font-display text-lg font-bold">1. Private by Default</h2>
        <p>
          Every profile starts with Private Mode enabled. Nothing is shown on your public URL or QR/POP cards unless you explicitly turn it on in Privacy & Sharing Settings.
        </p>
        <h2 className="font-display text-lg font-bold">2. Honest Boundary on Server vs. E2EE Data</h2>
        <p>
          Standard introduction fields (display name, intro, interests, links) are stored in PostgreSQL protected by Row Level Security (RLS) so the backend can serve them to authorized QR scanners or accepted POP matches. We never grant administrators unrestricted browsing of private user content. For notes that administrators or database operators must never be able to read, use the client-side AES-256-GCM Encrypted Private Vault Note—encrypted in your browser before upload.
        </p>
        <h2 className="font-display text-lg font-bold">3. Minimal Logging & No Continuous GPS</h2>
        <p>
          QR scan logs record only timestamps, outcome status, and general browser hints. HEYO does not track continuous GPS coordinates. You can clear scan logs or permanently delete your account anytime in Settings.
        </p>
      </Card>
    </div>
  );
}

export function CookiePolicyPage() {
  return (
    <div className="heyo-container py-10 sm:py-14 max-w-3xl space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-coral">
          <Cookie className="h-4 w-4" /> Cookie Policy
        </span>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">Cookie & Local Storage Policy</h1>
      </div>
      <Card className="space-y-4 text-sm leading-relaxed text-heyo-ink/90">
        <p>
          HEYO uses strictly necessary browser storage only to keep your authenticated session intact and remember your local security/UI state.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-heyo-muted">
          <li>Zero third-party advertising cookies.</li>
          <li>Zero cross-site tracking pixels or behavioral analytics beacons.</li>
          <li>Signing out clears your active session token immediately.</li>
        </ul>
      </Card>
    </div>
  );
}

export function MaintenancePage({ message }) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <Card className="max-w-lg text-center py-12 space-y-4">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-heyo-amberSoft text-amber-800">
          <Wrench className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">
          Taking a brief privacy tune-up
        </h1>
        <p className="text-sm leading-relaxed text-heyo-muted">
          {message || 'heyo. is temporarily in maintenance mode while we update systems. Thank you for your patience.'}
        </p>
        <div className="pt-2">
          <Link to="/login" className="text-xs font-semibold text-heyo-muted hover:text-heyo-ink underline">
            Admin sign in
          </Link>
        </div>
      </Card>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-16">
      <Card className="max-w-md text-center py-12 space-y-4">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-heyo-coralSoft text-heyo-coral">
          <Compass className="h-7 w-7" />
        </div>
        <p className="font-mono text-xs uppercase tracking-widest text-heyo-muted">404</p>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">Page not found</h1>
        <p className="text-sm text-heyo-muted">
          That link does not exist or may have expired. Let us bring you somewhere calmer.
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <Link
            to="/"
            className="rounded-2xl bg-heyo-coral px-5 py-2.5 text-sm font-semibold text-white hover:bg-heyo-coralHover"
          >
            Go home
          </Link>
          <Link
            to="/scan"
            className="rounded-2xl border border-heyo-border px-5 py-2.5 text-sm font-semibold hover:bg-heyo-sand"
          >
            Scan a QR
          </Link>
        </div>
      </Card>
    </div>
  );
}
