import React, { useCallback, useEffect, useState } from 'react';
import { Activity, QrCode, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Alert, Button, Card, EmptyState, StatusBadge } from '../components/UI';

export function ActivityPage() {
  const { notify } = useAuth();
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await heyoApi.listMyScanHistory();
      setScans(list);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleClear = async () => {
    try {
      await heyoApi.clearMyScanHistory();
      setScans([]);
      notify('Scan activity history cleared.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const filtered = filter === 'all' ? scans : scans.filter((s) => s.status === filter);

  return (
    <div className="heyo-container py-8 sm:py-12 max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-heyo-ink">Scan Activity & History</h1>
          <p className="mt-1 text-sm text-heyo-muted">
            Minimal-logging audit trail of when your temporary QR codes were scanned.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          {scans.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleClear}>
              <Trash2 className="h-3.5 w-3.5" /> Clear log
            </Button>
          )}
        </div>
      </div>

      <Alert type="privacy">
        <ShieldCheck className="inline h-4 w-4 mr-1 text-heyo-sage" />
        For mutual privacy, HEYO avoids storing raw scanner IP addresses or precise GPS coordinates—only timestamps, token labels, status, and general browser hints.
      </Alert>

      <div className="flex flex-wrap gap-2">
        {['all', 'success', 'expired', 'revoked', 'blocked'].map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
              filter === status
                ? 'bg-heyo-ink text-white'
                : 'bg-heyo-sand text-heyo-muted hover:text-heyo-ink'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {loading ? (
        <Card className="py-12 text-center text-sm text-heyo-muted">Loading scan activity...</Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="No matching scan events"
          description="When someone scans one of your temporary QR codes, the timestamp and validation result appear here."
          actionLabel="Generate a HEYO QR"
          actionTo="/qr"
        />
      ) : (
        <Card className="divide-y divide-heyo-border p-0 overflow-hidden">
          {filtered.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-heyo-sand p-2 text-heyo-ink mt-0.5">
                  <QrCode className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-heyo-ink">
                    {item.qr_label}{' '}
                    <span className="font-mono text-xs text-heyo-muted">({item.duration_seconds}s)</span>
                  </p>
                  <p className="text-xs text-heyo-muted">
                    {new Date(item.scanned_at).toLocaleString()} · {item.client_hint}
                  </p>
                </div>
              </div>
              <StatusBadge
                tone={
                  item.status === 'success'
                    ? 'sage'
                    : item.status === 'revoked' || item.status === 'blocked'
                    ? 'danger'
                    : 'neutral'
                }
              >
                {item.status}
              </StatusBadge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
