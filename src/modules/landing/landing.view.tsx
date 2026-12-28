import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowUp, Cpu, Mic, MicOff, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { ChameleonMascot } from '../../assets/ChameleonMascot.tsx';
import { isAppError } from '../../core/errors.ts';
import {
  getActiveRuntimeConfig,
  runAgentTurn,
  saveRuntimeConfig,
} from '../agent-runtime/agent-runtime.service.ts';
import type { RuntimeTurnResult } from '../agent-runtime/agent-runtime.types.ts';
import type { AdaptiveSkin, MascotState } from '../ui-composer/ui-schema.service.ts';
import { UiComposerSkeleton, UiComposerView } from '../ui-composer/ui-composer.view.tsx';
import { PermissionModal } from './PermissionModal.view.tsx';
import { isSpeechSupported, startVoiceCapture } from './speech.service.ts';

const SAMPLE_PROMPTS = [
  'Find hotels near the historic center of Ayacucho',
  'The first floor is flooded and there are loose electrical cables',
  'Checklist and cost estimate for a neighborhood store license',
];

interface LandingViewProps {
  onSkinChange: (skin: AdaptiveSkin) => void;
}

export function LandingView({ onSkinChange }: LandingViewProps) {
  const [prompt, setPrompt] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<RuntimeTurnResult | null>(null);
  const [lastSubmittedPrompt, setLastSubmittedPrompt] = useState('');
  const stopSpeechRef = useRef<(() => void) | null>(null);

  const activeConfig = getActiveRuntimeConfig();
  const speechSupported = isSpeechSupported();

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
      const override = forceDemo
        ? { provider: 'demo' as const, model: 'deterministic-v1', apiKey: '' }
        : undefined;
      if (forceDemo && override) {
        saveRuntimeConfig(override);
      }
      const turn = await runAgentTurn(trimmed, mode, override);
      setResult(turn);
      onSkinChange(turn.skin);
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
    setErrorMessage(null);
    setVoiceNotice(null);
    onSkinChange('neutral');
  };

  const isActive = Boolean(result || isLoading || errorMessage);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6">
      {!isActive ? (
        <div className="flex min-h-[calc(100vh-10rem)] flex-col items-center justify-center text-center">
          <ChameleonMascot state={mascotState} size={112} className="mb-5" />
          <h1 className="font-display mb-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Chameleon Web
          </h1>
          <p className="mb-8 max-w-xl text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Describe what you need in plain language or by voice. The interface adapts live around
            your request.
          </p>

          <form onSubmit={handleSubmit} className="w-full max-w-[720px]">
            <div
              className="flex items-center gap-2 rounded-2xl border p-2 shadow-sm transition-colors"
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
                placeholder="Ask for places, emergency guidance, or a step-by-step plan..."
                aria-label="Describe what you need"
                className="min-h-[48px] flex-1 bg-transparent px-3 text-base outline-none"
                style={{ color: 'var(--text-main)' }}
              />
              <button
                type="button"
                onClick={handleVoiceClick}
                aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                aria-pressed={isListening}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors"
                style={{
                  borderColor: isListening ? 'var(--brand-primary)' : 'var(--border-subtle)',
                  backgroundColor: isListening ? 'var(--brand-soft)' : 'transparent',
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
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-opacity disabled:opacity-40"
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
              className="mt-3 max-w-[720px] rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                borderColor: 'var(--status-warn)',
                color: 'var(--status-warn)',
              }}
            >
              {voiceNotice}
            </p>
          )}

          <div className="mt-6 flex max-w-[720px] flex-wrap justify-center gap-2">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setPrompt(sample);
                  void executePrompt(sample, 'text');
                }}
                className="min-h-[44px] rounded-full border px-4 text-xs font-medium transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--surface-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              Runtime:{' '}
              <strong style={{ color: 'var(--text-main)' }}>
                {activeConfig.provider === 'demo' ? 'Demo Mode (No Key)' : `${activeConfig.provider} (BYOK)`}
              </strong>
            </span>
            <Link to="/settings" className="underline underline-offset-4 hover:opacity-80">
              Connect BYOK key
            </Link>
            <Link to="/inspector" className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-80">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              WWAW Manifest
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <ChameleonMascot state={mascotState} size={48} className="shrink-0" />
            <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
              <div
                className="flex flex-1 items-center gap-2 rounded-2xl border p-1.5"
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
                  className="min-h-[44px] flex-1 bg-transparent px-3 text-sm outline-none"
                  style={{ color: 'var(--text-main)' }}
                />
                <button
                  type="button"
                  onClick={handleVoiceClick}
                  aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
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
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-40"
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
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-sm font-medium"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New
            </button>
          </div>

          {voiceNotice && (
            <p
              role="status"
              className="rounded-xl border px-4 py-3 text-sm"
              style={{
                backgroundColor: 'var(--status-warn-bg)',
                borderColor: 'var(--status-warn)',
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
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
                  style={{ borderColor: 'var(--status-error)', color: 'var(--status-error)' }}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => void executePrompt(lastSubmittedPrompt || prompt, 'text', true)}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--brand-soft)',
                  borderColor: 'var(--border-subtle)',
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

              <UiComposerView schema={result.schema} />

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
    </div>
  );
}
