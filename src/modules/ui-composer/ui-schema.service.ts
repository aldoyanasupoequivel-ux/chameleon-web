import { z } from 'zod';

export const SkinSchema = z.enum(['neutral', 'explore', 'procedure', 'emergency']);
export type AdaptiveSkin = z.infer<typeof SkinSchema>;

export const MascotStateSchema = z.enum([
  'idle',
  'listening',
  'thinking',
  'ready',
  'emergency',
  'fallback',
]);
export type MascotState = z.infer<typeof MascotStateSchema>;

const UNSAFE_TEXT_PATTERN = /<\s*(script|iframe|object|embed|svg|style)\b|on[a-z]+\s*=|javascript:/i;

const SafeTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(600)
  .refine((val) => !UNSAFE_TEXT_PATTERN.test(val), {
    message: 'Unsafe HTML or script pattern is not permitted.',
  });

const SafeUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Only http and https URLs are permitted.' },
  );

const SafePhoneSchema = z
  .string()
  .trim()
  .regex(/^[+0-9()\s-]{2,24}$/, 'Invalid phone number format.');

const SourceRefSchema = z
  .object({
    name: SafeTextSchema,
    mode: z.enum(['live', 'demo', 'cache', 'peer', 'byok']),
    attribution: SafeTextSchema,
  })
  .strict();

const PlaceItemSchema = z
  .object({
    id: z.string().min(1).max(80),
    name: SafeTextSchema,
    address: SafeTextSchema,
    photo_url: SafeUrlSchema.nullable(),
    rating: z.number().min(0).max(5).nullable(),
    review_count: z.number().int().min(0).nullable(),
    phone: SafePhoneSchema.nullable(),
    source_label: SafeTextSchema,
  })
  .strict();

const PlaceGridBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('place_grid'),
    title: SafeTextSchema,
    props: z
      .object({
        items: z.array(PlaceItemSchema).max(24),
      })
      .strict(),
  })
  .strict();

const MapMarkerSchema = z
  .object({
    id: z.string().min(1).max(80),
    label: SafeTextSchema,
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .strict();

const InteractiveMapBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('interactive_map'),
    title: SafeTextSchema,
    props: z
      .object({
        center: z
          .object({
            lat: z.number().min(-90).max(90),
            lng: z.number().min(-180).max(180),
          })
          .strict(),
        zoom: z.number().int().min(1).max(19),
        markers: z.array(MapMarkerSchema).max(50),
      })
      .strict(),
  })
  .strict();

const EmergencyBannerBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('emergency_banner'),
    title: SafeTextSchema,
    props: z
      .object({
        severity: z.enum(['high', 'critical']),
        headline: SafeTextSchema,
        immediate_steps: z.array(SafeTextSchema).min(1).max(8),
        contacts: z
          .array(
            z
              .object({
                label: SafeTextSchema,
                phone: SafePhoneSchema,
              })
              .strict(),
          )
          .max(6),
      })
      .strict(),
  })
  .strict();

const ActionChecklistBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('action_checklist'),
    title: SafeTextSchema,
    props: z
      .object({
        items: z
          .array(
            z
              .object({
                id: z.string().min(1).max(80),
                label: SafeTextSchema,
                detail: SafeTextSchema.optional(),
                required: z.boolean().optional(),
              })
              .strict(),
          )
          .min(1)
          .max(20),
      })
      .strict(),
  })
  .strict();

const CostCalculatorBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('cost_calculator'),
    title: SafeTextSchema,
    props: z
      .object({
        currency: z.string().trim().min(1).max(8),
        fields: z
          .array(
            z
              .object({
                id: z.string().min(1).max(80),
                label: SafeTextSchema,
                unit_value: z.number().min(0).max(1_000_000),
                quantity: z.number().min(0).max(10_000),
                min: z.number().min(0).max(10_000),
                max: z.number().min(0).max(10_000),
              })
              .strict(),
          )
          .min(1)
          .max(12),
      })
      .strict(),
  })
  .strict();

const CountdownTimerBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('countdown_timer'),
    title: SafeTextSchema,
    props: z
      .object({
        label: SafeTextSchema,
        duration_seconds: z.number().int().min(10).max(86_400),
        auto_start: z.boolean(),
      })
      .strict(),
  })
  .strict();

const DownloadCardBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('download_card'),
    title: SafeTextSchema,
    props: z
      .object({
        filename: z
          .string()
          .trim()
          .regex(/^[a-zA-Z0-9._-]{1,80}$/, 'Invalid filename.'),
        format: z.enum(['json', 'print_pdf']),
        document_title: SafeTextSchema,
        sections: z.array(SafeTextSchema).min(1).max(12),
      })
      .strict(),
  })
  .strict();

const SummaryCardBlockSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.literal('summary_card'),
    title: SafeTextSchema,
    props: z
      .object({
        headline: SafeTextSchema,
        points: z.array(SafeTextSchema).min(1).max(10),
        disclaimer: SafeTextSchema.optional(),
      })
      .strict(),
  })
  .strict();

export const ChameleonBlockSchema = z.discriminatedUnion('type', [
  PlaceGridBlockSchema,
  InteractiveMapBlockSchema,
  EmergencyBannerBlockSchema,
  ActionChecklistBlockSchema,
  CostCalculatorBlockSchema,
  CountdownTimerBlockSchema,
  DownloadCardBlockSchema,
  SummaryCardBlockSchema,
]);
export type ChameleonBlock = z.infer<typeof ChameleonBlockSchema>;

export const ChameleonUISchema = z
  .object({
    schema_version: z.literal('1.0'),
    session_title: SafeTextSchema,
    skin: SkinSchema,
    mascot_state: MascotStateSchema,
    sources: z.array(SourceRefSchema).max(10),
    blocks: z.array(ChameleonBlockSchema).min(1).max(12),
  })
  .strict();
export type ChameleonUISchemaType = z.infer<typeof ChameleonUISchema>;

export interface SchemaValidationResult {
  success: boolean;
  data: ChameleonUISchemaType | null;
  errors: string[];
}

export interface RejectedBlockInfo {
  index: number;
  id: string;
  reasons: string[];
}

export interface ResilientSchemaResult {
  success: boolean;
  data: ChameleonUISchemaType | null;
  rejectedBlocks: RejectedBlockInfo[];
  errors: string[];
}

export function parseChameleonSchema(input: unknown): SchemaValidationResult {
  const result = ChameleonUISchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data, errors: [] };
  }
  const errors = result.error.issues.map(
    (issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`,
  );
  return { success: false, data: null, errors };
}

export function parseChameleonSchemaResilient(input: unknown): ResilientSchemaResult {
  const strict = parseChameleonSchema(input);
  if (strict.success && strict.data) {
    return { success: true, data: strict.data, rejectedBlocks: [], errors: [] };
  }

  if (!input || typeof input !== 'object' || !Array.isArray((input as { blocks?: unknown }).blocks)) {
    return { success: false, data: null, rejectedBlocks: [], errors: strict.errors };
  }

  const raw = input as Record<string, unknown>;
  const rawBlocks = raw.blocks as unknown[];
  const validBlocks: ChameleonBlock[] = [];
  const rejectedBlocks: RejectedBlockInfo[] = [];

  rawBlocks.forEach((candidate, index) => {
    const parsedBlock = ChameleonBlockSchema.safeParse(candidate);
    if (parsedBlock.success) {
      validBlocks.push(parsedBlock.data);
    } else {
      const candidateId =
        candidate && typeof candidate === 'object' && typeof (candidate as { id?: unknown }).id === 'string'
          ? (candidate as { id: string }).id
          : `block_${index}`;
      rejectedBlocks.push({
        index,
        id: candidateId,
        reasons: parsedBlock.error.issues.map(
          (issue) => `${issue.path.join('.') || 'block'}: ${issue.message}`,
        ),
      });
    }
  });

  if (validBlocks.length === 0) {
    return { success: false, data: null, rejectedBlocks, errors: strict.errors };
  }

  const envelope = ChameleonUISchema.safeParse({ ...raw, blocks: validBlocks });
  if (!envelope.success) {
    return {
      success: false,
      data: null,
      rejectedBlocks,
      errors: envelope.error.issues.map(
        (issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`,
      ),
    };
  }

  return {
    success: true,
    data: envelope.data,
    rejectedBlocks,
    errors: [],
  };
}
