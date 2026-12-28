import { useEffect, useRef, useState } from 'react';
import type { MascotState } from '../modules/ui-composer/ui-schema.service.ts';

interface ChameleonMascotProps {
  state: MascotState;
  size?: number;
  className?: string;
  interactive?: boolean;
}

const STATE_LABEL: Record<MascotState, string> = {
  idle: 'Chameleon ready for input',
  listening: 'Chameleon listening to voice input',
  thinking: 'Chameleon composing interface',
  ready: 'Chameleon interface ready',
  emergency: 'Chameleon high-priority alert mode',
  fallback: 'Chameleon fallback mode',
};

/* Clean, joyful flat-vector palette (inspired by Family editorial illustrations) */
export const CHAMELEON_PALETTE = [
  { body: '#22A06B', belly: '#86EFAC', crest: '#15803D' },
  { body: '#3B82F6', belly: '#93C5FD', crest: '#1D4ED8' },
  { body: '#F97316', belly: '#FDBA74', crest: '#C2410C' },
  { body: '#8B5CF6', belly: '#C4B5FD', crest: '#6D28D9' },
  { body: '#EAB308', belly: '#FDE047', crest: '#A16207' },
  { body: '#EC4899', belly: '#F9A8D4', crest: '#BE185D' },
];

const EYE_CENTER = { x: 85, y: 54 };
const MAX_PUPIL_OFFSET = 2.6;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function ChameleonMascot({
  state,
  size = 96,
  className = '',
  interactive = false,
}: ChameleonMascotProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [paletteIndex, setPaletteIndex] = useState<number | null>(null);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setPaletteIndex(null);
  }, [state]);

  useEffect(() => {
    if (state !== 'thinking' || prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      setPaletteIndex((prev) => ((prev ?? -1) + 1) % CHAMELEON_PALETTE.length);
    }, 480);
    return () => window.clearInterval(id);
  }, [state]);

  useEffect(() => {
    if (!interactive) return;
    const handleMove = (event: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const eyeX = rect.left + (EYE_CENTER.x / 128) * rect.width;
      const eyeY = rect.top + (EYE_CENTER.y / 128) * rect.height;
      const dx = event.clientX - eyeX;
      const dy = event.clientY - eyeY;
      const distance = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, distance / 180);
      setPupil({
        x: (dx / distance) * MAX_PUPIL_OFFSET * strength,
        y: (dy / distance) * MAX_PUPIL_OFFSET * strength,
      });
    };
    window.addEventListener('pointermove', handleMove);
    return () => window.removeEventListener('pointermove', handleMove);
  }, [interactive]);

  const activePalette = paletteIndex !== null ? CHAMELEON_PALETTE[paletteIndex] : null;
  const bodyFill =
    activePalette?.body ??
    (state === 'emergency'
      ? 'var(--status-error)'
      : state === 'fallback'
        ? 'var(--status-warn)'
        : 'var(--mascot-accent)');
  const accentDetail = activePalette?.belly ?? '#FFFFFF';
  const crestFill = activePalette?.crest ?? bodyFill;
  const bodyAnimation = state === 'idle' || state === 'thinking' ? 'mascot-float' : '';

  const svg = (
    <svg
      ref={svgRef}
      role="img"
      aria-label={STATE_LABEL[state]}
      data-mascot-state={state}
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      className={interactive ? '' : className}
    >
      {state === 'listening' && (
        <circle cx="64" cy="64" r="54" fill={bodyFill} className="mascot-pulse" />
      )}
      <g className={bodyAnimation}>
        {/* Soft rounded tail curl */}
        <path
          className="mascot-shift"
          d="M34 80c-12 0-20-7.5-20-17.5 0-8.2 6.2-14 13.5-14 6 0 10.2 4 10.2 9 0 3.8-2.7 6.5-6.2 6.5-2.6 0-4.5-1.7-4.5-4"
          stroke={bodyFill}
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Friendly plump body silhouette */}
        <path
          className="mascot-shift"
          d="M32 79c4-26 23-44 49-44 16 0 29 9 33 23.5 1.8 6.4 3.5 10.5 0 15.5-5.5 7.8-17 14-35 14H48c-8 0-14-3.5-16-9Z"
          fill={bodyFill}
        />
        {/* Soft head casque / crest */}
        <path
          className="mascot-shift"
          d="M68 36c6-7 16-9 24-4 3 1.8 4 5.5 2 8"
          fill={crestFill}
          opacity="0.85"
        />
        {/* Playful flat belly & stripe spots */}
        <path
          className="mascot-shift"
          d="M48 80h32c9 0 17-3 22-8-6 9-16 14-29 14H50c-5 0-8-2-10-6h8Z"
          fill={accentDetail}
          opacity="0.45"
        />
        <rect x="52" y="52" width="7" height="16" rx="3.5" fill={accentDetail} opacity="0.38" className="mascot-shift" />
        <rect x="64" y="48" width="7" height="20" rx="3.5" fill={accentDetail} opacity="0.38" className="mascot-shift" />
        {/* Rounded legs */}
        <path
          className="mascot-shift"
          d="M52 86v12m29-12v12"
          stroke={crestFill}
          strokeWidth="8"
          strokeLinecap="round"
        />
        {/* Expressive friendly eye */}
        <circle cx={EYE_CENTER.x} cy={EYE_CENTER.y} r="12" fill="#FFFFFF" />
        <circle
          cx={EYE_CENTER.x + pupil.x}
          cy={EYE_CENTER.y + pupil.y}
          r={state === 'emergency' ? 5.5 : 4.8}
          fill="#18181B"
        />
        <circle
          cx={EYE_CENTER.x + pupil.x + 1.8}
          cy={EYE_CENTER.y + pupil.y - 1.8}
          r="1.6"
          fill="#FFFFFF"
        />
        {/* Gentle smile */}
        <path
          d="M96 68c3.5 1.5 7.5 1.2 11-1"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity="0.9"
        />
      </g>
    </svg>
  );

  if (!interactive) return svg;

  return (
    <button
      type="button"
      onClick={() =>
        setPaletteIndex((prev) => ((prev ?? -1) + 1) % CHAMELEON_PALETTE.length)
      }
      aria-label="Shift chameleon color"
      title="Tap to change color"
      className={`cursor-pointer rounded-full p-1 transition-transform hover:scale-105 active:scale-95 ${className}`}
    >
      {svg}
    </button>
  );
}
