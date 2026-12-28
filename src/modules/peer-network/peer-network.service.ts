import { AppError } from '../../core/errors.ts';
import { emitTrace } from '../../core/trace-bus.ts';
import type { WWAWManifest } from '../agent-runtime/agent-runtime.types.ts';
import type {
  PeerConsentDecision,
  PeerConsentRecord,
  PeerConsentRequest,
  PeerConsentResolution,
  PeerDiscoveryResult,
} from './peer-network.types.ts';

const PEER_CONSENT_STORAGE_KEY = 'chameleon_web_peer_consents_v1';
const PEER_TIMEOUT_MS = 10_000;

export type ConsentPromptHandler = (request: PeerConsentRequest) => Promise<PeerConsentResolution>;

export function normalizePeerOrigin(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Invalid peer URL. Provide a valid https:// origin.');
  }

  const isLocalDev =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isLocalDev) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Peer sites must use HTTPS (http:// is allowed only for localhost development).',
    );
  }
  return parsed.origin;
}

export function extractPeerUrlFromPrompt(prompt: string): string | null {
  const match = prompt.match(/https?:\/\/[^\s"'<>]+/i);
  if (!match) return null;
  try {
    return normalizePeerOrigin(match[0]);
  } catch {
    return null;
  }
}

export function listPeerConsents(): PeerConsentRecord[] {
  if (typeof window === 'undefined' || !window.sessionStorage) return [];
  try {
    const raw = window.sessionStorage.getItem(PEER_CONSENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PeerConsentRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePeerConsents(records: PeerConsentRecord[]): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  window.sessionStorage.setItem(PEER_CONSENT_STORAGE_KEY, JSON.stringify(records));
}

export function getPeerConsent(origin: string): PeerConsentRecord | undefined {
  return listPeerConsents().find((record) => record.origin === origin);
}

export function setPeerConsentDecision(
  origin: string,
  decision: PeerConsentDecision,
  peerName?: string,
  toolName?: string,
): PeerConsentRecord {
  const normalized = normalizePeerOrigin(origin);
  const existing = listPeerConsents();
  const prev = existing.find((item) => item.origin === normalized);
  const allowedTools = new Set<string>(prev?.allowedTools ?? []);
  if (toolName && decision === 'allow') {
    allowedTools.add(toolName);
  }

  const updated: PeerConsentRecord = {
    origin: normalized,
    peerName: peerName || prev?.peerName || new URL(normalized).hostname,
    manifestUrl: `${normalized}/agent-manifest.json`,
    decision,
    allowedTools: [...allowedTools],
    updatedAt: new Date().toISOString(),
  };

  const next = [updated, ...existing.filter((item) => item.origin !== normalized)];
  savePeerConsents(next);
  emitTrace('peer-network', `Updated peer policy for ${normalized} to "${decision}".`, 'info', {
    origin: normalized,
    decision,
  });
  return updated;
}

export function revokePeerConsent(origin: string): void {
  const next = listPeerConsents().filter((item) => item.origin !== origin);
  savePeerConsents(next);
  emitTrace('peer-network', `Revoked stored consent for ${origin}.`, 'info', { origin });
}

export function clearAllPeerConsents(): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  window.sessionStorage.removeItem(PEER_CONSENT_STORAGE_KEY);
  emitTrace('peer-network', 'Cleared all stored peer consent records.', 'info');
}

async function ensurePeerPermission(
  request: PeerConsentRequest,
  promptUser?: ConsentPromptHandler,
): Promise<void> {
  const existing = getPeerConsent(request.origin);

  if (existing?.decision === 'deny') {
    emitTrace('peer-network', `Blocked call to ${request.origin} per stored deny policy.`, 'warn', {
      origin: request.origin,
    });
    throw new AppError(
      'PEER_DENIED',
      `Access to peer site ${request.origin} is blocked by your local peer policy. You can change this in Settings.`,
    );
  }

  if (existing?.decision === 'allow') {
    return;
  }

  if (!promptUser) {
    throw new AppError(
      'PEER_DENIED',
      `Explicit user consent is required before contacting peer site ${request.origin}.`,
    );
  }

  const resolution = await promptUser(request);
  if (resolution === 'deny') {
    setPeerConsentDecision(request.origin, 'deny');
    throw new AppError('PEER_DENIED', `You declined the connection to peer site ${request.origin}.`);
  }

  if (resolution === 'allow_always') {
    setPeerConsentDecision(request.origin, 'allow', undefined, request.toolName);
  } else {
    emitTrace('peer-network', `Visitor granted one-time consent for ${request.origin}.`, 'info', {
      origin: request.origin,
      action: request.action,
    });
  }
}

async function safePeerFetch(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), PEER_TIMEOUT_MS);
  try {
    // Strictly omit cookies/credentials and never attach visitor BYOK headers.
    return await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError('TIMEOUT', `Peer site timed out after ${PEER_TIMEOUT_MS / 1000}s.`);
    }
    throw new AppError(
      'CORS_BLOCKED',
      `Unable to reach peer site (${url}). The remote origin may be offline or blocking CORS.`,
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function discoverPeerManifest(
  rawOriginUrl: string,
  promptUser?: ConsentPromptHandler,
): Promise<PeerDiscoveryResult> {
  const origin = normalizePeerOrigin(rawOriginUrl);
  const manifestUrl = `${origin}/agent-manifest.json`;

  await ensurePeerPermission(
    {
      origin,
      action: 'discover_manifest',
      payloadSummary: 'GET /agent-manifest.json (no personal data or API keys sent)',
    },
    promptUser,
  );

  const startedAt = performance.now();
  const response = await safePeerFetch(manifestUrl);
  if (!response.ok) {
    throw new AppError(
      'CORS_BLOCKED',
      `Peer site ${origin} returned HTTP ${response.status} for /agent-manifest.json.`,
    );
  }

  let manifest: WWAWManifest;
  try {
    manifest = (await response.json()) as WWAWManifest;
  } catch {
    throw new AppError(
      'VALIDATION_ERROR',
      `Peer site ${origin} did not return valid JSON at /agent-manifest.json.`,
    );
  }

  if (!manifest || !Array.isArray(manifest.networks)) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Peer manifest at ${origin} is missing the required WWAW "networks" array.`,
    );
  }

  const existing = getPeerConsent(origin);
  if (existing?.decision === 'allow') {
    setPeerConsentDecision(origin, 'allow', manifest.site_name || origin);
  }

  const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
  emitTrace('peer-network', `Discovered WWAW peer "${manifest.site_name || origin}".`, 'info', {
    origin,
    networks: manifest.networks.length,
    durationMs,
  });

  return {
    origin,
    manifestUrl,
    manifest,
    durationMs,
  };
}
