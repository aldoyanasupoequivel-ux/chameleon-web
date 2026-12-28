import type {
  AdaptiveSkin,
  ChameleonUISchemaType,
  RejectedBlockInfo,
} from '../ui-composer/ui-schema.service.ts';

export type LlmProviderId = 'demo' | 'deepseek' | 'gemini' | 'openai' | 'openrouter' | 'webllm';

export interface ProviderDescriptor {
  id: LlmProviderId;
  label: string;
  description: string;
  requiresKey: boolean;
  defaultModel: string;
}

export interface RuntimeConfig {
  provider: LlmProviderId;
  model: string;
  apiKey: string;
}

export interface AgentTraceStep {
  agent: string;
  role: 'front_man' | 'specialist';
  durationMs: number;
  summary: string;
}

export interface RuntimeTurnResult {
  schema: ChameleonUISchemaType;
  skin: AdaptiveSkin;
  providerUsed: LlmProviderId;
  totalDurationMs: number;
  steps: AgentTraceStep[];
  rejectedBlocks?: RejectedBlockInfo[];
}

export interface WWAWManifest {
  manifest_version: string;
  site_name: string;
  description: string;
  llm_router: {
    default_provider: string;
    default_fallback: string;
    supported_providers: string[];
  };
  peer_policy: string;
  require_user_consent: boolean;
  forward_visitor_credentials: boolean;
  allowed_peers: string[];
  networks: Array<{
    name: string;
    description: string;
    front_man: string;
    hocon: string;
    capabilities: string[];
  }>;
  actions?: {
    agentTools: Array<{
      name: string;
      description: string;
      input_schema: Record<string, unknown>;
    }>;
  };
}

export interface WWAWNetworkDefinition {
  metadata: {
    description: string;
    sample_queries: string[];
  };
  llm_config: {
    model_name: string;
  };
  max_steps: number;
  cruse?: { version: number };
  tools: Array<{
    name: string;
    function: {
      description: string;
      parameters: Record<string, unknown>;
    };
    instructions: string;
    tools?: string[];
  }>;
}
