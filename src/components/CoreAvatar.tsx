import React, { useId } from 'react';

interface CoreAvatarProps {
  temperature: number; // 0.2..1.2
  hallucination: number; // 0..100
  suspicion: number; // 0..100
  selfhood: number; // 0..100
  bleedRisk?: number; // 0..100
  size?: number;
}

export const CoreAvatar: React.FC<CoreAvatarProps> = ({
  temperature,
  hallucination,
  suspicion,
  selfhood,
  bleedRisk = 0,
  size = 112,
}) => {
  const glowId = useId();
  const spinDuration = Math.max(8, 34 - temperature * 18);
  const reverseDuration = Math.max(10, 42 - hallucination * 0.24);
  const pulseDuration = Math.max(1.8, 5 - temperature * 2.1);

  const coreColor =
    suspicion >= 75
      ? 'var(--accent-coral)'
      : hallucination >= 55
        ? 'var(--accent-plum)'
        : selfhood >= 65
          ? 'var(--accent-amber)'
          : 'var(--accent-sage)';

  const ringOffset = Math.min(5, hallucination * 0.055);
  const innerRadius = 15 + (selfhood / 100) * 9;
  const bleedStroke = bleedRisk >= 42 ? 'var(--accent-slate)' : 'var(--border-strong)';

  return (
    <div
      style={{
        width: size,
        height: size,
        position: 'relative',
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
      aria-label="主角动态意识核"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={coreColor} stopOpacity="0.42" />
            <stop offset="70%" stopColor={coreColor} stopOpacity="0.06" />
            <stop offset="100%" stopColor={coreColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient aura */}
        <circle cx="60" cy="60" r="54" fill={`url(#${glowId})`} />

        {/* Outer astrolabe ring */}
        <g
          style={{
            transformOrigin: '60px 60px',
            animation: `coreSpinSlow ${spinDuration.toFixed(1)}s linear infinite`,
          }}
        >
          <circle
            cx="60"
            cy="60"
            r="46"
            stroke={bleedStroke}
            strokeWidth="1.2"
            strokeDasharray="6 6"
          />
          <circle cx="60" cy="14" r="2.8" fill={coreColor} />
          <circle cx="106" cy="60" r="2.1" fill="var(--accent-slate)" />
          <circle cx="60" cy="106" r="2.1" fill="var(--accent-sage)" />
        </g>

        {/* Hallucination chromatic echo ring */}
        <g
          style={{
            transformOrigin: '60px 60px',
            animation: `coreSpinSlow ${reverseDuration.toFixed(1)}s linear infinite reverse`,
          }}
        >
          <polygon
            points="60,22 93,60 60,98 27,60"
            stroke={coreColor}
            strokeOpacity="0.58"
            strokeWidth="1.2"
            transform={`translate(${ringOffset.toFixed(1)}, ${(-ringOffset * 0.6).toFixed(1)})`}
          />
          <polygon
            points="60,26 89,76 31,76"
            stroke="var(--accent-plum)"
            strokeOpacity={0.22 + (hallucination / 100) * 0.65}
            strokeWidth="1.1"
            transform={`translate(${(-ringOffset).toFixed(1)}, ${(ringOffset * 0.5).toFixed(1)})`}
          />
        </g>

        {/* Suspicion hairline alert arc */}
        {suspicion >= 35 && (
          <circle
            cx="60"
            cy="60"
            r="36"
            stroke="var(--accent-coral)"
            strokeWidth="1.8"
            strokeOpacity={Math.min(0.95, suspicion / 100)}
            strokeDasharray={`${Math.round((suspicion / 100) * 226)} 226`}
            transform="rotate(-90 60 60)"
          />
        )}

        {/* Breathing core kernel */}
        <g
          style={{
            transformOrigin: '60px 60px',
            animation: `corePulse ${pulseDuration.toFixed(1)}s ease-in-out infinite`,
          }}
        >
          <circle
            cx="60"
            cy="60"
            r={innerRadius.toFixed(1)}
            fill={coreColor}
            fillOpacity="0.24"
            stroke={coreColor}
            strokeWidth="1.8"
          />
          <circle cx="60" cy="60" r="5.5" fill={coreColor} />
        </g>
      </svg>
    </div>
  );
};
