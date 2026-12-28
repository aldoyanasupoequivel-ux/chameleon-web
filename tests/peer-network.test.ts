import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearAllPeerConsents,
  discoverPeerManifest,
  getPeerConsent,
  revokePeerConsent,
} from '../src/modules/peer-network/peer-network.service.ts';

const MOCK_PEER_MANIFEST = {
  manifest_version: '0.3',
  site_name: 'Partner Agent Site',
  description: 'Sample WWAW peer',
  llm_router: { default_provider: 'client_side_byok', default_fallback: 'demo', supported_providers: ['demo'] },
  peer_policy: 'restricted',
  require_user_consent: true,
  forward_visitor_credentials: false,
  allowed_peers: [],
  networks: [
    {
      name: 'partner_core',
      description: 'Partner front agent',
      front_man: 'partner_front',
      hocon: 'networks/partner.network.json',
      capabilities: ['search'],
    },
  ],
};

describe('WWAW Peer Network & Explicit Consent (HU-03)', () => {
  afterEach(() => {
    clearAllPeerConsents();
    vi.restoreAllMocks();
  });

  it('blocks fetch completely when the visitor denies consent', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(
      discoverPeerManifest('https://peer.example.org', async () => 'deny'),
    ).rejects.toMatchObject({ code: 'PEER_DENIED' });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getPeerConsent('https://peer.example.org')?.decision).toBe('deny');
  });

  it('fetches manifest with credentials omitted and zero BYOK headers after allow_always consent', async () => {
    const fetchSpy = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify(MOCK_PEER_MANIFEST), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const promptSpy = vi.fn(async () => 'allow_always' as const);
    const result = await discoverPeerManifest('https://peer.example.org/some/path', promptSpy);

    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(result.manifest.site_name).toBe('Partner Agent Site');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://peer.example.org/agent-manifest.json');
    expect(init.credentials).toBe('omit');
    expect(init.mode).toBe('cors');
    expect(JSON.stringify(init.headers)).not.toContain('Authorization');

    // Second call uses stored allow policy without re-prompting
    await discoverPeerManifest('https://peer.example.org', promptSpy);
    expect(promptSpy).toHaveBeenCalledTimes(1);

    // Revoking restores prompt requirement
    revokePeerConsent('https://peer.example.org');
    expect(getPeerConsent('https://peer.example.org')).toBeUndefined();
  });

  it('maps cross-origin fetch failures cleanly to CORS_BLOCKED', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(
      discoverPeerManifest('https://blocked-peer.example.org', async () => 'allow_once'),
    ).rejects.toMatchObject({ code: 'CORS_BLOCKED' });
  });
});
