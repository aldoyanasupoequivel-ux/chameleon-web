import {
  getChameleonDB,
  type SessionRecord,
  type TurnRecord,
} from '../../core/db.service.ts';
import { emitTrace } from '../../core/trace-bus.ts';
import type { RuntimeTurnResult } from '../agent-runtime/agent-runtime.types.ts';

export interface SavedSessionWithTurns {
  session: SessionRecord;
  turns: TurnRecord[];
}

export async function saveTurnToHistory(
  promptText: string,
  inputMode: 'text' | 'voice',
  turnResult: RuntimeTurnResult,
  existingSessionId?: string | null,
  componentState: Record<string, unknown> = {},
): Promise<{ sessionId: string; turnId: string }> {
  const db = await getChameleonDB();
  const now = new Date().toISOString();
  const sessionId = existingSessionId || crypto.randomUUID();
  const turnId = crypto.randomUUID();

  const existing = existingSessionId ? await db.get('sessions', existingSessionId) : undefined;
  const prevTurns = existing
    ? await db.getAllFromIndex('turns', 'by_session_id', sessionId)
    : [];
  const nextSequence = prevTurns.length + 1;

  const sourceSummary =
    turnResult.schema.sources.map((s) => s.name).join(', ') || turnResult.providerUsed;

  const sessionRecord: SessionRecord = existing
    ? {
        ...existing,
        active_skin: turnResult.skin,
        source_summary: sourceSummary,
        updated_at: now,
      }
    : {
        id: sessionId,
        title: turnResult.schema.session_title.slice(0, 120),
        active_skin: turnResult.skin,
        is_favorite: false,
        source_summary: sourceSummary,
        created_at: now,
        updated_at: now,
      };

  const turnRecord: TurnRecord = {
    id: turnId,
    session_id: sessionId,
    sequence: nextSequence,
    prompt_text: promptText,
    input_mode: inputMode,
    intent_skin: turnResult.skin,
    ui_schema: turnResult.schema,
    component_state: componentState,
    agent_trace: turnResult.steps,
    created_at: now,
  };

  const tx = db.transaction(['sessions', 'turns'], 'readwrite');
  await Promise.all([
    tx.objectStore('sessions').put(sessionRecord),
    tx.objectStore('turns').put(turnRecord),
    tx.done,
  ]);

  emitTrace('history', `Persisted session "${sessionRecord.title}" (turn #${nextSequence}) in IndexedDB.`, 'info', {
    sessionId,
    sequence: nextSequence,
  });

  return { sessionId, turnId };
}

export async function updateLatestTurnComponentState(
  sessionId: string,
  blockStates: Record<string, unknown>,
): Promise<void> {
  try {
    const db = await getChameleonDB();
    const turns = await db.getAllFromIndex('turns', 'by_session_id', sessionId);
    if (turns.length === 0) return;
    turns.sort((a, b) => b.sequence - a.sequence);
    const latest = turns[0];
    await db.put('turns', {
      ...latest,
      component_state: blockStates,
    });
  } catch {
    // Non-fatal local state sync
  }
}

export async function listSavedSessions(): Promise<SessionRecord[]> {
  const db = await getChameleonDB();
  const all = await db.getAll('sessions');
  return all.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getSessionWithTurns(sessionId: string): Promise<SavedSessionWithTurns | null> {
  const db = await getChameleonDB();
  const session = await db.get('sessions', sessionId);
  if (!session) return null;
  const turns = await db.getAllFromIndex('turns', 'by_session_id', sessionId);
  turns.sort((a, b) => a.sequence - b.sequence);
  return { session, turns };
}

export async function toggleSessionFavorite(sessionId: string): Promise<SessionRecord | null> {
  const db = await getChameleonDB();
  const session = await db.get('sessions', sessionId);
  if (!session) return null;
  const updated: SessionRecord = {
    ...session,
    is_favorite: !session.is_favorite,
    updated_at: new Date().toISOString(),
  };
  await db.put('sessions', updated);
  return updated;
}

export async function deleteSessionCascade(sessionId: string): Promise<void> {
  const db = await getChameleonDB();
  const turns = await db.getAllFromIndex('turns', 'by_session_id', sessionId);
  const tx = db.transaction(['sessions', 'turns'], 'readwrite');
  await tx.objectStore('sessions').delete(sessionId);
  for (const turn of turns) {
    await tx.objectStore('turns').delete(turn.id);
  }
  await tx.done;
  emitTrace('history', `Deleted session ${sessionId} and ${turns.length} associated turn(s).`, 'info', {
    sessionId,
    turnsDeleted: turns.length,
  });
}

export async function exportSessionJson(sessionId: string): Promise<string | null> {
  const full = await getSessionWithTurns(sessionId);
  if (!full) return null;
  return JSON.stringify(
    {
      app: 'chameleon-web',
      exported_at: new Date().toISOString(),
      includes_secrets: false,
      session: full.session,
      turns: full.turns,
    },
    null,
    2,
  );
}
