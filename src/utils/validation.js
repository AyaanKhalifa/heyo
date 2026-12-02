/**
 * HEYO Input & Security Validation Utilities
 * Enforces strict frontend rules mirroring PostgreSQL triggers & RPCs.
 * Note: Frontend validation improves UX; backend PostgreSQL triggers/RPCs enforce authority.
 */

export const USERNAME_REGEX = /^[a-z0-9_]{1,30}$/;
export const NORMAL_USERNAME_MIN = 7;
export const RESERVED_USERNAME_MAX = 6;
export const QR_EXPIRY_OPTIONS = [10, 30, 60, 120];

export function normalizeUsername(value = '') {
  return String(value).trim().toLowerCase();
}

/**
 * Validates username format & length rules.
 * @param {string} rawUsername
 * @param {{ allowReserved?: boolean }} options
 * @returns {{ valid: boolean, normalized: string, isReservedLength: boolean, error?: string }}
 */
export function validateUsername(rawUsername, { allowReserved = false } = {}) {
  const normalized = normalizeUsername(rawUsername);

  if (!normalized) {
    return { valid: false, normalized, isReservedLength: false, error: 'Username is required.' };
  }

  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      isReservedLength: false,
      error: 'Use only lowercase letters, numbers, and underscores (max 30 characters).',
    };
  }

  const isReservedLength = normalized.length <= RESERVED_USERNAME_MAX;

  if (isReservedLength && !allowReserved) {
    return {
      valid: false,
      normalized,
      isReservedLength: true,
      error: 'Usernames with 1–6 characters are reserved for superadmin assignment. Please choose at least 7 characters.',
    };
  }

  return { valid: true, normalized, isReservedLength };
}

/**
 * Validates safe external URLs (https:// only; blocks javascript:, data:, vbscript:, file:).
 */
export function validateSafeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, url: '' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, url: trimmed, error: 'Enter a valid URL starting with https://.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      url: trimmed,
      error: 'Only secure https:// links are allowed for privacy and safety.',
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return { valid: false, url: trimmed, error: 'Enter a valid internet domain (e.g. https://example.com).' };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Sanitizes plain text input by trimming and removing ASCII control characters.
 */
export function sanitizeText(value = '', maxLength = 240) {
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates email address format.
 */
export function validateEmail(email = '') {
  const clean = String(email).trim().toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
  return { valid, email: clean, error: valid ? undefined : 'Enter a valid email address.' };
}

/**
 * Parses comma-separated tags into unique, bounded clean items.
 */
export function parseTagList(input, maxItems = 12, maxItemLength = 32) {
  const items = Array.isArray(input) ? input : String(input || '').split(',');
  const seen = new Set();
  const result = [];

  for (const raw of items) {
    const clean = sanitizeText(raw, maxItemLength);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
    if (result.length >= maxItems) break;
  }

  return result;
}
