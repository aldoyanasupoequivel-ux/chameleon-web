import { afterEach, describe, expect, it } from 'vitest';
import { getChameleonDB, wipeAllChameleonStores } from '../src/core/db.service.ts';
import {
  deleteSessionCascade,
  exportSessionJson,
  getSessionWithTurns,
  listSavedSessions,
  saveTurnToHistory,
  toggleSessionFavorite,
  updateLatestTurnComponentState,
} from '../src/modules/history/history.service.ts';
import type { RuntimeTurnResult } from '../src/modules/agent-runtime/agent-runtime.types.ts';

const SAMPLE_TURN: RuntimeTurnResult = {
  skin: 'procedure',
  providerUsed: 'demo',
  totalDurationMs: 12,
  steps: [{ agent: 'chameleon_orchestrator', role: 'front_man', durationMs: 4, summary: 'ok' }],
  schema: {
    schema_version: '1.0',
    session_title: 'Store License Plan',
    skin: 'procedure',
    mascot_state: 'ready',
    sources: [{ name: 'Demo', mode: 'demo', attribution: 'Local' }],
    blocks: [
      {
        id: 'chk_1',
        type: 'action_checklist',
        title: 'Checklist',
        props: { items: [{ id: 'i1', label: 'Step 1' }] },
      },
    ],
  },
};

describe('Local-First IndexedDB History (HU-10)', () => {
  afterEach(async () => {
    await wipeAllChameleonStores();
  });

  it('persists sessions and turns, updates component state, toggles favorites, and cascades deletes', async () => {
    const { sessionId } = await saveTurnToHistory('Store license', 'text', SAMPLE_TURN);
    const sessions = await listSavedSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].title).toBe('Store License Plan');

    await updateLatestTurnComponentState(sessionId, { chk_1: { checkedIds: ['i1'] } });
    const restored = await getSessionWithTurns(sessionId);
    expect(restored?.turns).toHaveLength(1);
    expect(restored?.turns[0].component_state).toEqual({ chk_1: { checkedIds: ['i1'] } });

    const fav = await toggleSessionFavorite(sessionId);
    expect(fav?.is_favorite).toBe(true);

    const exported = await exportSessionJson(sessionId);
    expect(exported).toContain('"includes_secrets": false');

    await deleteSessionCascade(sessionId);
    expect(await listSavedSessions()).toHaveLength(0);

    const db = await getChameleonDB();
    const orphanTurns = await db.getAll('turns');
    expect(orphanTurns).toHaveLength(0);
  });
});
