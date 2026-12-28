import { useEffect } from 'react';
import { Mic, X } from 'lucide-react';

interface PermissionModalProps {
  open: boolean;
  supported: boolean;
  onAllow: () => void;
  onCancel: () => void;
}

export function PermissionModal({ open, supported, onAllow, onCancel }: PermissionModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 shadow-xl"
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
              className="flex h-11 w-11 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 id="voice-modal-title" className="text-lg font-bold">
              Voice Input Access
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close voice permission dialog"
            className="flex h-11 w-11 items-center justify-center rounded-xl border transition-opacity hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {supported ? (
          <>
            <p className="mb-5 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Chameleon Web uses your browser&apos;s built-in Web Speech API to transcribe your
              request into the prompt box. Audio is processed directly by your browser—never stored
              on a Chameleon server.
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] rounded-xl border px-4 text-sm font-medium"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
              >
                Type instead
              </button>
              <button
                type="button"
                onClick={onAllow}
                className="min-h-[44px] rounded-xl px-5 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-on-primary)',
                }}
              >
                Allow microphone
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-5 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Voice dictation is not supported in this browser. Please type your request directly in
              the input box.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] rounded-xl px-5 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-on-primary)',
                }}
              >
                Continue typing
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
