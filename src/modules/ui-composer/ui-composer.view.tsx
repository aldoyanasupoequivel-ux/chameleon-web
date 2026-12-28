import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  MapPin,
  Pause,
  Phone,
  Play,
  RotateCcw,
  Star,
  Timer,
} from 'lucide-react';
import { publishWebMcpEvent } from '../../core/webmcp.service.ts';
import { PlaceDetailModal } from './PlaceDetailModal.view.tsx';
import type {
  ChameleonBlock,
  ChameleonUISchemaType,
  RejectedBlockInfo,
} from './ui-schema.service.ts';

const LazyLeafletMap = lazy(() =>
  import('./LeafletMap.view.tsx').then((mod) => ({ default: mod.LeafletMapView })),
);

interface BlockBoundaryState {
  hasError: boolean;
}

class BlockErrorBoundary extends Component<{ blockId: string; children: ReactNode }, BlockBoundaryState> {
  state: BlockBoundaryState = { hasError: false };

  static getDerivedStateFromError(): BlockBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--status-error-bg)',
            borderColor: 'var(--status-error)',
            color: 'var(--status-error)',
          }}
        >
          Unable to render block {this.props.blockId}. Other blocks remain active.
        </div>
      );
    }
    return this.props.children;
  }
}

function EmergencyBannerBlock({ block }: { block: Extract<ChameleonBlock, { type: 'emergency_banner' }> }) {
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  const handleCopy = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      window.setTimeout(() => setCopiedPhone(null), 1800);
    } catch {
      setCopiedPhone(null);
    }
  };

  return (
    <section
      aria-live="assertive"
      className="rounded-2xl border-2 p-6 shadow-sm"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--status-error)',
      }}
    >
      <div className="mb-3 flex items-center gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: 'var(--status-error-bg)', color: 'var(--status-error)' }}
        >
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--status-error)' }}>
            {block.props.severity} priority
          </p>
          <h2 className="text-xl font-bold">{block.title}</h2>
        </div>
      </div>

      <p className="mb-4 text-base font-medium">{block.props.headline}</p>

      <ol className="mb-5 space-y-2 text-sm leading-relaxed">
        {block.props.immediate_steps.map((step, index) => (
          <li key={step} className="flex gap-3">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
              style={{ backgroundColor: 'var(--status-error)', color: '#ffffff' }}
            >
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      {block.props.contacts.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {block.props.contacts.map((contact) => (
            <div
              key={`${contact.label}-${contact.phone}`}
              className="flex flex-col gap-2 rounded-xl border p-3"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-elevated)' }}
            >
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {contact.label}
              </span>
              <span className="font-mono text-lg font-bold tabular-nums">{contact.phone}</span>
              <div className="flex gap-2">
                <a
                  href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                  onClick={() =>
                    publishWebMcpEvent('emergency_contact_clicked', block.id, {
                      phone: contact.phone,
                    })
                  }
                  className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold"
                  style={{ backgroundColor: 'var(--status-error)', color: '#ffffff' }}
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  Call
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy(contact.phone)}
                  className="flex min-h-[52px] min-w-[52px] items-center justify-center rounded-xl border px-3 text-sm"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
                  aria-label={`Copy ${contact.phone}`}
                >
                  {copiedPhone === contact.phone ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type PlaceItem = Extract<ChameleonBlock, { type: 'place_grid' }>['props']['items'][number];

function PlaceGridBlock({
  block,
  onSelectPlace,
}: {
  block: Extract<ChameleonBlock, { type: 'place_grid' }>;
  onSelectPlace: (item: PlaceItem) => void;
}) {
  return (
    <section
      className="rounded-3xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <h2 className="mb-4 text-lg font-bold">{block.title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {block.props.items.map((item) => (
          <article
            key={item.id}
            className="overflow-hidden rounded-2xl border transition-opacity hover:opacity-95"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-elevated)' }}
          >
            <button
              type="button"
              onClick={() => {
                publishWebMcpEvent('place_selected', block.id, { placeId: item.id });
                onSelectPlace(item);
              }}
              className="block w-full text-left"
            >
              {item.photo_url ? (
                <img
                  src={item.photo_url}
                  alt={item.name}
                  loading="lazy"
                  className="aspect-[16/10] w-full object-cover"
                />
              ) : (
                <div
                  className="flex aspect-[16/10] w-full items-center justify-center"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                >
                  <MapPin className="h-8 w-8" aria-hidden="true" />
                </div>
              )}
              <div className="space-y-1.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold">{item.name}</h3>
                  {item.rating !== null && (
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.rating.toFixed(1)}
                      {item.review_count !== null ? ` (${item.review_count})` : ''}
                    </span>
                  )}
                </div>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  {item.address}
                </p>
                <p className="pt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Source: {item.source_label} · Tap for details
                </p>
              </div>
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function InteractiveMapBlock({
  block,
  onSelectMarker,
}: {
  block: Extract<ChameleonBlock, { type: 'interactive_map' }>;
  onSelectMarker: (markerId: string) => void;
}) {
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

  return (
    <section
      className="rounded-3xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{block.title}</h2>
        <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
          {block.props.center.lat.toFixed(4)}, {block.props.center.lng.toFixed(4)}
        </span>
      </div>
      {!isJsdom ? (
        <Suspense
          fallback={
            <div
              className="flex h-72 items-center justify-center rounded-2xl border text-sm"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-elevated)' }}
            >
              Loading OpenStreetMap...
            </div>
          }
        >
          <LazyLeafletMap
            center={block.props.center}
            zoom={block.props.zoom}
            markers={block.props.markers}
            onSelectMarker={onSelectMarker}
          />
        </Suspense>
      ) : (
        <div
          className="rounded-2xl border p-4 text-sm"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-elevated)' }}
        >
          Map markers ({block.props.markers.length})
        </div>
      )}
    </section>
  );
}

function ActionChecklistBlock({
  block,
  initialChecked,
}: {
  block: Extract<ChameleonBlock, { type: 'action_checklist' }>;
  initialChecked?: string[];
}) {
  const [checkedIds, setCheckedIds] = useState<string[]>(initialChecked ?? []);

  const toggle = (id: string) => {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      publishWebMcpEvent('checklist_updated', block.id, { checkedIds: next });
      return next;
    });
  };

  const progress = Math.round((checkedIds.length / block.props.items.length) * 100);

  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
          <h2 className="text-lg font-bold">{block.title}</h2>
        </div>
        <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {checkedIds.length}/{block.props.items.length} ({progress}%)
        </span>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-elevated)' }}>
        <div
          className="h-full transition-all"
          style={{ width: `${progress}%`, backgroundColor: 'var(--brand-primary)' }}
        />
      </div>
      <ul className="space-y-2">
        {block.props.items.map((item) => {
          const checked = checkedIds.includes(item.id);
          return (
            <li key={item.id}>
              <label
                className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm"
                style={{
                  borderColor: checked ? 'var(--brand-primary)' : 'var(--border-subtle)',
                  backgroundColor: checked ? 'var(--brand-soft)' : 'transparent',
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(item.id)}
                  className="h-4 w-4 accent-current"
                />
                <span className={checked ? 'line-through opacity-75' : ''}>
                  {item.label}
                  {item.required ? ' *' : ''}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CostCalculatorBlock({
  block,
  initialQuantities,
}: {
  block: Extract<ChameleonBlock, { type: 'cost_calculator' }>;
  initialQuantities?: Record<string, number>;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>(() => ({
    ...Object.fromEntries(block.props.fields.map((field) => [field.id, field.quantity])),
    ...(initialQuantities ?? {}),
  }));

  const total = block.props.fields.reduce(
    (sum, field) => sum + field.unit_value * (quantities[field.id] ?? field.quantity),
    0,
  );

  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="mb-4 flex items-center gap-2">
        <Calculator className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
        <h2 className="text-lg font-bold">{block.title}</h2>
      </div>
      <div className="space-y-3">
        {block.props.fields.map((field) => {
          const qty = quantities[field.id] ?? field.quantity;
          return (
            <div
              key={field.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <p className="font-medium">{field.label}</p>
                <p className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {block.props.currency} {field.unit_value.toFixed(2)} each
                </p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={qty}
                  aria-label={`Quantity for ${field.label}`}
                  onChange={(event) => {
                    const next = Math.max(field.min, Math.min(field.max, Number(event.target.value) || 0));
                    setQuantities((prev) => {
                      const updated = { ...prev, [field.id]: next };
                      publishWebMcpEvent('calculator_updated', block.id, { quantities: updated });
                      return updated;
                    });
                  }}
                  className="min-h-[44px] w-20 rounded-lg border px-2 text-right font-mono tabular-nums"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--surface-elevated)',
                    color: 'var(--text-main)',
                  }}
                />
                <span className="w-24 text-right font-mono font-semibold tabular-nums">
                  {block.props.currency} {(field.unit_value * qty).toFixed(2)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div
        className="mt-4 flex items-center justify-between rounded-xl p-4"
        style={{ backgroundColor: 'var(--brand-soft)' }}
      >
        <span className="text-sm font-semibold">Estimated Total</span>
        <span className="font-mono text-xl font-bold tabular-nums" style={{ color: 'var(--brand-primary)' }}>
          {block.props.currency} {total.toFixed(2)}
        </span>
      </div>
    </section>
  );
}

function CountdownTimerBlock({ block }: { block: Extract<ChameleonBlock, { type: 'countdown_timer' }> }) {
  const [remaining, setRemaining] = useState(block.props.duration_seconds);
  const [running, setRunning] = useState(block.props.auto_start);

  useEffect(() => {
    if (!running || remaining <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, remaining]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="mb-2 flex items-center gap-2">
        <Timer className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
        <h2 className="text-lg font-bold">{block.title}</h2>
      </div>
      <p className="mb-4 text-sm" style={{ color: 'var(--text-muted)' }}>
        {block.props.label}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <span className="font-mono text-3xl font-bold tabular-nums">
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRunning((prev) => !prev)}
            className="flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
          >
            {running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setRemaining(block.props.duration_seconds);
            }}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}

function DownloadCardBlock({ block }: { block: Extract<ChameleonBlock, { type: 'download_card' }> }) {
  const handleDownload = () => {
    const content = JSON.stringify(
      {
        title: block.props.document_title,
        generated_at: new Date().toISOString(),
        sections: block.props.sections,
      },
      null,
      2,
    );
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = block.props.filename;
    anchor.click();
    URL.revokeObjectURL(url);
    publishWebMcpEvent('document_exported', block.id, { filename: block.props.filename });
  };

  return (
    <section
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="flex items-start gap-3">
        <FileText className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
        <div>
          <h2 className="text-base font-bold">{block.title}</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {block.props.document_title}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleDownload}
        className="flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Download {block.props.format === 'json' ? 'JSON' : 'Document'}
      </button>
    </section>
  );
}

function SummaryCardBlock({ block }: { block: Extract<ChameleonBlock, { type: 'summary_card' }> }) {
  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--surface-card)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <h2 className="mb-1 text-lg font-bold">{block.title}</h2>
      <p className="mb-3 text-sm font-medium" style={{ color: 'var(--brand-primary)' }}>
        {block.props.headline}
      </p>
      <ul className="space-y-2 text-sm leading-relaxed" style={{ color: 'var(--text-main)' }}>
        {block.props.points.map((point) => (
          <li key={point} className="flex gap-2.5">
            <span
              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            />
            <span>{point}</span>
          </li>
        ))}
      </ul>
      {block.props.disclaimer && (
        <p className="mt-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          {block.props.disclaimer}
        </p>
      )}
    </section>
  );
}

function renderBlock(
  block: ChameleonBlock,
  initialBlockStates: Record<string, unknown>,
  onSelectPlace: (item: PlaceItem) => void,
  onSelectMarker: (markerId: string) => void,
) {
  const saved = initialBlockStates[block.id] as Record<string, unknown> | undefined;
  switch (block.type) {
    case 'emergency_banner':
      return <EmergencyBannerBlock block={block} />;
    case 'place_grid':
      return <PlaceGridBlock block={block} onSelectPlace={onSelectPlace} />;
    case 'interactive_map':
      return <InteractiveMapBlock block={block} onSelectMarker={onSelectMarker} />;
    case 'action_checklist':
      return (
        <ActionChecklistBlock
          block={block}
          initialChecked={Array.isArray(saved?.checkedIds) ? (saved.checkedIds as string[]) : undefined}
        />
      );
    case 'cost_calculator':
      return (
        <CostCalculatorBlock
          block={block}
          initialQuantities={
            saved?.quantities && typeof saved.quantities === 'object'
              ? (saved.quantities as Record<string, number>)
              : undefined
          }
        />
      );
    case 'countdown_timer':
      return <CountdownTimerBlock block={block} />;
    case 'download_card':
      return <DownloadCardBlock block={block} />;
    case 'summary_card':
      return <SummaryCardBlock block={block} />;
  }
}

export function UiComposerSkeleton() {
  return (
    <div aria-busy="true" aria-label="Composing interface" className="space-y-4">
      <div
        className="h-32 animate-pulse rounded-2xl border"
        style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <div
          className="h-44 animate-pulse rounded-2xl border"
          style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
        />
        <div
          className="h-44 animate-pulse rounded-2xl border"
          style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
        />
      </div>
    </div>
  );
}

export function orderBlocksForSkin(schema: ChameleonUISchemaType): ChameleonBlock[] {
  if (schema.skin !== 'emergency') {
    return schema.blocks;
  }
  const banners = schema.blocks.filter((b) => b.type === 'emergency_banner');
  const rest = schema.blocks.filter((b) => b.type !== 'emergency_banner');
  return [...banners, ...rest];
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

interface UiComposerViewProps {
  schema: ChameleonUISchemaType;
  progressive?: boolean;
  rejectedBlocks?: RejectedBlockInfo[];
  initialBlockStates?: Record<string, unknown>;
}

export function UiComposerView({
  schema,
  progressive = true,
  rejectedBlocks = [],
  initialBlockStates = {},
}: UiComposerViewProps) {
  const orderedBlocks = orderBlocksForSkin(schema);
  const immediate = !progressive || schema.skin === 'emergency' || prefersReducedMotion();
  const [visibleCount, setVisibleCount] = useState(immediate ? orderedBlocks.length : 1);
  const [selectedPlace, setSelectedPlace] = useState<PlaceItem | null>(null);

  const allPlaces = orderedBlocks
    .filter((b): b is Extract<ChameleonBlock, { type: 'place_grid' }> => b.type === 'place_grid')
    .flatMap((b) => b.props.items);
  const allMarkers = orderedBlocks
    .filter((b): b is Extract<ChameleonBlock, { type: 'interactive_map' }> => b.type === 'interactive_map')
    .flatMap((b) => b.props.markers);

  const handleSelectMarker = (markerId: string) => {
    const found = allPlaces.find((p) => p.id === markerId);
    if (found) setSelectedPlace(found);
  };

  const selectedCoords = selectedPlace
    ? allMarkers.find((m) => m.id === selectedPlace.id) ?? null
    : null;

  useEffect(() => {
    if (immediate) {
      setVisibleCount(orderedBlocks.length);
      return;
    }
    setVisibleCount(1);
    if (orderedBlocks.length <= 1) return;

    const timer = window.setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= orderedBlocks.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 1;
      });
    }, 90);

    return () => window.clearInterval(timer);
  }, [schema, orderedBlocks.length, immediate]);

  return (
    <div className="space-y-5" aria-live={schema.skin === 'emergency' ? 'assertive' : 'polite'}>
      {rejectedBlocks.length > 0 && (
        <div
          role="status"
          className="rounded-2xl border px-4 py-3 text-xs"
          style={{
            backgroundColor: 'var(--status-warn-bg)',
            borderColor: 'var(--status-warn)',
            color: 'var(--status-warn)',
          }}
        >
          Filtered {rejectedBlocks.length} unsafe or malformed block(s) during Zod validation.
          Details are available in WWAW Inspector.
        </div>
      )}

      {orderedBlocks.map((block, index) => (
        <BlockErrorBoundary key={block.id} blockId={block.id}>
          {index < visibleCount ? (
            renderBlock(block, initialBlockStates, setSelectedPlace, handleSelectMarker)
          ) : (
            <div
              aria-busy="true"
              className="h-32 animate-pulse rounded-2xl border"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          )}
        </BlockErrorBoundary>
      ))}

      <PlaceDetailModal
        place={selectedPlace}
        coords={selectedCoords}
        onClose={() => setSelectedPlace(null)}
      />
    </div>
  );
}
