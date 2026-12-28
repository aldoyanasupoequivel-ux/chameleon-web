import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUp,
  Compass,
  ListChecks,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Siren,
} from 'lucide-react';
import { ChameleonMascot } from '../../assets/ChameleonMascot.tsx';
import { isAppError } from '../../core/errors.ts';
import { initWebMcpSession, subscribeWebMcp } from '../../core/webmcp.service.ts';
import {
  getSessionWithTurns,
  saveTurnToHistory,
  updateLatestTurnComponentState,
} from '../history/history.service.ts';
import {
  getActiveRuntimeConfig,
  runAgentTurn,
  saveRuntimeConfig,
} from '../agent-runtime/agent-runtime.service.ts';
import type { RuntimeTurnResult } from '../agent-runtime/agent-runtime.types.ts';
import {
  discoverPeerManifest,
  extractPeerUrlFromPrompt,
} from '../peer-network/peer-network.service.ts';
import { PeerConsentModal } from '../peer-network/PeerConsentModal.view.tsx';
import type {
  PeerConsentRequest,
  PeerConsentResolution,
  PeerDiscoveryResult,
} from '../peer-network/peer-network.types.ts';
import type { AdaptiveSkin, MascotState } from '../ui-composer/ui-schema.service.ts';
import { UiComposerSkeleton, UiComposerView } from '../ui-composer/ui-composer.view.tsx';
import { PermissionModal } from './PermissionModal.view.tsx';
import { isSpeechSupported, startVoiceCapture } from './speech.service.ts';

const SAMPLE_PROMPTS = [
  {
    label: 'Explore places',
    icon: Compass,
    prompt: 'Find hotels near the historic center of Ayacucho',
  },
  {
    label: 'Urgent help',
    icon: Siren,
    prompt: 'The first floor is flooded and there are loose electrical cables',
  },
  {
    label: 'Step-by-step plan',
    icon: ListChecks,
    prompt: 'Checklist and cost estimate for a neighborhood store license',
  },
];

interface LandingViewProps {
  onSkinChange: (skin: AdaptiveSkin) => void;
}

export function LandingView({ onSkinChange }: LandingViewProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [prompt, setPrompt] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [peerRequest, setPeerRequest] = useState<PeerConsentRequest | null>(null);
  const peerResolverRef = useRef<((res: PeerConsentResolution) => void) | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<RuntimeTurnResult | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [initialBlockStates, setInitialBlockStates] = useState<Record<string, unknown>>({});
  const [lastSubmittedPrompt, setLastSubmittedPrompt] = useState('');
  const stopSpeechRef = useRef<(() => void) | null>(null);

  const activeConfig = getActiveRuntimeConfig();
  const speechSupported = isSpeechSupported();

  useEffect(() => {
    const requestedSession = searchParams.get('session');
    if (!requestedSession) return;
    let active = true;
    const restore = async () => {
      const saved = await getSessionWithTurns(requestedSession);
      if (!active || !saved || saved.turns.length === 0) return;
      const latest = saved.turns[saved.turns.length - 1];
      setActiveSessionId(saved.session.id);
      setPrompt(latest.prompt_text);
      setInitialBlockStates(latest.component_state ?? {});
      initWebMcpSession(saved.session.id, latest.component_state ?? {});
      setResult({
        schema: latest.ui_schema,
        skin: latest.intent_skin,
        providerUsed: 'demo',
        totalDurationMs: 1,
        steps: Array.isArray(latest.agent_trace)
          ? (latest.agent_trace as RuntimeTurnResult['steps'])
          : [],
      });
      onSkinChange(latest.intent_skin);
    };
    void restore();
    return () => {
      active = false;
    };
  }, [searchParams, onSkinChange]);

  useEffect(() => {
    if (!activeSessionId) return;
    return subscribeWebMcp((snapshot) => {
      if (snapshot.sessionId === activeSessionId && snapshot.lastEvent) {
        void updateLatestTurnComponentState(activeSessionId, snapshot.blockStates);
      }
    });
  }, [activeSessionId]);

  useEffect(() => {
    return () => {
      stopSpeechRef.current?.();
    };
  }, []);

  const mascotState: MascotState = isListening
    ? 'listening'
    : isLoading
      ? 'thinking'
      : errorMessage
        ? 'fallback'
        : result
          ? result.schema.mascot_state
          : 'idle';

  const requestPeerConsent = (request: PeerConsentRequest): Promise<PeerConsentResolution> =>
    new Promise((resolve) => {
      peerResolverRef.current = resolve;
      setPeerRequest(request);
    });

  const handleResolvePeerConsent = (resolution: PeerConsentResolution) => {
    setPeerRequest(null);
    peerResolverRef.current?.(resolution);
    peerResolverRef.current = null;
  };

  const executePrompt = async (
    textToRun: string,
    mode: 'text' | 'voice' = inputMode,
    forceDemo = false,
  ) => {
    const trimmed = textToRun.trim();
    if (!trimmed) return;

    setLastSubmittedPrompt(trimmed);
    setErrorMessage(null);
    setVoiceNotice(null);
    setIsLoading(true);

    try {
      let peerDiscovery: PeerDiscoveryResult | null = null;
      const detectedPeerUrl = extractPeerUrlFromPrompt(trimmed);
      if (detectedPeerUrl) {
        try {
          peerDiscovery = await discoverPeerManifest(detectedPeerUrl, requestPeerConsent);
        } catch (peerErr) {
          setVoiceNotice(
            isAppError(peerErr)
              ? `${peerErr.message} Continuing with local providers.`
              : 'Peer connection skipped. Continuing with local providers.',
          );
        }
      }

      const override = forceDemo
        ? { provider: 'demo' as const, model: 'deterministic-v1', apiKey: '' }
        : undefined;
      if (forceDemo && override) {
        saveRuntimeConfig(override);
      }
      const turn = await runAgentTurn(trimmed, mode, override, peerDiscovery);
      setResult(turn);
      onSkinChange(turn.skin);
      try {
        const persisted = await saveTurnToHistory(trimmed, mode, turn, activeSessionId);
        setActiveSessionId(persisted.sessionId);
        setInitialBlockStates({});
        initWebMcpSession(persisted.sessionId, {});
      } catch {
        // Non-fatal if IndexedDB is restricted in private mode
      }
    } catch (err) {
      setErrorMessage(
        isAppError(err) ? err.message : 'Unable to compose the requested interface.',
      );
      onSkinChange('neutral');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void executePrompt(prompt, inputMode);
  };

  const handleVoiceClick = () => {
    if (isListening) {
      stopSpeechRef.current?.();
      setIsListening(false);
      return;
    }
    setVoiceNotice(null);
    setVoiceModalOpen(true);
  };

  const handleAllowVoice = () => {
    setVoiceModalOpen(false);
    setInputMode('voice');
    setIsListening(true);
    stopSpeechRef.current = startVoiceCapture({
      onTranscript: (text) => {
        setPrompt(text);
      },
      onError: (message) => {
        setVoiceNotice(message);
        setIsListening(false);
      },
      onEnd: () => {
        setIsListening(false);
        stopSpeechRef.current = null;
      },
    });
  };

  const handleReset = () => {
    stopSpeechRef.current?.();
    setIsListening(false);
    setPrompt('');
    setInputMode('text');
    setResult(null);
    setActiveSessionId(null);
    setInitialBlockStates({});
    setSearchParams({});
    initWebMcpSession(null, {});
    setErrorMessage(null);
    setVoiceNotice(null);
    onSkinChange('neutral');
  };

  const isActive = Boolean(result || isLoading || errorMessage);

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-20 pt-4 sm:px-8">
      {!isActive ? (
        <div className="flex min-h-[calc(100vh-8.5rem)] flex-col items-center justify-center text-center">
          <ChameleonMascot state={mascotState} size={136} interactive className="mb-4" />

          <h1 className="font-display mb-4 max-w-2xl text-4xl font-extrabold leading-[1.08] sm:text-6xl">
            Your adaptive
            <br />
            web interface.
          </h1>

          <p
            className="mb-9 max-w-md text-base leading-relaxed sm:text-lg"
            style={{ color: 'var(--text-muted)' }}
          >
            Describe what you need by text or voice. Chameleon builds a live, interactive interface
            around it in seconds.
          </p>

          <form onSubmit={handleSubmit} className="w-full max-w-[620px]">
            <div
              className="flex items-center gap-2 rounded-full border p-2 pl-5 transition-shadow"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <input
                type="text"
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  setInputMode('text');
                }}
                placeholder="Ask for hotels, emergency steps, or a checklist..."
                aria-label="Describe what you need"
                className="min-h-[48px] flex-1 bg-transparent text-base outline-none"
                style={{ color: 'var(--text-main)' }}
              />
              <button
                type="button"
                onClick={handleVoiceClick}
                aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                aria-pressed={isListening}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors"
                style={{
                  backgroundColor: isListening ? 'var(--brand-soft)' : 'var(--surface-elevated)',
                  color: isListening ? 'var(--brand-primary)' : 'var(--text-muted)',
                }}
              >
                {isListening ? (
                  <MicOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Mic className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
              <button
                type="submit"
                disabled={!prompt.trim()}
                aria-label="Generate interface"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-35"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-on-primary)',
                }}
              >
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </form>

          {voiceNotice && (
            <p
              role="status"
              className="mt-4 max-w-[620px] rounded-full px-4 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                color: 'var(--status-warn)',
              }}
            >
              {voiceNotice}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {SAMPLE_PROMPTS.map(({ label, icon: Icon, prompt: sample }) => (
              <button
                key={label}
                type="button"
                title={sample}
                onClick={() => {
                  setPrompt(sample);
                  void executePrompt(sample, 'text');
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-medium transition-opacity hover:opacity-80"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--text-main)',
                }}
              >
                <Icon className="h-4 w-4" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <p className="mt-10 text-xs" style={{ color: 'var(--text-muted)' }}>
            Running in{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {activeConfig.provider === 'demo' ? 'Demo Mode' : `${activeConfig.provider} (BYOK)`}
            </strong>{' '}
            ·{' '}
            <Link to="/inspector" className="underline underline-offset-4 hover:opacity-80">
              Open Agentic Web (WWAW 0.3)
            </Link>
          </p>
        </div>
      ) : (
        <div className="space-y-6 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <ChameleonMascot state={mascotState} size={48} interactive className="shrink-0" />
            <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
              <div
                className="flex flex-1 items-center gap-2 rounded-full border p-1.5 pl-4"
                style={{
                  backgroundColor: 'var(--surface-card)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <input
                  type="text"
                  value={prompt}
                  onChange={(event) => {
                    setPrompt(event.target.value);
                    setInputMode('text');
                  }}
                  placeholder="Refine or enter a new request..."
                  aria-label="Refine or enter a new request"
                  className="min-h-[44px] flex-1 bg-transparent text-sm outline-none"
                  style={{ color: 'var(--text-main)' }}
                />
                <button
                  type="button"
                  onClick={handleVoiceClick}
                  aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                  style={{ color: isListening ? 'var(--brand-primary)' : 'var(--text-muted)' }}
                >
                  {isListening ? (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="submit"
                  disabled={!prompt.trim() || isLoading}
                  aria-label="Submit request"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-35"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--brand-on-primary)',
                  }}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
            <button
              type="button"
              onClick={handleReset}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-medium"
              style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-main)' }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New
            </button>
          </div>

          {voiceNotice && (
            <p
              role="status"
              className="rounded-2xl px-4 py-3 text-sm"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                color: 'var(--status-warn)',
              }}
            >
              {voiceNotice}
            </p>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                borderColor: 'var(--status-error)',
                color: 'var(--status-error)',
              }}
            >
              <div className="mb-3 flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Unable to generate interface</p>
                  <p className="text-sm opacity-90">{errorMessage}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void executePrompt(lastSubmittedPrompt || prompt, 'text')}
                  className="flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold"
                  style={{ borderColor: 'var(--status-error)', color: 'var(--status-error)' }}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => void executePrompt(lastSubmittedPrompt || prompt, 'text', true)}
                  className="flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
                >
                  Switch to Demo Mode
                </button>
              </div>
            </div>
          )}

          {isLoading && <UiComposerSkeleton />}

          {!isLoading && result && (
            <div className="space-y-4">
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  color: 'var(--text-main)',
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 font-semibold uppercase"
                    style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
                  >
                    {result.skin}
                  </span>
                  <span>
                    Provider: <strong>{result.providerUsed}</strong>
                  </span>
                  <span>
                    Agents: <strong>{result.steps.map((s) => s.agent).join(' -> ')}</strong>
                  </span>
                </div>
                <span className="font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {result.totalDurationMs} ms
                </span>
              </div>

              <h1 className="font-display text-2xl font-bold">{result.schema.session_title}</h1>

              <UiComposerView
                schema={result.schema}
                rejectedBlocks={result.rejectedBlocks}
                initialBlockStates={initialBlockStates}
              />

              <div className="pt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                {result.schema.sources.map((src) => (
                  <p key={`${src.name}-${src.mode}`}>
                    Source: <strong>{src.name}</strong> ({src.mode}) — {src.attribution}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <PermissionModal
        open={voiceModalOpen}
        supported={speechSupported}
        onAllow={handleAllowVoice}
        onCancel={() => setVoiceModalOpen(false)}
      />

      <PeerConsentModal request={peerRequest} onResolve={handleResolvePeerConsent} />
    </div>
  );
}
