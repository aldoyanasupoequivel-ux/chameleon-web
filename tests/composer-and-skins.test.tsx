import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getContrastRatio } from '../src/core/theme.service.ts';
import { orderBlocksForSkin, UiComposerView } from '../src/modules/ui-composer/ui-composer.view.tsx';
import {
  parseChameleonSchemaResilient,
  type ChameleonUISchemaType,
} from '../src/modules/ui-composer/ui-schema.service.ts';

describe('Resilient Zod Composer & Adaptive Skins (HU-05, HU-06)', () => {
  it('filters a single unsafe block while preserving valid sibling blocks', () => {
    const mixedPayload = {
      schema_version: '1.0',
      session_title: 'Mixed Safety Payload',
      skin: 'procedure',
      mascot_state: 'ready',
      sources: [],
      blocks: [
        {
          id: 'bad_block',
          type: 'summary_card',
          title: '<script>alert(1)</script>',
          props: {
            headline: 'Malicious',
            points: ['Bad'],
          },
        },
        {
          id: 'good_block',
          type: 'summary_card',
          title: 'Safe Sibling Block',
          props: {
            headline: 'This block passed Zod validation',
            points: ['Remains rendered even when another block is filtered'],
          },
        },
      ],
    };

    const result = parseChameleonSchemaResilient(mixedPayload);
    expect(result.success).toBe(true);
    expect(result.data?.blocks).toHaveLength(1);
    expect(result.data?.blocks[0].id).toBe('good_block');
    expect(result.rejectedBlocks).toHaveLength(1);
    expect(result.rejectedBlocks[0].id).toBe('bad_block');

    render(
      <UiComposerView
        schema={result.data!}
        progressive={false}
        rejectedBlocks={result.rejectedBlocks}
      />,
    );
    expect(screen.getByText(/safe sibling block/i)).toBeInTheDocument();
    expect(screen.getByText(/filtered 1 unsafe or malformed block/i)).toBeInTheDocument();
  });

  it('prioritizes emergency_banner at the top when skin is emergency', () => {
    const schema: ChameleonUISchemaType = {
      schema_version: '1.0',
      session_title: 'Emergency Priority Test',
      skin: 'emergency',
      mascot_state: 'emergency',
      sources: [],
      blocks: [
        {
          id: 'blk_summary',
          type: 'summary_card',
          title: 'Background notes',
          props: { headline: 'Secondary info', points: ['Note 1'] },
        },
        {
          id: 'blk_banner',
          type: 'emergency_banner',
          title: 'Critical Alert',
          props: {
            severity: 'critical',
            headline: 'Act immediately',
            immediate_steps: ['Stay clear of water'],
            contacts: [{ label: 'Emergency', phone: '911' }],
          },
        },
      ],
    };

    const ordered = orderBlocksForSkin(schema);
    expect(ordered[0].type).toBe('emergency_banner');
    expect(ordered[1].type).toBe('summary_card');
  });

  it('meets WCAG AA contrast (>= 4.5:1) across all 4 adaptive skins in Light and Dark themes', () => {
    const pairs: Array<[string, string, string]> = [
      ['light neutral text', '#18181b', '#ffffff'],
      ['light neutral cta', '#ffffff', '#18181b'],
      ['light explore cta', '#ffffff', '#2563eb'],
      ['light procedure cta', '#ffffff', '#4f46e5'],
      ['light emergency cta', '#ffffff', '#dc2626'],
      ['dark neutral text', '#fafafa', '#111113'],
      ['dark neutral cta', '#111113', '#fafafa'],
      ['dark explore cta', '#0f172a', '#60a5fa'],
      ['dark procedure cta', '#0f172a', '#818cf8'],
      ['dark emergency cta', '#450a0a', '#f87171'],
    ];

    for (const [label, fg, bg] of pairs) {
      expect(getContrastRatio(fg, bg), `WCAG AA contrast failed for ${label}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
