import { Link } from 'react-router-dom';
import { History } from 'lucide-react';

export function HistoryView() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 text-center sm:px-6">
      <span
        className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl"
        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
      >
        <History className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="font-display mb-2 text-2xl font-bold">Local Session History</h1>
      <p className="mx-auto mb-6 max-w-lg text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        Local-first IndexedDB persistence (chameleon_web_db), favorites, offline reopening, and
        JSON/PDF exports are scheduled for Sprint 3. All data will remain exclusively in your
        browser.
      </p>
      <Link
        to="/"
        className="inline-flex min-h-[44px] items-center rounded-xl px-5 text-sm font-semibold"
        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
      >
        Return to landing canvas
      </Link>
    </div>
  );
}
