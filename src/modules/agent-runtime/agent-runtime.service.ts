import { AppError, toAppError } from '../../core/errors.ts';
import { emitTrace } from '../../core/trace-bus.ts';
import {
  parseChameleonSchemaResilient,
  type AdaptiveSkin,
  type ChameleonUISchemaType,
  type RejectedBlockInfo,
} from '../ui-composer/ui-schema.service.ts';
import { lookupPlacesDual } from '../data-connectors/places.service.ts';
import type { PeerDiscoveryResult } from '../peer-network/peer-network.types.ts';
import type {
  AgentTraceStep,
  LlmProviderId,
  ProviderDescriptor,
  RuntimeConfig,
  RuntimeTurnResult,
  WWAWManifest,
  WWAWNetworkDefinition,
} from './agent-runtime.types.ts';

const SESSION_CONFIG_KEY = 'chameleon_web_runtime_config_v1';
const PERSISTENT_CONFIG_KEY = 'chameleon_web_runtime_config_persisted_v1';
const REQUEST_TIMEOUT_MS = 20_000;

export const PROVIDER_CATALOG: ProviderDescriptor[] = [
  {
    id: 'demo',
    label: 'Demo Mode (Instant, No Key)',
    description: 'Streams interactive showcase apps locally in under 1 second without an API key.',
    requiresKey: false,
    defaultModel: 'deterministic-v1',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek (BYOK — Recommended)',
    description: 'Direct browser-to-DeepSeek SSE streaming using your personal API key in sessionStorage.',
    requiresKey: true,
    defaultModel: 'deepseek-chat',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (BYOK)',
    description: 'Direct browser-to-Gemini streaming using your personal API key in sessionStorage.',
    requiresKey: true,
    defaultModel: 'gemini-2.0-flash',
  },
  {
    id: 'openai',
    label: 'OpenAI (BYOK)',
    description: 'Direct browser-to-OpenAI streaming using your personal API key in sessionStorage.',
    requiresKey: true,
    defaultModel: 'gpt-4o-mini',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (BYOK)',
    description: 'Route live UI generation to any OpenRouter model with your personal key.',
    requiresKey: true,
    defaultModel: 'openai/gpt-4o-mini',
  },
  {
    id: 'webllm',
    label: 'WebLLM (Local WebGPU)',
    description: 'Runs a lightweight model locally inside WebGPU-capable browsers without API keys.',
    requiresKey: false,
    defaultModel: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
  },
];

const DEFAULT_CONFIG: RuntimeConfig = {
  provider: 'demo',
  model: 'deterministic-v1',
  apiKey: '',
};

const EMERGENCY_TERMS = [
  'emergency',
  'emergencia',
  'flood',
  'flooded',
  'inund',
  'cable',
  'electr',
  'shock',
  'fire',
  'incendio',
  'gas leak',
  'fuga de gas',
  'bleeding',
  'hurt',
  'help now',
  'ayuda urgente',
  'urgente',
  'ambulance',
  'ambulancia',
];

const EXPLORE_TERMS = [
  'hotel',
  'hoteles',
  'hostel',
  'restaurant',
  'restaurante',
  'cafe',
  'place',
  'places',
  'lugares',
  'map',
  'mapa',
  'near',
  'cerca',
  'visit',
  'visitar',
  'ayacucho',
  'city',
  'ciudad',
  'museum',
  'museo',
  'pharmacy',
  'farmacia',
  'hospital',
  'stay',
];

const PROCEDURE_TERMS = [
  'license',
  'licencia',
  'permit',
  'permiso',
  'tramite',
  'checklist',
  'steps',
  'pasos',
  'budget',
  'presupuesto',
  'cost',
  'costo',
  'register',
  'bodega',
  'business',
  'negocio',
  'store',
  'tienda',
  'plan',
  'guide',
  'guia',
];

export function getActiveRuntimeConfig(): RuntimeConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_CONFIG };
  }
  try {
    const raw =
      window.sessionStorage?.getItem(SESSION_CONFIG_KEY) ??
      window.localStorage?.getItem(PERSISTENT_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<RuntimeConfig>;
    const validProvider = PROVIDER_CATALOG.find((p) => p.id === parsed.provider);
    if (!validProvider) return { ...DEFAULT_CONFIG };
    return {
      provider: validProvider.id,
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : validProvider.defaultModel,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    };
  } catch (err) {
    emitTrace('agent-runtime', 'Failed to read runtime config; falling back to Demo Mode.', 'warn', {
      reason: err instanceof Error ? err.message : 'parse_error',
    });
    return { ...DEFAULT_CONFIG };
  }
}

export function isRuntimeConfigPersisted(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  return window.localStorage.getItem(PERSISTENT_CONFIG_KEY) !== null;
}

export function saveRuntimeConfig(config: RuntimeConfig, persistAcrossTabs = true): void {
  if (typeof window === 'undefined') return;
  const descriptor = PROVIDER_CATALOG.find((p) => p.id === config.provider) ?? PROVIDER_CATALOG[0];
  const sanitized: RuntimeConfig = {
    provider: descriptor.id,
    model: config.model.trim() || descriptor.defaultModel,
    apiKey: descriptor.requiresKey ? config.apiKey.trim() : '',
  };
  const serialized = JSON.stringify(sanitized);
  window.sessionStorage?.setItem(SESSION_CONFIG_KEY, serialized);
  if (persistAcrossTabs && descriptor.requiresKey && sanitized.apiKey) {
    window.localStorage?.setItem(PERSISTENT_CONFIG_KEY, serialized);
  } else {
    window.localStorage?.removeItem(PERSISTENT_CONFIG_KEY);
  }
  emitTrace('agent-runtime', `Runtime provider updated to ${sanitized.provider}.`, 'info', {
    provider: sanitized.provider,
    model: sanitized.model,
    hasKey: sanitized.apiKey.length > 0,
    persisted: persistAcrossTabs,
  });
}

export function clearSessionCredentials(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage?.removeItem(SESSION_CONFIG_KEY);
  window.localStorage?.removeItem(PERSISTENT_CONFIG_KEY);
  emitTrace('agent-runtime', 'BYOK credentials cleared from browser storage.', 'info');
}

export function classifyIntentSkin(prompt: string): AdaptiveSkin {
  const normalized = prompt.toLowerCase();
  if (EMERGENCY_TERMS.some((term) => normalized.includes(term))) {
    return 'emergency';
  }
  if (EXPLORE_TERMS.some((term) => normalized.includes(term))) {
    return 'explore';
  }
  if (PROCEDURE_TERMS.some((term) => normalized.includes(term))) {
    return 'procedure';
  }
  return 'neutral';
}

export async function loadWWAWManifest(): Promise<WWAWManifest> {
  const response = await fetch('/agent-manifest.json');
  if (!response.ok) {
    throw new AppError('VALIDATION_ERROR', `Failed to load agent-manifest.json (HTTP ${response.status}).`);
  }
  return (await response.json()) as WWAWManifest;
}

export async function loadAgentNetwork(networkPath = '/networks/chameleon.network.json'): Promise<WWAWNetworkDefinition> {
  const normalized = networkPath.startsWith('/') ? networkPath : `/${networkPath}`;
  const response = await fetch(normalized);
  if (!response.ok) {
    throw new AppError('VALIDATION_ERROR', `Failed to load agent network definition (HTTP ${response.status}).`);
  }
  return (await response.json()) as WWAWNetworkDefinition;
}

async function buildDemoExploreSchema(prompt: string): Promise<ChameleonUISchemaType> {
  const cleanPrompt = prompt.trim().slice(0, 120);
  const lookup = await lookupPlacesDual(cleanPrompt);

  return {
    schema_version: '1.0',
    session_title: `Explore: ${cleanPrompt}`,
    skin: 'explore',
    mascot_state: 'ready',
    sources: [
      {
        name: lookup.sourceName,
        mode: lookup.sourceMode,
        attribution: lookup.attribution,
      },
    ],
    blocks: [
      {
        id: 'blk_map_1',
        type: 'interactive_map',
        title: 'Interactive Map',
        props: {
          center: lookup.center,
          zoom: 14,
          markers: lookup.places.map((p) => ({
            id: p.id,
            label: p.name,
            lat: p.lat,
            lng: p.lng,
          })),
        },
      },
      {
        id: 'blk_places_1',
        type: 'place_grid',
        title: `Matched Places (${lookup.places.length})`,
        props: {
          items: lookup.places.map((p) => ({
            id: p.id,
            name: p.name,
            address: p.address,
            photo_url: p.photo_url,
            rating: p.rating,
            review_count: p.review_count,
            phone: p.phone,
            source_label: p.source_label,
          })),
        },
      },
    ],
  };
}

function buildDemoSchema(prompt: string, skin: AdaptiveSkin): ChameleonUISchemaType {
  const cleanPrompt = prompt.trim().slice(0, 120);

  if (skin === 'emergency') {
    return {
      schema_version: '1.0',
      session_title: `Urgent Response: ${cleanPrompt}`,
      skin: 'emergency',
      mascot_state: 'emergency',
      sources: [
        {
          name: 'Chameleon Demo Safety Template',
          mode: 'demo',
          attribution: 'Local deterministic safety guide — verify local emergency numbers.',
        },
      ],
      blocks: [
        {
          id: 'blk_emergency_1',
          type: 'emergency_banner',
          title: 'Immediate Safety Actions',
          props: {
            severity: 'critical',
            headline: 'Prioritize life safety before inspecting any damage.',
            immediate_steps: [
              'Keep clear of standing water if electrical lines or outlets may be energized.',
              'Do not touch loose cables, breakers, or wet appliances.',
              'Shut off the main electrical supply only if it can be reached from a dry, safe location.',
              'Move everyone to dry ground and wait for qualified emergency personnel.',
            ],
            contacts: [
              { label: 'General Emergency (US / Canada)', phone: '911' },
              { label: 'Fire & Rescue (Peru)', phone: '116' },
              { label: 'Police Emergency (Peru)', phone: '105' },
            ],
          },
        },
        {
          id: 'blk_timer_1',
          type: 'countdown_timer',
          title: 'Situation Check-In Timer',
          props: {
            label: 'Re-check perimeter safety and emergency dispatch status',
            duration_seconds: 180,
            auto_start: false,
          },
        },
        {
          id: 'blk_checklist_1',
          type: 'action_checklist',
          title: 'Safety Verification Checklist',
          props: {
            items: [
              { id: 'em_1', label: 'All occupants accounted for in a dry area', required: true },
              { id: 'em_2', label: 'Emergency responder contacted with exact address', required: true },
              { id: 'em_3', label: 'Pets and sensitive documents kept away from hazard zone' },
            ],
          },
        },
      ],
    };
  }

  if (skin === 'explore') {
    return {
      schema_version: '1.0',
      session_title: `Explore: ${cleanPrompt}`,
      skin: 'explore',
      mascot_state: 'ready',
      sources: [
        {
          name: 'Chameleon Demo Preview',
          mode: 'demo',
          attribution: 'Illustrative preview — live OpenStreetMap, Wikimedia, and Google Places BYOK connectors arrive in Sprint 3.',
        },
      ],
      blocks: [
        {
          id: 'blk_map_1',
          type: 'interactive_map',
          title: 'Area Overview (Demo Preview)',
          props: {
            center: { lat: -13.1631, lng: -74.2236 },
            zoom: 14,
            markers: [
              { id: 'p1', label: 'Historic Center Lodging (Sample)', lat: -13.1605, lng: -74.2252 },
              { id: 'p2', label: 'Plaza Boutique Stay (Sample)', lat: -13.1628, lng: -74.2221 },
            ],
          },
        },
        {
          id: 'blk_places_1',
          type: 'place_grid',
          title: 'Matched Places (Sample Structure)',
          props: {
            items: [
              {
                id: 'p1',
                name: 'Historic Center Lodging (Sample)',
                address: 'Near Main Square — live connector pending Sprint 3',
                photo_url: null,
                rating: null,
                review_count: null,
                phone: null,
                source_label: 'Demo Preview (no fabricated ratings)',
              },
              {
                id: 'p2',
                name: 'Plaza Boutique Stay (Sample)',
                address: 'Downtown District — live connector pending Sprint 3',
                photo_url: null,
                rating: null,
                review_count: null,
                phone: null,
                source_label: 'Demo Preview (no fabricated ratings)',
              },
            ],
          },
        },
        {
          id: 'blk_summary_1',
          type: 'summary_card',
          title: 'Live Data Notice',
          props: {
            headline: 'Explore skin activated for place discovery',
            points: [
              'Ratings and phone numbers remain empty when the active source does not supply them.',
              'Connect a BYOK LLM key in Settings to generate bespoke schemas for any topic right now.',
              'OpenStreetMap, Wikimedia Commons, and optional Google Places BYOK adapters are scheduled for Sprint 3.',
            ],
          },
        },
      ],
    };
  }

  if (skin === 'procedure') {
    return {
      schema_version: '1.0',
      session_title: `Action Plan: ${cleanPrompt}`,
      skin: 'procedure',
      mascot_state: 'ready',
      sources: [
        {
          name: 'Chameleon Demo Workflow Engine',
          mode: 'demo',
          attribution: 'Editable planning template — verify official local requirements.',
        },
      ],
      blocks: [
        {
          id: 'blk_checklist_1',
          type: 'action_checklist',
          title: 'Step-by-Step Checklist',
          props: {
            items: [
              { id: 'pr_1', label: 'Confirm zoning and premise eligibility', required: true },
              { id: 'pr_2', label: 'Prepare identity document and lease or ownership proof', required: true },
              { id: 'pr_3', label: 'Complete safety inspection affidavit', required: true },
              { id: 'pr_4', label: 'Submit application form and retain receipt' },
            ],
          },
        },
        {
          id: 'blk_calc_1',
          type: 'cost_calculator',
          title: 'Editable Cost Estimator',
          props: {
            currency: 'USD',
            fields: [
              { id: 'fee_app', label: 'Administrative filing fee', unit_value: 25, quantity: 1, min: 0, max: 10 },
              { id: 'fee_insp', label: 'Safety inspection & signage', unit_value: 40, quantity: 1, min: 0, max: 10 },
              { id: 'fee_doc', label: 'Copies and notarizations', unit_value: 5, quantity: 3, min: 0, max: 20 },
            ],
          },
        },
        {
          id: 'blk_dl_1',
          type: 'download_card',
          title: 'Export Action Plan',
          props: {
            filename: 'chameleon-action-plan.json',
            format: 'json',
            document_title: `Action Plan — ${cleanPrompt}`,
            sections: [
              'Confirm premise zoning and eligibility',
              'Assemble required identification and ownership/lease documentation',
              'Complete safety inspection and filing payment',
            ],
          },
        },
      ],
    };
  }

  return {
    schema_version: '1.0',
    session_title: cleanPrompt,
    skin: 'neutral',
    mascot_state: 'ready',
    sources: [
      {
        name: 'Chameleon Demo Mode',
        mode: 'demo',
        attribution: 'Client-side deterministic composer — add a BYOK key in Settings for open-ended LLM generation.',
      },
    ],
    blocks: [
      {
        id: 'blk_summary_1',
        type: 'summary_card',
        title: 'Structured Workspace Ready',
        props: {
          headline: `Generated layout for: "${cleanPrompt}"`,
          points: [
            'The front_man agent classified this request as a general workspace query.',
            'All UI blocks are strictly validated by Zod before entering the DOM—zero arbitrary HTML is allowed.',
            'Try asking for hotels/places, an urgent safety scenario, or a step-by-step permit checklist to see the adaptive skins morph live.',
          ],
          disclaimer: 'Running in instant zero-key Demo Mode inside your browser.',
        },
      },
      {
        id: 'blk_checklist_1',
        type: 'action_checklist',
        title: 'Quick Next Actions',
        props: {
          items: [
            { id: 'neu_1', label: 'Refine your prompt to specify location, urgency, or deliverables' },
            { id: 'neu_2', label: 'Optionally connect your own Gemini, OpenAI, or OpenRouter key in Settings' },
            { id: 'neu_3', label: 'Inspect the live WWAW manifest and trace bus in Inspector' },
          ],
        },
      },
    ],
  };
}

function buildSystemPrompt(): string {
  return [
    'You are Chameleon Web, a browser-native Generative UI composer.',
    'Respond ONLY with a single valid JSON object matching ChameleonUISchema v1.0:',
    '{ "schema_version": "1.0", "session_title": string, "skin": "neutral"|"explore"|"procedure"|"emergency", "mascot_state": "ready"|"emergency"|"fallback", "sources": [{ "name": string, "mode": "byok", "attribution": string }], "blocks": [...] }',
    'Allowed block types (id, type, title, props):',
    '- emergency_banner: { severity: "high"|"critical", headline, immediate_steps[], contacts[{ label, phone }] }',
    '- place_grid: { items[{ id, name, address, photo_url: null, rating: null, review_count: null, phone: null, source_label }] }',
    '- interactive_map: { center: { lat, lng }, zoom, markers[{ id, label, lat, lng }] }',
    '- action_checklist: { items[{ id, label, detail?, required? }] }',
    '- cost_calculator: { currency, fields[{ id, label, unit_value, quantity, min, max }] }',
    '- countdown_timer: { label, duration_seconds, auto_start }',
    '- download_card: { filename, format: "json"|"print_pdf", document_title, sections[] }',
    '- summary_card: { headline, points[], disclaimer? }',
    'Never output markdown fences, HTML tags, scripts, or fabricated ratings/phone numbers (use null if unknown).',
  ].join('\n');
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError('TIMEOUT', 'The LLM provider timed out after 20 seconds.');
    }
    throw new AppError('CORS_BLOCKED', 'Network or CORS error while contacting the selected provider.');
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function mapProviderHttpError(status: number, provider: LlmProviderId): AppError {
  if (status === 401 || status === 403) {
    return new AppError(
      'PROVIDER_AUTH_ERROR',
      `Authentication failed for ${provider} (HTTP ${status}). Verify your BYOK key or switch to Demo Mode.`,
    );
  }
  if (status === 429) {
    return new AppError(
      'RATE_LIMIT',
      `Rate limit or quota reached on ${provider} (HTTP 429). Retry shortly or switch to Demo Mode.`,
    );
  }
  return new AppError(
    'VALIDATION_ERROR',
    `${provider} returned an unexpected error (HTTP ${status}).`,
  );
}

async function invokeByokProvider(
  prompt: string,
  config: RuntimeConfig,
): Promise<{ schema: ChameleonUISchemaType; rejectedBlocks: RejectedBlockInfo[] }> {
  if (config.provider === 'webllm') {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    throw new AppError(
      'UNSUPPORTED_CAPABILITY',
      hasWebGpu
        ? 'WebLLM local weights download is scheduled for a future milestone. Switch to Demo Mode or connect a BYOK API key.'
        : 'WebGPU is not available in this browser. Switch to Demo Mode or connect a BYOK API key.',
    );
  }

  if (!config.apiKey.trim()) {
    throw new AppError(
      'PROVIDER_AUTH_ERROR',
      `No API key configured for ${config.provider}. Add your key in Settings or switch to Demo Mode.`,
    );
  }

  const systemPrompt = buildSystemPrompt();
  let rawContent = '';

  if (config.provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\nUser request: ${prompt}` }],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    if (!response.ok) throw mapProviderHttpError(response.status, config.provider);
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const endpoint =
      config.provider === 'deepseek'
        ? 'https://api.deepseek.com/chat/completions'
        : config.provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : 'https://api.openai.com/v1/chat/completions';
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!response.ok) throw mapProviderHttpError(response.status, config.provider);
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    rawContent = data.choices?.[0]?.message?.content ?? '';
  }

  let parsedJson: unknown;
  try {
    parsedJson = extractJsonObject(rawContent);
  } catch (err) {
    throw new AppError(
      'VALIDATION_ERROR',
      'The LLM response was not valid JSON.',
      [err instanceof Error ? err.message : 'JSON parse error'],
    );
  }

  const validation = parseChameleonSchemaResilient(parsedJson);
  if (!validation.success || !validation.data) {
    emitTrace('ui_composer_agent', 'Rejected invalid BYOK ChameleonUISchema payload.', 'error', {
      issues: validation.errors.join(' | '),
    });
    throw new AppError(
      'VALIDATION_ERROR',
      'The generated UI schema failed Zod safety validation.',
      validation.errors,
    );
  }
  if (validation.rejectedBlocks.length > 0) {
    emitTrace(
      'ui_composer_agent',
      `Filtered ${validation.rejectedBlocks.length} unsafe/malformed block(s) from BYOK payload.`,
      'warn',
      { rejectedIds: validation.rejectedBlocks.map((b) => b.id).join(', ') },
    );
  }
  return { schema: validation.data, rejectedBlocks: validation.rejectedBlocks };
}

function buildPeerSummarySchema(
  prompt: string,
  peer: PeerDiscoveryResult,
): ChameleonUISchemaType {
  const networkPoints = peer.manifest.networks.map(
    (net) =>
      `Network "${net.name}" (front_man: ${net.front_man}) — ${net.description || 'Published WWAW network'}`,
  );

  return {
    schema_version: '1.0',
    session_title: `Peer Site: ${peer.manifest.site_name || peer.origin}`,
    skin: 'explore',
    mascot_state: 'ready',
    sources: [
      {
        name: peer.manifest.site_name || peer.origin,
        mode: 'peer',
        attribution: `Discovered with explicit visitor consent from ${peer.manifestUrl}`,
      },
    ],
    blocks: [
      {
        id: 'blk_peer_summary',
        type: 'summary_card',
        title: `Connected WWAW Peer: ${peer.manifest.site_name || peer.origin}`,
        props: {
          headline:
            peer.manifest.description ||
            `Discovered ${peer.manifest.networks.length} agent network(s) for: "${prompt.slice(0, 80)}"`,
          points:
            networkPoints.length > 0
              ? networkPoints
              : ['Peer manifest loaded with zero published networks.'],
          disclaimer: 'Fetched over CORS with credentials omitted. No BYOK keys were shared.',
        },
      },
    ],
  };
}

export async function runAgentTurn(
  prompt: string,
  inputMode: 'text' | 'voice' = 'text',
  overrideConfig?: RuntimeConfig,
  peerDiscovery?: PeerDiscoveryResult | null,
): Promise<RuntimeTurnResult> {
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) {
    throw new AppError('VALIDATION_ERROR', 'Please enter a request before submitting.');
  }

  const config = overrideConfig ?? getActiveRuntimeConfig();
  const startedAt = performance.now();
  const steps: AgentTraceStep[] = [];

  try {
    const frontStart = performance.now();
    const skin = peerDiscovery ? 'explore' : classifyIntentSkin(cleanPrompt);
    const frontMs = Math.max(1, Math.round(performance.now() - frontStart));
    steps.push({
      agent: 'chameleon_orchestrator',
      role: 'front_man',
      durationMs: frontMs,
      summary: `Classified intent skin="${skin}" from ${inputMode} input.`,
    });
    emitTrace('chameleon_orchestrator', `Classified intent as "${skin}".`, 'info', {
      inputMode,
      provider: config.provider,
    });

    const specialist = peerDiscovery
      ? 'peer_resolver'
      : skin === 'explore'
        ? 'places_agent'
        : 'action_agent';
    const specStart = performance.now();
    let rawSchema: ChameleonUISchemaType;
    let rejectedBlocks: RejectedBlockInfo[] = [];

    if (peerDiscovery) {
      rawSchema = buildPeerSummarySchema(cleanPrompt, peerDiscovery);
    } else if (config.provider === 'demo') {
      rawSchema =
        skin === 'explore'
          ? await buildDemoExploreSchema(cleanPrompt)
          : buildDemoSchema(cleanPrompt, skin);
    } else {
      const byokResult = await invokeByokProvider(cleanPrompt, config);
      rawSchema = byokResult.schema;
      rejectedBlocks = byokResult.rejectedBlocks;
    }

    const specMs = Math.max(1, Math.round(performance.now() - specStart));
    steps.push({
      agent: specialist,
      role: 'specialist',
      durationMs: specMs,
      summary: peerDiscovery
        ? `Integrated manifest from peer ${peerDiscovery.origin}.`
        : config.provider === 'demo'
          ? 'Composed structured blocks via zero-key Demo Mode.'
          : `Received structured payload from ${config.provider} (${config.model}).`,
    });

    const compStart = performance.now();
    const validated = parseChameleonSchemaResilient(rawSchema);
    const compMs = Math.max(1, Math.round(performance.now() - compStart));
    if (!validated.success || !validated.data) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Generated UI schema failed validation.',
        validated.errors,
      );
    }
    const allRejected = [...rejectedBlocks, ...validated.rejectedBlocks];

    steps.push({
      agent: 'ui_composer_agent',
      role: 'specialist',
      durationMs: compMs,
      summary: `Validated ${validated.data.blocks.length} typed block(s) with Zod.`,
    });
    emitTrace(
      'ui_composer_agent',
      `Rendered ${validated.data.blocks.length} validated block(s) under skin "${validated.data.skin}".`,
      'info',
      {
        blockCount: validated.data.blocks.length,
        provider: config.provider,
      },
    );

    const totalDurationMs = Math.max(1, Math.round(performance.now() - startedAt));
    return {
      schema: validated.data,
      skin: validated.data.skin,
      providerUsed: config.provider,
      totalDurationMs,
      steps,
      rejectedBlocks: allRejected,
    };
  } catch (err) {
    const appError = toAppError(err);
    emitTrace('agent-runtime', appError.message, 'error', {
      code: appError.code,
      provider: config.provider,
    });
    throw appError;
  }
}
