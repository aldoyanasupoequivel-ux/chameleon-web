import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearTraces, emitTrace, getTraces, redactSecrets } from '../src/core/trace-bus.ts';
import {
  classifyIntentSkin,
  clearSessionCredentials,
  runAgentTurn,
} from '../src/modules/agent-runtime/agent-runtime.service.ts';
import { parseChameleonSchema } from '../src/modules/ui-composer/ui-schema.service.ts';

describe('Browser Multi-Agent Runtime & Zod Safety (HU-02)', () => {
  afterEach(() => {
    clearSessionCredentials();
    clearTraces();
    vi.restoreAllMocks();
  });

  it('classifies adaptive skins across emergency, explore, procedure, and neutral prompts', () => {
    expect(classifyIntentSkin('The first floor is flooded and cables are loose')).toBe('emergency');
    expect(classifyIntentSkin('Hoteles en la ciudad de Ayacucho')).toBe('explore');
    expect(classifyIntentSkin('License checklist and cost for a neighborhood store')).toBe('procedure');
    expect(classifyIntentSkin('Summarize a balanced morning routine')).toBe('neutral');
  });

  it('executes Demo Mode turns in under 2 seconds with validated blocks', async () => {
    const turn = await runAgentTurn('Hoteles cerca al centro de Ayacucho', 'text');
    expect(turn.providerUsed).toBe('demo');
    expect(turn.skin).toBe('explore');
    expect(turn.totalDurationMs).toBeLessThan(2000);
    expect(turn.schema.blocks.length).toBeGreaterThanOrEqual(2);
    expect(turn.steps.map((s) => s.agent)).toContain('chameleon_orchestrator');
  });

  it('rejects script tags and javascript: URLs in ChameleonUISchema', () => {
    const unsafe = {
      schema_version: '1.0',
      session_title: '<script>alert(1)</script>',
      skin: 'explore',
      mascot_state: 'ready',
      sources: [],
      blocks: [
        {
          id: 'b1',
          type: 'place_grid',
          title: 'Unsafe',
          props: {
            items: [
              {
                id: 'p1',
                name: 'Place',
                address: 'Main St',
                photo_url: 'javascript:alert(1)',
                rating: null,
                review_count: null,
                phone: null,
                source_label: 'test',
              },
            ],
          },
        },
      ],
    };

    const result = parseChameleonSchema(unsafe);
    expect(result.success).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('maps BYOK HTTP 401 and 429 responses to typed AppError without exposing secrets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })),
    );

    const fakeKey = 'sk-testsecretvalue1234567890';
    await expect(
      runAgentTurn('Plan a study schedule', 'text', {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: fakeKey,
      }),
    ).rejects.toMatchObject({
      code: 'PROVIDER_AUTH_ERROR',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'rate limit' }), { status: 429 })),
    );

    await expect(
      runAgentTurn('Plan a study schedule', 'text', {
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: fakeKey,
      }),
    ).rejects.toMatchObject({
      code: 'RATE_LIMIT',
    });

    const redacted = redactSecrets(`Bearer ${fakeKey} key=AIzaSyExampleSecretValue123456`);
    expect(redacted).not.toContain(fakeKey);
    expect(redacted).not.toContain('AIzaSyExampleSecretValue123456');

    emitTrace('test', `Authorization: Bearer ${fakeKey}`, 'warn');
    expect(getTraces()[0]?.message).not.toContain(fakeKey);
  });
});
