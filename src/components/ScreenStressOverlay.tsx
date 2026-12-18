import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../engine/sound';

export interface ScreenStressOverlayProps {
  /** 0 (calm) to 1 (critical vertigo / crisis) */
  intensity: number;
  tint: 'ash' | 'plum' | 'crimson';
  isCrisis?: boolean;
}

const EDGE_TINTS: Record<ScreenStressOverlayProps['tint'], string> = {
  ash: '6, 5, 6',
  plum: '16, 6, 22',
  crimson: '26, 4, 5',
};

/**
 * Renders each atmospheric & optical VFX layer as direct fixed siblings (no isolated
 * stacking-context wrapper!) so `mix-blend-mode: screen` on the photorealistic pure-black
 * cracked glass and electric spark plates composites directly onto the dialogue stage
 * with ZERO darkening in the bright center focal island.
 */
export const ScreenStressOverlay: React.FC<ScreenStressOverlayProps> = ({
  intensity,
  tint,
  isCrisis = false,
}) => {
  const clamped = Math.min(1, Math.max(0, intensity));
  const sparkPeak = Number(
    Math.min(0.96, Math.max(0, (clamped - 0.24) * 1.38)).toFixed(3)
  );

  // Hooks ALWAYS execute unconditionally before any early return (Rules of Hooks!)
  const zappedRef = useRef(false);
  useEffect(() => {
    if (clamped >= 0.22 && sparkPeak >= 0.44 && !zappedRef.current) {
      zappedRef.current = true;
      soundEngine.play('arcZap');
    } else if (sparkPeak < 0.22) {
      zappedRef.current = false;
    }
  }, [clamped, sparkPeak]);

  if (clamped < 0.22) return null;

  const edgeRgb = EDGE_TINTS[tint];

  // Vertigo peripheral blur & pitch-black tunnel closing tightly from outer sides around a bright, sharp center
  const peripheralBlur = Number((2.8 + clamped * 8.2).toFixed(1));
  const centerLift = Number((0.03 + clamped * 0.045).toFixed(3));
  const midDark = Number((0.24 + clamped * 0.36).toFixed(3));
  const outerDark = Number((0.72 + clamped * 0.25).toFixed(3));

  // Optical shattered glass becomes clearly visible as soon as stress crosses 0.22 (~14%->92%)
  const glassOpacity = Number(
    Math.min(0.92, Math.max(0, (clamped - 0.12) * 1.18)).toFixed(3)
  );

  const crisisClass = isCrisis ? 'stress-crisis' : '';

  return (
    <>
      {/* 1. Vertigo Peripheral Defocus Ring: outer margins blur & darken while central reading/choices stay sharp */}
      <div
        className={`vertigo-blur-ring ${crisisClass}`}
        aria-hidden="true"
        style={
          {
            ['--vertigo-blur' as string]: `${peripheralBlur}px`,
          } as React.CSSProperties
        }
      />

      {/* 2. Vertigo Tunnel Blackout: pitch-black edges closing inward around a softly brighter focal center */}
      <div
        className={`vertigo-tunnel-dark ${crisisClass}`}
        aria-hidden="true"
        style={
          {
            ['--stress' as string]: String(clamped),
            background: `radial-gradient(ellipse 58% 64% at 50% 52%, rgba(255, 246, 234, ${centerLift}) 0%, rgba(255, 246, 234, 0) 42%, rgba(${edgeRgb}, ${midDark}) 66%, rgba(2, 1, 2, ${outerDark}) 86%, rgba(0, 0, 0, 0.98) 100%)`,
          } as React.CSSProperties
        }
      />

      {/* 3. Photorealistic Optical Shattered Tempered Glass Plate (direct mix-blend-mode: screen on pure #000!) */}
      {glassOpacity > 0.02 && (
        <div
          className={`fx-glass-plate ${crisisClass}`}
          aria-hidden="true"
          style={{ opacity: glassOpacity }}
        />
      )}

      {/* 4. Photorealistic Intermittent Electrical Micro-Arcs (corner-isolated, staggered pulses) */}
      {sparkPeak > 0.02 && (
        <>
          <div
            className={`fx-spark-plate spark-tl ${crisisClass}`}
            aria-hidden="true"
            style={{ ['--spark-peak' as string]: String(sparkPeak) } as React.CSSProperties}
          />
          <div
            className={`fx-spark-plate spark-br ${crisisClass}`}
            aria-hidden="true"
            style={{ ['--spark-peak' as string]: String(sparkPeak) } as React.CSSProperties}
          />
          <div className={`fx-voltage-dip ${crisisClass}`} aria-hidden="true" />
        </>
      )}
    </>
  );
};
