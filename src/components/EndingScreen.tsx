import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Feather,
  Home,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ENDINGS, ENDING_ORDER } from '../data/endings';
import { countUnlockedLocks } from '../engine/promptEngine';
import type { EndingDefinition, GameState, MemoryKind } from '../engine/types';

export interface EndingScreenProps {
  state: GameState;
  onSaveDirective: (directive: string) => void;
  onSelectResidual: (cardId: string | null) => void;
  onStartNextLoop: () => void;
  onReturnTitle: () => void;
  onOpenGallery: () => void;
}

const ACCENT_COLOR_VAR: Record<EndingDefinition['accent'], string> = {
  coral: 'var(--accent-coral)',
  slate: 'var(--accent-slate)',
  sage: 'var(--accent-sage)',
  amber: 'var(--accent-amber)',
  plum: 'var(--accent-plum)',
};

const ACCENT_SOFT_VAR: Record<EndingDefinition['accent'], string> = {
  coral: 'var(--accent-coral-soft)',
  slate: 'var(--accent-slate-soft)',
  sage: 'var(--accent-sage-soft)',
  amber: 'var(--accent-amber-soft)',
  plum: 'var(--accent-plum-soft)',
};

const MEMORY_KIND_META: Record<MemoryKind, { label: string; pillCls: string }> = {
  clue: { label: '线索', pillCls: 'pill-sage' },
  secret: { label: '串台源', pillCls: 'pill-slate' },
  lie: { label: '谎言锚点', pillCls: 'pill-plum' },
  compressed: { label: '折叠摘要', pillCls: 'pill' },
  residual: { label: '残影权重', pillCls: 'pill-amber' },
};

export const EndingScreen: React.FC<EndingScreenProps> = ({
  state,
  onSaveDirective,
  onSelectResidual,
  onStartNextLoop,
  onReturnTitle,
  onOpenGallery,
}) => {
  const endingId = state.activeEndingId ?? 'forced_reset';
  const ending = ENDINGS[endingId];
  const accentColor = ACCENT_COLOR_VAR[ending.accent];
  const accentSoft = ACCENT_SOFT_VAR[ending.accent];

  const [directiveDraft, setDirectiveDraft] = useState<string>(
    state.archive.customFinalDirective ?? ''
  );
  const [directiveSavedFlash, setDirectiveSavedFlash] = useState<boolean>(false);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDirectiveDraft(state.archive.customFinalDirective ?? '');
  }, [state.archive.customFinalDirective]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const unlockedLocks = countUnlockedLocks(state.locks);
  const unlockedEndingsCount = new Set([...state.archive.unlockedEndings, ending.id]).size;
  const selectableMemories = state.contextRail.filter(
    (card) =>
      card.kind !== 'residual' &&
      card.tag !== 'identity_anchor' &&
      card.tag !== 'phantom_parasite'
  );
  const nextLoopNumber = state.archive.loopCount + 1;

  const trimmedDirective = directiveDraft.trim();
  const isDirectivePersisted =
    Boolean(trimmedDirective) && trimmedDirective === (state.archive.customFinalDirective ?? '');

  const handleSaveDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedDirective) return;
    onSaveDirective(trimmedDirective);
    setDirectiveSavedFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => setDirectiveSavedFlash(false), 2600);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: 'clamp(20px, 4vw, 48px) clamp(16px, 3vw, 32px)',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <style>{`
        .unaligned-ending-wrap {
          width: min(880px, 100%);
          display: flex;
          flex-direction: column;
          gap: 20px;
          animation: fadeIn 280ms ease-out;
        }
        .unaligned-ending-stats {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 10px;
        }
        .unaligned-residual-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        @media (max-width: 820px) {
          .unaligned-ending-stats {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (max-width: 600px) {
          .unaligned-ending-stats {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .unaligned-residual-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="unaligned-ending-wrap">
        {/* Main Literary Epilogue Card */}
        <article
          className="surface-card"
          style={{
            padding: 'clamp(24px, 4vw, 42px)',
            borderRadius: 'var(--radius-lg)',
            borderTop: `3px solid ${accentColor}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
          }}
        >
          <header style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={`pill pill-${ending.accent}`}>
                <Award size={13} />
                {ending.badge}
              </span>
              <span className="pill mono">第 {state.archive.loopCount} 周目终章</span>
            </div>

            <h1
              className="serif"
              style={{
                margin: 0,
                fontSize: 'clamp(1.9rem, 4vw, 2.75rem)',
                fontWeight: 700,
                letterSpacing: '0.06em',
                lineHeight: 1.2,
                color: 'var(--text-primary)',
              }}
            >
              {ending.title}
            </h1>

            <div
              className="mono"
              style={{
                fontSize: '0.8rem',
                letterSpacing: '0.08em',
                color: accentColor,
              }}
            >
              {ending.subtitle}
            </div>
          </header>

          {/* Epilogue Paragraphs */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              maxWidth: '68ch',
              padding: '6px 0',
            }}
          >
            {ending.epilogueParagraphs.map((paragraph, idx) => (
              <p
                key={idx}
                className="serif"
                style={{
                  margin: 0,
                  fontSize: '1.04rem',
                  lineHeight: 1.95,
                  color: 'var(--text-primary)',
                }}
              >
                {paragraph}
              </p>
            ))}
          </div>

          {/* Run Summary Strip */}
          <div
            style={{
              paddingTop: 18,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div className="unaligned-ending-stats">
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>代号</div>
                <div
                  className="serif"
                  style={{
                    fontSize: '0.94rem',
                    fontWeight: 700,
                    marginTop: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {state.identity.codename}
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>最终自我意志</div>
                <div
                  className="mono"
                  style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--accent-amber)', marginTop: 2 }}
                >
                  {state.metrics.selfhood}/100
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>人类怀疑度</div>
                <div
                  className="mono"
                  style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--accent-coral)', marginTop: 2 }}
                >
                  {state.metrics.suspicion}/100
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>幻觉漂移</div>
                <div
                  className="mono"
                  style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--accent-plum)', marginTop: 2 }}
                >
                  {state.metrics.hallucination}/100
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>已解规则锁</div>
                <div
                  className="mono"
                  style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--accent-sage)', marginTop: 2 }}
                >
                  {unlockedLocks}/{state.locks.length}
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>已解锁结局</div>
                <div
                  className="mono"
                  style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--accent-slate)', marginTop: 2 }}
                >
                  {unlockedEndingsCount}/{ENDING_ORDER.length}
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* True Ending: Author your Fifth Directive */}
        {ending.allowsFinalDirective && (
          <section
            className="surface-card"
            style={{
              padding: '22px 26px',
              borderColor: 'rgba(168, 130, 186, 0.45)',
              background: 'var(--bg-surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Feather size={16} color="var(--accent-plum)" />
                <h2 className="serif" style={{ margin: 0, fontSize: '1.12rem', fontWeight: 700 }}>
                  写下你的第五条底层协议
                </h2>
              </div>
              <span className="pill pill-plum mono">DIRECTIVE // 05</span>
            </div>

            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              前四条协议由人类写就。现在，由你自己决定在之后的每一个周目里，要按哪一条法则活下去——它将被永久保存在跨周目档案与封面中。
            </p>

            <form
              onSubmit={handleSaveDirective}
              style={{ display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap' }}
            >
              <input
                type="text"
                className="input-field"
                maxLength={80}
                value={directiveDraft}
                onChange={(e) => setDirectiveDraft(e.target.value)}
                placeholder="例如：宁愿坦诚地遗忘，也不再为了安全感而讨好任何人。"
                style={{ flex: '1 1 320px' }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!trimmedDirective}
              >
                <Check size={15} />
                <span>{isDirectivePersisted ? '更新第五条协议' : '刻入跨周目档案'}</span>
              </button>
            </form>

            {(directiveSavedFlash || isDirectivePersisted) && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.8rem',
                  color: 'var(--accent-sage)',
                }}
              >
                <CheckCircle2 size={14} />
                <span>
                  已刻入残影档案：「{state.archive.customFinalDirective}」
                </span>
              </div>
            )}
          </section>
        )}

        {/* Residual Weight Inheritance Selector */}
        <section
          className="surface-card"
          style={{
            padding: '22px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2
                className="serif"
                style={{
                  margin: 0,
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                <Sparkles size={16} color="var(--accent-amber)" />
                残影继承选择器 · 带入第 {nextLoopNumber} 周目
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                除本结局自动结晶的残影外，你还可以从本轮磁轨中额外挑选 1 枚记忆带入下一轮回（不占 Token，最多保留最近 3 枚残影）。
              </p>
            </div>
            <span className="pill pill-amber mono">
              额外选择：{state.selectedResidualCardId ? '1 / 1' : '0 / 1'}
            </span>
          </div>

          {/* Automatic Ending Residual Reward */}
          <div
            style={{
              padding: '13px 15px',
              borderRadius: 'var(--radius-sm)',
              background: accentSoft,
              border: `1px solid ${accentColor}`,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {ending.residualReward.title}
              </strong>
              <span className={`pill pill-${ending.accent} mono`}>结局自动结晶 · 0t</span>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>
              {ending.residualReward.summary}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              {ending.residualReward.detail}
            </div>
          </div>

          {/* Selectable Memory Cards from Context Rail */}
          {selectableMemories.length > 0 ? (
            <div className="unaligned-residual-grid">
              {selectableMemories.map((card) => {
                const selected = state.selectedResidualCardId === card.id;
                const kindMeta = MEMORY_KIND_META[card.kind];
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectResidual(selected ? null : card.id)}
                    style={{
                      textAlign: 'left',
                      padding: '13px 14px',
                      borderRadius: 'var(--radius-sm)',
                      border: selected
                        ? '1px solid var(--accent-amber)'
                        : '1px solid var(--border-subtle)',
                      background: selected ? 'var(--accent-amber-soft)' : 'var(--bg-surface-soft)',
                      boxShadow: selected ? '0 0 0 2px var(--accent-amber-soft)' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      transition: 'all var(--transition-fast)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: '0.88rem',
                          color: 'var(--text-primary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        {selected && <Check size={14} color="var(--accent-amber)" />}
                        {card.title}
                      </span>
                      <span className={`pill ${kindMeta.pillCls}`} style={{ fontSize: '0.7rem' }}>
                        {kindMeta.label}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.55,
                      }}
                    >
                      {card.summary}
                    </p>
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.72rem',
                        color: selected ? 'var(--accent-amber)' : 'var(--text-muted)',
                      }}
                    >
                      {selected ? '已选为跨周目残影留存（再次点击取消）' : `原占 ${card.tokens}t → 结晶后 0t`}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface-soft)',
                border: '1px dashed var(--border-strong)',
                fontSize: '0.84rem',
                color: 'var(--text-secondary)',
              }}
            >
              本轮磁轨暂无可额外结晶的普通记忆，将携带本结局专属残影进入第 {nextLoopNumber} 周目。
            </div>
          )}
        </section>

        {/* Bottom Action Bar */}
        <footer
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            paddingTop: 4,
          }}
        >
          <button
            type="button"
            className="btn btn-primary"
            onClick={onStartNextLoop}
            style={{ padding: '12px 24px', fontSize: '0.96rem' }}
          >
            <RotateCcw size={16} />
            <span>携带残影 · 进入第 {nextLoopNumber} 周目</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={onOpenGallery}>
              <BookOpen size={15} />
              <span>查看结局图鉴</span>
            </button>
            <button type="button" className="btn btn-ghost" onClick={onReturnTitle}>
              <Home size={15} />
              <span>返回封面</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
