import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

describe('WWAW 0.3 Manifests and CORS (HU-01)', () => {
  it('publishes a valid agent-manifest.json with privacy-safe defaults', async () => {
    const raw = await readFile(path.join(ROOT, 'public/agent-manifest.json'), 'utf8');
    const manifest = JSON.parse(raw) as {
      manifest_version: string;
      site_name: string;
      require_user_consent: boolean;
      forward_visitor_credentials: boolean;
      networks: Array<{ name: string; front_man: string; hocon: string }>;
    };

    expect(manifest.manifest_version).toBe('0.3');
    expect(manifest.site_name).toBe('Chameleon Web');
    expect(manifest.require_user_consent).toBe(true);
    expect(manifest.forward_visitor_credentials).toBe(false);
    expect(manifest.networks.length).toBeGreaterThanOrEqual(1);
    expect(manifest.networks[0].front_man).toBe('chameleon_orchestrator');
  });

  it('publishes chameleon.network.json containing the declared front_man tool', async () => {
    const manifestRaw = await readFile(path.join(ROOT, 'public/agent-manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestRaw) as {
      networks: Array<{ front_man: string; hocon: string }>;
    };
    const netConfig = manifest.networks[0];
    const networkRaw = await readFile(path.join(ROOT, 'public', netConfig.hocon), 'utf8');
    const network = JSON.parse(networkRaw) as { tools: Array<{ name: string }> };

    const frontMan = network.tools.find((tool) => tool.name === netConfig.front_man);
    expect(frontMan).toBeDefined();
    expect(network.tools.length).toBeGreaterThanOrEqual(3);
  });

  it('configures CORS headers for manifest and network files', async () => {
    const headers = await readFile(path.join(ROOT, 'public/_headers'), 'utf8');
    expect(headers).toContain('/agent-manifest.json');
    expect(headers).toContain('/networks/*.json');
    expect(headers).toContain('Access-Control-Allow-Origin: *');
  });
});
