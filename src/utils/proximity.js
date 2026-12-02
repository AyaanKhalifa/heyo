/**
 * HEYO Internet Proximity Helpers (Bluetooth-free)
 * - Never performs continuous GPS tracking.
 * - Quantizes coordinates into ~12m grid cells and SHA-256 hashes them locally
 *   so raw latitude/longitude never leave the browser.
 * - Supports Venue/Room Beacons for PCs and browsers without location permissions.
 */

export function detectDeviceCategory() {
  if (typeof navigator === 'undefined') return 'Desktop PC';
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  if (/Mobi|Android|iPhone/i.test(ua)) return 'Smartphone';
  return 'Desktop PC';
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24);
}

/**
 * Computes a one-way ~12m spatial cell hash from a one-shot coordinate snapshot.
 * Raw lat/lng are discarded immediately and never transmitted or stored.
 */
export async function hashCoordinatesTo10mCell(latitude, longitude) {
  // ~0.0001 deg latitude is ~11.1m -> multiplier 9000 gives ~12m buckets
  const cellLat = Math.round(Number(latitude) * 9000);
  const cellLng = Math.round(Number(longitude) * 9000);
  return sha256Hex(`heyo-cell-v1:${cellLat}:${cellLng}`);
}

/**
 * Computes a one-way hash for a shared venue/space beacon name (e.g. "BlueCafe-Table3").
 */
export async function hashVenueBeacon(beaconName = '') {
  const clean = String(beaconName).trim().toLowerCase();
  if (!clean) return 'global-demo-space';
  return sha256Hex(`heyo-venue-v1:${clean}`);
}

/**
 * Requests a single one-shot browser geolocation snapshot (no watchPosition / no continuous GPS)
 * and immediately returns a hashed ~10m cell token.
 */
export function getOneShotHashedProximityCell() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Browser geolocation is unavailable on this device. Use a Space Beacon instead.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const hash = await hashCoordinatesTo10mCell(
            pos.coords.latitude,
            pos.coords.longitude
          );
          resolve({
            hash,
            accuracyMeters: Math.round(pos.coords.accuracy || 15),
          });
        } catch (err) {
          reject(err);
        }
      },
      (err) => {
        if (err.code === 1) {
          reject(new Error('Location permission denied. You can still use Space Beacon mode on any PC or phone.'));
        } else {
          reject(new Error('Could not read a quick location snapshot. Try Space Beacon mode instead.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 0,
      }
    );
  });
}

/**
 * Plays a gentle, short, two-note Web Audio chime when an AirPods-style POP card appears.
 */
export function playGentlePopChime() {
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25]; // C5 -> E5 warm interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.26);
    });
  } catch {
    // Ignore autoplay or headless test audio restrictions
  }
}
