import { useEffect } from 'react';
import { Globe, ShieldCheck, X } from 'lucide-react';
import type { PeerConsentRequest, PeerConsentResolution } from './peer-network.types.ts';

interface PeerConsentModalProps {
  request: PeerConsentRequest | null;
  onResolve: (resolution: PeerConsentResolution) => void;
}

export function PeerConsentModal({ request, onResolve }: PeerConsentModalProps) {
  useEffect(() => {
    if (!request) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onResolve('deny');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [request, onResolve]);

  if (!request) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="peer-consent-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={() => onResolve('deny')}
    >
      <div
        className="w-full max-w-lg rounded-3xl border p-6 shadow-xl"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-main)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
            >
              <Globe className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="peer-consent-title" className="text-lg font-bold">
                Connect to WWAW Peer Site?
              </h2>
              <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                {request.origin}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onResolve('deny')}
            aria-label="Deny peer connection"
            className="flex h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div
          className="mb-4 space-y-2 rounded-2xl p-4 text-sm"
          style={{ backgroundColor: 'var(--surface-elevated)' }}
        >
          <p>
            <span style={{ color: 'var(--text-muted)' }}>Action:</span>{' '}
            <strong className="font-mono text-xs">
              {request.toolName ? `invoke_tool:${request.toolName}` : request.action}
            </strong>
          </p>
          <p>
            <span style={{ color: 'var(--text-muted)' }}>Data sent:</span>{' '}
            <span>{request.payloadSummary}</span>
          </p>
        </div>

        <div
          className="mb-6 flex items-start gap-2.5 rounded-2xl p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            color: 'var(--status-success)',
          }}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Privacy guarantee: Your BYOK API keys, cookies, and local history are never forwarded to
            external peer sites.
          </span>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={() => onResolve('deny')}
            className="min-h-[44px] rounded-full px-4 text-sm font-medium"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
          >
            Deny
          </button>
          <button
            type="button"
            onClick={() => onResolve('allow_once')}
            className="min-h-[44px] rounded-full border px-4 text-sm font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
          >
            Allow once
          </button>
          <button
            type="button"
            onClick={() => onResolve('allow_always')}
            className="min-h-[44px] rounded-full px-5 text-sm font-semibold"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
          >
            Always allow origin
          </button>
        </div>
      </div>
    </div>
  );
}
