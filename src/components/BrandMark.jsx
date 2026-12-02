import React from 'react';

export function BrandMark({ size = 'md', showTagline = false }) {
  const sizes = {
    sm: { icon: 'h-7 w-7', text: 'text-xl' },
    md: { icon: 'h-8 w-8', text: 'text-2xl' },
    lg: { icon: 'h-10 w-10', text: 'text-3xl' },
  };
  const cfg = sizes[size] || sizes.md;

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${cfg.icon} relative inline-flex items-center justify-center rounded-2xl bg-heyo-coral text-white shadow-soft`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
          <circle cx="11.5" cy="12.5" r="2" fill="currentColor" />
          <circle cx="20.5" cy="12.5" r="2" fill="currentColor" />
          <path
            d="M10 18.5C11.4 21 13.6 22 16 22C18.4 22 20.6 21 22 18.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-heyo-canvas bg-heyo-amber" />
      </span>
      <span className="flex flex-col leading-none">
        <span className={`${cfg.text} font-display font-bold tracking-tight text-heyo-ink`}>
          heyo<span className="text-heyo-coral">.</span>
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium text-heyo-muted">
            Say hello, naturally.
          </span>
        )}
      </span>
    </span>
  );
}
