import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Lock, Plus, Save, ShieldCheck, Trash2, Unlock, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { decryptVaultNote, encryptVaultNote } from '../utils/crypto';
import {
  MAX_SOCIAL_LINKS,
  inferLinkLabelFromUrl,
  parseTagList,
  validateSafeUrl,
  validateUsername,
} from '../utils/validation';
import { Alert, Avatar, Button, Card, LinkFavicon } from '../components/UI';

export function EditProfilePage() {
  const { profile, updateProfile, refreshSession, notify } = useAuth();
  const fileInputRef = useRef(null);

  const [username, setUsername] = useState(profile?.username || '');
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [shortIntro, setShortIntro] = useState(profile?.short_intro || '');
  const [interestsText, setInterestsText] = useState((profile?.interests || []).join(', '));
  const [hobbiesText, setHobbiesText] = useState((profile?.hobbies || []).join(', '));
  const [skillsText, setSkillsText] = useState((profile?.skills || []).join(', '));
  const [socialLinks, setSocialLinks] = useState(
    profile?.social_links?.length
      ? profile.social_links.slice(0, MAX_SOCIAL_LINKS)
      : [{ label: '', url: '' }]
  );
  const [starters, setStarters] = useState(
    profile?.conversation_starters?.length ? profile.conversation_starters : ['']
  );

  // Client-side E2EE private note state
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [vaultPlaintext, setVaultPlaintext] = useState('');
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const isReservedShort = (profile?.username || '').length <= 6;
  const isUploadedRaster =
    typeof avatarUrl === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatarUrl);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setPhotoBusy(true);
    try {
      const updated = await heyoApi.uploadProfilePhoto(file);
      setAvatarUrl(updated.avatar_url || '');
      await refreshSession();
      notify('Profile photo uploaded privately (JPG/PNG/WebP verified).');
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setError('');
    setPhotoBusy(true);
    try {
      await heyoApi.removeProfilePhoto();
      setAvatarUrl('');
      await refreshSession();
      notify('Profile photo removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');

    const uCheck = validateUsername(username, {
      allowReserved: isReservedShort && username.trim().toLowerCase() === profile?.username,
    });
    if (!uCheck.valid) return setError(uCheck.error);

    let nextAvatarUrl = avatarUrl;
    if (!isUploadedRaster) {
      const avCheck = validateSafeUrl(avatarUrl);
      if (!avCheck.valid) return setError(`Profile picture URL: ${avCheck.error}`);
      nextAvatarUrl = avCheck.url;
    }

    const validLinks = [];
    for (const item of socialLinks.slice(0, MAX_SOCIAL_LINKS)) {
      if (!item.url?.trim()) continue;
      const check = validateSafeUrl(item.url);
      if (!check.valid) return setError(`Social link "${item.label || item.url}": ${check.error}`);
      validLinks.push({
        label: item.label?.trim() || inferLinkLabelFromUrl(check.url) || 'Link',
        url: check.url,
      });
    }

    setSaving(true);
    try {
      await updateProfile({
        username: uCheck.normalized,
        display_name: displayName,
        avatar_url: nextAvatarUrl,
        short_intro: shortIntro,
        interests: parseTagList(interestsText, 12, 32),
        hobbies: parseTagList(hobbiesText, 12, 32),
        skills: parseTagList(skillsText, 12, 32),
        social_links: validLinks,
        conversation_starters: starters.map((s) => s.trim()).filter(Boolean).slice(0, 5),
      });
      notify('Profile updated safely.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEncryptVault = async () => {
    setError('');
    setVaultBusy(true);
    try {
      const envelope = await encryptVaultNote(vaultPlaintext, vaultPassphrase);
      await updateProfile({ encrypted_vault_note: envelope });
      setVaultUnlocked(true);
      notify('Private note encrypted in your browser (AES-256-GCM) and saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setVaultBusy(false);
    }
  };

  const handleDecryptVault = async () => {
    setError('');
    if (!profile?.encrypted_vault_note) return;
    setVaultBusy(true);
    try {
      const text = await decryptVaultNote(profile.encrypted_vault_note, vaultPassphrase);
      setVaultPlaintext(text);
      setVaultUnlocked(true);
      notify('Decrypted locally in your browser.');
    } catch (err) {
      setError(err.message);
    } finally {
      setVaultBusy(false);
    }
  };

  return (
    <div className="heyo-container py-8 sm:py-12 max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-heyo-ink">Edit your intro profile</h1>
          <p className="mt-1 text-sm text-heyo-muted">
            Only fields you toggle on in{' '}
            <Link to="/privacy" className="font-semibold text-heyo-coral underline">
              Privacy & Sharing
            </Link>{' '}
            are ever visible to others.
          </p>
        </div>
        <Link
          to="/privacy"
          className="rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2 text-sm font-semibold hover:bg-heyo-sand"
        >
          Manage field permissions →
        </Link>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      <form onSubmit={handleSaveProfile} className="space-y-6">
        <Card className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <Avatar name={displayName || username} src={avatarUrl} size="xl" />
            <div className="flex-1 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Profile Photo (Private Storage · JPG, PNG, or WebP · Max 2 MB)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={photoBusy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {photoBusy ? 'Uploading...' : avatarUrl ? 'Replace photo' : 'Upload photo'}
                </Button>
                {avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={photoBusy}
                    onClick={handleRemovePhoto}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove photo
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-heyo-muted">
                Shared only when you enable <strong>Profile Picture</strong> in Privacy & Sharing Settings.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-username" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Username
              </label>
              <input
                id="edit-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isReservedShort}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 font-mono text-sm disabled:opacity-70 focus:border-heyo-coral focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-heyo-muted">
                {isReservedShort
                  ? 'Assigned short handle (managed by superadmin).'
                  : 'Minimum 7 characters (lowercase letters, numbers, underscores).'}
              </p>
            </div>

            <div>
              <label htmlFor="edit-display-name" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Display Name
              </label>
              <input
                id="edit-display-name"
                type="text"
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm focus:border-heyo-coral focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-intro" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              Short Introduction ({shortIntro.length}/240)
            </label>
            <textarea
              id="edit-intro"
              rows={3}
              maxLength={240}
              value={shortIntro}
              onChange={(e) => setShortIntro(e.target.value)}
              placeholder="A gentle sentence or two about what brings you joy or what you like chatting about..."
              className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm focus:border-heyo-coral focus:outline-none"
            />
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-display text-xl font-bold text-heyo-ink">Topics & Strengths</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-interests" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Interests (comma separated)
              </label>
              <input
                id="edit-interests"
                type="text"
                value={interestsText}
                onChange={(e) => setInterestsText(e.target.value)}
                placeholder="Cozy Sci-Fi, Coffee, Design"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2.5 text-sm focus:border-heyo-coral focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="edit-hobbies" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Hobbies (comma separated)
              </label>
              <input
                id="edit-hobbies"
                type="text"
                value={hobbiesText}
                onChange={(e) => setHobbiesText(e.target.value)}
                placeholder="Sketching, Biking, Baking"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2.5 text-sm focus:border-heyo-coral focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="edit-skills" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Skills (comma separated)
              </label>
              <input
                id="edit-skills"
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Illustration, React, Plant care"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2.5 text-sm focus:border-heyo-coral focus:outline-none"
              />
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-heyo-ink">Conversation Starters</h2>
              <p className="text-xs text-heyo-muted">Up to 5 friendly questions so shy people know how to open.</p>
            </div>
            {starters.length < 5 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setStarters([...starters, ''])}
              >
                <Plus className="h-3.5 w-3.5" /> Add prompt
              </Button>
            )}
          </div>
          <div className="space-y-2.5">
            {starters.map((starter, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  maxLength={140}
                  value={starter}
                  onChange={(e) => {
                    const copy = [...starters];
                    copy[idx] = e.target.value;
                    setStarters(copy);
                  }}
                  placeholder="e.g. Ask me what book or podcast I am loving lately"
                  className="flex-1 rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2 text-sm focus:border-heyo-coral focus:outline-none"
                />
                {starters.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setStarters(starters.filter((_, i) => i !== idx))}
                    className="rounded-xl border border-heyo-border px-3 text-heyo-muted hover:text-red-600"
                    aria-label="Remove conversation starter"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-heyo-ink">Social & Public Links</h2>
              <p className="text-xs text-heyo-muted">
                Add up to {MAX_SOCIAL_LINKS} <code className="font-mono">https://</code> links. Site icons appear automatically.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-heyo-sand px-2.5 py-1 text-xs font-semibold text-heyo-muted">
                {socialLinks.filter((l) => l.url?.trim()).length}/{MAX_SOCIAL_LINKS} links
              </span>
              {socialLinks.length < MAX_SOCIAL_LINKS && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSocialLinks([...socialLinks, { label: '', url: '' }])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add link
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-2.5">
            {socialLinks.map((link, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-12 items-center">
                <div className="sm:col-span-4 flex items-center gap-2.5 rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2 focus-within:border-heyo-coral">
                  <LinkFavicon url={link.url} size="sm" />
                  <input
                    type="text"
                    maxLength={32}
                    value={link.label}
                    onChange={(e) => {
                      const copy = [...socialLinks];
                      copy[idx] = { ...copy[idx], label: e.target.value };
                      setSocialLinks(copy);
                    }}
                    placeholder="Platform (e.g. Instagram)"
                    aria-label={`Social link ${idx + 1} label`}
                    className="w-full bg-transparent text-sm text-heyo-ink focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-8 flex gap-2">
                  <input
                    type="url"
                    value={link.url}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      const copy = [...socialLinks];
                      const currentLabel = copy[idx].label?.trim();
                      const suggested = !currentLabel ? inferLinkLabelFromUrl(nextUrl) : '';
                      copy[idx] = {
                        ...copy[idx],
                        url: nextUrl,
                        label: currentLabel || suggested || copy[idx].label,
                      };
                      setSocialLinks(copy);
                    }}
                    placeholder="https://instagram.com/yourhandle"
                    aria-label={`Social link ${idx + 1} URL`}
                    className="flex-1 rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2 text-sm focus:border-heyo-coral focus:outline-none"
                  />
                  {socialLinks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSocialLinks(socialLinks.filter((_, i) => i !== idx))}
                      className="rounded-xl border border-heyo-border px-3 text-heyo-muted hover:text-red-600"
                      aria-label="Remove social link"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving changes...' : 'Save profile'}
          </Button>
        </div>
      </form>

      {/* Client-Side End-to-End Encrypted Private Note */}
      <Card className="border-heyo-sage/30 bg-heyo-sageSoft/30 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-heyo-sage">
              <Lock className="h-3.5 w-3.5" />
              Encrypted in your browser
            </span>
            <h2 className="mt-1 font-display text-xl font-bold text-heyo-ink">
              Personal Private Note
            </h2>
            <p className="mt-1 text-xs text-heyo-muted max-w-2xl">
              Locked with your personal passphrase before saving, so only you can read it.
            </p>
          </div>
          {profile?.encrypted_vault_note && (
            <span className="inline-flex items-center gap-1 rounded-full bg-heyo-sageSoft px-3 py-1 text-xs font-semibold text-heyo-sage">
              <ShieldCheck className="h-3.5 w-3.5" /> Encrypted note saved
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-12 items-end">
          <div className="sm:col-span-6">
            <label htmlFor="vault-pass" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              Vault Passphrase (never sent to server)
            </label>
            <input
              id="vault-pass"
              type="password"
              value={vaultPassphrase}
              onChange={(e) => setVaultPassphrase(e.target.value)}
              placeholder="Min 6 characters"
              className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2 text-sm focus:border-heyo-sage focus:outline-none"
            />
          </div>
          <div className="sm:col-span-6 flex flex-wrap gap-2">
            {profile?.encrypted_vault_note && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDecryptVault}
                disabled={vaultBusy || !vaultPassphrase}
              >
                <Unlock className="h-3.5 w-3.5" /> Decrypt locally
              </Button>
            )}
            <Button
              type="button"
              variant="sage"
              size="sm"
              onClick={handleEncryptVault}
              disabled={vaultBusy || vaultPassphrase.length < 6}
            >
              <KeyRound className="h-3.5 w-3.5" /> Encrypt & save note
            </Button>
          </div>
        </div>

        <textarea
          rows={3}
          value={vaultPlaintext}
          onChange={(e) => setVaultPlaintext(e.target.value)}
          placeholder={
            profile?.encrypted_vault_note && !vaultUnlocked
              ? 'Enter your passphrase and click "Decrypt locally" to view, or type a new note to replace...'
              : 'Write personal reminders (e.g., meetup notes, dietary allergies, private reflection)...'
          }
          className="w-full rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2.5 text-sm focus:border-heyo-sage focus:outline-none"
        />
      </Card>
    </div>
  );
}
