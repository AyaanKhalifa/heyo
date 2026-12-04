import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ExternalLink, Globe, Info, ShieldCheck } from 'lucide-react';
import { getSafeFaviconUrl, validateSafeUrl } from '../utils/validation';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  type = 'button',
  ...props
}) {
  const variants = {
    primary:
      'bg-heyo-coral text-white hover:bg-heyo-coralHover shadow-soft focus-visible:outline-heyo-coral',
    secondary:
      'bg-heyo-sand text-heyo-ink hover:bg-heyo-sandDark border border-heyo-border',
    outline:
      'bg-heyo-surface text-heyo-ink border border-heyo-border hover:bg-heyo-sand',
    sage:
      'bg-heyo-sage text-white hover:opacity-95 shadow-soft',
    danger:
      'bg-red-600 text-white hover:bg-red-700',
    ghost:
      'bg-transparent text-heyo-muted hover:text-heyo-ink hover:bg-heyo-sand/70',
  };

  const sizes = {
    sm: 'px-3.5 py-2 text-xs rounded-xl',
    md: 'px-5 py-2.5 text-sm rounded-2xl',
    lg: 'px-6 py-3.5 text-base rounded-2xl',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '', ...props }) {
  return (
    <div className={`heyo-card p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function StatusBadge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'bg-heyo-sand text-heyo-ink',
    coral: 'bg-heyo-coralSoft text-heyo-coralHover',
    sage: 'bg-heyo-sageSoft text-heyo-sage',
    amber: 'bg-heyo-amberSoft text-amber-900',
    danger: 'bg-red-50 text-red-700 border border-red-200',
  };
  return (
    <span className={`heyo-pill ${tones[tone] || tones.neutral} ${className}`}>
      {children}
    </span>
  );
}

export function Alert({ type = 'info', title, children, className = '' }) {
  const cfg = {
    info: {
      wrap: 'bg-heyo-sand/70 border-heyo-border text-heyo-ink',
      icon: <Info className="h-5 w-5 text-heyo-muted shrink-0" />,
    },
    success: {
      wrap: 'bg-heyo-sageSoft border-heyo-sage/20 text-heyo-sage',
      icon: <CheckCircle2 className="h-5 w-5 text-heyo-sage shrink-0" />,
    },
    error: {
      wrap: 'bg-red-50 border-red-200 text-red-800',
      icon: <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />,
    },
    privacy: {
      wrap: 'bg-heyo-sageSoft/70 border-heyo-sage/25 text-heyo-ink',
      icon: <ShieldCheck className="h-5 w-5 text-heyo-sage shrink-0" />,
    },
  }[type];

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${cfg.wrap} ${className}`}
    >
      {cfg.icon}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-0.5 text-sm opacity-90' : ''}>{children}</div>
      </div>
    </div>
  );
}

export function Avatar({ name = 'heyo', src = '', size = 'md' }) {
  const sizeMap = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-12 w-12 text-sm',
    lg: 'h-16 w-16 text-lg',
    xl: 'h-20 w-20 text-xl',
  };

  const isSafeUploadedRaster =
    typeof src === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
  const safe = isSafeUploadedRaster ? { valid: true, url: src } : validateSafeUrl(src);
  const initials = (name || 'H')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  if (safe.valid && safe.url) {
    return (
      <img
        src={safe.url}
        alt={name ? `${name}'s avatar` : 'Profile avatar'}
        className={`${sizeMap[size]} rounded-2xl object-cover border border-heyo-border bg-heyo-sand`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeMap[size]} inline-flex items-center justify-center rounded-2xl bg-heyo-coralSoft font-display font-bold text-heyo-coralHover border border-heyo-coral/15`}
    >
      {initials || 'H'}
    </div>
  );
}

export function LinkFavicon({ url, size = 'sm' }) {
  const faviconUrl = getSafeFaviconUrl(url);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [faviconUrl]);

  const dim = size === 'md' ? 'h-5 w-5' : 'h-4 w-4';

  if (!faviconUrl || failed) {
    return <Globe className={`${dim} text-heyo-muted shrink-0`} aria-hidden="true" />;
  }

  return (
    <img
      src={faviconUrl}
      alt=""
      onError={() => setFailed(true)}
      className={`${dim} rounded-sm object-contain shrink-0`}
    />
  );
}

export function SafeExternalLink({ href, label }) {
  const check = validateSafeUrl(href);
  if (!check.valid || !check.url) return null;
  return (
    <a
      href={check.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex items-center gap-2 rounded-xl border border-heyo-border bg-heyo-canvas px-3 py-1.5 text-xs font-medium text-heyo-ink hover:border-heyo-coral hover:text-heyo-coralHover transition-colors"
    >
      <LinkFavicon url={check.url} />
      <span>{label || 'Link'}</span>
      <ExternalLink className="h-3 w-3 text-heyo-muted" />
    </a>
  );
}

export function EmptyState({ icon, title, description, actionLabel, actionTo, onAction }) {
  return (
    <div className="rounded-3xl border border-dashed border-heyo-border bg-heyo-surface/60 px-6 py-12 text-center">
      {icon && (
        <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-heyo-sand text-heyo-muted">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-semibold text-heyo-ink">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-heyo-muted">{description}</p>
      {actionLabel && actionTo && (
        <div className="mt-5">
          <Link
            to={actionTo}
            className="inline-flex items-center gap-2 rounded-2xl bg-heyo-coral px-5 py-2.5 text-sm font-semibold text-white shadow-soft hover:bg-heyo-coralHover"
          >
            {actionLabel}
          </Link>
        </div>
      )}
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button onClick={onAction}>{actionLabel}</Button>
        </div>
      )}
    </div>
  );
}
