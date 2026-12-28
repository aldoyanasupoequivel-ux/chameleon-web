import { getChameleonDB, type CachedEntityRecord } from '../../core/db.service.ts';
import { emitTrace } from '../../core/trace-bus.ts';

const GOOGLE_MAPS_SESSION_KEY = 'chameleon_web_google_maps_byok_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;

export interface NormalizedPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  photo_url: string | null;
  rating: number | null;
  review_count: number | null;
  phone: string | null;
  source_label: string;
}

export interface PlacesLookupResult {
  center: { lat: number; lng: number };
  places: NormalizedPlace[];
  sourceName: string;
  sourceMode: 'live' | 'cache' | 'byok' | 'demo';
  attribution: string;
}

export function getGoogleMapsByokKey(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return '';
  return window.sessionStorage.getItem(GOOGLE_MAPS_SESSION_KEY) ?? '';
}

export function saveGoogleMapsByokKey(key: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  const trimmed = key.trim();
  if (!trimmed) {
    window.sessionStorage.removeItem(GOOGLE_MAPS_SESSION_KEY);
  } else {
    window.sessionStorage.setItem(GOOGLE_MAPS_SESSION_KEY, trimmed);
  }
  emitTrace('data-connectors', trimmed ? 'Google Maps BYOK key saved in sessionStorage.' : 'Google Maps BYOK key cleared.', 'info');
}

interface ParsedPlaceIntent {
  categoryTag: { key: string; value: string; label: string };
  locationQuery: string;
}

export function parsePlaceQuery(prompt: string): ParsedPlaceIntent {
  const lower = prompt.toLowerCase();

  let categoryTag = { key: 'tourism', value: 'hotel', label: 'hotels' };
  if (/(restaurant|restaurante|food|comer|comida)/i.test(lower)) {
    categoryTag = { key: 'amenity', value: 'restaurant', label: 'restaurants' };
  } else if (/(cafe|cafeteria|coffee)/i.test(lower)) {
    categoryTag = { key: 'amenity', value: 'cafe', label: 'cafes' };
  } else if (/(hospital|clinic|clinica|doctor|salud)/i.test(lower)) {
    categoryTag = { key: 'amenity', value: 'hospital', label: 'hospitals' };
  } else if (/(pharmacy|farmacia|botica)/i.test(lower)) {
    categoryTag = { key: 'amenity', value: 'pharmacy', label: 'pharmacies' };
  } else if (/(museum|museo|attractions|turismo)/i.test(lower)) {
    categoryTag = { key: 'tourism', value: 'museum', label: 'museums' };
  } else if (/(hostel|hostal|hospedaje|alojamiento)/i.test(lower)) {
    categoryTag = { key: 'tourism', value: 'hotel|hostel|guest_house', label: 'lodging' };
  }

  // Extract location after "in ", "en ", "near ", "cerca de ", "of ", "de "
  const locMatch = prompt.match(/(?:\bin|\ben|\bnear|\bcerca(?:\s+de)?|\bof|\bde)\s+(?:the\s+|la\s+ciudad\s+de\s+|el\s+centro\s+de\s+)?([a-zA-ZÀ-ÿ0-9\s,-]{2,48})/i);
  const locationQuery = locMatch
    ? locMatch[1].replace(/\b(with|con|and|y|map|mapa|photos|fotos)\b.*$/i, '').trim()
    : prompt.trim();

  return {
    categoryTag,
    locationQuery: locationQuery || 'Ayacucho, Peru',
  };
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function fetchWikimediaThumb(query: string): Promise<string | null> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=pageimages&piprop=thumbnail&pithumbsize=640&titles=${encodeURIComponent(query)}`;
    const data = await fetchJsonWithTimeout<{
      query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
    }>(url);
    const pages = data.query?.pages;
    if (!pages) return null;
    for (const page of Object.values(pages)) {
      if (page.thumbnail?.source) return page.thumbnail.source;
    }
    return null;
  } catch {
    return null;
  }
}

async function readCache(cacheKey: string): Promise<PlacesLookupResult | null> {
  try {
    const db = await getChameleonDB();
    const record = await db.get('cached_entities', cacheKey);
    if (!record) return null;
    if (new Date(record.expires_at).getTime() < Date.now()) {
      return null;
    }
    const payload = record.payload as unknown as PlacesLookupResult;
    return {
      ...payload,
      sourceMode: 'cache',
    };
  } catch {
    return null;
  }
}

async function writeCache(
  cacheKey: string,
  provider: CachedEntityRecord['provider'],
  queryNormalized: string,
  result: PlacesLookupResult,
): Promise<void> {
  try {
    const db = await getChameleonDB();
    const now = new Date();
    const expires = new Date(now.getTime() + CACHE_TTL_MS);
    await db.put('cached_entities', {
      cache_key: cacheKey,
      provider,
      query_normalized: queryNormalized,
      payload: result as unknown as Record<string, unknown>,
      attribution: result.attribution,
      fetched_at: now.toISOString(),
      expires_at: expires.toISOString(),
    });
  } catch {
    // Non-fatal: cache write failure should not block live rendering.
  }
}

async function lookupOpenStreetMap(prompt: string): Promise<PlacesLookupResult> {
  const { categoryTag, locationQuery } = parsePlaceQuery(prompt);
  const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(locationQuery)}`;
  const geoResults = await fetchJsonWithTimeout<Array<{ lat: string; lon: string; display_name: string }>>(
    nominatimUrl,
    { headers: { Accept: 'application/json' } },
  );

  if (!geoResults.length) {
    throw new Error(`Location "${locationQuery}" not found on OpenStreetMap.`);
  }

  const lat = Number(geoResults[0].lat);
  const lng = Number(geoResults[0].lon);
  const displayArea = geoResults[0].display_name.split(',').slice(0, 2).join(', ');

  const filterExpr = categoryTag.value.includes('|')
    ? `["${categoryTag.key}"~"${categoryTag.value}"]`
    : `["${categoryTag.key}"="${categoryTag.value}"]`;

  const overpassQuery = `[out:json][timeout:8];(node${filterExpr}(around:4500,${lat},${lng});way${filterExpr}(around:4500,${lat},${lng}););out center 12;`;
  const overpassData = await fetchJsonWithTimeout<{
    elements?: Array<{
      id: number;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  }>('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(overpassQuery)}`,
  });

  const cityThumb = await fetchWikimediaThumb(locationQuery.split(',')[0].trim());
  const rawElements = (overpassData.elements ?? []).filter((el) => Boolean(el.tags?.name));

  const places: NormalizedPlace[] = rawElements.slice(0, 8).map((el, index) => {
    const tags = el.tags ?? {};
    const elLat = el.lat ?? el.center?.lat ?? lat;
    const elLng = el.lon ?? el.center?.lon ?? lng;
    const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
    const phone = tags.phone ?? tags['contact:phone'] ?? null;

    return {
      id: `osm_${el.id}`,
      name: tags.name,
      address: street || tags['addr:city'] || displayArea,
      lat: elLat,
      lng: elLng,
      photo_url: index === 0 ? cityThumb : null,
      rating: null,
      review_count: null,
      phone,
      source_label: 'OpenStreetMap + Wikimedia',
    };
  });

  return {
    center: { lat, lng },
    places,
    sourceName: 'OpenStreetMap + Wikimedia Commons',
    sourceMode: 'live',
    attribution: '© OpenStreetMap contributors · Media via Wikimedia when available',
  };
}

export async function lookupPlacesDual(prompt: string): Promise<PlacesLookupResult> {
  const normalized = prompt.trim().toLowerCase().replace(/\s+/g, ' ');
  const cacheKey = `osm:${normalized}`;

  const cached = await readCache(cacheKey);
  if (cached && cached.places.length > 0) {
    emitTrace('places_agent', `Served ${cached.places.length} cached place(s) from IndexedDB.`, 'info', {
      cacheKey,
    });
    return cached;
  }

  try {
    const live = await lookupOpenStreetMap(prompt);
    if (live.places.length > 0) {
      await writeCache(cacheKey, 'osm', normalized, live);
      emitTrace('places_agent', `Fetched ${live.places.length} live place(s) from OpenStreetMap.`, 'info', {
        count: live.places.length,
      });
      return live;
    }
  } catch (err) {
    emitTrace('places_agent', 'OpenStreetMap lookup unavailable; using cached or fallback data.', 'warn', {
      reason: err instanceof Error ? err.message : 'network_error',
    });
  }

  // Honest fallback if offline or Overpass rate-limited with no cache
  return {
    center: { lat: -13.1631, lng: -74.2236 },
    places: [
      {
        id: 'fallback_1',
        name: 'Historic Center Lodging (Offline Sample)',
        address: 'Near Main Square — live provider currently unreachable',
        lat: -13.1605,
        lng: -74.2252,
        photo_url: null,
        rating: null,
        review_count: null,
        phone: null,
        source_label: 'Offline Fallback (no fabricated ratings)',
      },
      {
        id: 'fallback_2',
        name: 'Plaza Boutique Stay (Offline Sample)',
        address: 'Downtown District — live provider currently unreachable',
        lat: -13.1628,
        lng: -74.2221,
        photo_url: null,
        rating: null,
        review_count: null,
        phone: null,
        source_label: 'Offline Fallback (no fabricated ratings)',
      },
    ],
    sourceName: 'Chameleon Offline Fallback',
    sourceMode: 'demo',
    attribution: 'Live OpenStreetMap/Overpass unavailable or rate-limited — showing sample structure.',
  };
}

export async function purgeExpiredCache(): Promise<number> {
  try {
    const db = await getChameleonDB();
    const all = await db.getAll('cached_entities');
    const now = Date.now();
    let removed = 0;
    const tx = db.transaction('cached_entities', 'readwrite');
    for (const item of all) {
      if (new Date(item.expires_at).getTime() < now) {
        await tx.store.delete(item.cache_key);
        removed += 1;
      }
    }
    await tx.done;
    return removed;
  } catch {
    return 0;
  }
}
