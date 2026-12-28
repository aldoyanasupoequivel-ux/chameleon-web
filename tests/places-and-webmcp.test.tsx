import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wipeAllChameleonStores } from '../src/core/db.service.ts';
import { initWebMcpSession, readUiState } from '../src/core/webmcp.service.ts';
import { lookupPlacesDual, parsePlaceQuery } from '../src/modules/data-connectors/places.service.ts';
import { UiComposerView } from '../src/modules/ui-composer/ui-composer.view.tsx';
import type { ChameleonUISchemaType } from '../src/modules/ui-composer/ui-schema.service.ts';

describe('Dual Places Connector & WebMCP Operational Blocks (HU-07, HU-08)', () => {
  afterEach(async () => {
    await wipeAllChameleonStores();
    initWebMcpSession(null, {});
    vi.restoreAllMocks();
  });

  it('extracts category and city accurately from bilingual place queries', () => {
    const parsed = parsePlaceQuery('Hoteles en la ciudad de Ayacucho');
    expect(parsed.categoryTag.value).toBe('hotel');
    expect(parsed.locationQuery.toLowerCase()).toContain('ayacucho');
  });

  it('fetches OpenStreetMap places, caches them in IndexedDB, and serves cached data on subsequent calls', async () => {
    const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('nominatim')) {
        return new Response(
          JSON.stringify([{ lat: '-13.1631', lon: '-74.2236', display_name: 'Ayacucho, Peru' }]),
          { status: 200 },
        );
      }
      if (url.includes('overpass')) {
        return new Response(
          JSON.stringify({
            elements: [
              {
                id: 101,
                lat: -13.1605,
                lon: -74.2252,
                tags: { name: 'Hotel Plaza Ayacucho', 'addr:street': 'Portal Union' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const first = await lookupPlacesDual('hotels in Ayacucho');
    expect(first.sourceMode).toBe('live');
    expect(first.places).toHaveLength(1);
    expect(first.places[0].name).toBe('Hotel Plaza Ayacucho');
    expect(first.places[0].rating).toBeNull();

    const callsAfterFirst = fetchSpy.mock.calls.length;
    const second = await lookupPlacesDual('hotels in Ayacucho');
    expect(second.sourceMode).toBe('cache');
    expect(fetchSpy.mock.calls.length).toBe(callsAfterFirst);
  });

  it('emits WebMCP events on checklist and calculator updates and opens Modal B on place click', () => {
    initWebMcpSession('sess_1', {});
    const schema: ChameleonUISchemaType = {
      schema_version: '1.0',
      session_title: 'Operational Demo',
      skin: 'procedure',
      mascot_state: 'ready',
      sources: [],
      blocks: [
        {
          id: 'chk_1',
          type: 'action_checklist',
          title: 'Tasks',
          props: { items: [{ id: 't1', label: 'Verify documents' }] },
        },
        {
          id: 'calc_1',
          type: 'cost_calculator',
          title: 'Budget',
          props: {
            currency: 'USD',
            fields: [{ id: 'f1', label: 'Permit', unit_value: 20, quantity: 1, min: 0, max: 5 }],
          },
        },
        {
          id: 'pl_1',
          type: 'place_grid',
          title: 'Places',
          props: {
            items: [
              {
                id: 'p1',
                name: 'Ayacucho Inn',
                address: 'Main Plaza',
                photo_url: null,
                rating: null,
                review_count: null,
                phone: null,
                source_label: 'OpenStreetMap',
              },
            ],
          },
        },
      ],
    };

    render(<UiComposerView schema={schema} progressive={false} />);

    fireEvent.click(screen.getByLabelText(/verify documents/i));
    expect(readUiState().blockStates.chk_1).toEqual({ checkedIds: ['t1'] });

    fireEvent.change(screen.getByLabelText(/quantity for permit/i), { target: { value: '3' } });
    expect(readUiState().blockStates.calc_1).toEqual({ quantities: { f1: 3 } });

    fireEvent.click(screen.getByText('Ayacucho Inn'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /directions/i })).toBeInTheDocument();
  });
});
