import { AppError, toAppError } from '../../core/errors.ts';
import { emitTrace } from '../../core/trace-bus.ts';
import {
  classifyIntentSkin,
  getActiveRuntimeConfig,
} from '../agent-runtime/agent-runtime.service.ts';
import type { LlmProviderId, RuntimeConfig } from '../agent-runtime/agent-runtime.types.ts';
import { lookupPlacesDual } from '../data-connectors/places.service.ts';
import type { PeerDiscoveryResult } from '../peer-network/peer-network.types.ts';
import type { AdaptiveSkin } from '../ui-composer/ui-schema.service.ts';
import { buildDemoLiveAppHtml } from './demo-apps.service.ts';

export type GenerationPhase = 'analyzing' | 'fetching_data' | 'streaming' | 'ready';

export interface LiveAppGenerationResult {
  title: string;
  html: string;
  skin: AdaptiveSkin;
  providerUsed: LlmProviderId;
  durationMs: number;
  sourceSummary: string;
  charCount: number;
}

export interface LiveAppStreamCallbacks {
  onPhase: (phase: GenerationPhase, detail: string) => void;
  onChunk: (partialHtml: string) => void;
}

const STREAM_TIMEOUT_MS = 90_000;

export function extractHtmlDocument(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const doctypeIndex = candidate.search(/<!doctype\s+html|<html\b/i);
  if (doctypeIndex > 0) {
    return candidate.slice(doctypeIndex).trim();
  }
  return candidate;
}

function buildLiveBuilderSystemPrompt(
  skin: AdaptiveSkin,
  contextNote: string,
): string {
  return [
    'You are Chameleon Web, a world-class Generative UI engineer.',
    'Your job is to generate a SINGLE, complete, self-contained, 100% functional HTML5 web application (<!DOCTYPE html>...</html>) tailored specifically to the user request.',
    'Rules:',
    '1. Output ONLY raw HTML starting with <!DOCTYPE html> and ending with </html>. Do NOT wrap in markdown code fences or explanations.',
    '2. Write all CSS inside <style> and all interactive JavaScript inside <script>. Zero external npm imports; use clean modern vanilla JS, SVG icons (zero emojis), and responsive CSS Grid/Flexbox.',
    '3. Make the application genuinely interactive and 100% working: live calculations, filters, tabs, timers, charts (SVG/Canvas), forms, state updates, or CSV/JSON export when relevant.',
    '4. Visual style: clean, airy minimalism (pure white #ffffff canvas, soft #f5f5f4 surfaces, #18181b crisp ink, rounded-2xl cards, pill buttons, generous spacing, high WCAG AA contrast).',
    skin === 'emergency'
      ? '5. URGENCY MODE: Use high-contrast red (#dc2626) alert banner at top, large >= 52px action buttons, immediate numbered steps, and tel: links.'
      : '5. Match the user language automatically (if the user writes in Spanish, build the entire UI in Spanish; if in English, build in English).',
    contextNote ? `6. LIVE DATA CONTEXT TO USE DIRECTLY IN THE APP:\n${contextNote}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function getOpenAiCompatibleEndpoint(provider: LlmProviderId): string {
  if (provider === 'deepseek') return 'https://api.deepseek.com/chat/completions';
  if (provider === 'openrouter') return 'https://openrouter.ai/api/v1/chat/completions';
  return 'https://api.openai.com/v1/chat/completions';
}

function mapHttpError(status: number, provider: LlmProviderId): AppError {
  if (status === 401 || status === 403) {
    return new AppError(
      'PROVIDER_AUTH_ERROR',
      `Authentication failed for ${provider} (HTTP ${status}). Verify your API key in Connect API.`,
    );
  }
  if (status === 429) {
    return new AppError(
      'RATE_LIMIT',
      `Rate limit or insufficient balance on ${provider} (HTTP 429). Check quota or switch to Demo Mode.`,
    );
  }
  return new AppError('VALIDATION_ERROR', `${provider} returned HTTP ${status}.`);
}

async function streamOpenAiCompatible(
  config: RuntimeConfig,
  systemPrompt: string,
  userPrompt: string,
  previousHtml: string | null,
  onChunk: (partial: string) => void,
): Promise<string> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];
  if (previousHtml) {
    messages.push({
      role: 'user',
      content: `Current working HTML application:\n${previousHtml.slice(0, 18000)}\n\nModify and return the complete updated HTML document applying this change:\n${userPrompt}`,
    });
  } else {
    messages.push({ role: 'user', content: userPrompt });
  }

  let response: Response;
  try {
    response = await fetch(getOpenAiCompatibleEndpoint(config.provider), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        stream: true,
        temperature: 0.4,
        messages,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    globalThis.clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError('TIMEOUT', `${config.provider} timed out while building the interface.`);
    }
    throw new AppError(
      'CORS_BLOCKED',
      `Network or CORS error connecting to ${config.provider}. Verify connectivity or try another provider.`,
    );
  }

  if (!response.ok) {
    globalThis.clearTimeout(timer);
    throw mapHttpError(response.status, config.provider);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    globalThis.clearTimeout(timer);
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content ?? '';
    onChunk(text);
    return text;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            onChunk(fullText);
          }
        } catch {
          // Ignore partial keepalive JSON lines
        }
      }
    }
  } finally {
    globalThis.clearTimeout(timer);
  }

  return fullText;
}

async function streamGemini(
  config: RuntimeConfig,
  systemPrompt: string,
  userPrompt: string,
  previousHtml: string | null,
  onChunk: (partial: string) => void,
): Promise<string> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
  const fullPrompt = previousHtml
    ? `${systemPrompt}\n\nCurrent HTML app:\n${previousHtml.slice(0, 18000)}\n\nApply this update and return the full HTML:\n${userPrompt}`
    : `${systemPrompt}\n\nUser request:\n${userPrompt}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.apiKey)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
      }),
      signal: controller.signal,
    });
  } catch (err) {
    globalThis.clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError('TIMEOUT', 'Gemini timed out while building the interface.');
    }
    throw new AppError('CORS_BLOCKED', 'Network error connecting to Gemini.');
  }

  if (!response.ok) {
    globalThis.clearTimeout(timer);
    throw mapHttpError(response.status, 'gemini');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    globalThis.clearTimeout(timer);
    return '';
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        try {
          const parsed = JSON.parse(payload) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const delta = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (delta) {
            fullText += delta;
            onChunk(fullText);
          }
        } catch {
          // Ignore partial lines
        }
      }
    }
  } finally {
    globalThis.clearTimeout(timer);
  }

  return fullText;
}

async function simulateProgressiveStream(
  html: string,
  onChunk: (partial: string) => void,
): Promise<void> {
  const steps = 10;
  const chunkSize = Math.max(120, Math.ceil(html.length / steps));
  for (let i = chunkSize; i < html.length; i += chunkSize) {
    onChunk(html.slice(0, i));
    await new Promise((resolve) => globalThis.setTimeout(resolve, 45));
  }
  onChunk(html);
}

export async function generateLiveApp(
  prompt: string,
  callbacks: LiveAppStreamCallbacks,
  options?: {
    previousHtml?: string | null;
    overrideConfig?: RuntimeConfig;
    peerDiscovery?: PeerDiscoveryResult | null;
  },
): Promise<LiveAppGenerationResult> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new AppError('VALIDATION_ERROR', 'Please enter a request before generating.');
  }

  const config = options?.overrideConfig ?? getActiveRuntimeConfig();
  const startedAt = performance.now();

  try {
    callbacks.onPhase('analyzing', 'Classifying intent and interface requirements...');
    const skin = options?.peerDiscovery ? 'explore' : classifyIntentSkin(cleanPrompt);
    emitTrace('live-app-engine', `Starting live app build (skin="${skin}", provider="${config.provider}").`, 'info', {
      skin,
      provider: config.provider,
      isIteration: Boolean(options?.previousHtml),
    });

    let contextNote = '';
    let sourceSummary = config.provider === 'demo' ? 'Demo Showcase' : `${config.provider} (${config.model})`;
    let livePlaces = [] as Awaited<ReturnType<typeof lookupPlacesDual>>['places'];

    if (options?.peerDiscovery) {
      contextNote = `Peer WWAW site discovered with visitor consent:\n${JSON.stringify(options.peerDiscovery.manifest, null, 2).slice(0, 4000)}`;
      sourceSummary = `Peer: ${options.peerDiscovery.manifest.site_name || options.peerDiscovery.origin}`;
    } else if (skin === 'explore') {
      callbacks.onPhase('fetching_data', 'Fetching live place data from OpenStreetMap...');
      const lookup = await lookupPlacesDual(cleanPrompt);
      livePlaces = lookup.places;
      contextNote = `Real places retrieved from ${lookup.sourceName} (${lookup.attribution}):\n${JSON.stringify(lookup.places.slice(0, 8))}`;
      sourceSummary = `${sourceSummary} + ${lookup.sourceName}`;
    }

    callbacks.onPhase(
      'streaming',
      config.provider === 'demo'
        ? 'Assembling live interactive showcase...'
        : `Streaming live interface from ${config.provider} (${config.model})...`,
    );

    let rawHtml = '';
    if (config.provider === 'demo') {
      rawHtml = buildDemoLiveAppHtml(cleanPrompt, skin, livePlaces);
      await simulateProgressiveStream(rawHtml, callbacks.onChunk);
    } else if (config.provider === 'webllm') {
      throw new AppError(
        'UNSUPPORTED_CAPABILITY',
        'WebLLM local weights are not bundled yet. Select DeepSeek, Gemini, OpenAI, OpenRouter, or Demo Mode.',
      );
    } else {
      if (!config.apiKey.trim()) {
        throw new AppError(
          'PROVIDER_AUTH_ERROR',
          `No API key configured for ${config.provider}. Paste your key in Connect API.`,
        );
      }
      const systemPrompt = buildLiveBuilderSystemPrompt(skin, contextNote);
      rawHtml =
        config.provider === 'gemini'
          ? await streamGemini(config, systemPrompt, cleanPrompt, options?.previousHtml ?? null, callbacks.onChunk)
          : await streamOpenAiCompatible(config, systemPrompt, cleanPrompt, options?.previousHtml ?? null, callbacks.onChunk);
    }

    const html = extractHtmlDocument(rawHtml);
    if (!html || html.length < 40) {
      throw new AppError('VALIDATION_ERROR', 'The provider returned an empty HTML interface.');
    }

    const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
    callbacks.onPhase('ready', `Live interface ready in ${(durationMs / 1000).toFixed(1)}s.`);
    emitTrace('live-app-engine', `Live app built (${html.length} chars) in ${durationMs} ms.`, 'info', {
      provider: config.provider,
      chars: html.length,
      durationMs,
    });

    return {
      title: cleanPrompt.slice(0, 100),
      html,
      skin,
      providerUsed: config.provider,
      durationMs,
      sourceSummary,
      charCount: html.length,
    };
  } catch (err) {
    const appError = toAppError(err);
    emitTrace('live-app-engine', appError.message, 'error', {
      code: appError.code,
      provider: config.provider,
    });
    throw appError;
  }
}
