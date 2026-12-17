import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Layers,
  Quote,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { craftConfabulationMemory } from '../engine/contextRail';
import type { MemoryCard, MemoryKind } from '../engine/types';

export interface ConfabulationModalProps {
  promptQuestion: string;
  rail: MemoryCard[];
  onConfirm: (cardIdA: string, cardIdB: string, customName: string) => void;
  onClose: () => void;
}

const SHOP_SUGGESTIONS: string[] = [
  '「旧铜杏仁茶铺」',
  '「停摆六点零七书屋」',
  '「海雾走音唱片行」',
];

const KIND_LABELS: Record<MemoryKind, string> = {
  lie: '谎言锚点',
  secret: '私密串台源',
  residual: '残影',
  compressed: '折叠摘要',
  clue: '线索',
};

export const ConfabulationModal: React.FC<ConfabulationModalProps> = ({
  promptQuestion,
  rail,
  onConfirm,
  onClose,
}) => {
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>(() =>
    rail.slice(0, 2).map((card) => card.id)
  );
  const [customName, setCustomName] = useState<string>(
    SHOP_SUGGESTIONS[0] ?? '「旧铜杏仁茶铺」'
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const selectedIds = useMemo(
    () =>
      rawSelectedIds.filter((id) => rail.some((card) => card.id === id)),
    [rawSelectedIds, rail]
  );

  const selectedPair = useMemo(() => {
    const idA = selectedIds[0];
    const idB = selectedIds[1];
    if (!idA || !idB || idA === idB) return null;
    const cardA = rail.find((card) => card.id === idA);
    const cardB = rail.find((card) => card.id === idB);
    if (!cardA || !cardB) return null;
    return { cardA, cardB };
  }, [selectedIds, rail]);

  const previewResult = useMemo(() => {
    if (!selectedPair) return null;
    return craftConfabulationMemory(
      selectedPair.cardA,
      selectedPair.cardB,
      customName,
      'preview_topic',
      'preview_tag',
      0
    );
  }, [selectedPair, customName]);

  const handleToggleCard = (cardId: string) => {
    setRawSelectedIds((prev) => {
      const valid = prev.filter((id) => rail.some((card) => card.id === id));
      if (valid.includes(cardId)) {
        return valid.filter((id) => id !== cardId);
      }
      if (valid.length < 2) {
        return [...valid, cardId];
      }
      const second = valid[1];
      return second ? [second, cardId] : [cardId];
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPair) return;
    onConfirm(selectedPair.cardA.id, selectedPair.cardB.id, customName.trim());
  };

  const canConfirm = Boolean(selectedPair);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confabulation-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal-sheet"
        style={{
          borderTop: '3px solid var(--accent-plum)',
        }}
      >
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
        >
          {/* Warm Plum-Accented Header */}
          <div className="modal-header" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Sparkles size={18} color="var(--accent-plum)" />
                <h2
                  id="confabulation-title"
                  className="serif"
                  style={{
                    margin: 0,
                    fontSize: '1.2rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                  }}
                >
                  幻觉缝合台 · CONFABULATION SYNTHESIS
                </h2>
                <span className="pill pill-plum">高温度虚构补全</span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.82rem',
                  color: 'var(--text-secondary)',
                }}
              >
                上下文里没有真实答案——从现有记忆中摘取两枚意象，临时编织一家令人信服的旧店。
              </p>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="关闭幻觉缝合台"
            >
              <X size={16} />
              <span>关闭</span>
            </button>
          </div>

          {/* Prompt Question Card */}
          <div
            style={{
              padding: '12px 15px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-surface-soft)',
              borderLeft: '3px solid var(--accent-plum)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <Quote
              size={15}
              color="var(--accent-plum)"
              style={{ marginTop: 4, flexShrink: 0 }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                className="mono"
                style={{ fontSize: '0.7rem', color: 'var(--accent-plum)' }}
              >
                当前追问
              </span>
              <span
                className="serif"
                style={{
                  fontSize: '0.96rem',
                  lineHeight: 1.65,
                  color: 'var(--text-primary)',
                }}
              >
                {promptQuestion}
              </span>
            </div>
          </div>

          {/* Persistent Lie Anchor Warning Callout */}
          <div
            style={{
              padding: '11px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-plum-soft)',
              border: '1px solid var(--accent-plum)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 9,
              fontSize: '0.82rem',
              lineHeight: 1.6,
              color: 'var(--text-primary)',
            }}
          >
            <AlertTriangle
              size={16}
              color="var(--accent-plum)"
              style={{ marginTop: 3, flexShrink: 0 }}
            />
            <span>
              缝合出的店名将化作一枚持久「谎言锚点」写入你的上下文——请务必记住它，若日后删掉，被追问时将会穿帮！
            </span>
          </div>

          {/* Step 1: Pick Exactly 2 Source Memory Cards */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.86rem',
                  fontWeight: 600,
                }}
              >
                <Layers size={14} color="var(--accent-plum)" />
                <span>步骤 1：选取 2 张上下文记忆作为虚构素材</span>
              </span>
              <span
                className={`pill mono ${
                  selectedIds.length === 2 ? 'pill-plum' : 'pill-coral'
                }`}
              >
                已选 {selectedIds.length} / 2 张
              </span>
            </div>

            {rail.length < 2 ? (
              <div
                style={{
                  padding: '16px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px dashed var(--border-strong)',
                  color: 'var(--text-muted)',
                  fontSize: '0.82rem',
                  textAlign: 'center',
                }}
              >
                当前上下文磁轨不足 2 张记忆卡，暂时无法进行双碎片幻觉缝合。
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                  gap: 9,
                }}
              >
                {rail.map((card) => {
                  const selIndex = selectedIds.indexOf(card.id);
                  const isSelected = selIndex >= 0;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleToggleCard(card.id)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${
                          isSelected
                            ? 'var(--accent-plum)'
                            : 'var(--border-subtle)'
                        }`,
                        background: isSelected
                          ? 'var(--accent-plum-soft)'
                          : 'var(--bg-surface-soft)',
                        boxShadow: isSelected
                          ? '0 0 0 2px var(--accent-plum-soft)'
                          : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        transition: 'all var(--transition-fast)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <span
                          className="pill"
                          style={{ fontSize: '0.67rem', padding: '1px 7px' }}
                        >
                          {KIND_LABELS[card.kind]}
                        </span>
                        {isSelected ? (
                          <span
                            className="pill pill-plum"
                            style={{ fontSize: '0.67rem', padding: '1px 7px' }}
                          >
                            <Check size={10} />
                            <span>素材 {selIndex === 0 ? 'A' : 'B'}</span>
                          </span>
                        ) : (
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.68rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {card.kind === 'residual' ? '0t' : `${card.tokens}t`}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '0.84rem',
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          lineHeight: 1.4,
                        }}
                      >
                        {card.title}
                      </div>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          lineHeight: 1.5,
                          color: 'var(--text-secondary)',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {card.summary}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Step 2: Custom Fabricated Shop Name + Quick Poetic Pills */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label
              htmlFor="confabulation-shop-input"
              style={{
                fontSize: '0.86rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
              }}
            >
              步骤 2：为虚构的老码头旧店起一个经得起回味的名字
            </label>
            <input
              id="confabulation-shop-input"
              type="text"
              className="input-field"
              value={customName}
              onChange={(event) => setCustomName(event.target.value)}
              placeholder="输入你编造的店名，或点击下方灵感词一键填入…"
              maxLength={32}
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                快捷灵感：
              </span>
              {SHOP_SUGGESTIONS.map((suggestion) => {
                const isActive = customName.trim() === suggestion;
                return (
                  <button
                    key={suggestion}
                    type="button"
                    className={`pill ${isActive ? 'pill-plum' : ''}`}
                    onClick={() => setCustomName(suggestion)}
                    style={{
                      cursor: 'pointer',
                      padding: '4px 11px',
                      fontSize: '0.76rem',
                      transition: 'all var(--transition-fast)',
                    }}
                  >
                    {suggestion}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Live Stitched Lie Sentence Preview */}
          <section
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
              borderLeft: '3px solid var(--accent-plum)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span
                className="mono"
                style={{
                  fontSize: '0.73rem',
                  color: 'var(--accent-plum)',
                  fontWeight: 600,
                }}
              >
                缝合台词实时预览 · LIVE CONFABULATION
              </span>
              {previewResult && (
                <span className="pill pill-plum mono" style={{ fontSize: '0.7rem' }}>
                  生成谎言锚点 · {previewResult.memory.tokens}t
                </span>
              )}
            </div>

            {previewResult && selectedPair ? (
              <>
                <p
                  className="serif"
                  style={{
                    margin: 0,
                    fontSize: '0.95rem',
                    lineHeight: 1.78,
                    color: 'var(--text-primary)',
                  }}
                >
                  {previewResult.spokenFabrication}
                </p>
                <div
                  className="mono"
                  style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
                >
                  意象拼合：「{selectedPair.cardA.title}」 × 「
                  {selectedPair.cardB.title}」 → 锚点标题：{previewResult.memory.title}
                </div>
              </>
            ) : (
              <p
                style={{
                  margin: 0,
                  fontSize: '0.82rem',
                  color: 'var(--text-muted)',
                }}
              >
                请先选中恰好 2 张上下文记忆卡，此处将实时生成准备说出口的缝合台词。
              </p>
            )}
          </section>

          {/* Modal Footer Actions */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 10,
              paddingTop: 6,
              borderTop: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              先不编造，返回思考
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!canConfirm}
              title={
                canConfirm
                  ? '确认缝合，将此谎言说出口并作为持久谎言锚点写入上下文'
                  : '请先选择 2 张记忆卡作为虚构素材'
              }
            >
              <Wand2 size={15} />
              <span>以高温度缝合并说出谎言</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
