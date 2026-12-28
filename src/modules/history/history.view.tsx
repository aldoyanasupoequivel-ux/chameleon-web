import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, History, Search, Star, Trash2, WifiOff } from 'lucide-react';
import type { SessionRecord } from '../../core/db.service.ts';
import { purgeExpiredCache } from '../data-connectors/places.service.ts';
import type { AdaptiveSkin } from '../ui-composer/ui-schema.service.ts';
import {
  deleteSessionCascade,
  exportSessionJson,
  listSavedSessions,
  toggleSessionFavorite,
} from './history.service.ts';

const SKIN_FILTERS: Array<{ value: 'all' | AdaptiveSkin; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'explore', label: 'Explore' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'procedure', label: 'Procedure' },
  { value: 'neutral', label: 'General' },
];

export function HistoryView() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [skinFilter, setSkinFilter] = useState<'all' | AdaptiveSkin>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await listSavedSessions();
      setSessions(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = sessions.filter((s) => {
    if (skinFilter !== 'all' && s.active_skin !== skinFilter) return false;
    if (favoritesOnly && !s.is_favorite) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        s.title.toLowerCase().includes(q) || s.source_summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleToggleFavorite = async (id: string) => {
    await toggleSessionFavorite(id);
    await refresh();
  };

  const handleDelete = async (id: string) => {
    await deleteSessionCascade(id);
    setNotice('Session and associated turns deleted from IndexedDB.');
    await refresh();
  };

  const handleExport = async (id: string) => {
    const json = await exportSessionJson(id);
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chameleon-session-${id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePurgeCache = async () => {
    const removed = await purgeExpiredCache();
    setNotice(`Removed ${removed} expired cache item(s) from IndexedDB.`);
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Local Session History</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            Stored exclusively in your browser&apos;s IndexedDB (chameleon_web_db) for offline
            access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handlePurgeCache()}
          className="min-h-[44px] rounded-full px-4 text-xs font-medium"
          style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
        >
          Purge expired cache
        </button>
      </div>

      {isOffline && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl px-4 py-3 text-sm"
          style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn)' }}
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          Offline mode active — saved sessions remain available locally.
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-2xl px-4 py-2.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--status-success-bg)', color: 'var(--status-success)' }}
        >
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div
          className="flex min-w-[220px] flex-1 items-center gap-2 rounded-full border px-4"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <Search className="h-4 w-4" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved sessions..."
            aria-label="Search saved sessions"
            className="min-h-[44px] flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-main)' }}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SKIN_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setSkinFilter(f.value)}
              className="min-h-[40px] rounded-full px-3.5 text-xs font-semibold"
              style={{
                backgroundColor:
                  skinFilter === f.value ? 'var(--brand-primary)' : 'var(--surface-elevated)',
                color:
                  skinFilter === f.value ? 'var(--brand-on-primary)' : 'var(--text-main)',
              }}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFavoritesOnly((prev) => !prev)}
            aria-pressed={favoritesOnly}
            className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
            style={{
              backgroundColor: favoritesOnly ? 'var(--brand-primary)' : 'var(--surface-elevated)',
              color: favoritesOnly ? 'var(--brand-on-primary)' : 'var(--text-main)',
            }}
          >
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
            Favorites
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Loading local sessions...
        </p>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-card)' }}
        >
          <History className="mx-auto mb-3 h-8 w-8" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          <p className="mb-4 text-sm" style={{ color: 'var(--text-muted)' }}>
            No saved sessions match your filters yet.
          </p>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
          >
            Start a new session
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((session) => (
            <li
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-5"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--border-subtle)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase"
                    style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
                  >
                    {session.active_skin}
                  </span>
                  <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                    {new Date(session.updated_at).toLocaleString()}
                  </span>
                </div>
                <h2 className="truncate text-base font-bold">{session.title}</h2>
                <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                  Sources: {session.source_summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/?session=${encodeURIComponent(session.id)}`)}
                  className="min-h-[44px] rounded-full px-4 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleFavorite(session.id)}
                  aria-label={session.is_favorite ? 'Remove favorite' : 'Mark favorite'}
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: session.is_favorite
                      ? 'var(--status-warn-bg)'
                      : 'var(--surface-elevated)',
                    color: session.is_favorite ? 'var(--status-warn)' : 'var(--text-muted)',
                  }}
                >
                  <Star className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport(session.id)}
                  aria-label="Export session JSON"
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(session.id)}
                  aria-label="Delete session"
                  className="flex h-11 w-11 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--status-error)' }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
