import { useEffect } from 'react';
import { ExternalLink, MapPin, Phone, Star, X } from 'lucide-react';
import type { ChameleonBlock } from './ui-schema.service.ts';

type PlaceItem = Extract<ChameleonBlock, { type: 'place_grid' }>['props']['items'][number];

interface PlaceDetailModalProps {
  place: PlaceItem | null;
  coords?: { lat: number; lng: number } | null;
  onClose: () => void;
}

export function PlaceDetailModal({ place, coords, onClose }: PlaceDetailModalProps) {
  useEffect(() => {
    if (!place) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [place, onClose]);

  if (!place) return null;

  const directionsUrl = coords
    ? `https://www.openstreetmap.org/directions?to=${coords.lat},${coords.lng}`
    : `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${place.name} ${place.address}`)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="place-detail-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-t-3xl border shadow-xl sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-main)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        {place.photo_url ? (
          <img
            src={place.photo_url}
            alt={place.name}
            className="aspect-[16/9] w-full object-cover"
          />
        ) : (
          <div
            className="flex aspect-[16/9] w-full items-center justify-center"
            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
          >
            <MapPin className="h-10 w-10" aria-hidden="true" />
          </div>
        )}

        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="place-detail-title" className="font-display text-xl font-bold">
                {place.name}
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                {place.address}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close place details"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {place.rating !== null ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-primary)' }}
              >
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                {place.rating.toFixed(1)}
                {place.review_count !== null ? ` (${place.review_count} reviews)` : ''}
              </span>
            ) : (
              <span
                className="rounded-full px-3 py-1"
                style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
              >
                No rating published by open source
              </span>
            )}
            <span
              className="rounded-full px-3 py-1"
              style={{ backgroundColor: 'var(--surface-elevated)', color: 'var(--text-muted)' }}
            >
              Source: {place.source_label}
            </span>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            {place.phone && (
              <a
                href={`tel:${place.phone.replace(/\s+/g, '')}`}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-on-primary)' }}
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call {place.phone}
              </a>
            )}
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-main)' }}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Directions
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
