export const PROFILE_FIELDS = [
  { key: 'display_name', label: 'Display Name', description: 'Your friendly first name or preferred name.' },
  { key: 'avatar_url', label: 'Profile Picture', description: 'Optional photo shown on approved cards.' },
  { key: 'short_intro', label: 'Short Introduction', description: 'A gentle 1–2 sentence intro about you.' },
  { key: 'interests', label: 'Interests', description: 'Topics you enjoy talking about.' },
  { key: 'hobbies', label: 'Hobbies', description: 'What you love doing offline or on weekends.' },
  { key: 'skills', label: 'Skills', description: 'Things you know, build, or can chat about.' },
  { key: 'social_links', label: 'Social Links', description: 'Only safe https:// links you add.' },
  { key: 'conversation_starters', label: 'Conversation Starters', description: 'Easy prompts so others know what to say first.' },
];

export const CHANNELS = [
  { key: 'qr', label: 'HEYO QR', description: 'Visible only during an active temporary QR scan' },
  { key: 'pop', label: 'HEYO POP', description: 'Visible only after mutual consent in POP' },
  { key: 'public', label: 'Public Card', description: 'Visible at /u/username when Private Mode is off' },
];

export const DEFAULT_PERMISSIONS = {
  display_name: { qr: true, pop: true, public: false },
  avatar_url: { qr: false, pop: false, public: false },
  short_intro: { qr: true, pop: false, public: false },
  interests: { qr: true, pop: true, public: false },
  hobbies: { qr: false, pop: false, public: false },
  skills: { qr: false, pop: false, public: false },
  social_links: { qr: false, pop: false, public: false },
  conversation_starters: { qr: true, pop: true, public: false },
};

export function mergePermissions(raw) {
  const merged = {};
  for (const field of PROFILE_FIELDS) {
    const base = DEFAULT_PERMISSIONS[field.key];
    const custom = raw?.[field.key] || {};
    merged[field.key] = {
      qr: typeof custom.qr === 'boolean' ? custom.qr : base.qr,
      pop: typeof custom.pop === 'boolean' ? custom.pop : base.pop,
      public: typeof custom.public === 'boolean' ? custom.public : base.public,
    };
  }
  return merged;
}

/**
 * Projects a profile strictly through explicit channel permissions.
 */
export function filterProfileByChannel(profile, permissions, channel) {
  const perms = mergePermissions(permissions);
  const output = {
    username: profile.username,
  };

  for (const field of PROFILE_FIELDS) {
    if (perms[field.key]?.[channel]) {
      output[field.key] = profile[field.key];
    }
  }

  return output;
}
