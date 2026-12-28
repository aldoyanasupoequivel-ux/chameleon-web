import { useState, type FormEvent } from 'react';
import { Download, Eye, EyeOff, Globe, KeyRound, Laptop, Moon, Shield, Sun, Trash2 } from 'lucide-react';
import { getChameleonDB, wipeAllChameleonStores } from '../../core/db.service.ts';
import type { ThemePreference } from '../../core/theme.service.ts';
import {
  clearSessionCredentials,
  getActiveRuntimeConfig,
  isRuntimeConfigPersisted,
  PROVIDER_CATALOG,
  saveRuntimeConfig,
} from '../agent-runtime/agent-runtime.service.ts';
import type { LlmProviderId } from '../agent-runtime/agent-runtime.types.ts';
import {
  getGoogleMapsByokKey,
  saveGoogleMapsByokKey,
} from '../data-connectors/places.service.ts';
import {
  clearAllPeerConsents,
  listPeerConsents,
  revokePeerConsent,
  setPeerConsentDecision,
} from '../peer-network/peer-network.service.ts';
import type { PeerConsentDecision, PeerConsentRecord } from '../peer-network/peer-network.types.ts';

interface SettingsViewProps {
  themePreference: ThemePreference;
  onThemePreferenceChange: (pref: ThemePreference) => void;
}

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Laptop },
];

export function SettingsView({
  themePreference,
  onThemePreferenceChange,
}: SettingsViewProps) {
  const initial = getActiveRuntimeConfig();
  const [provider, setProvider] = useState<LlmProviderId>(initial.provider);
  const [model, setModel] = useState(initial.model);
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [rememberKey, setRememberKey] = useState<boolean>(() =>
    initial.apiKey ? isRuntimeConfigPersisted() : true,
  );
  const [mapsKey, setMapsKey] = useState(() => getGoogleMapsByokKey());
  const [showKey, setShowKey] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [peerRecords, setPeerRecords] = useState<PeerConsentRecord[]>(() => listPeerConsents());

  const descriptor = PROVIDER_CATALOG.find((p) => p.id === provider) ?? PROVIDER_CATALOG[0];

  const handleProviderChange = (nextId: LlmProviderId) => {
    const nextDesc = PROVIDER_CATALOG.find((p) => p.id === nextId) ?? PROVIDER_CATALOG[0];
    setProvider(nextId);
    setModel(nextDesc.defaultModel);
    if (!nextDesc.requiresKey) {
      setApiKey('');
    }
    setStatusMessage(null);
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    saveRuntimeConfig({ provider, model, apiKey }, rememberKey);
    saveGoogleMapsByokKey(mapsKey);
    setStatusMessage(`Saved runtime configuration for ${descriptor.label} in this browser.`);
  };

  const handleClear = () => {
    clearSessionCredentials();
    saveGoogleMapsByokKey('');
    setProvider('demo');
    setModel('deterministic-v1');
    setApiKey('');
    setMapsKey('');
    setStatusMessage('Session BYOK credentials cleared. Reverted to Demo Mode.');
  };

  const handlePeerDecision = (origin: string, decision: PeerConsentDecision) => {
    setPeerConsentDecision(origin, decision);
    setPeerRecords(listPeerConsents());
  };

  const handleRevokePeer = (origin: string) => {
    revokePeerConsent(origin);
    setPeerRecords(listPeerConsents());
  };

  const handleClearAllPeers = () => {
    clearAllPeerConsents();
    setPeerRecords([]);
  };

  const handleExportFullBackup = async () => {
    const db = await getChameleonDB();
    const [sessions, turns, customComponents] = await Promise.all([
      db.getAll('sessions'),
      db.getAll('turns'),
      db.getAll('custom_components'),
    ]);
    const backup = {
      backup_version: '1.0',
      exported_at: new Date().toISOString(),
      app: 'chameleon-web',
      includes_secrets: false,
      data: {
        sessions,
        turns,
        peer_consents: listPeerConsents(),
        custom_components: customComponents,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chameleon-web-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Backup exported (API keys are excluded by default).');
  };

  const handleWipeAllLocalData = async () => {
    await wipeAllChameleonStores();
    clearSessionCredentials();
    saveGoogleMapsByokKey('');
    clearAllPeerConsents();
    setProvider('demo');
    setModel('deterministic-v1');
    setApiKey('');
    setMapsKey('');
    setPeerRecords([]);
    setStatusMessage('All local IndexedDB stores and session credentials have been wiped.');
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8 sm:px-8">
      <div>
        <h1 className="font-display text-2xl font-bold">BYOK Providers & Privacy Settings</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
          Connect your own LLM API key strictly inside your browser. Keys are stored in
          sessionStorage only and are never sent to a Chameleon server or external peer sites.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-3xl border p-6"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
          <h2 className="text-lg font-bold">Inference Engine</h2>
        </div>

        <div className="grid gap-3">
          {PROVIDER_CATALOG.map((item) => {
            const selected = item.id === provider;
            return (
              <label
                key={item.id}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-sm"
                style={{
                  borderColor: selected ? 'var(--brand-primary)' : 'var(--border-subtle)',
                  backgroundColor: selected ? 'var(--brand-soft)' : 'transparent',
                }}
              >
                <input
                  type="radio"
                  name="provider"
                  value={item.id}
                  checked={selected}
                  onChange={() => handleProviderChange(item.id)}
                  className="mt-1"
                />
                <div>
                  <p className="font-semibold">{item.label}</p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {item.description}
                  </p>
                </div>
              </label>
            );
          })}
        </div>

        {provider !== 'demo' && (
          <div className="space-y-4 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <label htmlFor="model-input" className="mb-1.5 block text-sm font-medium">
                Model identifier
              </label>
              <input
                id="model-input"
                type="text"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                className="min-h-[44px] w-full rounded-xl border px-3 font-mono text-sm"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--text-main)',
                }}
              />
            </div>

            {descriptor.requiresKey && (
              <div>
                <label htmlFor="api-key-input" className="mb-1.5 block text-sm font-medium">
                  API Key (stored strictly in your browser, never sent to a Chameleon server)
                </label>
                <div className="flex gap-2">
                  <input
                    id="api-key-input"
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder="Paste your provider API key"
                    autoComplete="off"
                    className="min-h-[44px] flex-1 rounded-xl border px-3 font-mono text-sm"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--surface-elevated)',
                      color: 'var(--text-main)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <input
                    type="checkbox"
                    checked={rememberKey}
                    onChange={(e) => setRememberKey(e.target.checked)}
                  />
                  Remember API key in this browser across reloads and tabs
                </label>
              </div>
            )}
          </div>
        )}

        <div className="border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <label htmlFor="maps-key-input" className="mb-1.5 block text-sm font-medium">
            Google Maps / Places JS SDK Key (Optional BYOK — OpenStreetMap + Wikimedia is free by default)
          </label>
          <input
            id="maps-key-input"
            type="password"
            value={mapsKey}
            onChange={(event) => setMapsKey(event.target.value)}
            placeholder="Optional — leave blank to use free OpenStreetMap + Wikimedia"
            autoComplete="off"
            className="min-h-[44px] w-full rounded-xl border px-3 font-mono text-sm"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--surface-elevated)',
              color: 'var(--text-main)',
            }}
          />
        </div>

        {statusMessage && (
          <p
            role="status"
            className="rounded-xl px-3 py-2 text-sm"
            style={{ backgroundColor: 'var(--status-success-bg)', color: 'var(--status-success)' }}
          >
            {statusMessage}
          </p>
        )}

        <div className="flex flex-wrap justify-between gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-medium"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear session keys
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-full px-5 text-sm font-semibold"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
          >
            Save configuration
          </button>
        </div>
      </form>

      <section
        className="space-y-4 rounded-3xl border p-6"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
            <h2 className="text-lg font-bold">Peer Site Consent Policy</h2>
          </div>
          {peerRecords.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllPeers}
              className="min-h-[44px] rounded-full px-3.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
            >
              Clear all policies
            </button>
          )}
        </div>

        {peerRecords.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            No peer site decisions stored yet. Chameleon Web always asks for explicit consent
            before contacting any external Open Agentic Web origin.
          </p>
        ) : (
          <ul className="space-y-3">
            {peerRecords.map((record) => (
              <li
                key={record.origin}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-sm"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <p className="font-semibold">{record.peerName}</p>
                  <p className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                    {record.origin}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['allow', 'ask', 'deny'] as PeerConsentDecision[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handlePeerDecision(record.origin, opt)}
                      className="min-h-[40px] rounded-full px-3 text-xs font-semibold capitalize"
                      style={{
                        backgroundColor:
                          record.decision === opt ? 'var(--brand-primary)' : 'var(--surface-elevated)',
                        color:
                          record.decision === opt ? 'var(--brand-on-primary)' : 'var(--text-main)',
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleRevokePeer(record.origin)}
                    aria-label={`Remove ${record.origin}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-6"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">Appearance</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Light, Dark, or follow your operating system preference across all adaptive skins.
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 rounded-full p-1" style={{ backgroundColor: 'var(--surface-elevated)' }}>
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = themePreference === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onThemePreferenceChange(value)}
                aria-pressed={active}
                className="flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                style={{
                  backgroundColor: active ? 'var(--brand-primary)' : 'transparent',
                  color: active ? 'var(--brand-on-primary)' : 'var(--text-main)',
                }}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </section>

      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-6"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div>
          <h2 className="text-base font-bold">Local Backup &amp; Full Wipe</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Export your sessions and peer policies as JSON (API keys excluded), or wipe all local
            browser data.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportFullBackup()}
            className="flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold"
            style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export Backup JSON
          </button>
          <button
            type="button"
            onClick={() => void handleWipeAllLocalData()}
            className="flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold"
            style={{ borderColor: 'var(--status-error)', color: 'var(--status-error)' }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Wipe all local data
          </button>
        </div>
      </section>
    </div>
  );
}
