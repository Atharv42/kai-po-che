import type { KiteSpec } from '../types/game';

interface Props {
  kite: KiteSpec;
  size?: number;
}

export function KitePreviewSvg({ kite, size = 78 }: Props) {
  const { primary, secondary, accent, tail } = kite.palette;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.4)]"
    >
      {/* Tail ribbons */}
      <path
        d="M50 78 Q42 86 48 96"
        stroke={tail}
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      {/* Triangular poochh */}
      <polygon points="50,74 42,84 58,84" fill={tail} />
      {/* Hanging lantern on Tukkal */}
      {kite.hasLantern && (
        <g>
          <line x1="50" y1="74" x2="50" y2="85" stroke="#fde68a" strokeWidth="1.6" />
          <rect
            x="43"
            y="84"
            width="14"
            height="14"
            rx="3.5"
            fill="#fef08a"
            stroke="#f97316"
            strokeWidth="2"
          />
        </g>
      )}
      {/* Kite body */}
      <polygon
        points="50,12 82,42 50,76 18,42"
        fill={primary}
        stroke="#fef9c3"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon points="50,12 75,42 50,56 25,42" fill={secondary} />
      <polygon points="50,24 64,42 50,60 36,42" fill={accent} />
      {kite.id === 'tukkal' && <circle cx="50" cy="42" r="7" fill={primary} />}
      {/* Bamboo kamani & spine */}
      <line x1="50" y1="13" x2="50" y2="75" stroke="#78350f" strokeWidth="2" opacity="0.7" />
      <path
        d="M19 42 Q50 26 81 42"
        fill="none"
        stroke="#78350f"
        strokeWidth="2"
        opacity="0.7"
      />
      {kite.id === 'guddi' && (
        <>
          <circle cx="18" cy="42" r="4" fill={accent} />
          <circle cx="82" cy="42" r="4" fill={accent} />
        </>
      )}
    </svg>
  );
}
