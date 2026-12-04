import { generateOpaqueToken } from '../utils/crypto';
import {
  MAX_SOCIAL_LINKS,
  QR_EXPIRY_OPTIONS,
  inferLinkLabelFromUrl,
  sanitizeText,
  validateEmail,
  validateSafeUrl,
  validateUsername,
} from '../utils/validation';
import { DEFAULT_PERMISSIONS, filterProfileByChannel, mergePermissions } from './permissions';

const STORAGE_KEY = 'heyo_local_db_v1';
const SESSION_KEY = 'heyo_local_session_v1';

const nowIso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString();

function generateUnique8DigitId(existingDirectory = []) {
  const taken = new Set(existingDirectory.map((entry) => entry.admin_user_id));
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    const candidate = String(10000000 + (arr[0] % 90000000));
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not generate a unique 8-digit admin user ID.');
}

function appendAuditLog(db, { actor, action, targetUserId = null, reason = '', mfaVerified = false }) {
  if (!Array.isArray(db.audit_logs)) db.audit_logs = [];
  db.audit_logs.unshift({
    id: `aud-${generateOpaqueToken(8)}`,
    actor_id: actor.id,
    actor_username: actor.username,
    actor_role: actor.role,
    action: sanitizeText(action, 80),
    target_user_id: targetUserId,
    reason: sanitizeText(reason, 300),
    mfa_verified: Boolean(mfaVerified),
    created_at: nowIso(),
  });
}

function createInitialDb() {
  const superadminId = 'usr-superadmin-1';
  const adminId = 'usr-admin-2';
  const mayaId = 'usr-maya-3';
  const liamId = 'usr-liam-4';
  const soraId = 'usr-sora-5';

  const profiles = [
    {
      id: mayaId,
      email: 'maya@heyo.demo',
      passwordHash: 'heyo-demo-maya',
      username: 'maya_quietcoffee',
      display_name: 'Maya Lin',
      avatar_url: '',
      short_intro: 'Bookshop browser, ceramic mug collector, and always happy to talk cozy sci-fi or indie games.',
      interests: ['Cozy Sci-Fi', 'Specialty Coffee', 'Urban Sketching', 'Indie Games'],
      hobbies: ['Pour-over brewing', 'Film photography', 'Watercolor'],
      skills: ['Illustration', 'UX Research', 'Sourdough baking'],
      social_links: [
        { label: 'Portfolio', url: 'https://example.com/maya' },
        { label: 'Reading List', url: 'https://example.com/books' },
      ],
      conversation_starters: [
        'Ask me what book I am currently halfway through!',
        'Tell me your favorite quiet spot in town.',
        'Coffee or matcha — and why?',
      ],
      role: 'user',
      is_suspended: false,
      private_mode: true,
      pop_enabled: true,
      encrypted_vault_note: null,
      created_at: nowIso(-86400000 * 14),
      updated_at: nowIso(-3600000 * 5),
    },
    {
      id: liamId,
      email: 'liam@heyo.demo',
      passwordHash: 'heyo-demo-liam',
      username: 'liam_walks_slow',
      display_name: 'Liam Okafor',
      avatar_url: '',
      short_intro: 'Quiet acoustic guitarist and botany nerd. Bad at cold-opening, great at listening.',
      interests: ['Botany', 'Acoustic Folk', 'Analog Synths'],
      hobbies: ['Terrarium building', 'Biking'],
      skills: ['Sound design', 'Plant care'],
      social_links: [{ label: 'Music', url: 'https://example.com/liam-audio' }],
      conversation_starters: [
        'Show me a photo of a plant or pet you like.',
        'What album feels like Sunday morning to you?',
      ],
      role: 'user',
      is_suspended: false,
      private_mode: false,
      pop_enabled: true,
      encrypted_vault_note: null,
      created_at: nowIso(-86400000 * 10),
      updated_at: nowIso(-7200000),
    },
    {
      id: soraId,
      email: 'sora@heyo.demo',
      passwordHash: 'heyo-demo-sora',
      username: 'sora_in_library',
      display_name: 'Sora Takahashi',
      avatar_url: '',
      short_intro: 'Design student learning to be braver at meetups. Let us talk architecture or dumplings.',
      interests: ['Minimalist Design', 'Architecture', 'Ramen & Dumplings'],
      hobbies: ['Museum walks', 'Origami'],
      skills: ['Typography', 'CSS Grid'],
      social_links: [],
      conversation_starters: [
        'Have you visited any quiet museums lately?',
        'Best dumpling spot recommendation?',
      ],
      role: 'user',
      is_suspended: false,
      private_mode: true,
      pop_enabled: true,
      encrypted_vault_note: null,
      created_at: nowIso(-86400000 * 6),
      updated_at: nowIso(-1800000),
    },
    {
      id: adminId,
      email: 'moderator@heyo.demo',
      passwordHash: 'heyo-demo-admin',
      username: 'safety_steward',
      display_name: 'Safety Steward',
      avatar_url: '',
      short_intro: 'Community safety & moderation team at heyo.',
      interests: ['Online Safety', 'Privacy Design'],
      hobbies: ['Hiking'],
      skills: ['Trust & Safety'],
      social_links: [],
      conversation_starters: ['Happy to help with safety questions.'],
      role: 'admin',
      is_suspended: false,
      private_mode: true,
      pop_enabled: false,
      encrypted_vault_note: null,
      created_at: nowIso(-86400000 * 25),
      updated_at: nowIso(-86400000 * 2),
    },
    {
      id: superadminId,
      email: 'founder@heyo.demo',
      passwordHash: 'heyo-demo-superadmin',
      username: 'heyo',
      display_name: 'heyo. Steward',
      avatar_url: '',
      short_intro: 'Platform architect & superadmin for heyo.',
      interests: ['Calm Technology', 'Privacy Engineering'],
      hobbies: ['Tea ceremonies'],
      skills: ['Security Architecture'],
      social_links: [{ label: 'heyo. Home', url: 'https://example.com' }],
      conversation_starters: ['Ask me how heyo. keeps introductions consensual.'],
      role: 'superadmin',
      is_suspended: false,
      private_mode: false,
      pop_enabled: false,
      encrypted_vault_note: null,
      created_at: nowIso(-86400000 * 40),
      updated_at: nowIso(-86400000),
    },
  ];

  const sharing_permissions = {
    [mayaId]: mergePermissions({
      ...DEFAULT_PERMISSIONS,
      hobbies: { qr: true, pop: false, public: false },
      social_links: { qr: true, pop: false, public: false },
    }),
    [liamId]: mergePermissions({
      ...DEFAULT_PERMISSIONS,
      display_name: { qr: true, pop: true, public: true },
      short_intro: { qr: true, pop: true, public: true },
      interests: { qr: true, pop: true, public: true },
      conversation_starters: { qr: true, pop: true, public: true },
    }),
    [soraId]: mergePermissions(DEFAULT_PERMISSIONS),
    [adminId]: mergePermissions(DEFAULT_PERMISSIONS),
    [superadminId]: mergePermissions({
      ...DEFAULT_PERMISSIONS,
      display_name: { qr: true, pop: false, public: true },
      short_intro: { qr: true, pop: false, public: true },
    }),
  };

  const sampleQrId = 'qr-sample-1';
  const qr_tokens = [
    {
      id: sampleQrId,
      owner_id: mayaId,
      token: 'demo_live_token_maya_intro_9f8e7d6c5b4a',
      duration_seconds: 120,
      label: 'Bookshop Reading Meetup',
      expires_at: nowIso(3600000), // demo sample stays scannable for local exploration
      revoked_at: null,
      scan_count: 2,
      created_at: nowIso(-120000),
    },
    {
      id: 'qr-sample-2',
      owner_id: mayaId,
      token: 'demo_expired_token_maya_88a77b66c55d',
      duration_seconds: 30,
      label: 'Morning Coffee Line',
      expires_at: nowIso(-600000),
      revoked_at: null,
      scan_count: 1,
      created_at: nowIso(-630000),
    },
  ];

  const qr_scans = [
    {
      id: 'scan-1',
      qr_token_id: sampleQrId,
      owner_id: mayaId,
      scanner_user_id: liamId,
      status: 'success',
      client_hint: 'Mobile Safari',
      scanned_at: nowIso(-95000),
    },
    {
      id: 'scan-2',
      qr_token_id: sampleQrId,
      owner_id: mayaId,
      scanner_user_id: null,
      status: 'success',
      client_hint: 'Chrome Android',
      scanned_at: nowIso(-45000),
    },
    {
      id: 'scan-3',
      qr_token_id: 'qr-sample-2',
      owner_id: mayaId,
      scanner_user_id: null,
      status: 'expired',
      client_hint: 'Firefox Desktop',
      scanned_at: nowIso(-540000),
    },
  ];

  const pop_sessions = [
    {
      id: 'pop-maya',
      user_id: mayaId,
      ephemeral_alias: 'Linen-19',
      proximity_zone: 'Within ~8m (Bookshop Cafe)',
      proximity_hash: 'global-demo-space',
      device_type: 'Smartphone',
      status: 'active',
      shared_topics: ['Cozy Sci-Fi', 'Specialty Coffee'],
      last_heartbeat_at: nowIso(-5000),
      expires_at: nowIso(1800000),
    },
    {
      id: 'pop-liam',
      user_id: liamId,
      ephemeral_alias: 'Fern-24',
      proximity_zone: 'Within ~6m (Quiet Corner)',
      proximity_hash: 'global-demo-space',
      device_type: 'Smartphone',
      status: 'active',
      shared_topics: ['Botany', 'Acoustic Folk'],
      last_heartbeat_at: nowIso(-10000),
      expires_at: nowIso(1800000),
    },
    {
      id: 'pop-sora',
      user_id: soraId,
      ephemeral_alias: 'Paper-08',
      proximity_zone: 'Within ~9m (Reading Table)',
      proximity_hash: 'global-demo-space',
      device_type: 'Desktop PC',
      status: 'active',
      shared_topics: ['Minimalist Design', 'Architecture'],
      last_heartbeat_at: nowIso(-20000),
      expires_at: nowIso(1800000),
    },
  ];

  const pop_requests = [
    {
      id: 'popreq-1',
      from_user_id: liamId,
      to_user_id: mayaId,
      status: 'pending',
      icebreaker: 'Saw we both like quiet coffee spots — open to sharing our intro cards?',
      created_at: nowIso(-180000),
      responded_at: null,
    },
  ];

  const reserved_usernames = [
    { username: 'heyo', assigned_to_user_id: superadminId, assigned_by_superadmin_id: superadminId, note: 'Official brand account', assigned_at: nowIso(-86400000 * 40) },
    { username: 'hi', assigned_to_user_id: null, assigned_by_superadmin_id: null, note: 'Reserved short handle', assigned_at: null },
    { username: 'hello', assigned_to_user_id: null, assigned_by_superadmin_id: null, note: 'Reserved short handle', assigned_at: null },
    { username: 'admin', assigned_to_user_id: null, assigned_by_superadmin_id: null, note: 'Reserved system handle', assigned_at: null },
    { username: 'team', assigned_to_user_id: null, assigned_by_superadmin_id: null, note: 'Reserved team handle', assigned_at: null },
    { username: 'maya', assigned_to_user_id: null, assigned_by_superadmin_id: null, note: 'Available for VIP assignment', assigned_at: null },
  ];

  const reports = [
    {
      id: 'rep-1',
      reporter_id: soraId,
      reported_user_id: null,
      context: 'pop',
      reason: 'Unsolicited repeated POP pings',
      details: 'Someone in a public cafe kept sending repeated requests after I declined once.',
      status: 'open',
      reviewed_by: null,
      resolution_note: '',
      created_at: nowIso(-7200000),
      updated_at: nowIso(-7200000),
    },
  ];

  const admin_directory = [
    { user_id: mayaId, admin_user_id: '48273106', created_at: nowIso(-86400000 * 14) },
    { user_id: liamId, admin_user_id: '61940258', created_at: nowIso(-86400000 * 10) },
    { user_id: soraId, admin_user_id: '73518924', created_at: nowIso(-86400000 * 6) },
    { user_id: adminId, admin_user_id: '20495817', created_at: nowIso(-86400000 * 25) },
    { user_id: superadminId, admin_user_id: '10042891', created_at: nowIso(-86400000 * 40) },
  ];

  const audit_logs = [
    {
      id: 'aud-seed-1',
      actor_id: superadminId,
      actor_username: 'heyo',
      actor_role: 'superadmin',
      action: 'PLATFORM_INITIALIZED',
      target_user_id: null,
      reason: 'Initial RBAC and hidden directory baseline',
      mfa_verified: true,
      created_at: nowIso(-86400000 * 2),
    },
  ];

  return {
    profiles,
    admin_directory,
    audit_logs,
    sharing_permissions,
    qr_tokens,
    qr_scans,
    pop_sessions,
    pop_requests,
    blocks: [],
    reports,
    contact_messages: [],
    reserved_usernames,
    platform_settings: {
      id: 1,
      maintenance_mode: false,
      maintenance_message: 'heyo. is undergoing a quick privacy & infrastructure tune-up. We will be back shortly.',
      pop_global_enabled: true,
      updated_by: superadminId,
      updated_at: nowIso(-86400000),
    },
    rate_limits: {},
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    // Ensure hidden admin_directory & audit_logs exist on migrated local stores
    if (!Array.isArray(parsed.admin_directory)) {
      parsed.admin_directory = [];
    }
    for (const p of parsed.profiles || []) {
      if (!parsed.admin_directory.some((entry) => entry.user_id === p.id)) {
        parsed.admin_directory.push({
          user_id: p.id,
          admin_user_id: generateUnique8DigitId(parsed.admin_directory),
          created_at: p.created_at || nowIso(),
        });
      }
    }
    if (!Array.isArray(parsed.audit_logs)) {
      parsed.audit_logs = [];
    }
    return parsed;
  } catch {
    return createInitialDb();
  }
}

function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function broadcastPopEvent(eventType, payload = {}) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('heyo_pop_realtime');
      ch.postMessage({ type: eventType, payload, at: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore in environments without BroadcastChannel
  }
}

function getSessionUserId() {
  return localStorage.getItem(SESSION_KEY) || null;
}

function setSessionUserId(userId) {
  if (userId) {
    localStorage.setItem(SESSION_KEY, userId);
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

function sanitizeProfileForOwner(profile) {
  if (!profile) return null;
  const { passwordHash: _ignored, ...rest } = profile;
  return rest;
}

function enforceRateLimit(db, bucketKey, maxRequests, windowMs) {
  const now = Date.now();
  const bucket = db.rate_limits[bucketKey];
  if (!bucket || now - bucket.windowStart > windowMs) {
    db.rate_limits[bucketKey] = { windowStart: now, count: 1 };
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function isBlockedBetween(db, userA, userB) {
  if (!userA || !userB) return false;
  return db.blocks.some(
    (b) =>
      (b.blocker_id === userA && b.blocked_id === userB) ||
      (b.blocker_id === userB && b.blocked_id === userA)
  );
}

export const mockBackend = {
  resetDemoData() {
    const fresh = createInitialDb();
    saveDb(fresh);
    setSessionUserId(null);
    return fresh;
  },

  async getPlatformSettings() {
    const db = loadDb();
    return db.platform_settings;
  },

  async getSession() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) return null;
    const profile = db.profiles.find((p) => p.id === uid);
    if (!profile) {
      setSessionUserId(null);
      return null;
    }
    return {
      user: { id: profile.id, email: profile.email },
      profile: sanitizeProfileForOwner(profile),
      permissions: mergePermissions(db.sharing_permissions[profile.id]),
    };
  },

  async signUp({ email, password, username, displayName }) {
    const db = loadDb();
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) throw new Error(emailCheck.error);
    if (!password || password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }

    const userCheck = validateUsername(username, { allowReserved: false });
    if (!userCheck.valid) throw new Error(userCheck.error);

    if (db.profiles.some((p) => p.email === emailCheck.email)) {
      throw new Error('An account with this email already exists.');
    }
    if (
      db.profiles.some((p) => p.username === userCheck.normalized) ||
      db.reserved_usernames.some((r) => r.username === userCheck.normalized)
    ) {
      throw new Error('That username is already taken or reserved.');
    }

    const id = `usr-${generateOpaqueToken(8)}`;
    const newProfile = {
      id,
      email: emailCheck.email,
      passwordHash: password,
      username: userCheck.normalized,
      display_name: sanitizeText(displayName || userCheck.normalized, 60),
      avatar_url: '',
      short_intro: '',
      interests: [],
      hobbies: [],
      skills: [],
      social_links: [],
      conversation_starters: [],
      role: 'user',
      is_suspended: false,
      private_mode: true,
      pop_enabled: false,
      encrypted_vault_note: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    };

    db.profiles.push(newProfile);
    db.admin_directory.push({
      user_id: id,
      admin_user_id: generateUnique8DigitId(db.admin_directory),
      created_at: nowIso(),
    });
    db.sharing_permissions[id] = mergePermissions(DEFAULT_PERMISSIONS);
    saveDb(db);
    setSessionUserId(id);

    return {
      user: { id, email: newProfile.email },
      profile: sanitizeProfileForOwner(newProfile),
      permissions: db.sharing_permissions[id],
    };
  },

  async signIn({ email, password }) {
    const db = loadDb();
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) throw new Error(emailCheck.error);

    const profile = db.profiles.find((p) => p.email === emailCheck.email);
    if (!profile || profile.passwordHash !== password) {
      throw new Error('Invalid email or password.');
    }
    if (profile.is_suspended) {
      throw new Error('This account has been suspended by moderation.');
    }

    setSessionUserId(profile.id);
    return {
      user: { id: profile.id, email: profile.email },
      profile: sanitizeProfileForOwner(profile),
      permissions: mergePermissions(db.sharing_permissions[profile.id]),
    };
  },

  async signInDemo(roleOrEmail) {
    const db = loadDb();
    const map = {
      user: 'maya@heyo.demo',
      admin: 'moderator@heyo.demo',
      superadmin: 'founder@heyo.demo',
    };
    const targetEmail = map[roleOrEmail] || roleOrEmail;
    const profile = db.profiles.find((p) => p.email === targetEmail);
    if (!profile) throw new Error('Demo account not found.');
    if (profile.is_suspended) throw new Error('Demo account is suspended.');
    setSessionUserId(profile.id);
    return {
      user: { id: profile.id, email: profile.email },
      profile: sanitizeProfileForOwner(profile),
      permissions: mergePermissions(db.sharing_permissions[profile.id]),
    };
  },

  async signOut() {
    setSessionUserId(null);
  },

  async uploadProfilePhoto({ dataUrl, randomFileName }) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(dataUrl || ''))) {
      throw new Error('Only validated JPG, PNG, and WebP images are permitted.');
    }
    const idx = db.profiles.findIndex((p) => p.id === uid);
    if (idx === -1) throw new Error('Profile not found.');
    db.profiles[idx].profile_photo_path = `${uid}/${sanitizeText(randomFileName, 80)}`;
    db.profiles[idx].avatar_url = dataUrl;
    db.profiles[idx].updated_at = nowIso();
    saveDb(db);
    return sanitizeProfileForOwner(db.profiles[idx]);
  },

  async removeProfilePhoto() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    const idx = db.profiles.findIndex((p) => p.id === uid);
    if (idx === -1) throw new Error('Profile not found.');
    db.profiles[idx].profile_photo_path = null;
    db.profiles[idx].avatar_url = '';
    db.profiles[idx].updated_at = nowIso();
    saveDb(db);
    return sanitizeProfileForOwner(db.profiles[idx]);
  },

  async updateProfile(updates) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');

    const idx = db.profiles.findIndex((p) => p.id === uid);
    if (idx === -1) throw new Error('Profile not found.');
    const current = db.profiles[idx];

    let nextUsername = current.username;
    if (updates.username !== undefined && updates.username !== current.username) {
      const isAssignedReserved = db.reserved_usernames.some(
        (r) => r.username === updates.username.toLowerCase() && r.assigned_to_user_id === uid
      );
      const check = validateUsername(updates.username, { allowReserved: isAssignedReserved });
      if (!check.valid) throw new Error(check.error);

      const taken = db.profiles.some((p) => p.username === check.normalized && p.id !== uid);
      if (taken) throw new Error('That username is already in use.');
      nextUsername = check.normalized;
    }

    const nextAvatarRaw = updates.avatar_url ?? current.avatar_url;
    const isRasterDataUrl =
      typeof nextAvatarRaw === 'string' &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(nextAvatarRaw);
    let safeAvatarUrl = nextAvatarRaw;
    if (!isRasterDataUrl) {
      const avatarCheck = validateSafeUrl(nextAvatarRaw);
      if (!avatarCheck.valid) throw new Error(avatarCheck.error);
      safeAvatarUrl = avatarCheck.url;
    }

    const nextLinks = Array.isArray(updates.social_links) ? updates.social_links : current.social_links;
    if (nextLinks.length > MAX_SOCIAL_LINKS) {
      throw new Error(`Maximum ${MAX_SOCIAL_LINKS} social links allowed.`);
    }
    const cleanedLinks = [];
    for (const item of nextLinks.slice(0, MAX_SOCIAL_LINKS)) {
      const urlCheck = validateSafeUrl(item?.url || '');
      if (!urlCheck.valid) throw new Error(`Social link "${item?.label || 'Link'}": ${urlCheck.error}`);
      if (urlCheck.url) {
        cleanedLinks.push({
          label: sanitizeText(item?.label || inferLinkLabelFromUrl(urlCheck.url) || 'Link', 32) || 'Link',
          url: urlCheck.url,
        });
      }
    }

    const updated = {
      ...current,
      username: nextUsername,
      display_name: sanitizeText(updates.display_name ?? current.display_name, 60),
      avatar_url: safeAvatarUrl,
      short_intro: sanitizeText(updates.short_intro ?? current.short_intro, 240),
      interests: Array.isArray(updates.interests) ? updates.interests.slice(0, 12) : current.interests,
      hobbies: Array.isArray(updates.hobbies) ? updates.hobbies.slice(0, 12) : current.hobbies,
      skills: Array.isArray(updates.skills) ? updates.skills.slice(0, 12) : current.skills,
      social_links: cleanedLinks,
      conversation_starters: Array.isArray(updates.conversation_starters)
        ? updates.conversation_starters.map((s) => sanitizeText(s, 140)).filter(Boolean).slice(0, 5)
        : current.conversation_starters,
      private_mode: typeof updates.private_mode === 'boolean' ? updates.private_mode : current.private_mode,
      pop_enabled: typeof updates.pop_enabled === 'boolean' ? updates.pop_enabled : current.pop_enabled,
      encrypted_vault_note:
        updates.encrypted_vault_note !== undefined ? updates.encrypted_vault_note : current.encrypted_vault_note,
      updated_at: nowIso(),
    };

    db.profiles[idx] = updated;
    saveDb(db);
    return sanitizeProfileForOwner(updated);
  },

  async updatePermissions(nextPermissions) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    const merged = mergePermissions(nextPermissions);
    db.sharing_permissions[uid] = merged;
    saveDb(db);
    return merged;
  },

  async deleteAccount() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');

    db.profiles = db.profiles.filter((p) => p.id !== uid);
    db.admin_directory = db.admin_directory.filter((d) => d.user_id !== uid);
    delete db.sharing_permissions[uid];
    db.qr_tokens = db.qr_tokens.filter((t) => t.owner_id !== uid);
    db.qr_scans = db.qr_scans.filter((s) => s.owner_id !== uid);
    db.pop_sessions = db.pop_sessions.filter((s) => s.user_id !== uid);
    db.pop_requests = db.pop_requests.filter((r) => r.from_user_id !== uid && r.to_user_id !== uid);
    db.blocks = db.blocks.filter((b) => b.blocker_id !== uid && b.blocked_id !== uid);
    db.reserved_usernames = db.reserved_usernames.map((r) =>
      r.assigned_to_user_id === uid ? { ...r, assigned_to_user_id: null, assigned_at: null } : r
    );
    saveDb(db);
    setSessionUserId(null);
    return true;
  },

  async createQrToken({ durationSeconds, label = '' }) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    if (!QR_EXPIRY_OPTIONS.includes(Number(durationSeconds))) {
      throw new Error('QR expiry must be 10, 30, 60, or 120 seconds.');
    }
    if (!enforceRateLimit(db, `qr_create:${uid}`, 20, 60000)) {
      throw new Error('Rate limit reached. Please wait a few seconds before creating another QR.');
    }

    const token = generateOpaqueToken(24);
    const created = {
      id: `qr-${generateOpaqueToken(8)}`,
      owner_id: uid,
      token,
      duration_seconds: Number(durationSeconds),
      label: sanitizeText(label, 60),
      expires_at: nowIso(Number(durationSeconds) * 1000),
      revoked_at: null,
      scan_count: 0,
      created_at: nowIso(),
    };
    db.qr_tokens.unshift(created);
    saveDb(db);
    return created;
  },

  async revokeQrToken(tokenId) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    const token = db.qr_tokens.find((t) => t.id === tokenId && t.owner_id === uid);
    if (!token) throw new Error('QR token not found.');
    token.revoked_at = nowIso();
    saveDb(db);
    return token;
  },

  async listMyQrTokens() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) return [];
    return db.qr_tokens
      .filter((t) => t.owner_id === uid)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async listMyScanHistory() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) return [];
    const tokenMap = Object.fromEntries(db.qr_tokens.map((t) => [t.id, t]));
    return db.qr_scans
      .filter((s) => s.owner_id === uid)
      .sort((a, b) => new Date(b.scanned_at) - new Date(a.scanned_at))
      .map((s) => ({
        ...s,
        qr_label: tokenMap[s.qr_token_id]?.label || 'Temporary QR',
        duration_seconds: tokenMap[s.qr_token_id]?.duration_seconds || 30,
      }));
  },

  async clearMyScanHistory() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    db.qr_scans = db.qr_scans.filter((s) => s.owner_id !== uid);
    saveDb(db);
  },

  async resolveQrToken(tokenStr, clientHint = 'Web Browser') {
    const db = loadDb();
    const scannerId = getSessionUserId();

    if (!enforceRateLimit(db, `qr_scan:${String(tokenStr).slice(0, 24)}`, 30, 60000)) {
      saveDb(db);
      return { ok: false, status: 'rate_limited', message: 'Too many scan attempts. Please wait a moment.' };
    }

    const qr = db.qr_tokens.find((t) => t.token === tokenStr);
    if (!qr) {
      return { ok: false, status: 'invalid', message: 'This QR code is invalid or no longer exists.' };
    }

    const owner = db.profiles.find((p) => p.id === qr.owner_id);
    if (!owner || owner.is_suspended) {
      return { ok: false, status: 'unavailable', message: 'This introduction is unavailable.' };
    }

    if (scannerId && isBlockedBetween(db, owner.id, scannerId)) {
      db.qr_scans.unshift({
        id: `scan-${generateOpaqueToken(6)}`,
        qr_token_id: qr.id,
        owner_id: owner.id,
        scanner_user_id: scannerId,
        status: 'blocked',
        client_hint: sanitizeText(clientHint, 80),
        scanned_at: nowIso(),
      });
      saveDb(db);
      return { ok: false, status: 'unavailable', message: 'This introduction is unavailable.' };
    }

    if (qr.revoked_at) {
      db.qr_scans.unshift({
        id: `scan-${generateOpaqueToken(6)}`,
        qr_token_id: qr.id,
        owner_id: owner.id,
        scanner_user_id: scannerId,
        status: 'revoked',
        client_hint: sanitizeText(clientHint, 80),
        scanned_at: nowIso(),
      });
      saveDb(db);
      return { ok: false, status: 'revoked', message: 'The owner revoked this QR code.' };
    }

    if (Date.now() > new Date(qr.expires_at).getTime()) {
      db.qr_scans.unshift({
        id: `scan-${generateOpaqueToken(6)}`,
        qr_token_id: qr.id,
        owner_id: owner.id,
        scanner_user_id: scannerId,
        status: 'expired',
        client_hint: sanitizeText(clientHint, 80),
        scanned_at: nowIso(),
      });
      saveDb(db);
      return { ok: false, status: 'expired', message: 'This temporary QR code has expired.' };
    }

    const perms = mergePermissions(db.sharing_permissions[owner.id]);
    const filtered = filterProfileByChannel(owner, perms, 'qr');

    qr.scan_count += 1;
    db.qr_scans.unshift({
      id: `scan-${generateOpaqueToken(6)}`,
      qr_token_id: qr.id,
      owner_id: owner.id,
      scanner_user_id: scannerId,
      status: 'success',
      client_hint: sanitizeText(clientHint, 80),
      scanned_at: nowIso(),
    });
    saveDb(db);

    return {
      ok: true,
      status: 'success',
      profile: {
        ...filtered,
        owner_id: owner.id,
        label: qr.label,
        expires_at: qr.expires_at,
      },
    };
  },

  async getPublicProfile(username) {
    const db = loadDb();
    const viewerId = getSessionUserId();
    const clean = String(username || '').trim().toLowerCase();
    const profile = db.profiles.find((p) => p.username === clean);

    if (!profile || profile.is_suspended) {
      return { ok: false, status: 'not_found' };
    }
    if (viewerId && isBlockedBetween(db, profile.id, viewerId)) {
      return { ok: false, status: 'not_found' };
    }
    if (profile.private_mode) {
      return {
        ok: true,
        private_mode: true,
        profile: { username: profile.username },
      };
    }

    const perms = mergePermissions(db.sharing_permissions[profile.id]);
    const filtered = filterProfileByChannel(profile, perms, 'public');
    return {
      ok: true,
      private_mode: false,
      profile: { ...filtered, owner_id: profile.id },
    };
  },

  // HEYO POP Prototype (Opt-in nearby discovery & mutual consent handshake)
  async getPopState() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');

    const myProfile = db.profiles.find((p) => p.id === uid);
    const mySession = db.pop_sessions.find((s) => s.user_id === uid) || null;
    const myActive = Boolean(myProfile?.pop_enabled && mySession?.status === 'active');

    // Only show sanitized nearby presence when the current user has opted in AND platform POP is enabled
    const myHash = mySession?.proximity_hash || 'global-demo-space';
    const nearby =
      myActive && db.platform_settings.pop_global_enabled
        ? db.pop_sessions
            .filter((s) => s.user_id !== uid && s.status === 'active' && new Date(s.expires_at).getTime() > Date.now())
            .filter((s) => myHash === 'global-demo-space' || s.proximity_hash === myHash)
            .filter((s) => !isBlockedBetween(db, uid, s.user_id))
            .map((s) => {
              const target = db.profiles.find((p) => p.id === s.user_id);
              if (!target || target.is_suspended || !target.pop_enabled) return null;
              const acceptedReq = db.pop_requests.find(
                (r) =>
                  r.status === 'accepted' &&
                  ((r.from_user_id === uid && r.to_user_id === s.user_id) ||
                    (r.from_user_id === s.user_id && r.to_user_id === uid))
              );
              const pendingReq = db.pop_requests.find(
                (r) =>
                  r.status === 'pending' &&
                  ((r.from_user_id === uid && r.to_user_id === s.user_id) ||
                    (r.from_user_id === s.user_id && r.to_user_id === uid))
              );

              return {
                session_id: s.id,
                user_id: s.user_id,
                ephemeral_alias: s.ephemeral_alias,
                proximity_zone: s.proximity_zone,
                device_type: s.device_type || 'Smartphone',
                shared_topics: s.shared_topics || [],
                handshake_status: acceptedReq ? 'accepted' : pendingReq ? 'pending' : 'none',
                // Mutual consent check: NEVER reveal profile details until accepted!
                revealed_profile: acceptedReq
                  ? filterProfileByChannel(target, db.sharing_permissions[target.id], 'pop')
                  : null,
              };
            })
            .filter(Boolean)
        : [];

    const incomingRequests = db.pop_requests
      .filter((r) => r.to_user_id === uid && r.status === 'pending')
      .filter((r) => !isBlockedBetween(db, uid, r.from_user_id))
      .map((r) => {
        const fromSession = db.pop_sessions.find((s) => s.user_id === r.from_user_id);
        return {
          ...r,
          from_alias: fromSession?.ephemeral_alias || 'Nearby Visitor',
          proximity_zone: fromSession?.proximity_zone || 'Within ~10m',
          shared_topics: fromSession?.shared_topics || [],
        };
      });

    return {
      pop_enabled: Boolean(myProfile?.pop_enabled),
      global_enabled: db.platform_settings.pop_global_enabled,
      my_session: mySession,
      nearby,
      incoming_requests: incomingRequests,
    };
  },

  async simulateIncomingPopPing() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');

    const myProfile = db.profiles.find((p) => p.id === uid);
    if (!myProfile) throw new Error('Profile not found.');

    // Auto-enable POP visibility if currently off so the demo ping can arrive
    if (!myProfile.pop_enabled) {
      await this.setPopVisibility(true);
    }

    const freshDb = loadDb();
    const candidateSessions = freshDb.pop_sessions.filter(
      (s) => s.user_id !== uid && s.status === 'active' && !isBlockedBetween(freshDb, uid, s.user_id)
    );

    const sampleIcebreakers = [
      'Noticed we share an interest — open to swapping intro cards?',
      'Hey! Quietly saying hello from a few tables over. Want to connect?',
      'Saw you are opted in on HEYO POP — happy to share my conversation starters if you are!',
    ];

    // Pick a nearby peer that doesn't already have a pending incoming request, or create a fresh one
    let sender = candidateSessions.find(
      (s) =>
        !freshDb.pop_requests.some(
          (r) => r.from_user_id === s.user_id && r.to_user_id === uid && r.status === 'pending'
        )
    );
    if (!sender) {
      sender = candidateSessions[0];
    }
    if (!sender) {
      throw new Error('No other active POP peers available in local preview.');
    }

    // Replace any old pending/declined request from that sender so user can re-test cleanly
    freshDb.pop_requests = freshDb.pop_requests.filter(
      (r) => !(r.from_user_id === sender.user_id && r.to_user_id === uid)
    );

    const newReq = {
      id: `popreq-${generateOpaqueToken(6)}`,
      from_user_id: sender.user_id,
      to_user_id: uid,
      status: 'pending',
      icebreaker: sampleIcebreakers[Math.floor(Math.random() * sampleIcebreakers.length)],
      created_at: nowIso(),
      responded_at: null,
    };
    freshDb.pop_requests.unshift(newReq);
    saveDb(freshDb);
    broadcastPopEvent('pop_request_received', { requestId: newReq.id });
    return this.getPopState();
  },

  async setPopVisibility(
    enabled,
    {
      proximityZone = 'Within ~8m (Web Prototype)',
      proximityHash = 'global-demo-space',
      deviceType = 'Web Browser',
    } = {}
  ) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');

    const profile = db.profiles.find((p) => p.id === uid);
    if (!profile) throw new Error('Profile not found.');
    profile.pop_enabled = Boolean(enabled);

    const existingIdx = db.pop_sessions.findIndex((s) => s.user_id === uid);
    if (enabled) {
      const aliasPrefixes = ['Cedar', 'Cloud', 'Pebble', 'Sage', 'Linen', 'Maple'];
      const alias = `${aliasPrefixes[uid.length % aliasPrefixes.length]}-${String(Date.now()).slice(-2)}`;
      const sessionObj = {
        id: existingIdx >= 0 ? db.pop_sessions[existingIdx].id : `pop-${generateOpaqueToken(5)}`,
        user_id: uid,
        ephemeral_alias: existingIdx >= 0 ? db.pop_sessions[existingIdx].ephemeral_alias : alias,
        proximity_zone: sanitizeText(proximityZone, 50),
        proximity_hash: sanitizeText(proximityHash || 'global-demo-space', 64),
        device_type: sanitizeText(deviceType || 'Web Browser', 32),
        status: 'active',
        shared_topics: (profile.interests || []).slice(0, 2),
        last_heartbeat_at: nowIso(),
        expires_at: nowIso(1800000),
      };
      if (existingIdx >= 0) db.pop_sessions[existingIdx] = sessionObj;
      else db.pop_sessions.push(sessionObj);
    } else if (existingIdx >= 0) {
      db.pop_sessions[existingIdx].status = 'paused';
    }

    saveDb(db);
    broadcastPopEvent('pop_visibility_changed', { enabled: Boolean(enabled) });
    return this.getPopState();
  },

  async sendPopRequest({ toUserId, icebreaker = '' }) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    if (uid === toUserId) throw new Error('Cannot send a POP hello to yourself.');
    if (isBlockedBetween(db, uid, toUserId)) throw new Error('User is unavailable.');
    if (!enforceRateLimit(db, `pop_ping:${uid}`, 10, 60000)) {
      throw new Error('Please slow down before sending another POP hello.');
    }

    const already = db.pop_requests.find(
      (r) =>
        r.status === 'pending' &&
        ((r.from_user_id === uid && r.to_user_id === toUserId) ||
          (r.from_user_id === toUserId && r.to_user_id === uid))
    );
    if (already) return already;

    const reqObj = {
      id: `popreq-${generateOpaqueToken(6)}`,
      from_user_id: uid,
      to_user_id: toUserId,
      status: 'pending',
      icebreaker: sanitizeText(icebreaker, 140),
      created_at: nowIso(),
      responded_at: null,
    };
    db.pop_requests.unshift(reqObj);
    saveDb(db);
    broadcastPopEvent('pop_request_sent', { requestId: reqObj.id });
    return reqObj;
  },

  async respondPopRequest({ requestId, accept }) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');

    const reqObj = db.pop_requests.find((r) => r.id === requestId && r.to_user_id === uid);
    if (!reqObj) throw new Error('POP request not found.');
    reqObj.status = accept ? 'accepted' : 'declined';
    reqObj.responded_at = nowIso();
    saveDb(db);
    broadcastPopEvent('pop_request_responded', { requestId: reqObj.id, accept });
    return reqObj;
  },

  // Safety: Blocks & Reports
  async blockUser(targetUserId) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    if (uid === targetUserId) throw new Error('Cannot block yourself.');
    if (!db.blocks.some((b) => b.blocker_id === uid && b.blocked_id === targetUserId)) {
      db.blocks.push({ blocker_id: uid, blocked_id: targetUserId, created_at: nowIso() });
    }
    saveDb(db);
    return true;
  },

  async unblockUser(targetUserId) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    db.blocks = db.blocks.filter((b) => !(b.blocker_id === uid && b.blocked_id === targetUserId));
    saveDb(db);
    return true;
  },

  async listBlockedUsers() {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) return [];
    return db.blocks
      .filter((b) => b.blocker_id === uid)
      .map((b) => {
        const target = db.profiles.find((p) => p.id === b.blocked_id);
        return {
          blocked_id: b.blocked_id,
          username: target?.username || 'unknown_user',
          created_at: b.created_at,
        };
      });
  },

  async submitReport({ reportedUserId = null, context = 'general', reason, details = '' }) {
    const db = loadDb();
    const uid = getSessionUserId();
    if (!uid) throw new Error('Authentication required.');
    if (!reason || reason.trim().length < 3) throw new Error('Please describe the reason for the report.');
    if (!enforceRateLimit(db, `report:${uid}`, 5, 60000)) {
      throw new Error('Too many reports submitted recently.');
    }

    const report = {
      id: `rep-${generateOpaqueToken(6)}`,
      reporter_id: uid,
      reported_user_id: reportedUserId,
      context,
      reason: sanitizeText(reason, 120),
      details: sanitizeText(details, 800),
      status: 'open',
      reviewed_by: null,
      resolution_note: '',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    db.reports.unshift(report);
    saveDb(db);
    return report;
  },

  async submitContactMessage({ name, email, topic, message }) {
    const db = loadDb();
    const uid = getSessionUserId();
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) throw new Error(emailCheck.error);
    if (!name || name.trim().length < 2) throw new Error('Please enter your name.');
    if (!message || message.trim().length < 10) throw new Error('Message must be at least 10 characters.');

    const entry = {
      id: `msg-${generateOpaqueToken(6)}`,
      user_id: uid,
      name: sanitizeText(name, 80),
      email: emailCheck.email,
      topic: sanitizeText(topic || 'general', 40),
      message: sanitizeText(message, 2000),
      created_at: nowIso(),
    };
    db.contact_messages.unshift(entry);
    saveDb(db);
    return entry;
  },

  // Admin & Superadmin RBAC
  async adminGetOverview() {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || !['admin', 'superadmin'].includes(actor.role)) {
      throw new Error('Forbidden: Admin or Superadmin role required.');
    }

    const dirMap = Object.fromEntries(
      (db.admin_directory || []).map((entry) => [entry.user_id, entry.admin_user_id])
    );

    // Notice: Exposes hidden 8-digit admin_user_id ONLY to Admins/Superadmins.
    // Never returns private short_intro, social_links, conversation_starters, or plaintext vault notes!
    const users = db.profiles.map((p) => ({
      id: p.id,
      admin_user_id: dirMap[p.id] || '00000000',
      username: p.username,
      role: p.role,
      is_suspended: p.is_suspended,
      private_mode: p.private_mode,
      has_photo: Boolean(p.profile_photo_path || p.avatar_url),
      has_e2ee_vault: Boolean(p.encrypted_vault_note),
      created_at: p.created_at,
    }));

    const activeQrCount = db.qr_tokens.filter(
      (t) => !t.revoked_at && new Date(t.expires_at).getTime() > Date.now()
    ).length;

    return {
      stats: {
        total_users: db.profiles.length,
        suspended_users: db.profiles.filter((p) => p.is_suspended).length,
        active_qr_tokens: activeQrCount,
        total_qr_scans: db.qr_scans.length,
        open_reports: db.reports.filter((r) => ['open', 'reviewing'].includes(r.status)).length,
        active_pop_sessions: db.pop_sessions.filter((s) => s.status === 'active').length,
      },
      users,
      reserved_usernames: db.reserved_usernames,
      reports: db.reports.map((r) => ({
        ...r,
        reporter_username: db.profiles.find((p) => p.id === r.reporter_id)?.username || 'unknown',
        reported_username: r.reported_user_id
          ? db.profiles.find((p) => p.id === r.reported_user_id)?.username || 'unknown'
          : 'N/A',
      })),
      platform_settings: db.platform_settings,
      contact_messages: db.contact_messages,
      // Only Super Admins can read security audit logs
      audit_logs:
        actor.role === 'superadmin'
          ? (db.audit_logs || []).map((log) => ({
              ...log,
              target_username: log.target_user_id
                ? db.profiles.find((p) => p.id === log.target_user_id)?.username || 'unknown'
                : null,
              target_admin_user_id: log.target_user_id ? dirMap[log.target_user_id] || null : null,
            }))
          : null,
    };
  },

  async adminSetUserSuspension(targetUserId, suspended, reason = 'Moderation review', mfaVerified = false) {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || !['admin', 'superadmin'].includes(actor.role)) {
      throw new Error('Forbidden: Admin role required.');
    }
    const target = db.profiles.find((p) => p.id === targetUserId);
    if (!target) throw new Error('User not found.');
    if (target.role === 'superadmin') throw new Error('Cannot suspend a superadmin account.');
    if (target.role === 'admin' && actor.role !== 'superadmin') {
      throw new Error('Forbidden: Only a superadmin can suspend or restore an admin account.');
    }
    target.is_suspended = Boolean(suspended);
    target.updated_at = nowIso();
    appendAuditLog(db, {
      actor,
      action: suspended ? 'USER_SUSPENDED' : 'USER_REINSTATED',
      targetUserId,
      reason: reason || 'Moderation review',
      mfaVerified,
    });
    saveDb(db);
    return true;
  },

  async adminUpdateReportStatus(reportId, status, resolutionNote = '') {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || !['admin', 'superadmin'].includes(actor.role)) {
      throw new Error('Forbidden: Admin role required.');
    }
    const report = db.reports.find((r) => r.id === reportId);
    if (!report) throw new Error('Report not found.');
    report.status = status;
    report.reviewed_by = uid;
    report.resolution_note = sanitizeText(resolutionNote, 300);
    report.updated_at = nowIso();
    appendAuditLog(db, {
      actor,
      action: `REPORT_STATUS:${status.toUpperCase()}`,
      targetUserId: report.reported_user_id || null,
      reason: resolutionNote || `Report ${reportId} marked ${status}`,
    });
    saveDb(db);
    return report;
  },

  async adminUpdatePlatformSettings(updates, mfaVerified = false) {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || actor.role !== 'superadmin') {
      throw new Error('Forbidden: Only Super Admins can change platform-wide settings.');
    }
    if (!mfaVerified) {
      throw new Error('Super Admin MFA & re-authentication required before modifying platform settings.');
    }
    db.platform_settings = {
      ...db.platform_settings,
      maintenance_mode:
        typeof updates.maintenance_mode === 'boolean'
          ? updates.maintenance_mode
          : db.platform_settings.maintenance_mode,
      maintenance_message: updates.maintenance_message
        ? sanitizeText(updates.maintenance_message, 300)
        : db.platform_settings.maintenance_message,
      pop_global_enabled:
        typeof updates.pop_global_enabled === 'boolean'
          ? updates.pop_global_enabled
          : db.platform_settings.pop_global_enabled,
      updated_by: uid,
      updated_at: nowIso(),
    };
    appendAuditLog(db, {
      actor,
      action: 'PLATFORM_SETTINGS_UPDATED',
      reason: `Maintenance=${db.platform_settings.maintenance_mode}, POP=${db.platform_settings.pop_global_enabled}`,
      mfaVerified,
    });
    saveDb(db);
    return db.platform_settings;
  },

  async superadminSetUserRole({ targetUserId, newRole, reason, mfaVerified = false }) {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || actor.role !== 'superadmin') {
      throw new Error('Forbidden: Superadmin role required.');
    }
    if (!mfaVerified) {
      throw new Error('Super Admin MFA & re-authentication required for role management.');
    }
    if (!['user', 'admin', 'superadmin'].includes(newRole)) {
      throw new Error('Invalid role.');
    }
    if (!reason || reason.trim().length < 5) {
      throw new Error('A clear audit reason (min 5 characters) is required for role changes.');
    }
    const target = db.profiles.find((p) => p.id === targetUserId);
    if (!target) throw new Error('Target user not found.');
    if (target.id === actor.id && newRole !== 'superadmin') {
      throw new Error('Cannot demote your own superadmin account.');
    }

    target.role = newRole;
    target.updated_at = nowIso();
    appendAuditLog(db, {
      actor,
      action: `ROLE_CHANGED:${newRole.toUpperCase()}`,
      targetUserId,
      reason,
      mfaVerified,
    });
    saveDb(db);
    return sanitizeProfileForOwner(target);
  },

  async superadminInspectUserRecord({ targetUserId, reason, mfaVerified = false }) {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || actor.role !== 'superadmin') {
      throw new Error('Forbidden: Superadmin role required.');
    }
    if (!mfaVerified) {
      throw new Error('Super Admin MFA & re-authentication required before inspecting user records.');
    }
    if (!reason || reason.trim().length < 5) {
      throw new Error('An explicit audit reason (min 5 characters) is required before inspecting a user record.');
    }
    const target = db.profiles.find((p) => p.id === targetUserId);
    if (!target) throw new Error('Target user not found.');

    const dirEntry = (db.admin_directory || []).find((d) => d.user_id === targetUserId);
    appendAuditLog(db, {
      actor,
      action: 'INSPECT_USER_RECORD',
      targetUserId,
      reason,
      mfaVerified,
    });
    saveDb(db);

    // Never exposes passwordHash, auth tokens, or plaintext E2EE vault notes
    return {
      id: target.id,
      admin_user_id: dirEntry?.admin_user_id || '00000000',
      username: target.username,
      display_name: target.display_name,
      role: target.role,
      account_status: target.is_suspended ? 'suspended' : 'active',
      private_mode: target.private_mode,
      pop_enabled: target.pop_enabled,
      has_profile_photo: Boolean(target.profile_photo_path || target.avatar_url),
      has_e2ee_vault: Boolean(target.encrypted_vault_note),
      created_at: target.created_at,
      updated_at: target.updated_at,
    };
  },

  async superadminAssignReservedUsername({ targetUserId, shortUsername, note = '', mfaVerified = true }) {
    const db = loadDb();
    const uid = getSessionUserId();
    const actor = db.profiles.find((p) => p.id === uid);
    if (!actor || actor.role !== 'superadmin') {
      throw new Error('Forbidden: Only authorized superadmins can assign 1–6 character reserved usernames.');
    }

    const check = validateUsername(shortUsername, { allowReserved: true });
    if (!check.valid || check.normalized.length > 6) {
      throw new Error('Reserved username must be 1 to 6 lowercase letters, numbers, or underscores.');
    }

    const target = db.profiles.find((p) => p.id === targetUserId);
    if (!target) throw new Error('Target user not found.');

    const conflict = db.profiles.find((p) => p.username === check.normalized && p.id !== targetUserId);
    if (conflict) throw new Error('That short username is already assigned to another user.');

    // Release any previous short username owned by target
    db.reserved_usernames = db.reserved_usernames.map((r) =>
      r.assigned_to_user_id === targetUserId ? { ...r, assigned_to_user_id: null, assigned_at: null } : r
    );

    const existingIdx = db.reserved_usernames.findIndex((r) => r.username === check.normalized);
    const record = {
      username: check.normalized,
      assigned_to_user_id: targetUserId,
      assigned_by_superadmin_id: uid,
      note: sanitizeText(note, 160),
      assigned_at: nowIso(),
    };
    if (existingIdx >= 0) db.reserved_usernames[existingIdx] = record;
    else db.reserved_usernames.push(record);

    target.username = check.normalized;
    target.updated_at = nowIso();
    appendAuditLog(db, {
      actor,
      action: `RESERVED_HANDLE_ASSIGNED:@${check.normalized}`,
      targetUserId,
      reason: note || `Assigned @${check.normalized}`,
      mfaVerified,
    });
    saveDb(db);
    return record;
  },
};
