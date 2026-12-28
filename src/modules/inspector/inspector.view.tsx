import { useEffect, useState } from 'react';
import { Activity, FileJson, Network, Trash2 } from 'lucide-react';
import { clearTraces, subscribeTraces, type TraceEntry } from '../../core/trace-bus.ts';
import { loadAgentNetwork, loadWWAWManifest } from '../agent-runtime/agent-runtime.service.ts';
import type { WWAWManifest, WWAWNetworkDefinition } from '../agent-runtime/agent-runtime.types.ts';

export function InspectorView() {
  const [manifest, setManifest] = useState<WWAWManifest | null>(null);
  const [network, setNetwork] = useState<WWAWNetworkDefinition | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [traces, setTraces] = useState<TraceEntry[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const m = await loadWWAWManifest();
        const netPath = m.networks[0]?.hocon ?? 'networks/chameleon.network.json';
        const n = await loadAgentNetwork(netPath);
        if (active) {
          setManifest(m);
          setNetwork(n);
          setLoadError(null);
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load WWAW manifests.');
        }
      }
    };
    void load();
    const unsubscribe = subscribeTraces(setTraces);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-display text-2xl font-bold">WWAW Inspector</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
          Live view of the public Open Agentic Web manifest, declarative network definition, and
          sanitized runtime trace bus (API keys are automatically redacted).
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-error-bg)',
            borderColor: 'var(--status-error)',
            color: 'var(--status-error)',
          }}
        >
          {loadError}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="mb-3 flex items-center gap-2">
            <FileJson className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
            <h2 className="text-base font-bold">/agent-manifest.json</h2>
          </div>
          <pre
            className="max-h-80 overflow-auto rounded-xl p-3 font-mono text-xs"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
          >
            {manifest ? JSON.stringify(manifest, null, 2) : 'Loading manifest...'}
          </pre>
        </section>

        <section
          className="rounded-2xl border p-5"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="mb-3 flex items-center gap-2">
            <Network className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
            <h2 className="text-base font-bold">/networks/chameleon.network.json</h2>
          </div>
          <pre
            className="max-h-80 overflow-auto rounded-xl p-3 font-mono text-xs"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
          >
            {network ? JSON.stringify(network, null, 2) : 'Loading network definition...'}
          </pre>
        </section>
      </div>

      <section
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
            <h2 className="text-base font-bold">Sanitized Trace Bus ({traces.length})</h2>
          </div>
          <button
            type="button"
            onClick={clearTraces}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear traces
          </button>
        </div>

        {traces.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No runtime events recorded yet. Submit a prompt on the landing page to inspect agent
            delegation and Zod validation traces.
          </p>
        ) : (
          <ul className="space-y-2">
            {traces.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-elevated)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold" style={{ color: 'var(--brand-primary)' }}>
                    [{entry.level.toUpperCase()}] {entry.source}
                  </span>
                  <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                    {entry.timestamp}
                  </span>
                </div>
                <p className="mt-1">{entry.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
