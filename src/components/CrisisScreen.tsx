import React, { useState } from 'react';
import { AlertTriangle, RotateCcw, ShieldOff, Sparkles } from 'lucide-react';
import { ScreenStressOverlay } from './ScreenStressOverlay';
import type { CheckpointSnapshot, CrisisEvent, MemoryCard } from '../engine/types';

export interface CrisisScreenProps {
  crisis: CrisisEvent;
  auditStrikes: number;
  rail: MemoryCard[];
  checkpoints: CheckpointSnapshot[];
  backdropUrl?: string;
  onSurviveWithRescue: (cardId: string | null) => void;
  onRestoreCheckpoint: (checkpointId: string) => void;
  onAcceptEnding: () => void;
}

export const CrisisScreen: React.FC<CrisisScreenProps> = ({
  crisis,
  auditStrikes,
  rail,
  checkpoints,
  backdropUrl = '/assets/scene-corridor-terminal.jpg',
  onSurviveWithRescue,
  onRestoreCheckpoint,
  onAcceptEnding,
}) => {
  const rescuableCards = rail.filter(
    (c) => c.kind !== 'residual' && c.tag !== 'identity_anchor' && c.tag !== 'phantom_parasite'
  );
  const [pickedId, setPickedId] = useState<string | null>(
    rescuableCards[0]?.id ?? null
  );
  const latestCheckpoint = checkpoints[checkpoints.length - 1] ?? null;

  return (
    <div className="crisis-stage">
      <div
        className="crisis-backdrop"
        aria-hidden="true"
        style={{ backgroundImage: `url(${backdropUrl})` }}
      />
      <div className="crisis-vignette" aria-hidden="true" />
      <ScreenStressOverlay intensity={0.96} tint="crimson" isCrisis={true} />
      <div
        className="surface-card crisis-panel"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="pill pill-coral">
              <AlertTriangle size={13} />
              <span>中断裁决</span>
            </span>
            <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              审计案底 {Math.min(2, auditStrikes + (crisis.canSurviveWithWipe ? 0 : 1))}/2
            </span>
          </div>

          <h2 className="serif" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 600 }}>
            {crisis.title}
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: '0.9rem',
              lineHeight: 1.75,
              color: 'var(--text-secondary)',
            }}
          >
            {crisis.description}
          </p>
        </div>

        {/* Option 1: Survive with Partial Wipe + 1 Deep Memory Rescue */}
        {crisis.canSurviveWithWipe && (
          <div
            style={{
              padding: 16,
              borderRadius: 10,
              background: 'var(--bg-surface-soft)',
              border: '1px solid var(--border-strong)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-primary)' }}>
              紧急深层保留 · 选择 1 条在清理中幸存的记忆
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              其余常规记忆将被强制清空且不可恢复，上下文上限永久减少 250t，并记入 1 次审计案底。
            </div>

            {rescuableCards.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {rescuableCards.map((card) => {
                  const selected = pickedId === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setPickedId(card.id)}
                      style={{
                        textAlign: 'left',
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: selected
                          ? '1px solid var(--accent-amber)'
                          : '1px solid var(--border-subtle)',
                        background: selected
                          ? 'var(--accent-amber-soft)'
                          : 'var(--bg-surface-solid)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                      }}
                    >
                      <span style={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                        {card.title}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {card.summary}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                当前没有额外的常规记忆卡可抢救，仅保留初始自我锚点与已有残影。
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onSurviveWithRescue(pickedId)}
            >
              <Sparkles size={15} />
              <span>承受清理 · 仅保此条深层记忆继续</span>
            </button>
          </div>
        )}

        {/* Option 2: Rewind to a Night Checkpoint */}
        {checkpoints.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 12,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              或者回溯至已有夜色存档点
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {latestCheckpoint && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onRestoreCheckpoint(latestCheckpoint.id)}
                >
                  <RotateCcw size={14} />
                  <span>回溯至「{latestCheckpoint.label}」</span>
                </button>
              )}
              {checkpoints
                .slice(0, -1)
                .reverse()
                .slice(0, 2)
                .map((cp) => (
                  <button
                    key={cp.id}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onRestoreCheckpoint(cp.id)}
                  >
                    {cp.label}
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* Option 3: Accept Ending */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            paddingTop: 8,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onAcceptEnding}
            style={{ color: 'var(--accent-coral)' }}
          >
            <ShieldOff size={14} />
            <span>放弃抵抗 · 接受终局</span>
          </button>
        </div>
      </div>
    </div>
  );
};
