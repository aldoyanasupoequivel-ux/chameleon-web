import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUp,
  Compass,
  KeyRound,
  ListChecks,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Siren,
  Sparkles,
} from 'lucide-react';
import { ChameleonMascot } from '../../assets/ChameleonMascot.tsx';
import { isAppError } from '../../core/errors.ts';
import {
  getActiveRuntimeConfig,
  PROVIDER_CATALOG,
  saveRuntimeConfig,
} from '../agent-runtime/agent-runtime.service.ts';
import type { LlmProviderId } from '../agent-runtime/agent-runtime.types.ts';
import { getSessionWithTurns, saveTurnToHistory } from '../history/history.service.ts';
import {
  generateLiveApp,
  isRefinementPrompt,
  type GenerationPhase,
  type LiveAppGenerationResult,
} from '../live-app/live-app.service.ts';
import { LiveAppCanvasView } from '../live-app/LiveAppCanvas.view.tsx';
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
import { PermissionModal } from './PermissionModal.view.tsx';
import { isSpeechSupported, startVoiceCapture } from './speech.service.ts';

const SAMPLE_PROMPTS = [
  {
    label: 'Visual explorer',
    icon: Compass,
    prompt: 'Interactive visual guide to the solar system planets with comparison sliders and quiz',
  },
  {
    label: 'Urgent help',
    icon: Siren,
    prompt: 'Emergency home flood and electrical safety response console with checklist and timer',
  },
  {
    label: 'Smart planner',
    icon: ListChecks,
    prompt: 'Interactive project budget calculator and milestone tracker with CSV export',
  },
];

interface LandingViewProps {
  onSkinChange: (skin: AdaptiveSkin) => void;
}

export function LandingView({ onSkinChange }: LandingViewProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [prompt, setPrompt] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [isStreaming, setIsStreaming] = useState(false);
  const [phase, setPhase] = useState<GenerationPhase>('analyzing');
  const [phaseDetail, setPhaseDetail] = useState('');
  const [streamingHtml, setStreamingHtml] = useState('');
  const [liveResult, setLiveResult] = useState<LiveAppGenerationResult | null>(null);
  const [refineMode, setRefineMode] = useState<'auto' | 'refine' | 'fresh'>('auto');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [peerRequest, setPeerRequest] = useState<PeerConsentRequest | null>(null);
  const peerResolverRef = useRef<((res: PeerConsentResolution) => void) | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsApiKey, setNeedsApiKey] = useState(false);
  const [quickProvider, setQuickProvider] = useState<LlmProviderId>('deepseek');
  const [quickApiKey, setQuickApiKey] = useState('');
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
      const savedHtml =
        typeof latest.component_state?.live_html === 'string'
          ? latest.component_state.live_html
          : '';
      if (!savedHtml) return;
      setActiveSessionId(saved.session.id);
      setPrompt('');
      setLiveResult({
        title: saved.session.title,
        html: savedHtml,
        skin: latest.intent_skin,
        providerUsed: 'demo',
        durationMs: 1,
        sourceSummary: saved.session.source_summary,
        charCount: savedHtml.length,
      });
      setPhase('ready');
      onSkinChange(latest.intent_skin);
    };
    void restore();
    return () => {
      active = false;
    };
  }, [searchParams, onSkinChange]);

  useEffect(() => {
    return () => {
      stopSpeechRef.current?.();
    };
  }, []);

  const mascotState: MascotState = isListening
    ? 'listening'
    : isStreaming
      ? 'thinking'
      : errorMessage
        ? 'fallback'
        : liveResult
          ? liveResult.skin === 'emergency'
            ? 'emergency'
            : 'ready'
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
    setNeedsApiKey(false);
    setVoiceNotice(null);
    setStreamingHtml('');
    setIsStreaming(true);
    setPhase('analyzing');
    setPhaseDetail('Analyzing request...');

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
              : 'Peer connection skipped. Continuing locally.',
          );
        }
      }

      const override = forceDemo
        ? { provider: 'demo' as const, model: 'deterministic-v1', apiKey: '' }
        : undefined;
      if (forceDemo && override) {
        saveRuntimeConfig(override);
      }

      const shouldRefine =
        Boolean(liveResult?.html) &&
        (refineMode === 'refine' || (refineMode === 'auto' && isRefinementPrompt(trimmed)));

      if (!shouldRefine) {
        setLiveResult(null);
        setActiveSessionId(null);
      }

      const generated = await generateLiveApp(
        trimmed,
        {
          onPhase: (nextPhase, detail) => {
            setPhase(nextPhase);
            setPhaseDetail(detail);
          },
          onChunk: (partial) => {
            setStreamingHtml(partial);
          },
        },
        {
          previousHtml: shouldRefine ? liveResult?.html ?? null : null,
          overrideConfig: override,
          peerDiscovery,
        },
      );

      setLiveResult(generated);
      setPrompt('');
      onSkinChange(generated.skin);

      try {
        const persisted = await saveTurnToHistory(
          trimmed,
          mode,
          {
            skin: generated.skin,
            providerUsed: generated.providerUsed,
            totalDurationMs: generated.durationMs,
            steps: [
              {
                agent: 'chameleon_orchestrator',
                role: 'front_man',
                durationMs: generated.durationMs,
                summary: `Built live sandboxed app (${generated.charCount} chars)`,
              },
            ],
            schema: {
              schema_version: '1.0',
              session_title: generated.title,
              skin: generated.skin,
              mascot_state: generated.skin === 'emergency' ? 'emergency' : 'ready',
              sources: [
                {
                  name: generated.sourceSummary,
                  mode: generated.providerUsed === 'demo' ? 'demo' : 'byok',
                  attribution: 'Generated live inside isolated sandbox',
                },
              ],
              blocks: [
                {
                  id: 'live_app_meta',
                  type: 'summary_card',
                  title: generated.title,
                  props: {
                    headline: 'Live generated application stored locally in IndexedDB',
                    points: [`Provider: ${generated.providerUsed}`, `Size: ${generated.charCount} chars`],
                  },
                },
              ],
            },
          },
          activeSessionId,
          { live_html: generated.html },
        );
        setActiveSessionId(persisted.sessionId);
      } catch {
        // Non-fatal if IndexedDB is restricted
      }
    } catch (err) {
      if (isAppError(err) && err.code === 'PROVIDER_AUTH_ERROR') {
        setNeedsApiKey(true);
      }
      setErrorMessage(
        isAppError(err) ? err.message : 'Unable to build the requested live interface.',
      );
    } finally {
      setIsStreaming(false);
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

  const handleQuickConnectSubmit = (event: FormEvent) => {
    event.preventDefault();
    const key = quickApiKey.trim();
    if (!key) return;
    const desc = PROVIDER_CATALOG.find((p) => p.id === quickProvider) ?? PROVIDER_CATALOG[1];
    saveRuntimeConfig({ provider: desc.id, model: desc.defaultModel, apiKey: key }, true);
    setQuickApiKey('');
    setNeedsApiKey(false);
    void executePrompt(lastSubmittedPrompt || prompt, 'text');
  };

  const handleReset = () => {
    stopSpeechRef.current?.();
    setIsListening(false);
    setPrompt('');
    setInputMode('text');
    setLiveResult(null);
    setStreamingHtml('');
    setActiveSessionId(null);
    setSearchParams({});
    setErrorMessage(null);
    setNeedsApiKey(false);
    setVoiceNotice(null);
    onSkinChange('neutral');
  };

  const isActive = Boolean(liveResult || isStreaming || errorMessage);

  return (
    <div
      className={`mx-auto w-full px-4 pb-16 pt-4 sm:px-6 ${isActive ? 'max-w-7xl' : 'max-w-5xl'}`}
    >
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
            Describe anything by text or voice. Chameleon builds a live, working web app around your
            request in real time.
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
                placeholder="Ask for any tool, calculator, explorer, or interactive guide..."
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
              {activeConfig.provider === 'demo'
                ? 'Demo Mode (4 live showcases)'
                : `${activeConfig.provider} (${activeConfig.model})`}
            </strong>{' '}
            ·{' '}
            <Link to="/settings" className="underline underline-offset-4 hover:opacity-80">
              {activeConfig.provider === 'demo' ? 'Connect DeepSeek / Gemini / OpenAI' : 'Change API'}
            </Link>
          </p>
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <ChameleonMascot state={mascotState} size={46} interactive className="shrink-0" />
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
                  placeholder="Ask for something new, or say 'add dark mode / filter' to refine this app..."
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
                  disabled={!prompt.trim() || isStreaming}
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
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRefineMode((prev) => (prev === 'refine' ? 'fresh' : 'refine'))}
                title="Toggle whether the next prompt edits the current app or builds a brand new one"
                className="min-h-[44px] rounded-full border px-3.5 text-xs font-semibold"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: refineMode === 'refine' ? 'var(--brand-soft)' : 'var(--surface-card)',
                  color: 'var(--text-main)',
                }}
              >
                {refineMode === 'refine' ? 'Mode: Edit current' : refineMode === 'fresh' ? 'Mode: New app' : 'Mode: Auto'}
              </button>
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
          </div>

          {activeConfig.provider === 'demo' && !isStreaming && liveResult && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs"
              style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--text-main)' }} aria-hidden="true" />
                Showing a local Demo showcase. Connect your DeepSeek, Gemini, or OpenAI key to build
                any custom app live.
              </span>
              <Link
                to="/settings"
                className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-4"
                style={{ color: 'var(--text-main)' }}
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Connect API
              </Link>
            </div>
          )}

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
              className="rounded-3xl border p-6"
              style={{
                backgroundColor: needsApiKey ? 'var(--surface-card)' : 'var(--status-error-bg)',
                borderColor: needsApiKey ? 'var(--border-strong)' : 'var(--status-error)',
                color: needsApiKey ? 'var(--text-main)' : 'var(--status-error)',
                boxShadow: needsApiKey ? 'var(--shadow-card)' : 'none',
              }}
            >
              <div className="mb-4 flex items-start gap-3">
                {needsApiKey ? (
                  <KeyRound className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p className="font-semibold">
                    {needsApiKey
                      ? 'Connect an AI API key to build this custom app live'
                      : 'Unable to build live interface'}
                  </p>
                  <p className="mt-0.5 text-sm" style={{ color: needsApiKey ? 'var(--text-muted)' : 'inherit' }}>
                    {errorMessage}
                  </p>
                </div>
              </div>

              {needsApiKey ? (
                <form onSubmit={handleQuickConnectSubmit} className="flex flex-wrap items-center gap-2">
                  <select
                    value={quickProvider}
                    onChange={(e) => setQuickProvider(e.target.value as LlmProviderId)}
                    aria-label="Select AI provider"
                    className="min-h-[44px] rounded-full border px-4 text-sm font-medium"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--surface-elevated)',
                      color: 'var(--text-main)',
                    }}
                  >
                    <option value="deepseek">DeepSeek (deepseek-chat)</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="openrouter">OpenRouter</option>
                  </select>
                  <input
                    type="password"
                    value={quickApiKey}
                    onChange={(e) => setQuickApiKey(e.target.value)}
                    placeholder="Paste your API key (saved locally in your browser)"
                    aria-label="Paste your API key"
                    autoComplete="off"
                    className="min-h-[44px] min-w-[240px] flex-1 rounded-full border px-4 font-mono text-sm"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--surface-elevated)',
                      color: 'var(--text-main)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!quickApiKey.trim()}
                    className="min-h-[44px] rounded-full px-5 text-sm font-semibold disabled:opacity-40"
                    style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
                  >
                    Connect &amp; Build Now
                  </button>
                </form>
              ) : (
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
              )}
            </div>
          )}

          {(isStreaming || liveResult) && (
            <LiveAppCanvasView
              title={liveResult?.title || lastSubmittedPrompt || 'Chameleon Live App'}
              html={liveResult?.html || ''}
              streamingHtml={streamingHtml}
              phase={phase}
              phaseDetail={phaseDetail}
              isStreaming={isStreaming}
            />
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
