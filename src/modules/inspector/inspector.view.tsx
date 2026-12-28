import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, Code2, FileJson, Globe, Network, Play, Trash2 } from 'lucide-react';
import { isAppError } from '../../core/errors.ts';
import { clearTraces, subscribeTraces, type TraceEntry } from '../../core/trace-bus.ts';
import { loadAgentNetwork, loadWWAWManifest } from '../agent-runtime/agent-runtime.service.ts';
import type { WWAWManifest, WWAWNetworkDefinition } from '../agent-runtime/agent-runtime.types.ts';
import { discoverPeerManifest } from '../peer-network/peer-network.service.ts';
import { PeerConsentModal } from '../peer-network/PeerConsentModal.view.tsx';
import type {
  PeerConsentRequest,
  PeerConsentResolution,
  PeerDiscoveryResult,
} from '../peer-network/peer-network.types.ts';
import { UiComposerView } from '../ui-composer/ui-composer.view.tsx';
import {
  parseChameleonSchemaResilient,
  type ChameleonUISchemaType,
  type RejectedBlockInfo,
} from '../ui-composer/ui-schema.service.ts';

type InspectorTab = 'manifests' | 'peer' | 'sandbox' | 'traces';

const SAMPLE_SANDBOX_JSON = JSON.stringify(
  {
    schema_version: '1.0',
    session_title: 'Sandbox Preview',
    skin: 'procedure',
    mascot_state: 'ready',
    sources: [
      {
        name: 'Local Zod Sandbox',
        mode: 'demo',
        attribution: 'Validated client-side with zero HTML injection.',
      },
    ],
    blocks: [
      {
        id: 'sb_summary_1',
        type: 'summary_card',
        title: 'Zod Schema Validated',
        props: {
          headline: 'Edit this JSON to test ChameleonUISchema validation live.',
          points: [
            'Try inserting a <script> tag or javascript: URL to see Zod reject it safely.',
            'Try changing skin to "emergency" or "explore".',
          ],
        },
      },
    ],
  },
  null,
  2,
);

export function InspectorView() {
  const [activeTab, setActiveTab] = useState<InspectorTab>('manifests');
  const [manifest, setManifest] = useState<WWAWManifest | null>(null);
  const [network, setNetwork] = useState<WWAWNetworkDefinition | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [traces, setTraces] = useState<TraceEntry[]>([]);

  // Peer tester state
  const [peerUrl, setPeerUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://chameleon-web.example',
  );
  const [peerLoading, setPeerLoading] = useState(false);
  const [peerResult, setPeerResult] = useState<PeerDiscoveryResult | null>(null);
  const [peerError, setPeerError] = useState<string | null>(null);
  const [peerRequest, setPeerRequest] = useState<PeerConsentRequest | null>(null);
  const peerResolverRef = useRef<((res: PeerConsentResolution) => void) | null>(null);

  // Zod sandbox state
  const [sandboxRaw, setSandboxRaw] = useState(SAMPLE_SANDBOX_JSON);
  const [sandboxSchema, setSandboxSchema] = useState<ChameleonUISchemaType | null>(null);
  const [sandboxRejected, setSandboxRejected] = useState<RejectedBlockInfo[]>([]);
  const [sandboxErrors, setSandboxErrors] = useState<string[]>([]);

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

  const promptPeerConsent = (request: PeerConsentRequest): Promise<PeerConsentResolution> =>
    new Promise((resolve) => {
      peerResolverRef.current = resolve;
      setPeerRequest(request);
    });

  const handleResolvePeer = (resolution: PeerConsentResolution) => {
    setPeerRequest(null);
    peerResolverRef.current?.(resolution);
    peerResolverRef.current = null;
  };

  const handleDiscoverPeer = async (event: FormEvent) => {
    event.preventDefault();
    setPeerError(null);
    setPeerResult(null);
    setPeerLoading(true);
    try {
      const discovered = await discoverPeerManifest(peerUrl, promptPeerConsent);
      setPeerResult(discovered);
    } catch (err) {
      setPeerError(isAppError(err) ? err.message : 'Unable to discover peer site.');
    } finally {
      setPeerLoading(false);
    }
  };

  const handleValidateSandbox = () => {
    setSandboxErrors([]);
    setSandboxRejected([]);
    setSandboxSchema(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(sandboxRaw);
    } catch (err) {
      setSandboxErrors([err instanceof Error ? err.message : 'Invalid JSON syntax.']);
      return;
    }
    const check = parseChameleonSchemaResilient(parsed);
    if (!check.success || !check.data) {
      setSandboxErrors(check.errors);
      setSandboxRejected(check.rejectedBlocks);
      return;
    }
    setSandboxSchema(check.data);
    setSandboxRejected(check.rejectedBlocks);
  };

  const tabs: Array<{ id: InspectorTab; label: string; icon: typeof FileJson }> = [
    { id: 'manifests', label: 'Manifest & Network', icon: FileJson },
    { id: 'peer', label: 'Peer Tester', icon: Globe },
    { id: 'sandbox', label: 'Zod Sandbox', icon: Code2 },
    { id: 'traces', label: `Traces (${traces.length})`, icon: Activity },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-5 py-8 sm:px-8">
      <div>
        <h1 className="font-display text-2xl font-bold">WWAW Inspector & Component Sandbox</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
          Audit live Open Agentic Web manifests, test cross-origin peer discovery with explicit
          consent, validate ChameleonUISchema JSON with Zod, and inspect sanitized traces.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-pressed={active}
              className="flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-medium"
              style={{
                backgroundColor: active ? 'var(--brand-primary)' : 'var(--surface-elevated)',
                color: active ? 'var(--brand-on-primary)' : 'var(--text-main)',
              }}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === 'manifests' && (
        <div className="space-y-4">
          {loadError && (
            <div
              role="alert"
              className="rounded-2xl border px-4 py-3 text-sm"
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
              className="rounded-3xl border p-5"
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
                className="max-h-96 overflow-auto rounded-2xl p-4 font-mono text-xs"
                style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
              >
                {manifest ? JSON.stringify(manifest, null, 2) : 'Loading manifest...'}
              </pre>
            </section>

            <section
              className="rounded-3xl border p-5"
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
                className="max-h-96 overflow-auto rounded-2xl p-4 font-mono text-xs"
                style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
              >
                {network ? JSON.stringify(network, null, 2) : 'Loading network definition...'}
              </pre>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'peer' && (
        <section
          className="space-y-4 rounded-3xl border p-6"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <h2 className="text-base font-bold">Cross-Origin WWAW Peer Discovery</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Enter any HTTPS Open Agentic Web site origin. Chameleon Web will request your explicit
            consent via Modal A before fetching <code>/agent-manifest.json</code> with credentials
            omitted.
          </p>
          <form onSubmit={handleDiscoverPeer} className="flex flex-wrap gap-2">
            <input
              type="url"
              value={peerUrl}
              onChange={(event) => setPeerUrl(event.target.value)}
              placeholder="https://peer-agent-site.example"
              aria-label="Peer site origin URL"
              className="min-h-[44px] flex-1 rounded-full border px-4 font-mono text-sm"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--surface-elevated)',
                color: 'var(--text-main)',
              }}
            />
            <button
              type="submit"
              disabled={peerLoading || !peerUrl.trim()}
              className="min-h-[44px] rounded-full px-5 text-sm font-semibold disabled:opacity-40"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
            >
              {peerLoading ? 'Discovering...' : 'Discover peer'}
            </button>
          </form>

          {peerError && (
            <div
              role="alert"
              className="rounded-2xl border px-4 py-3 text-sm"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                borderColor: 'var(--status-error)',
                color: 'var(--status-error)',
              }}
            >
              {peerError}
            </div>
          )}

          {peerResult && (
            <div className="space-y-2">
              <p className="text-xs font-medium" style={{ color: 'var(--status-success)' }}>
                Loaded {peerResult.manifestUrl} in {peerResult.durationMs} ms (
                {peerResult.manifest.networks.length} network(s)).
              </p>
              <pre
                className="max-h-80 overflow-auto rounded-2xl p-4 font-mono text-xs"
                style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
              >
                {JSON.stringify(peerResult.manifest, null, 2)}
              </pre>
            </div>
          )}
        </section>
      )}

      {activeTab === 'sandbox' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section
            className="space-y-3 rounded-3xl border p-5"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold">ChameleonUISchema JSON</h2>
              <button
                type="button"
                onClick={handleValidateSandbox}
                className="flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-semibold"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Validate & preview
              </button>
            </div>
            <textarea
              value={sandboxRaw}
              onChange={(event) => setSandboxRaw(event.target.value)}
              aria-label="ChameleonUISchema JSON input"
              rows={16}
              className="w-full rounded-2xl border p-3 font-mono text-xs"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--surface-elevated)',
                color: 'var(--text-main)',
              }}
            />
            {sandboxErrors.length > 0 && (
              <div
                role="alert"
                className="space-y-1 rounded-2xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--status-error-bg)',
                  borderColor: 'var(--status-error)',
                  color: 'var(--status-error)',
                }}
              >
                <p className="font-semibold">Zod validation rejected this payload:</p>
                {sandboxErrors.map((err) => (
                  <p key={err} className="font-mono">
                    {err}
                  </p>
                ))}
              </div>
            )}
          </section>

          <section
            className="space-y-3 rounded-3xl border p-5"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <h2 className="text-base font-bold">Safe Component Preview</h2>
            {sandboxSchema ? (
              <UiComposerView
                schema={sandboxSchema}
                progressive={false}
                rejectedBlocks={sandboxRejected}
              />
            ) : (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Click <strong>Validate &amp; preview</strong> to parse the JSON through Zod and
                render the blocks safely here.
              </p>
            )}
          </section>
        </div>
      )}

      {activeTab === 'traces' && (
        <section
          className="rounded-3xl border p-5"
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
              className="flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-medium"
              style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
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
                  className="rounded-2xl border px-3.5 py-2.5 text-xs"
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
      )}

      <PeerConsentModal request={peerRequest} onResolve={handleResolvePeer} />
    </div>
  );
}
