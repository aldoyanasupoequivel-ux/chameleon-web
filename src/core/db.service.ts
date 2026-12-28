import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AdaptiveSkin, ChameleonUISchemaType } from '../modules/ui-composer/ui-schema.service.ts';

export const DB_NAME = 'chameleon_web_db';
export const DB_VERSION = 1;

export interface SessionRecord {
  id: string;
  title: string;
  active_skin: AdaptiveSkin;
  is_favorite: boolean;
  source_summary: string;
  created_at: string;
  updated_at: string;
}

export interface TurnRecord {
  id: string;
  session_id: string;
  sequence: number;
  prompt_text: string;
  input_mode: 'text' | 'voice';
  intent_skin: AdaptiveSkin;
  ui_schema: ChameleonUISchemaType;
  component_state: Record<string, unknown>;
  agent_trace: unknown[];
  created_at: string;
}

export interface ProviderConfigRecord {
  id: string;
  category: 'llm' | 'maps';
  provider_name: string;
  model_or_sdk: string;
  storage_mode: 'session' | 'indexeddb' | 'none';
  api_key_ref: string | null;
  is_active: boolean;
  updated_at: string;
}

export interface PeerConsentDBRecord {
  origin: string;
  peer_name: string;
  manifest_url: string;
  decision: 'allow' | 'ask' | 'deny';
  allowed_tools: string[];
  updated_at: string;
}

export interface CachedEntityRecord {
  cache_key: string;
  provider: 'osm' | 'wikimedia' | 'google_places' | 'peer';
  query_normalized: string;
  payload: Record<string, unknown>;
  attribution: string;
  fetched_at: string;
  expires_at: string;
}

export interface CustomComponentRecord {
  component_type: string;
  display_name: string;
  version: string;
  json_schema: Record<string, unknown>;
  status: 'draft' | 'enabled' | 'disabled';
  created_at: string;
  updated_at: string;
}

export interface ChameleonDBSchema extends DBSchema {
  sessions: {
    key: string;
    value: SessionRecord;
    indexes: {
      by_updated_at: string;
      by_skin: string;
    };
  };
  turns: {
    key: string;
    value: TurnRecord;
    indexes: {
      by_session_id: string;
      by_session_sequence: [string, number];
    };
  };
  provider_configs: {
    key: string;
    value: ProviderConfigRecord;
    indexes: { by_category: string };
  };
  peer_consents: {
    key: string;
    value: PeerConsentDBRecord;
    indexes: { by_decision: string };
  };
  cached_entities: {
    key: string;
    value: CachedEntityRecord;
    indexes: {
      by_expires_at: string;
      by_provider: string;
    };
  };
  custom_components: {
    key: string;
    value: CustomComponentRecord;
    indexes: { by_status: string };
  };
}

let dbPromise: Promise<IDBPDatabase<ChameleonDBSchema>> | null = null;

export function getChameleonDB(): Promise<IDBPDatabase<ChameleonDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<ChameleonDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sessions')) {
          const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
          sessions.createIndex('by_updated_at', 'updated_at');
          sessions.createIndex('by_skin', 'active_skin');
        }
        if (!db.objectStoreNames.contains('turns')) {
          const turns = db.createObjectStore('turns', { keyPath: 'id' });
          turns.createIndex('by_session_id', 'session_id');
          turns.createIndex('by_session_sequence', ['session_id', 'sequence']);
        }
        if (!db.objectStoreNames.contains('provider_configs')) {
          const providers = db.createObjectStore('provider_configs', { keyPath: 'id' });
          providers.createIndex('by_category', 'category');
        }
        if (!db.objectStoreNames.contains('peer_consents')) {
          const peers = db.createObjectStore('peer_consents', { keyPath: 'origin' });
          peers.createIndex('by_decision', 'decision');
        }
        if (!db.objectStoreNames.contains('cached_entities')) {
          const cache = db.createObjectStore('cached_entities', { keyPath: 'cache_key' });
          cache.createIndex('by_expires_at', 'expires_at');
          cache.createIndex('by_provider', 'provider');
        }
        if (!db.objectStoreNames.contains('custom_components')) {
          const custom = db.createObjectStore('custom_components', { keyPath: 'component_type' });
          custom.createIndex('by_status', 'status');
        }
      },
    });
  }
  return dbPromise;
}

export async function resetChameleonDBConnection(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export async function wipeAllChameleonStores(): Promise<void> {
  const db = await getChameleonDB();
  const tx = db.transaction(
    ['sessions', 'turns', 'provider_configs', 'peer_consents', 'cached_entities', 'custom_components'],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('sessions').clear(),
    tx.objectStore('turns').clear(),
    tx.objectStore('provider_configs').clear(),
    tx.objectStore('peer_consents').clear(),
    tx.objectStore('cached_entities').clear(),
    tx.objectStore('custom_components').clear(),
    tx.done,
  ]);
}
