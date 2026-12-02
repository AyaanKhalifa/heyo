import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  EyeOff,
  Lock,
  MessageCircleHeart,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Button, StatusBadge } from '../components/UI';

const SAMPLE_CARDS = {
  coffee: {
    name: 'Maya Lin',
    handle: '@maya_quietcoffee',
    intro: 'Bookshop browser & pour-over fan. Happy to talk cozy sci-fi or indie games.',
    starters: ['Ask me what book I am halfway through!', 'Coffee or matcha — and why?'],
    tags: ['Cozy Sci-Fi', 'Specialty Coffee', 'Watercolor'],
  },
  meetup: {
    name: 'Liam Okafor',
    handle: '@liam_walks_slow',
    intro: 'Acoustic guitarist & botany nerd. Quiet at first, always up for good music recs.',
    starters: ['Show me a plant or pet you like.', 'Best Sunday morning album?'],
    tags: ['Botany', 'Acoustic Folk', 'Terrariums'],
  },
};

export function LandingPage() {
  const { profile, signInDemo, notify } = useAuth();
  const [previewKey, setPreviewKey] = useState('coffee');
  const [demoLoading, setDemoLoading] = useState(false);
  const navigate = useNavigate();

  const card = SAMPLE_CARDS[previewKey];

  const handleTryDemo = async () => {
    setDemoLoading(true);
    try {
      await signInDemo('user');
      notify('Signed in as Maya Lin (Demo User). Explore freely!');
      navigate('/dashboard');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative pt-10 pb-16 sm:pt-16 sm:pb-24">
        <div className="heyo-container">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 space-y-6"
            >
              <div className="inline-flex flex-wrap items-center gap-2">
                <StatusBadge tone="coral">
                  <Sparkles className="h-3.5 w-3.5" />
                  Built for introverts & thoughtful humans
                </StatusBadge>
                <StatusBadge tone="sage">
                  <Lock className="h-3.5 w-3.5" />
                  Private by default
                </StatusBadge>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-heyo-ink leading-[1.08]">
                Say hello, <span className="text-heyo-coral italic font-semibold">naturally.</span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-heyo-muted">
                Starting a conversation in real life shouldn’t feel like a cold pitch or an interrogation.{' '}
                <strong className="font-semibold text-heyo-ink">heyo.</strong> lets you share only what you choose—via a 10-to-120 second QR code or gentle opt-in proximity—so two people have an easy place to begin.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {profile ? (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2 rounded-2xl bg-heyo-coral px-6 py-3.5 text-base font-semibold text-white shadow-soft hover:bg-heyo-coralHover transition-colors"
                  >
                    Open my dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/signup"
                      className="inline-flex items-center gap-2 rounded-2xl bg-heyo-coral px-6 py-3.5 text-base font-semibold text-white shadow-soft hover:bg-heyo-coralHover transition-colors"
                    >
                      Create your intro card
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    {heyoApi.mode === 'local-demo' && (
                      <Button
                        variant="outline"
                        size="lg"
                        onClick={handleTryDemo}
                        disabled={demoLoading}
                      >
                        {demoLoading ? 'Opening demo...' : 'Try interactive demo'}
                      </Button>
                    )}
                    <Link
                      to="/scan"
                      className="inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-heyo-ink hover:bg-heyo-sand transition-colors"
                    >
                      <QrCode className="h-4 w-4 text-heyo-coral" />
                      Scan a QR
                    </Link>
                  </>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-heyo-border max-w-lg">
                <div>
                  <p className="font-display text-lg font-bold text-heyo-ink">10–120s</p>
                  <p className="text-xs text-heyo-muted">Auto-expiring QR</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-heyo-ink">Zero PII</p>
                  <p className="text-xs text-heyo-muted">Inside QR tokens</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-heyo-ink">2-Way Yes</p>
                  <p className="text-xs text-heyo-muted">Required for POP</p>
                </div>
              </div>
            </motion.div>

            {/* Interactive Preview Card */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-5"
            >
              <div className="relative rounded-3xl border border-heyo-border bg-heyo-surface p-6 shadow-float">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-heyo-border">
                  <span className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                    Live Intro Preview
                  </span>
                  <div className="inline-flex rounded-xl bg-heyo-sand p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('coffee')}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        previewKey === 'coffee' ? 'bg-heyo-surface text-heyo-ink shadow-sm' : 'text-heyo-muted'
                      }`}
                    >
                      Bookshop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewKey('meetup')}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        previewKey === 'meetup' ? 'bg-heyo-surface text-heyo-ink shadow-sm' : 'text-heyo-muted'
                      }`}
                    >
                      Meetup
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-heyo-ink">{card.name}</h2>
                    <p className="font-mono text-xs text-heyo-muted">{card.handle}</p>
                  </div>
                  <div className="rounded-2xl border border-heyo-border bg-heyo-canvas p-2">
                    <QRCodeSVG
                      value={`${window.location.origin}/scan/demo_live_token_maya_intro_9f8e7d6c5b4a`}
                      size={58}
                      bgColor="#FAF7F2"
                      fgColor="#1C1917"
                    />
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-heyo-ink/90">{card.intro}</p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-heyo-sand px-2.5 py-1 text-xs font-medium text-heyo-ink"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-5 rounded-2xl bg-heyo-coralSoft/60 p-3.5 border border-heyo-coral/15">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-heyo-coralHover">
                    Conversation Starters
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {card.starters.map((s) => (
                      <li
                        key={s}
                        className="rounded-xl bg-heyo-surface px-3 py-2 text-xs font-medium text-heyo-ink border border-heyo-coral/15"
                      >
                        “{s}”
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-heyo-muted">
                  <span className="inline-flex items-center gap-1 text-heyo-sage font-medium">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Social links hidden here
                  </span>
                  <Link
                    to="/scan/demo_live_token_maya_intro_9f8e7d6c5b4a"
                    className="font-semibold text-heyo-coral hover:underline"
                  >
                    Test live scan →
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* What HEYO Is & Isn't */}
      <section className="border-y border-heyo-border bg-heyo-surface/70 py-14 sm:py-20">
        <div className="heyo-container">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-heyo-coral">
              A different kind of space
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-heyo-ink">
              Not a dating app. Not a feed.
            </h2>
            <p className="mt-3 text-base text-heyo-muted">
              There are no follower counts, no infinite scroll, no swiping, and no public broadcasting of where you are. Just gentle tools for real-world moments.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="heyo-card p-7">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-heyo-coralSoft text-heyo-coral">
                <QrCode className="h-6 w-6" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-heyo-ink">HEYO QR</h3>
              <p className="mt-2 text-sm leading-relaxed text-heyo-muted">
                Standing next to someone at a workshop, book club, or coffee queue? Generate an ephemeral QR code that expires in 10, 30, 60, or 120 seconds—and revoke it in one tap anytime.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-heyo-ink">
                <li className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-heyo-coral shrink-0" />
                  Random server-validated token (zero personal info inside the QR)
                </li>
                <li className="flex items-center gap-2">
                  <EyeOff className="h-4 w-4 text-heyo-coral shrink-0" />
                  Shares only the fields you toggled on for QR
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-heyo-coral shrink-0" />
                  Clear scan activity timestamps in your dashboard
                </li>
              </ul>
              <div className="mt-6">
                <Link
                  to={profile ? '/qr' : '/signup'}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-heyo-coral hover:underline"
                >
                  Try HEYO QR <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="heyo-card p-7">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-heyo-amberSoft text-amber-800">
                <Radio className="h-6 w-6" />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-heyo-ink">HEYO POP</h3>
              <p className="mt-2 text-sm leading-relaxed text-heyo-muted">
                Opt in when you are open to meeting people within ~10 metres. Receive a quiet, unobtrusive floating notice—never revealing your profile until both people say yes.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-heyo-ink">
                <li className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-heyo-sage shrink-0" />
                  Mutual consent handshake before any profile detail is shown
                </li>
                <li className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-heyo-sage shrink-0" />
                  Zero continuous GPS tracking; ephemeral aliases only
                </li>
                <li className="flex items-center gap-2">
                  <MessageCircleHeart className="h-4 w-4 text-heyo-sage shrink-0" />
                  Web prototype today, native BLE proximity architecture planned
                </li>
              </ul>
              <div className="mt-6">
                <Link
                  to={profile ? '/pop' : '/help'}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-heyo-sage hover:underline"
                >
                  Explore HEYO POP <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy Foundation */}
      <section className="py-14 sm:py-20">
        <div className="heyo-container">
          <div className="rounded-3xl border border-heyo-border bg-heyo-ink px-6 py-10 sm:px-12 sm:py-14 text-white">
            <div className="grid gap-8 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7 space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-heyo-amber">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Privacy Promise
                </span>
                <h2 className="font-display text-3xl sm:text-4xl font-bold leading-tight">
                  Built on honest, verifiable privacy—not marketing slogans.
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-stone-300">
                  Every user profile starts private by default. Row Level Security guards database rows, external links enforce strict <code className="text-heyo-amber">https://</code> checks, and sensitive personal vault notes use browser-side Web Crypto AES-256-GCM encryption so administrators cannot read them.
                </p>
              </div>
              <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3">
                <Link
                  to="/privacy-policy"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-heyo-coral px-6 py-3.5 text-sm font-semibold text-white hover:bg-heyo-coralHover transition-colors"
                >
                  Read our honest Privacy Policy
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                >
                  Start privately for free
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
