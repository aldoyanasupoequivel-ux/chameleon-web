import type { WWAWManifest } from '../agent-runtime/agent-runtime.types.ts';

export type PeerConsentDecision = 'allow' | 'ask' | 'deny';

export interface PeerConsentRecord {
  origin: string;
  peerName: string;
  manifestUrl: string;
  decision: PeerConsentDecision;
  allowedTools: string[];
  updatedAt: string;
}

export interface PeerConsentRequest {
  origin: string;
  action: 'discover_manifest' | 'invoke_tool';
  toolName?: string;
  payloadSummary: string;
}

export type PeerConsentResolution = 'allow_once' | 'allow_always' | 'deny';

export interface PeerDiscoveryResult {
  origin: string;
  manifestUrl: string;
  manifest: WWAWManifest;
  durationMs: number;
}
