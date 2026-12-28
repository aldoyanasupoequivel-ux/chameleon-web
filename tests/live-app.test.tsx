import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractHtmlDocument,
  generateLiveApp,
  isRefinementPrompt,
} from '../src/modules/live-app/live-app.service.ts';
import { LiveAppCanvasView } from '../src/modules/live-app/LiveAppCanvas.view.tsx';

describe('Live Generative App Engine & DeepSeek Streaming (Sprint 4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('distinguishes brand-new topics from refinement instructions', () => {
    expect(isRefinementPrompt('fauna típica del Perú')).toBe(false);
    expect(isRefinementPrompt('calculadora de hipoteca')).toBe(false);
    expect(isRefinementPrompt('agrégale modo oscuro y botón exportar CSV')).toBe(true);
    expect(isRefinementPrompt('change colors to warm emerald and add a filter')).toBe(true);
  });

  it('strips markdown fences and extracts a clean HTML document', () => {
    const wrapped = 'Here is your app:\n```html\n<!DOCTYPE html><html><body><h1>Hi</h1></body></html>\n```';
    expect(extractHtmlDocument(wrapped)).toBe('<!DOCTYPE html><html><body><h1>Hi</h1></body></html>');
  });

  it('streams a live HTML interface from DeepSeek BYOK over SSE', async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"<!DOCTYPE html><html><body>"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"<h1>Live Pomodoro</h1><script>const a=1;</script></body></html>"}}]}\n\n',
      'data: [DONE]\n\n',
    ];

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const streamedUpdates: string[] = [];
    const result = await generateLiveApp(
      'Build a Pomodoro timer',
      {
        onPhase: () => {},
        onChunk: (partial) => streamedUpdates.push(partial),
      },
      {
        overrideConfig: {
          provider: 'deepseek',
          model: 'deepseek-chat',
          apiKey: 'sk-deepseek-test-key-12345',
        },
      },
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.deepseek.com/chat/completions',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(streamedUpdates.length).toBeGreaterThanOrEqual(2);
    expect(result.providerUsed).toBe('deepseek');
    expect(result.html).toContain('<h1>Live Pomodoro</h1>');
  });

  it('renders LiveAppCanvasView inside a strictly isolated sandboxed iframe without allow-same-origin', () => {
    render(
      <LiveAppCanvasView
        title="Test Live App"
        html="<!DOCTYPE html><html><body><h1>Isolated App</h1></body></html>"
        streamingHtml=""
        phase="ready"
        phaseDetail="Ready"
        isStreaming={false}
      />,
    );

    const iframe = screen.getByTitle('Test Live App');
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts allow-downloads allow-forms');
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-same-origin');
  });
});
