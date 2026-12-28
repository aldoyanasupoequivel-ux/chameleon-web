import { emitTrace } from './trace-bus.ts';

export type WebMcpEventType =
  | 'checklist_updated'
  | 'calculator_updated'
  | 'timer_updated'
  | 'emergency_contact_clicked'
  | 'place_selected'
  | 'document_exported';

export interface WebMcpStateSnapshot {
  sessionId: string | null;
  blockStates: Record<string, unknown>;
  lastEvent: {
    type: WebMcpEventType;
    blockId: string;
    timestamp: string;
  } | null;
}

type StateListener = (snapshot: WebMcpStateSnapshot) => void;

let currentState: WebMcpStateSnapshot = {
  sessionId: null,
  blockStates: {},
  lastEvent: null,
};

const listeners = new Set<StateListener>();

function broadcast(): void {
  const copy: WebMcpStateSnapshot = {
    sessionId: currentState.sessionId,
    blockStates: { ...currentState.blockStates },
    lastEvent: currentState.lastEvent ? { ...currentState.lastEvent } : null,
  };
  for (const listener of listeners) {
    listener(copy);
  }
}

export function initWebMcpSession(
  sessionId: string | null,
  initialBlockStates: Record<string, unknown> = {},
): void {
  currentState = {
    sessionId,
    blockStates: { ...initialBlockStates },
    lastEvent: null,
  };
  broadcast();
}

export function publishWebMcpEvent(
  type: WebMcpEventType,
  blockId: string,
  statePatch?: unknown,
): void {
  const nextStates =
    statePatch !== undefined
      ? { ...currentState.blockStates, [blockId]: statePatch }
      : currentState.blockStates;

  currentState = {
    sessionId: currentState.sessionId,
    blockStates: nextStates,
    lastEvent: {
      type,
      blockId,
      timestamp: new Date().toISOString(),
    },
  };

  emitTrace('webmcp', `Event "${type}" emitted from block "${blockId}".`, 'info', {
    eventType: type,
    blockId,
  });
  broadcast();
}

export function readUiState(): WebMcpStateSnapshot {
  return {
    sessionId: currentState.sessionId,
    blockStates: { ...currentState.blockStates },
    lastEvent: currentState.lastEvent ? { ...currentState.lastEvent } : null,
  };
}

export function subscribeWebMcp(listener: StateListener): () => void {
  listeners.add(listener);
  listener(readUiState());
  return () => {
    listeners.delete(listener);
  };
}
