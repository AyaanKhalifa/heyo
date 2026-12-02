import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CHANNELS, PROFILE_FIELDS, filterProfileByChannel, mergePermissions } from '../services/permissions';
import { ProfileCard } from '../components/ProfileCard';
import { Alert, Button, Card } from '../components/UI';

export function PrivacySettingsPage() {
  const { profile, permissions, updateProfile, updatePermissions, notify } = useAuth();
  const [localPerms, setLocalPerms] = useState(() => mergePermissions(permissions));
  const [privateMode, setPrivateMode] = useState(Boolean(profile?.private_mode));
  const [previewChannel, setPreviewChannel] = useState('qr');
  const [saving, setSaving] = useState(false);

  const toggleField = (fieldKey, channelKey) => {
    setLocalPerms((prev) => ({
      ...prev,
      [fieldKey]: {
        ...prev[fieldKey],
        [channelKey]: !prev[fieldKey]?.[channelKey],
      },
    }));
  };

  const applyPreset = (preset) => {
    if (preset === 'strict') {
      setPrivateMode(true);
      const next = {};
      for (const f of PROFILE_FIELDS) {
        next[f.key] = {
          qr: f.key === 'display_name' || f.key === 'conversation_starters',
          pop: f.key === 'display_name',
          public: false,
        };
      }
      setLocalPerms(next);
    } else if (preset === 'balanced') {
      setPrivateMode(true);
      const next = {};
      for (const f of PROFILE_FIELDS) {
        next[f.key] = {
          qr: f.key !== 'social_links' && f.key !== 'avatar_url',
          pop: ['display_name', 'interests', 'conversation_starters'].includes(f.key),
          public: false,
        };
      }
      setLocalPerms(next);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateProfile({ private_mode: privateMode }),
        updatePermissions(localPerms),
      ]);
      notify('Privacy & sharing rules saved.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewProfile = filterProfileByChannel(profile || {}, localPerms, previewChannel);

  return (
    <div className="heyo-container py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-heyo-ink">
            Privacy & Sharing Permissions
          </h1>
          <p className="mt-1 text-sm text-heyo-muted">
            Control field-by-field what others can see via HEYO QR, HEYO POP, or your Public Card.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => applyPreset('strict')}>
            Minimalist Preset
          </Button>
          <Button variant="secondary" size="sm" onClick={() => applyPreset('balanced')}>
            Balanced Intro Preset
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save permissions'}
          </Button>
        </div>
      </div>

      {/* Private Mode Master Toggle */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-heyo-sageSoft/35 border-heyo-sage/25">
        <div className="flex items-start gap-3">
          <div className="rounded-2xl bg-heyo-sageSoft p-2.5 text-heyo-sage">
            {privateMode ? <Lock className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-heyo-ink">
              Private Mode ({privateMode ? 'ON — Recommended' : 'OFF'})
            </h2>
            <p className="text-xs text-heyo-muted max-w-xl">
              When Private Mode is ON, your public URL (<span className="font-mono">/u/{profile?.username}</span>) hides all fields and only accepts direct temporary QR or consented POP introductions.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={privateMode}
          onClick={() => setPrivateMode((v) => !v)}
          className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors ${
            privateMode ? 'bg-heyo-sage' : 'bg-heyo-sandDark'
          }`}
        >
          <span
            className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
              privateMode ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
      </Card>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Matrix */}
        <Card className="lg:col-span-7 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-heyo-border">
                <th className="py-3 pr-4 text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                  Profile Field
                </th>
                {CHANNELS.map((ch) => (
                  <th
                    key={ch.key}
                    className="py-3 px-3 text-center text-xs font-semibold uppercase tracking-wider text-heyo-muted"
                  >
                    <div>{ch.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-heyo-border/70">
              {PROFILE_FIELDS.map((field) => (
                <tr key={field.key}>
                  <td className="py-4 pr-4">
                    <p className="text-sm font-semibold text-heyo-ink">{field.label}</p>
                    <p className="text-xs text-heyo-muted">{field.description}</p>
                  </td>
                  {CHANNELS.map((ch) => {
                    const checked = Boolean(localPerms[field.key]?.[ch.key]);
                    const disabled = ch.key === 'public' && privateMode;
                    return (
                      <td key={ch.key} className="py-4 px-3 text-center">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          disabled={disabled}
                          aria-label={`Share ${field.label} on ${ch.label}`}
                          onClick={() => toggleField(field.key, ch.key)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
                            disabled
                              ? 'border-heyo-border bg-heyo-sand/40 text-heyo-muted/50 cursor-not-allowed'
                              : checked
                              ? 'border-heyo-sage bg-heyo-sage text-white'
                              : 'border-heyo-border bg-heyo-canvas text-heyo-muted hover:border-heyo-coral'
                          }`}
                        >
                          {checked && !disabled ? '✓' : '—'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        {/* Live Channel Preview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-heyo-ink">
              What others see
            </h2>
            <div className="inline-flex rounded-xl bg-heyo-sand p-1">
              {CHANNELS.map((ch) => (
                <button
                  key={ch.key}
                  type="button"
                  onClick={() => setPreviewChannel(ch.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    previewChannel === ch.key ? 'bg-heyo-surface text-heyo-ink shadow-sm' : 'text-heyo-muted'
                  }`}
                >
                  {ch.label.replace('HEYO ', '')}
                </button>
              ))}
            </div>
          </div>

          {previewChannel === 'public' && privateMode ? (
            <Alert type="privacy" title="Public Card is locked by Private Mode">
              Visitors to <span className="font-mono">/u/{profile?.username}</span> only see that Private Mode is enabled.
            </Alert>
          ) : (
            <ProfileCard
              profile={previewProfile}
              channelBadge={`Preview: ${previewChannel.toUpperCase()}`}
            />
          )}

          <Alert type="info">
            <ShieldCheck className="inline h-4 w-4 mr-1 text-heyo-sage" />
            Server RPCs filter fields before sending them to any scanner or POP match.
          </Alert>
        </div>
      </div>
    </div>
  );
}
