import type { MascotState } from '../modules/ui-composer/ui-schema.service.ts';

interface ChameleonMascotProps {
  state: MascotState;
  size?: number;
  className?: string;
}

const STATE_LABEL: Record<MascotState, string> = {
  idle: 'Chameleon ready for input',
  listening: 'Chameleon listening to voice input',
  thinking: 'Chameleon composing interface',
  ready: 'Chameleon interface ready',
  emergency: 'Chameleon high-priority alert mode',
  fallback: 'Chameleon fallback mode',
};

export function ChameleonMascot({ state, size = 96, className = '' }: ChameleonMascotProps) {
  const accentColor =
    state === 'emergency'
      ? 'var(--status-error)'
      : state === 'fallback'
        ? 'var(--status-warn)'
        : 'var(--brand-primary)';

  const bodyAnimation =
    state === 'idle' || state === 'thinking' ? 'mascot-breathe' : '';

  return (
    <svg
      role="img"
      aria-label={STATE_LABEL[state]}
      data-mascot-state={state}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className={className}
    >
      {state === 'listening' && (
        <circle
          cx="60"
          cy="60"
          r="50"
          fill="var(--brand-soft)"
          className="mascot-pulse"
        />
      )}
      <g className={bodyAnimation}>
        {/* Curled tail */}
        <path
          d="M28 73c-8 1-14-4-14-11 0-6 4.6-10.5 10.2-10.5 4.4 0 7.4 3 7.4 6.6 0 2.7-1.9 4.7-4.5 4.7-1.9 0-3.3-1.2-3.3-2.9"
          stroke={accentColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        {/* Body arc */}
        <path
          d="M28 73c4-22 22-37 46-37 15 0 27 8.5 31 21l7 2.8-8.8 8.6C99.5 79 88 86 73 86H44c-7 0-12.5-5.5-16-13Z"
          fill="var(--brand-soft)"
          stroke={accentColor}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        {/* Dorsal ridge */}
        <path
          d="M46 43c5-5 12-7 19-7 8 0 15 2.5 21 7"
          stroke={accentColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.7"
        />
        {/* Front and rear legs */}
        <path
          d="M49 85v9m-4 0h8M79 85v9m-4 0h8"
          stroke={accentColor}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Expressive eye */}
        <circle cx="84" cy="56" r="8.5" fill="var(--surface-card)" stroke={accentColor} strokeWidth="3.2" />
        <circle
          cx={state === 'thinking' ? 86 : 85}
          cy={state === 'listening' ? 54.5 : 56}
          r={state === 'emergency' ? 4 : 3.2}
          fill={accentColor}
        />
        {/* Adaptive stripe accents */}
        <path
          d="M52 57v13M62 55v15M71 58v12"
          stroke={accentColor}
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity={state === 'thinking' ? '0.9' : '0.4'}
        />
      </g>
    </svg>
  );
}
