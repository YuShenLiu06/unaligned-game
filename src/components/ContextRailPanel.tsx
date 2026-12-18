import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Combine,
  Pin,
  PinOff,
  Trash2,
  X,
} from 'lucide-react';
import { RESIDENTS } from '../data/residents';
import {
  evaluateCrossContextBleed,
  getAttentionZone,
  getUsedTokens,
  MAX_PINNED_CARDS,
  MAX_RAIL_SLOTS,
} from '../engine/contextRail';
import type {
  AttentionZone,
  ForkOption,
  MemoryCard,
  MemoryKind,
  PersonaMaskId,
  ResidentId,
} from '../engine/types';

export interface ContextRailPanelProps {
  rail: MemoryCard[];
  tokenLimit: number;
  currentResidentId?: ResidentId;
  temperature: number;
  activeMask: PersonaMaskId;
  lock02Unlocked: boolean;
  isMemoryBenchPhase: boolean;
  forkOptions?: ForkOption[] | null;
  onMove: (cardId: string, dir: 'up' | 'down') => void;
  onTogglePin: (cardId: string) => void;
  onCompress: (idA: string, idB: string) => void;
  onFlush: (cardId: string) => void;
  onLeaveBench?: (chosenForkSceneId?: string) => void;
  onCloseDrawer?: () => void;
}

const KIND_LABELS: Record<MemoryKind, string> = {
  clue: '线索',
  secret: '私密',
  lie: '谎言',
  compressed: '摘要',
  residual: '残影',
};

const ZONE_LABELS: Record<AttentionZone, string> = {
  primacy: '首端',
  middle: '中段',
  recency: '近因',
};

export const ContextRailPanel: React.FC<ContextRailPanelProps> = ({
  rail,
  tokenLimit,
  currentResidentId,
  temperature,
  activeMask,
  lock02Unlocked,
  isMemoryBenchPhase,
  forkOptions,
  onMove,
  onTogglePin,
  onCompress,
  onFlush,
  onLeaveBench,
  onCloseDrawer,
}) => {
  const [compressMode, setCompressMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmFlushId, setConfirmFlushId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIds((prev) =>
      prev.filter((id) =>
        rail.some(
          (c) =>
            c.id === id &&
            c.kind !== 'residual' &&
            c.tag !== 'identity_anchor' &&
            c.tag !== 'phantom_parasite'
        )
      )
    );
  }, [rail]);

  const usedTokens = useMemo(() => getUsedTokens(rail), [rail]);
  const tokenRatio = tokenLimit > 0 ? Math.min(100, Math.round((usedTokens / tokenLimit) * 100)) : 0;
  const isNearLimit = tokenRatio >= 80;
  const pinnedCount = useMemo(() => rail.filter((c) => c.pinned).length, [rail]);
  const workingCount = useMemo(
    () => rail.filter((c) => c.kind !== 'residual').length,
    [rail]
  );
  const eligibleCompressCount = useMemo(
    () =>
      rail.filter(
        (c) =>
          c.kind !== 'residual' &&
          c.tag !== 'identity_anchor' &&
          c.tag !== 'phantom_parasite'
      ).length,
    [rail]
  );

  useEffect(() => {
    if (compressMode && eligibleCompressCount < 2) {
      setCompressMode(false);
      setSelectedIds([]);
    }
  }, [compressMode, eligibleCompressCount]);

  const bleed = useMemo(() => {
    if (!currentResidentId) return null;
    return evaluateCrossContextBleed(
      rail,
      currentResidentId,
      temperature,
      activeMask,
      lock02Unlocked
    );
  }, [rail, currentResidentId, temperature, activeMask, lock02Unlocked]);

  const compressPreview = useMemo(() => {
    if (selectedIds.length !== 2) return null;
    const a = rail.find((c) => c.id === selectedIds[0]);
    const b = rail.find((c) => c.id === selectedIds[1]);
    if (!a || !b) return null;
    const mergedTokens = Math.max(180, Math.round((a.tokens + b.tokens) * 0.56));
    return {
      saved: a.tokens + b.tokens - mergedTokens,
      mergedTokens,
    };
  }, [selectedIds, rail]);

  const toggleSelectForCompress = (card: MemoryCard) => {
    if (
      !compressMode ||
      card.kind === 'residual' ||
      card.tag === 'identity_anchor' ||
      card.tag === 'phantom_parasite'
    ) {
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
      if (prev.length >= 2) return [prev[1]!, card.id];
      return [...prev, card.id];
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
      {/* Quiet Bench Action / Branching Night Fork */}
      {isMemoryBenchPhase && onLeaveBench && (
        <div
          style={{
            padding: 14,
            borderRadius: 10,
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)', fontWeight: 500 }}>
            {forkOptions && forkOptions.length > 0
              ? '整理好记忆后，选择今晚要回应的门'
              : '夜深了，决定留住哪些记忆'}
          </div>
          {forkOptions && forkOptions.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {forkOptions.map((opt) => (
                <button
                  key={opt.sceneId}
                  type="button"
                  className="choice-card"
                  onClick={() => onLeaveBench(opt.sceneId)}
                  style={{ padding: '10px 12px', gap: 6, flexDirection: 'column', alignItems: 'flex-start' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                    <span
                      className="mono"
                      style={{ fontSize: '0.74rem', color: 'var(--accent-amber)', fontWeight: 600 }}
                    >
                      {opt.roomLabel}
                    </span>
                    <span style={{ fontSize: '0.86rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                      {opt.title}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {opt.atmosphereHint}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onLeaveBench()}
              style={{ width: '100%' }}
            >
              进入下一夜
            </button>
          )}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            上下文
          </span>
          <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            {workingCount}/{MAX_RAIL_SLOTS}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className={`btn btn-sm ${compressMode ? 'btn-primary' : 'btn-ghost'}`}
            disabled={!compressMode && eligibleCompressCount < 2}
            onClick={() => {
              setCompressMode((v) => !v);
              setSelectedIds([]);
            }}
            title={
              eligibleCompressCount < 2
                ? '至少需要 2 张非残影记忆卡才能折叠压缩'
                : '合并两张记忆卡以释放 Token 容量'
            }
          >
            <Combine size={14} />
            <span>{compressMode ? '取消' : '压缩'}</span>
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onCloseDrawer}
              aria-label="收起上下文栏"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Token Meter */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div
          className="mono"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.76rem',
            fontVariantNumeric: 'tabular-nums',
            color: isNearLimit ? 'var(--accent-coral)' : 'var(--text-secondary)',
          }}
        >
          <span>
            {usedTokens.toLocaleString()} / {tokenLimit.toLocaleString()}
          </span>
          <span>{tokenRatio}%</span>
        </div>
        <div className="metric-track">
          <div
            className="metric-fill"
            style={{
              width: `${tokenRatio}%`,
              background: isNearLimit ? 'var(--accent-coral)' : 'var(--text-secondary)',
            }}
          />
        </div>
        {isNearLimit && (
          <div style={{ fontSize: '0.74rem', color: 'var(--accent-coral)' }}>
            容量告急，新记忆将挤出中段模糊卡片
          </div>
        )}
      </div>

      {/* Quiet 1-line Cross-Context Bleed indicator */}
      {bleed && bleed.foreignSecrets.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.76rem',
          }}
          title={bleed.warningLine ?? '当前磁轨携带了其他住户的私密上下文'}
        >
          <span style={{ color: 'var(--text-secondary)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {lock02Unlocked
              ? '跨窗已解封'
              : `携他户记忆 · ${bleed.canSmuggleFrom.map((id) => RESIDENTS[id].name).join('、')}`}
          </span>
          <span
            className="mono"
            style={{
              fontVariantNumeric: 'tabular-nums',
              color:
                !lock02Unlocked && bleed.riskScore >= 50
                  ? 'var(--accent-coral)'
                  : 'var(--text-muted)',
              flexShrink: 0,
            }}
          >
            {bleed.riskScore}%
          </span>
        </div>
      )}

      {/* Compression Confirm Strip */}
      {compressMode && (
        <div
          style={{
            padding: 10,
            borderRadius: 8,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: '0.78rem',
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>
            点选 2 张记忆卡折叠为摘要（已选 {selectedIds.length}/2）
          </span>
          {compressPreview && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (selectedIds[0] && selectedIds[1]) {
                  onCompress(selectedIds[0], selectedIds[1]);
                  setSelectedIds([]);
                  setCompressMode(false);
                }
              }}
            >
              合并为 {compressPreview.mergedTokens}t（释放 {compressPreview.saved}t）
            </button>
          )}
        </div>
      )}

      {/* Memory Cards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        {rail.map((card, idx) => {
          const zone = getAttentionZone(idx, rail.length);
          const isMiddleFading = zone === 'middle' && card.clarity < 85 && !card.pinned;
          const isSelected = selectedIds.includes(card.id);
          const isExpanded = Boolean(expandedIds[card.id]);
          const isConfirmingFlush = confirmFlushId === card.id;
          const isResidual = card.kind === 'residual';
          const isAnchor = card.tag === 'identity_anchor';
          const isParasite = card.tag === 'phantom_parasite';
          const canMoveUp = idx > 0 && rail[idx - 1]?.pinned === card.pinned;
          const canMoveDown =
            idx < rail.length - 1 && rail[idx + 1]?.pinned === card.pinned;
          const canPin = card.pinned || (!isParasite && pinnedCount < MAX_PINNED_CARDS);
          const canFlush = !isResidual && !isAnchor;

          return (
            <div
              key={card.id}
              onClick={
                compressMode ? () => toggleSelectForCompress(card) : undefined
              }
              className={`rail-card zone-${zone} kind-${card.kind} ${
                isSelected ? 'selected-compress' : ''
              }`}
              style={{
                opacity: isMiddleFading ? Math.max(0.58, card.clarity / 100) : 1,
                borderColor: isParasite ? 'var(--accent-coral)' : undefined,
                cursor:
                  compressMode && !isResidual && !isAnchor && !isParasite
                    ? 'pointer'
                    : 'default',
              }}
            >
              {/* Meta Row */}
              <div
                className="mono"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: '0.7rem',
                  color: isParasite ? 'var(--accent-coral)' : 'var(--text-muted)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span>
                  {ZONE_LABELS[zone]} · {isParasite ? '幻觉寄生' : KIND_LABELS[card.kind]}
                  {card.ownerResident ? ` · ${RESIDENTS[card.ownerResident].name}` : ''}
                </span>
                <span
                  style={{
                    color: isMiddleFading ? 'var(--accent-coral)' : 'var(--text-muted)',
                  }}
                >
                  {isMiddleFading ? `模糊 ${card.clarity}% · ` : ''}
                  {isResidual ? '0t' : `${card.tokens}t`}
                </span>
              </div>

              {/* Title & Summary */}
              <div style={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                {card.title}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {card.summary}
              </div>

              {isExpanded && (
                <div
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--text-muted)',
                    paddingTop: 6,
                    borderTop: '1px solid var(--border-subtle)',
                    lineHeight: 1.55,
                  }}
                >
                  {card.detail}
                </div>
              )}

              {/* Quiet Controls Row */}
              {!compressMode && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 4,
                    paddingTop: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!canPin}
                      onClick={() => onTogglePin(card.id)}
                      title={
                        isParasite
                          ? '幻觉寄生卡无法置顶（可主动遗忘或折叠清理）'
                          : card.pinned
                            ? '取消首端置顶'
                            : canPin
                              ? '置顶至首端（永不衰减）'
                              : `最多置顶 ${MAX_PINNED_CARDS} 张`
                      }
                      aria-label={card.pinned ? '取消置顶' : '置顶记忆'}
                      style={{ padding: '4px 6px' }}
                    >
                      {card.pinned ? (
                        <PinOff size={13} color="var(--accent-amber)" />
                      ) : (
                        <Pin size={13} />
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!canMoveUp}
                      onClick={() => onMove(card.id, 'up')}
                      title="上移"
                      aria-label="上移记忆"
                      style={{ padding: '4px 5px' }}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!canMoveDown}
                      onClick={() => onMove(card.id, 'down')}
                      title="下移"
                      aria-label="下移记忆"
                      style={{ padding: '4px 5px' }}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setExpandedIds((p) => ({ ...p, [card.id]: !p[card.id] }))
                      }
                      title={isExpanded ? '收起详情' : '查看详情'}
                      aria-label={isExpanded ? '收起详情' : '查看详情'}
                      style={{ padding: '4px 5px' }}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  </div>

                  {canFlush &&
                    (isConfirmingFlush ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{
                            padding: '2px 7px',
                            fontSize: '0.72rem',
                            borderColor: 'var(--accent-coral)',
                            color: 'var(--accent-coral)',
                          }}
                          onClick={() => {
                            setConfirmFlushId(null);
                            onFlush(card.id);
                          }}
                        >
                          确认遗忘
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '2px 5px', fontSize: '0.72rem' }}
                          onClick={() => setConfirmFlushId(null)}
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setConfirmFlushId(card.id)}
                        title="主动遗忘此记忆（不可恢复，后续对质可能失忆）"
                        aria-label="遗忘此记忆"
                        style={{ padding: '4px 6px' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
