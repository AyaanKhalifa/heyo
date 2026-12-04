import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { SafeExternalLink } from '../components/UI';
import { mockBackend } from '../services/mockBackend';
import { filterProfileByChannel } from '../services/permissions';
import { decryptVaultNote, encryptVaultNote, generateOpaqueToken } from '../utils/crypto';
import { validateProfilePhotoFile } from '../utils/imageUpload';
import { hashCoordinatesTo10mCell, hashVenueBeacon } from '../utils/proximity';
import {
  getSafeFaviconUrl,
  inferLinkLabelFromUrl,
  validateSafeUrl,
  validateUsername,
} from '../utils/validation';

describe('HEYO Security & Validation Rules', () => {
  beforeEach(() => {
    localStorage.clear();
    mockBackend.resetDemoData();
  });

  it('enforces 7+ character usernames for normal users and reserves 1-6 chars', async () => {
    expect(validateUsername('maya').valid).toBe(false);
    expect(validateUsername('abc123').valid).toBe(false);
    expect(validateUsername('maya_lin').valid).toBe(true);
    expect(validateUsername('<script>').valid).toBe(false);

    await expect(
      mockBackend.signUp({
        email: 'short@example.com',
        password: 'password123',
        username: 'shorty',
        displayName: 'Shorty',
      })
    ).rejects.toThrow(/reserved/i);

    const created = await mockBackend.signUp({
      email: 'alex@example.com',
      password: 'password123',
      username: 'alex_quiet_tea',
      displayName: 'Alex',
    });
    expect(created.profile.username).toBe('alex_quiet_tea');
    expect(created.profile.private_mode).toBe(true);
  });

  it('blocks unsafe URL schemes and allows https:// links', () => {
    expect(validateSafeUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateSafeUrl('data:text/html,<script>').valid).toBe(false);
    expect(validateSafeUrl('http://insecure.example.com').valid).toBe(false);
    expect(validateSafeUrl('https://example.com/profile').valid).toBe(true);
  });

  it('encrypts and decrypts private vault notes client-side with Web Crypto AES-GCM', async () => {
    const secret = 'my private meetup reminder';
    const envelope = await encryptVaultNote(secret, 'strong-passphrase');
    expect(envelope.ciphertext).toBeTruthy();
    expect(envelope.ciphertext).not.toContain('meetup');

    const decrypted = await decryptVaultNote(envelope, 'strong-passphrase');
    expect(decrypted).toBe(secret);

    await expect(decryptVaultNote(envelope, 'wrong-passphrase')).rejects.toThrow();
  });

  it('generates opaque QR tokens with zero PII, enforces revocation, and logs scans', async () => {
    await mockBackend.signInDemo('user');
    const token = generateOpaqueToken(24);
    expect(token.length).toBeGreaterThanOrEqual(32);

    const qr = await mockBackend.createQrToken({ durationSeconds: 30, label: 'Cafe Intro' });
    expect(qr.token).not.toContain('maya');
    expect(qr.token).not.toContain('Maya');

    const scanOk = await mockBackend.resolveQrToken(qr.token, 'Test Browser');
    expect(scanOk.ok).toBe(true);
    expect(scanOk.profile.username).toBe('maya_quietcoffee');
    // avatar_url is disabled for QR in default Maya profile
    expect(scanOk.profile.avatar_url).toBeUndefined();

    // Instant revocation blocks subsequent scans
    await mockBackend.revokeQrToken(qr.id);
    const scanRevoked = await mockBackend.resolveQrToken(qr.token, 'Test Browser');
    expect(scanRevoked.ok).toBe(false);
    expect(scanRevoked.status).toBe('revoked');

    const history = await mockBackend.listMyScanHistory();
    expect(history[0].status).toBe('revoked');
    expect(history[1].status).toBe('success');
  });

  it('requires mutual consent in HEYO POP before revealing profile details', async () => {
    await mockBackend.signInDemo('user'); // Maya
    const state = await mockBackend.getPopState();
    const liam = state.nearby.find((p) => p.ephemeral_alias === 'Fern-24');
    expect(liam).toBeTruthy();
    // Pending request from Liam must NOT reveal Liam's profile details yet
    expect(liam.handshake_status).toBe('pending');
    expect(liam.revealed_profile).toBeNull();

    const incoming = state.incoming_requests[0];
    await mockBackend.respondPopRequest({ requestId: incoming.id, accept: true });

    const updatedState = await mockBackend.getPopState();
    const liamAccepted = updatedState.nearby.find((p) => p.ephemeral_alias === 'Fern-24');
    expect(liamAccepted.handshake_status).toBe('accepted');
    expect(liamAccepted.revealed_profile.display_name).toBe('Liam Okafor');

    // Turning POP visibility OFF hides nearby peers immediately
    const pausedState = await mockBackend.setPopVisibility(false);
    expect(pausedState.nearby).toEqual([]);
  });

  it('enforces RBAC: only superadmin can assign reserved 1-6 char usernames & admin cannot read private fields', async () => {
    await mockBackend.signInDemo('admin');
    const overview = await mockBackend.adminGetOverview();
    expect(overview.users[0].short_intro).toBeUndefined();
    expect(overview.users[0].social_links).toBeUndefined();

    const target = overview.users.find((u) => u.username === 'sora_in_library');
    await expect(
      mockBackend.superadminAssignReservedUsername({
        targetUserId: target.id,
        shortUsername: 'sora',
      })
    ).rejects.toThrow(/superadmin/i);

    await mockBackend.signInDemo('superadmin');
    const assigned = await mockBackend.superadminAssignReservedUsername({
      targetUserId: target.id,
      shortUsername: 'sora',
      note: 'VIP test',
    });
    expect(assigned.username).toBe('sora');
  });

  it('filters fields strictly by channel permissions', () => {
    const filtered = filterProfileByChannel(
      { username: 'tester_user', display_name: 'Tester', social_links: [{ label: 'X', url: 'https://example.com' }] },
      { display_name: { qr: true, pop: false, public: false }, social_links: { qr: false, pop: false, public: false } },
      'qr'
    );
    expect(filtered.display_name).toBe('Tester');
    expect(filtered.social_links).toBeUndefined();
  });

  it('renders the HEYO landing page with tagline and accessible landmarks', async () => {
    render(React.createElement(App));
    expect(await screen.findByRole('heading', { level: 1, name: /Say hello,/i })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /primary navigation/i })).toBeInTheDocument();
  });

  it('opens the interactive floating POP popup and reveals profile only after mutual consent', async () => {
    await mockBackend.signInDemo('user');
    render(React.createElement(App));

    const pillBtn = await screen.findByRole('button', { name: /Open HEYO POP nearby popup/i });
    expect(pillBtn).toHaveTextContent(/1 gentle POP hello waiting/i);

    fireEvent.click(pillBtn);
    const popup = await screen.findByRole('region', { name: /HEYO POP nearby popup/i });
    expect(popup).toHaveTextContent('Fern-24');
    expect(popup).not.toHaveTextContent('Liam Okafor');

    fireEvent.click(screen.getByRole('button', { name: /Accept & Share/i }));

    await waitFor(() => {
      expect(screen.getByText('Liam Okafor')).toBeInTheDocument();
    });

    // Test the two working OFF and ON buttons inside the popup
    const offBtn = screen.getByRole('button', { name: /^OFF$/i });
    const onBtn = screen.getByRole('button', { name: /^ON$/i });

    fireEvent.click(offBtn);
    await waitFor(() => {
      expect(screen.getByText(/POP is currently OFF/i)).toBeInTheDocument();
    });

    fireEvent.click(onBtn);
    await waitFor(() => {
      expect(screen.getByText('Liam Okafor')).toBeInTheDocument();
    });
  });

  it('hashes ~10m coordinates and venue beacons locally without exposing raw coordinates', async () => {
    const hashA = await hashCoordinatesTo10mCell(37.774901, -122.419402);
    const hashB = await hashCoordinatesTo10mCell(37.774905, -122.419404);
    const hashFar = await hashCoordinatesTo10mCell(37.784901, -122.419402);
    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashFar);
    expect(hashA).not.toContain('37.77');

    const beacon1 = await hashVenueBeacon('BlueCafe-Table3');
    const beacon2 = await hashVenueBeacon('bluecafe-table3');
    expect(beacon1).toBe(beacon2);
  });

  it('isolates hidden 8-digit user IDs from normal users and enforces Admin vs Superadmin MFA + audit logs', async () => {
    const signupRes = await mockBackend.signUp({
      email: 'newperson@example.com',
      password: 'password123',
      username: 'newperson_quiet',
      displayName: 'New Person',
    });
    // Standard users MUST NEVER receive admin_user_id
    expect(signupRes.profile.admin_user_id).toBeUndefined();
    const session = await mockBackend.getSession();
    expect(session.profile.admin_user_id).toBeUndefined();

    // Admin can view 8-digit IDs but CANNOT view audit logs or change roles or platform settings
    await mockBackend.signInDemo('admin');
    const adminOverview = await mockBackend.adminGetOverview();
    const newUserRow = adminOverview.users.find((u) => u.username === 'newperson_quiet');
    expect(newUserRow.admin_user_id).toMatch(/^[0-9]{8}$/);
    expect(adminOverview.audit_logs).toBeNull();

    await expect(
      mockBackend.superadminSetUserRole({
        targetUserId: newUserRow.id,
        newRole: 'admin',
        reason: 'Attempted escalation',
        mfaVerified: true,
      })
    ).rejects.toThrow(/Superadmin/i);

    await expect(
      mockBackend.adminUpdatePlatformSettings({ maintenance_mode: true }, true)
    ).rejects.toThrow(/Super Admins/i);

    // Superadmin requires MFA verification + reason for role management & record inspection
    await mockBackend.signInDemo('superadmin');
    await expect(
      mockBackend.superadminSetUserRole({
        targetUserId: newUserRow.id,
        newRole: 'admin',
        reason: 'Valid reason',
        mfaVerified: false,
      })
    ).rejects.toThrow(/MFA/i);

    await mockBackend.superadminSetUserRole({
      targetUserId: newUserRow.id,
      newRole: 'admin',
      reason: 'Promote verified safety steward',
      mfaVerified: true,
    });

    const inspected = await mockBackend.superadminInspectUserRecord({
      targetUserId: newUserRow.id,
      reason: 'Safety audit check #101',
      mfaVerified: true,
    });
    expect(inspected.admin_user_id).toBe(newUserRow.admin_user_id);
    expect(inspected.passwordHash).toBeUndefined();

    const superOverview = await mockBackend.adminGetOverview();
    expect(superOverview.audit_logs[0].action).toBe('INSPECT_USER_RECORD');
    expect(superOverview.audit_logs[0].mfa_verified).toBe(true);
    expect(superOverview.audit_logs[1].action).toBe('ROLE_CHANGED:ADMIN');
  });

  it('validates image magic bytes and rejects spoofed non-image files', async () => {
    const spoofed = new File(['<script>alert(1)</script>'], 'evil.png', { type: 'image/png' });
    await expect(
      validateProfilePhotoFile(spoofed, { skipDimensionCheck: true })
    ).rejects.toThrow(/JPG, PNG, and WebP/i);

    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const validPng = new File([pngHeader], 'avatar.png', { type: 'image/png' });
    const res = await validateProfilePhotoFile(validPng, { skipDimensionCheck: true });
    expect(res.mime).toBe('image/png');
    expect(res.randomFileName).toMatch(/\.png$/);
  });

  it('enforces max 5 social links and generates safe automatic favicons', async () => {
    expect(getSafeFaviconUrl('https://github.com/heyo')).toContain('domain=github.com');
    expect(getSafeFaviconUrl('javascript:alert(1)')).toBe('');
    expect(inferLinkLabelFromUrl('https://instagram.com/maya')).toBe('Instagram');

    const { container } = render(
      React.createElement(SafeExternalLink, {
        href: 'https://github.com/heyo',
        label: 'GitHub',
      })
    );
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toContain('github.com');

    await mockBackend.signInDemo('user');
    const sixLinks = Array.from({ length: 6 }, (_, i) => ({
      label: `Site ${i + 1}`,
      url: `https://example.com/${i + 1}`,
    }));
    await expect(mockBackend.updateProfile({ social_links: sixLinks })).rejects.toThrow(/Maximum 5/i);

    const fiveLinks = sixLinks.slice(0, 5);
    const updated = await mockBackend.updateProfile({ social_links: fiveLinks });
    expect(updated.social_links).toHaveLength(5);
  });
});
