export type TraceLevel = 'info' | 'warn' | 'error';

export interface TraceEntry {
  id: string;
  timestamp: string;
  level: TraceLevel;
  source: string;
  message: string;
  metadata?: Record<string, string | number | boolean | null>;
}

const SECRET_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{12,}/g,
  /sk-[0-9A-Za-z_-]{12,}/g,
  /ghp_[0-9A-Za-z]{12,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /(api_key|apikey|authorization)=([^\s&]+)/gi,
];

const MAX_ENTRIES = 120;

export function redactSecrets(input: string): string {
  let output = input;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, (match) => {
      if (/^bearer\s+/i.test(match)) {
        return 'Bearer [REDACTED]';
      }
      if (match.includes('=')) {
        const key = match.split('=')[0];
        return `${key}=[REDACTED]`;
      }
      return '[REDACTED]';
    });
  }
  return output;
}

function sanitizeMetadata(
  meta?: Record<string, string | number | boolean | null>,
): Record<string, string | number | boolean | null> | undefined {
  if (!meta) return undefined;
  const cleaned: Record<string, string | number | boolean | null> = {};
  for (const [key, val] of Object.entries(meta)) {
    if (typeof val === 'string') {
      cleaned[key] = redactSecrets(val);
    } else {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

type TraceListener = (entries: TraceEntry[]) => void;

let entries: TraceEntry[] = [];
const listeners = new Set<TraceListener>();

function notify(): void {
  const snapshot = [...entries];
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function emitTrace(
  source: string,
  message: string,
  level: TraceLevel = 'info',
  metadata?: Record<string, string | number | boolean | null>,
): TraceEntry {
  const entry: TraceEntry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level,
    source: redactSecrets(source),
    message: redactSecrets(message),
    metadata: sanitizeMetadata(metadata),
  };
  entries = [entry, ...entries].slice(0, MAX_ENTRIES);
  notify();
  return entry;
}

export function getTraces(): TraceEntry[] {
  return [...entries];
}

export function clearTraces(): void {
  entries = [];
  notify();
}

export function subscribeTraces(listener: TraceListener): () => void {
  listeners.add(listener);
  listener([...entries]);
  return () => {
    listeners.delete(listener);
  };
}
