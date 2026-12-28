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

/* Chameleon color spectrum used for interactive shifts */
export const CHAMELEON_SPECTRUM = ['#2EE59D', '#4C9AFF', '#A78BFA', '#FF5A36', '#FACC15', '#22D3EE'];

const EYE_CENTER = { x: 84, y: 56 };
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
  const [spectrumIndex, setSpectrumIndex] = useState<number | null>(null);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setSpectrumIndex(null);
  }, [state]);

  useEffect(() => {
    if (state !== 'thinking' || prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      setSpectrumIndex((prev) => ((prev ?? -1) + 1) % CHAMELEON_SPECTRUM.length);
    }, 420);
    return () => window.clearInterval(id);
  }, [state]);

  useEffect(() => {
    if (!interactive) return;
    const handleMove = (event: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const eyeX = rect.left + (EYE_CENTER.x / 120) * rect.width;
      const eyeY = rect.top + (EYE_CENTER.y / 120) * rect.height;
      const dx = event.clientX - eyeX;
      const dy = event.clientY - eyeY;
      const distance = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, distance / 160);
      setPupil({
        x: (dx / distance) * MAX_PUPIL_OFFSET * strength,
        y: (dy / distance) * MAX_PUPIL_OFFSET * strength,
      });
    };
    window.addEventListener('pointermove', handleMove);
    return () => window.removeEventListener('pointermove', handleMove);
  }, [interactive]);

  const baseColor =
    state === 'emergency'
      ? 'var(--status-error)'
      : state === 'fallback'
        ? 'var(--status-warn)'
        : 'var(--brand-primary)';
  const accentColor = spectrumIndex !== null ? CHAMELEON_SPECTRUM[spectrumIndex] : baseColor;
  const bodyAnimation = state === 'idle' || state === 'thinking' ? 'mascot-breathe' : '';

  const svg = (
    <svg
      ref={svgRef}
      role="img"
      aria-label={STATE_LABEL[state]}
      data-mascot-state={state}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className={interactive ? '' : className}
      style={{ filter: `drop-shadow(0 6px 18px ${spectrumIndex !== null ? `${accentColor}55` : 'var(--brand-glow)'})` }}
    >
      {state === 'listening' && (
        <circle cx="60" cy="60" r="50" fill={accentColor} fillOpacity="0.14" className="mascot-pulse" />
      )}
      <g className={bodyAnimation}>
        <path
          className="mascot-shift"
          d="M28 73c-8 1-14-4-14-11 0-6 4.6-10.5 10.2-10.5 4.4 0 7.4 3 7.4 6.6 0 2.7-1.9 4.7-4.5 4.7-1.9 0-3.3-1.2-3.3-2.9"
          stroke={accentColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          className="mascot-shift"
          d="M28 73c4-22 22-37 46-37 15 0 27 8.5 31 21l7 2.8-8.8 8.6C99.5 79 88 86 73 86H44c-7 0-12.5-5.5-16-13Z"
          fill={accentColor}
          fillOpacity="0.16"
          stroke={accentColor}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          className="mascot-shift"
          d="M46 43c5-5 12-7 19-7 8 0 15 2.5 21 7"
          stroke={accentColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.7"
        />
        <path
          className="mascot-shift"
          d="M49 85v9m-4 0h8M79 85v9m-4 0h8"
          stroke={accentColor}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <circle cx="54" cy="62" r="3" className="mascot-shift" fill={accentColor} opacity="0.55" />
        <circle cx="64" cy="70" r="2.4" className="mascot-shift" fill={accentColor} opacity="0.45" />
        <circle cx="70" cy="58" r="2" className="mascot-shift" fill={accentColor} opacity="0.4" />
        <circle
          cx={EYE_CENTER.x}
          cy={EYE_CENTER.y}
          r="8.5"
          fill="var(--surface-card)"
          stroke={accentColor}
          strokeWidth="3.2"
          className="mascot-shift"
        />
        <circle
          cx={EYE_CENTER.x + pupil.x}
          cy={EYE_CENTER.y + pupil.y}
          r={state === 'emergency' ? 4 : 3.2}
          fill={accentColor}
          className="mascot-shift"
        />
      </g>
    </svg>
  );

  if (!interactive) return svg;

  return (
    <button
      type="button"
      onClick={() =>
        setSpectrumIndex((prev) => ((prev ?? -1) + 1) % CHAMELEON_SPECTRUM.length)
      }
      aria-label="Shift chameleon color"
      title="Tap to shift color"
      className={`rounded-full transition-transform hover:scale-105 active:scale-95 ${className}`}
    >
      {svg}
    </button>
  );
}
