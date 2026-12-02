import React from 'react';
import { MessageCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { Avatar, SafeExternalLink, StatusBadge } from './UI';

export function ProfileCard({
  profile,
  channelBadge = 'Shared with consent',
  onPickStarter,
  footerSlot,
}) {
  if (!profile) return null;

  const hasFields =
    profile.display_name ||
    profile.short_intro ||
    profile.interests?.length ||
    profile.hobbies?.length ||
    profile.skills?.length ||
    profile.social_links?.length ||
    profile.conversation_starters?.length;

  return (
    <div className="heyo-card overflow-hidden">
      <div className="border-b border-heyo-border bg-heyo-sand/45 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <Avatar
              name={profile.display_name || profile.username}
              src={profile.avatar_url}
              size="lg"
            />
            <div>
              <h2 className="font-display text-2xl font-bold text-heyo-ink">
                {profile.display_name || `@${profile.username}`}
              </h2>
              <p className="font-mono text-xs text-heyo-muted">@{profile.username}</p>
            </div>
          </div>
          <StatusBadge tone="sage">
            <ShieldCheck className="h-3.5 w-3.5" />
            {channelBadge}
          </StatusBadge>
        </div>

        {profile.label && (
          <p className="mt-3 inline-block rounded-xl bg-heyo-surface px-3 py-1 text-xs font-medium text-heyo-muted border border-heyo-border">
            Context: {profile.label}
          </p>
        )}
      </div>

      <div className="space-y-6 p-6">
        {!hasFields && (
          <p className="text-sm text-heyo-muted">
            This person kept most profile details private for this channel.
          </p>
        )}

        {profile.short_intro && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              About
            </h3>
            <p className="mt-1.5 text-base leading-relaxed text-heyo-ink">
              {profile.short_intro}
            </p>
          </div>
        )}

        {profile.conversation_starters?.length > 0 && (
          <div className="rounded-2xl border border-heyo-coral/20 bg-heyo-coralSoft/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-heyo-coralHover">
              <MessageCircle className="h-4 w-4" />
              Easy ways to say hello
            </div>
            <ul className="mt-3 space-y-2">
              {profile.conversation_starters.map((starter, idx) => (
                <li key={idx}>
                  {onPickStarter ? (
                    <button
                      type="button"
                      onClick={() => onPickStarter(starter)}
                      className="w-full rounded-xl border border-heyo-coral/20 bg-heyo-surface px-3.5 py-2.5 text-left text-sm font-medium text-heyo-ink hover:border-heyo-coral transition-colors"
                    >
                      “{starter}”
                    </button>
                  ) : (
                    <div className="rounded-xl border border-heyo-coral/15 bg-heyo-surface px-3.5 py-2.5 text-sm text-heyo-ink">
                      “{starter}”
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {profile.interests?.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Interests
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.interests.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-heyo-sand px-3 py-1 text-xs font-medium text-heyo-ink"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {profile.hobbies?.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Hobbies
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.hobbies.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-heyo-amberSoft px-3 py-1 text-xs font-medium text-amber-950"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {profile.skills?.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              Skills
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.skills.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full bg-heyo-sageSoft px-3 py-1 text-xs font-medium text-heyo-sage"
                >
                  <Sparkles className="h-3 w-3" />
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {profile.social_links?.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              Links
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {profile.social_links.map((item, idx) => (
                <SafeExternalLink key={idx} href={item.url} label={item.label} />
              ))}
            </div>
          </div>
        )}

        {footerSlot && <div className="border-t border-heyo-border pt-4">{footerSlot}</div>}
      </div>
    </div>
  );
}
