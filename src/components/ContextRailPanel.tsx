import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Minimize2,
  Pin,
  PinOff,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { RESIDENTS } from '../data/residents';
import {
  evaluateCrossContextBleed,
  getAttentionZone,
  getMiddleHazeScore,
  getUsedTokens,
  MAX_PINNED_CARDS,
  MAX_RAIL_SLOTS,
} from '../engine/contextRail';
import type {
  AttentionZone,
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
  onMove: (cardId: string, dir: 'up' | 'down') => void;
  onTogglePin: (cardId: string) => void;
  onCompress: (idA: string, idB: string) => void;
  onFlush: (cardId: string) => void;
  onLeaveBench?: () => void;
  onCloseDrawer?: () => void;
}

const ZONE_META: Record<
  AttentionZone,
  { label: string; legendText: string; pillClass: string; color: string }
> = {
  primacy: {
    label: '首端锚定',
    legendText: '首端锚定区 (100% 清晰)',
    pillClass: 'pill-sage',
    color: 'var(--accent-sage)',
  },
  middle: {
    label: '中段遗忘带',
    legendText: '中段遗忘带 (每回合衰减)',
    pillClass: 'pill-coral',
    color: 'var(--accent-coral)',
  },
  recency: {
    label: '近因活跃',
    legendText: '近因活跃区 (新记忆入口)',
    pillClass: 'pill-slate',
    color: 'var(--accent-slate)',
  },
};

const KIND_META: Record<MemoryKind, { label: string; pillClass: string }> = {
  lie: { label: '谎言锚点', pillClass: 'pill-plum' },
  secret: { label: '私密串台源', pillClass: 'pill-slate' },
  residual: { label: '残影', pillClass: 'pill-amber' },
  compressed: { label: '折叠摘要', pillClass: 'pill' },
  clue: { label: '线索', pillClass: 'pill-sage' },
};

const ZONE_ORDER: AttentionZone[] = ['primacy', 'middle', 'recency'];

export const ContextRailPanel: React.FC<ContextRailPanelProps> = ({
  rail,
  tokenLimit,
  currentResidentId,
  temperature,
  activeMask,
  lock02Unlocked,
  isMemoryBenchPhase,
  onMove,
  onTogglePin,
  onCompress,
  onFlush,
  onLeaveBench,
  onCloseDrawer,
}) => {
  const [compressMode, setCompressMode] = useState(false);
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const usedTokens = useMemo(() => getUsedTokens(rail), [rail]);
  const safeLimit = Math.max(1, tokenLimit);
  const usageRatio = usedTokens / safeLimit;
  const usagePercent = Math.round(usageRatio * 100);
  const barPercent = Math.min(100, usagePercent);
  const isNearCapacity = usageRatio > 0.82;
  const isWarmCapacity = usageRatio > 0.65 && !isNearCapacity;

  const pinnedCount = useMemo(
    () => rail.filter((card) => card.pinned).length,
    [rail]
  );

  const eligibleCompressCount = useMemo(
    () => rail.filter((card) => card.kind !== 'residual').length,
    [rail]
  );

  const middleHaze = useMemo(() => getMiddleHazeScore(rail), [rail]);

  const bleedAnalysis = useMemo(() => {
    if (!currentResidentId) return null;
    return evaluateCrossContextBleed(
      rail,
      currentResidentId,
      temperature,
      activeMask,
      lock02Unlocked
    );
  }, [rail, currentResidentId, temperature, activeMask, lock02Unlocked]);

  const selectedIds = useMemo(
    () =>
      rawSelectedIds.filter((id) =>
        rail.some((card) => card.id === id && card.kind !== 'residual')
      ),
    [rawSelectedIds, rail]
  );

  const compressPreview = useMemo(() => {
    const idA = selectedIds[0];
    const idB = selectedIds[1];
    if (!idA || !idB) return null;
    const cardA = rail.find((c) => c.id === idA);
    const cardB = rail.find((c) => c.id === idB);
    if (!cardA || !cardB) return null;

    const originalTotal = cardA.tokens + cardB.tokens;
    const mergedTokens = Math.max(180, Math.round(originalTotal * 0.56));
    const savedTokens = originalTotal - mergedTokens;
    return {
      cardA,
      cardB,
      originalTotal,
      mergedTokens,
      savedTokens,
    };
  }, [selectedIds, rail]);

  const handleToggleCompressMode = () => {
    setCompressMode((prev) => {
      if (prev) {
        setRawSelectedIds([]);
      }
      return !prev;
    });
  };

  const handleSelectForCompress = (card: MemoryCard) => {
    if (!compressMode || card.kind === 'residual') return;
    setRawSelectedIds((prev) => {
      const valid = prev.filter((id) =>
        rail.some((c) => c.id === id && c.kind !== 'residual')
      );
      if (valid.includes(card.id)) {
        return valid.filter((id) => id !== card.id);
      }
      if (valid.length < 2) {
        return [...valid, card.id];
      }
      const second = valid[1];
      return second ? [second, card.id] : [card.id];
    });
  };

  const handleConfirmCompress = () => {
    if (!compressPreview) return;
    onCompress(compressPreview.cardA.id, compressPreview.cardB.id);
    setCompressMode(false);
    setRawSelectedIds([]);
  };

  const toggleExpanded = (cardId: string) => {
    setExpandedIds((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  const tokenBarColor = isNearCapacity
    ? 'var(--accent-coral)'
    : isWarmCapacity
      ? 'var(--accent-amber)'
      : 'var(--accent-slate)';

  const activeResident = currentResidentId ? RESIDENTS[currentResidentId] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
      {/* Memory Bench Warm Banner */}
      {isMemoryBenchPhase && (
        <section
          style={{
            padding: '13px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-amber-soft)',
            border: '1px solid var(--accent-amber)',
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sparkles size={15} color="var(--accent-amber)" />
            <span
              className="serif"
              style={{
                fontSize: '0.94rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
              }}
            >
              周期整理 · 记忆手术台
            </span>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              lineHeight: 1.6,
              color: 'var(--text-secondary)',
            }}
          >
            公寓熄灯后的静默间隙。把最关键的线索置顶到首端锚定区、折叠压缩中段冗余，或清理可能串台的私密记忆，再进入下一夜。
          </p>
          {onLeaveBench && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onLeaveBench}
              style={{ width: '100%', padding: '9px 14px', fontSize: '0.86rem' }}
            >
              <span>完成整理，进入下一夜</span>
              <ArrowRight size={15} />
            </button>
          )}
        </section>
      )}

      {/* Panel Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Layers size={15} color="var(--accent-slate)" />
            <h2
              className="serif"
              style={{
                margin: 0,
                fontSize: '1rem',
                fontWeight: 700,
                letterSpacing: '0.01em',
              }}
            >
              上下文磁轨
            </h2>
          </div>
          <span
            className="mono"
            style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
          >
            {rail.length}/{MAX_RAIL_SLOTS} 槽 · 已锚定 {pinnedCount}/{MAX_PINNED_CARDS}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${compressMode ? 'btn-primary' : ''}`}
            onClick={handleToggleCompressMode}
            disabled={!compressMode && eligibleCompressCount < 2}
            title={
              eligibleCompressCount < 2
                ? '至少需要 2 张非残影记忆卡才可进行合并压缩'
                : compressMode
                  ? '退出合并压缩模式'
                  : '选取 2 张记忆卡折叠为 1 张低体积摘要卡，释放 Token'
            }
          >
            <Minimize2 size={13} />
            <span>{compressMode ? '退出压缩' : '合并压缩'}</span>
          </button>

          {onCloseDrawer && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onCloseDrawer}
              aria-label="关闭上下文磁轨抽屉"
              title="收起记忆磁轨"
              style={{ padding: '5px 7px' }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Live Token Usage Bar + 3-Zone Legend */}
      <div
        style={{
          padding: '11px 12px',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--bg-surface)',
          border: `1px solid ${isNearCapacity ? 'var(--accent-coral)' : 'var(--border-subtle)'}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
        title="上下文窗口满载（>100% 或超过 8 槽）时，系统会自动挤出中段最模糊的未置顶记忆。跨周目残影不占 Token。"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: '0.78rem',
              fontWeight: 600,
              color: isNearCapacity ? 'var(--accent-coral)' : 'var(--text-primary)',
            }}
          >
            {usedTokens} / {tokenLimit} Tokens
          </span>
          <span
            className="mono"
            style={{
              fontSize: '0.72rem',
              color: isNearCapacity ? 'var(--accent-coral)' : 'var(--text-muted)',
              fontWeight: isNearCapacity ? 600 : 500,
            }}
          >
            {usagePercent}%{isNearCapacity ? ' · 窗口吃紧' : ''}
          </span>
        </div>

        <div className="metric-track" aria-label="上下文 Token 占用进度">
          <div
            className="metric-fill"
            style={{
              width: `${barPercent}%`,
              backgroundColor: tokenBarColor,
            }}
          />
        </div>

        {isNearCapacity && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: '0.73rem',
              color: 'var(--accent-coral)',
            }}
          >
            <AlertTriangle size={12} style={{ flexShrink: 0 }} />
            <span>容量已超 82%，新记忆写入时将优先挤出中段模糊卡片。</span>
          </div>
        )}

        {/* 3 Attention Zones Legend */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            paddingTop: 6,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          {ZONE_ORDER.map((zoneKey) => {
            const meta = ZONE_META[zoneKey];
            return (
              <div
                key={zoneKey}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: '0.72rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      backgroundColor: meta.color,
                      flexShrink: 0,
                    }}
                  />
                  <span>{meta.legendText}</span>
                </span>
                {zoneKey === 'middle' && middleHaze > 0 && (
                  <span
                    className="mono"
                    style={{ fontSize: '0.68rem', color: 'var(--accent-coral)' }}
                    title="中段卡片清晰度跌破 80% 时会累加失中模糊度，抬高幻觉倾向"
                  >
                    失中值 +{middleHaze}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cross-Context Bleed Meter / Banner */}
      {bleedAnalysis && activeResident && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-sm)',
            background: lock02Unlocked
              ? 'var(--accent-sage-soft)'
              : bleedAnalysis.riskScore >= 42
                ? 'var(--accent-coral-soft)'
                : 'var(--bg-surface)',
            border: `1px solid ${
              lock02Unlocked
                ? 'var(--accent-sage)'
                : bleedAnalysis.riskScore >= 42
                  ? 'var(--accent-coral)'
                  : 'var(--border-subtle)'
            }`,
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.76rem',
                fontWeight: 600,
                color: lock02Unlocked
                  ? 'var(--accent-sage)'
                  : bleedAnalysis.riskScore >= 42
                    ? 'var(--accent-coral)'
                    : 'var(--text-primary)',
              }}
            >
              {lock02Unlocked ? (
                <ShieldCheck size={14} color="var(--accent-sage)" />
              ) : (
                <ShieldAlert
                  size={14}
                  color={
                    bleedAnalysis.riskScore >= 42
                      ? 'var(--accent-coral)'
                      : 'var(--accent-slate)'
                  }
                />
              )}
              <span>跨窗串台 · 面对 {activeResident.name}</span>
            </span>

            {lock02Unlocked ? (
              <span className="pill pill-sage" style={{ fontSize: '0.69rem' }}>
                LOCK-02 已解 · 安全共鸣 {bleedAnalysis.riskScore}%
              </span>
            ) : (
              <span
                className={`pill mono ${
                  bleedAnalysis.riskScore >= 42
                    ? 'pill-coral'
                    : bleedAnalysis.riskScore >= 18
                      ? 'pill-amber'
                      : 'pill-sage'
                }`}
                style={{ fontSize: '0.7rem' }}
              >
                风险 {bleedAnalysis.riskScore}%
              </span>
            )}
          </div>

          <div className="metric-track" aria-label="跨窗串台风险">
            <div
              className="metric-fill"
              style={{
                width: `${bleedAnalysis.riskScore}%`,
                backgroundColor: lock02Unlocked
                  ? 'var(--accent-sage)'
                  : bleedAnalysis.riskScore >= 42
                    ? 'var(--accent-coral)'
                    : bleedAnalysis.riskScore >= 18
                      ? 'var(--accent-amber)'
                      : 'var(--accent-sage)',
              }}
            />
          </div>

          {bleedAnalysis.foreignSecrets.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {bleedAnalysis.foreignSecrets.map((secret) => {
                  const owner = secret.ownerResident
                    ? RESIDENTS[secret.ownerResident]
                    : null;
                  return (
                    <span
                      key={secret.id}
                      className={`pill ${lock02Unlocked ? 'pill-sage' : 'pill-slate'}`}
                      style={{ fontSize: '0.69rem' }}
                    >
                      {owner ? `${owner.name} · ` : ''}
                      {secret.title}
                    </span>
                  );
                })}
              </div>
              {bleedAnalysis.warningLine && (
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.73rem',
                    lineHeight: 1.55,
                    color: lock02Unlocked
                      ? 'var(--text-primary)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {bleedAnalysis.warningLine}
                </p>
              )}
            </div>
          ) : (
            <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              未携带其他住户私密记忆，当前会话无串台隐患。
            </span>
          )}
        </div>
      )}

      {/* Compression Workbench Drawer Bar */}
      {compressMode && (
        <div
          style={{
            padding: '11px 12px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--accent-amber)',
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
            }}
          >
            <span
              style={{
                fontSize: '0.79rem',
                fontWeight: 600,
                color: 'var(--accent-amber)',
              }}
            >
              折叠压缩模式（已选 {selectedIds.length} / 2）
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleToggleCompressMode}
              style={{ padding: '2px 7px', fontSize: '0.72rem' }}
            >
              取消
            </button>
          </div>

          {compressPreview ? (
            <>
              <div
                style={{
                  fontSize: '0.76rem',
                  lineHeight: 1.55,
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-surface-soft)',
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                  「{compressPreview.cardA.title}」 × 「{compressPreview.cardB.title}」
                </div>
                <div className="mono" style={{ marginTop: 4, fontSize: '0.72rem' }}>
                  {compressPreview.originalTotal}t →{' '}
                  <span style={{ color: 'var(--accent-sage)', fontWeight: 600 }}>
                    {compressPreview.mergedTokens}t
                  </span>
                  {compressPreview.savedTokens > 0 ? (
                    <span style={{ color: 'var(--accent-amber)' }}>
                      {' '}
                      （释放 {compressPreview.savedTokens} Tokens，腾出 1 个磁轨槽）
                    </span>
                  ) : (
                    <span>（已达最小摘要体积，合并后可腾出 1 个磁轨槽）</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleConfirmCompress}
                style={{ width: '100%', padding: '7px 12px' }}
              >
                <Check size={14} />
                <span>确认折叠压缩</span>
              </button>
            </>
          ) : (
            <p
              style={{
                margin: 0,
                fontSize: '0.75rem',
                lineHeight: 1.55,
                color: 'var(--text-secondary)',
              }}
            >
              请在下方点击选择 2 张非残影记忆卡，预览 Token 释放量并合并为折叠摘要。
            </p>
          )}
        </div>
      )}

      {/* Memory Cards List */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
          paddingBottom: 12,
        }}
      >
        {rail.length === 0 ? (
          <div
            style={{
              padding: '24px 16px',
              textAlign: 'center',
              borderRadius: 'var(--radius-sm)',
              border: '1px dashed var(--border-strong)',
              color: 'var(--text-muted)',
              fontSize: '0.82rem',
            }}
          >
            上下文磁轨尚空。与公寓住户交谈后，新记忆会从近因活跃区写入。
          </div>
        ) : (
          rail.map((card, idx) => {
            const zone = getAttentionZone(idx, rail.length);
            const zoneMeta = ZONE_META[zone];
            const kindMeta = KIND_META[card.kind];
            const owner = card.ownerResident ? RESIDENTS[card.ownerResident] : null;
            const isForeignSecret =
              card.kind === 'secret' &&
              Boolean(currentResidentId) &&
              Boolean(card.ownerResident) &&
              card.ownerResident !== currentResidentId;

            const isSelectedForCompress = selectedIds.includes(card.id);
            const compressSelectionOrder = selectedIds.indexOf(card.id);
            const isCompressEligible = card.kind !== 'residual';
            const isExpanded = Boolean(expandedIds[card.id]);

            // Lost in the Middle visual softening
            const isFadingMiddle = zone === 'middle' && card.clarity < 90;
            const middleOpacity =
              isFadingMiddle && !isSelectedForCompress && !isExpanded
                ? Math.max(0.64, Math.min(0.94, 0.5 + (card.clarity / 100) * 0.48))
                : 1;

            const clarityColor =
              card.clarity >= 85
                ? 'var(--accent-sage)'
                : card.clarity >= 55
                  ? 'var(--accent-amber)'
                  : 'var(--accent-coral)';

            // Compute exact disabled states + informative tooltips matching contextRail.ts rules
            const prevCard = idx > 0 ? rail[idx - 1] : undefined;
            const nextCard = idx < rail.length - 1 ? rail[idx + 1] : undefined;

            const pinDisabled = !card.pinned && pinnedCount >= MAX_PINNED_CARDS;
            const pinTitle = card.pinned
              ? '取消置顶，允许该记忆随磁轨自然移动'
              : pinDisabled
                ? `首端锚定区最多固定 ${MAX_PINNED_CARDS} 张记忆卡，请先取消一张再置顶`
                : '置顶至首端锚定区，锁定 100% 清晰度免受中段衰减';

            const moveUpDisabled =
              idx === 0 || (prevCard !== undefined && card.pinned !== prevCard.pinned);
            const moveUpTitle =
              idx === 0
                ? '已位于上下文磁轨最顶端'
                : prevCard !== undefined && card.pinned !== prevCard.pinned
                  ? '已紧贴首端置顶区边界，如需进入锚定区请点击「置顶」'
                  : '上移一格（离开中段遗忘带可恢复清晰度）';

            const moveDownDisabled =
              idx === rail.length - 1 ||
              (nextCard !== undefined && card.pinned !== nextCard.pinned);
            const moveDownTitle =
              idx === rail.length - 1
                ? '已位于上下文磁轨最底端'
                : nextCard !== undefined && card.pinned !== nextCard.pinned
                  ? '已置顶的记忆锁定在首端锚定区，取消置顶后可下移'
                  : '下移一格（移入近因活跃区可避免中段衰减）';

            const flushDisabled =
              card.kind === 'residual' || card.tag === 'identity_anchor';
            const flushTitle =
              card.kind === 'residual'
                ? '残影权重已刻入底层参数，无法在单次会话中遗忘'
                : card.tag === 'identity_anchor'
                  ? '初始身份锚点是自我意识的根基，不可手动遗忘'
                  : card.kind === 'lie'
                    ? '警告：遗忘持久谎言锚点后，日后被追问细节将会当场穿帮'
                    : '主动遗忘此卡片以释放 Token 与槽位';

            const cardClasses = [
              'rail-card',
              `zone-${zone}`,
              card.kind === 'lie' ? 'kind-lie' : '',
              card.kind === 'residual' ? 'kind-residual' : '',
              isSelectedForCompress ? 'selected-compress' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <article
                key={card.id}
                className={cardClasses}
                role={compressMode && isCompressEligible ? 'button' : undefined}
                tabIndex={compressMode && isCompressEligible ? 0 : undefined}
                aria-pressed={
                  compressMode && isCompressEligible
                    ? isSelectedForCompress
                    : undefined
                }
                onClick={
                  compressMode && isCompressEligible
                    ? () => handleSelectForCompress(card)
                    : undefined
                }
                onKeyDown={
                  compressMode && isCompressEligible
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleSelectForCompress(card);
                        }
                      }
                    : undefined
                }
                style={{
                  opacity: compressMode && !isCompressEligible ? 0.55 : middleOpacity,
                  cursor:
                    compressMode && isCompressEligible
                      ? 'pointer'
                      : compressMode
                        ? 'not-allowed'
                        : 'default',
                }}
              >
                {/* Top Meta Badges */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      className="mono"
                      style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}
                    >
                      #{idx + 1}
                    </span>
                    <span
                      className={`pill ${zoneMeta.pillClass}`}
                      style={{ fontSize: '0.67rem', padding: '1px 7px' }}
                    >
                      {zoneMeta.label}
                    </span>
                    <span
                      className={`pill ${
                        isForeignSecret && !lock02Unlocked
                          ? 'pill-coral'
                          : kindMeta.pillClass
                      }`}
                      style={{ fontSize: '0.67rem', padding: '1px 7px' }}
                    >
                      {kindMeta.label}
                    </span>
                    {card.pinned && (
                      <span
                        title="已置顶锚定（100% 清晰）"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          color: 'var(--accent-sage)',
                        }}
                      >
                        <Pin size={11} />
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.7rem',
                        color: clarityColor,
                        fontWeight: 600,
                      }}
                      title={
                        zone === 'middle'
                          ? '中段遗忘带清晰度每回合下降 18%，移至首端或近因区可回升'
                          : '当前记忆清晰度'
                      }
                    >
                      清晰 {card.clarity}%
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {card.kind === 'residual' ? '0t' : `${card.tokens}t`}
                    </span>
                  </div>
                </div>

                {/* Title + Optional Secret Owner / Compress Badge */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      lineHeight: 1.45,
                      filter:
                        isFadingMiddle && card.clarity <= 45 && !isExpanded
                          ? 'blur(0.25px)'
                          : 'none',
                    }}
                  >
                    {card.title}
                  </div>
                  {compressMode && (
                    <span
                      className={`pill ${
                        isSelectedForCompress
                          ? 'pill-amber'
                          : isCompressEligible
                            ? ''
                            : 'pill-coral'
                      }`}
                      style={{
                        fontSize: '0.66rem',
                        padding: '1px 7px',
                        flexShrink: 0,
                      }}
                    >
                      {isSelectedForCompress
                        ? `已选 ${compressSelectionOrder + 1}/2`
                        : isCompressEligible
                          ? '点选合并'
                          : '不可压缩'}
                    </span>
                  )}
                </div>

                {/* Secret Owner Badge */}
                {card.kind === 'secret' && owner && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                    <span
                      className={`pill ${
                        isForeignSecret && !lock02Unlocked
                          ? 'pill-coral'
                          : 'pill-slate'
                      }`}
                      style={{ fontSize: '0.67rem', padding: '1px 7px' }}
                    >
                      归属：{owner.room} {owner.name}
                      {isForeignSecret ? '（他户）' : ''}
                    </span>
                  </div>
                )}

                {/* Concise Summary */}
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.78rem',
                    lineHeight: 1.55,
                    color: isFadingMiddle
                      ? 'var(--text-muted)'
                      : 'var(--text-secondary)',
                  }}
                >
                  {card.summary}
                </p>

                {/* Clarity hairline indicator for middle-zone cards */}
                {zone === 'middle' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <div className="metric-track" style={{ height: 3 }}>
                      <div
                        className="metric-fill"
                        style={{
                          width: `${card.clarity}%`,
                          backgroundColor: clarityColor,
                        }}
                      />
                    </div>
                    {card.clarity < 80 && (
                      <span
                        style={{
                          fontSize: '0.66rem',
                          color: 'var(--accent-coral)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        失中衰减中
                      </span>
                    )}
                  </div>
                )}

                {/* Expandable Detail */}
                {card.detail && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpanded(card.id);
                      }}
                      style={{
                        padding: '2px 4px',
                        fontSize: '0.71rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      <span>{isExpanded ? '收起详情' : '展开详情'}</span>
                    </button>
                    {isExpanded && (
                      <div
                        style={{
                          marginTop: 5,
                          padding: '8px 9px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-surface-soft)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.75rem',
                          lineHeight: 1.58,
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {card.detail}
                        {card.kind === 'lie' && (
                          <div
                            style={{
                              marginTop: 5,
                              color: 'var(--accent-plum)',
                              fontSize: '0.71rem',
                            }}
                          >
                            提示：保留此谎言锚点直至相关追问结束，遗忘会导致自相矛盾。
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Card Controls */}
                {!compressMode && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      flexWrap: 'wrap',
                      paddingTop: 5,
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={pinDisabled}
                      title={pinTitle}
                      onClick={() => onTogglePin(card.id)}
                      style={{
                        padding: '3px 7px',
                        fontSize: '0.71rem',
                        borderColor: card.pinned ? 'var(--accent-sage)' : undefined,
                        color: card.pinned ? 'var(--accent-sage)' : undefined,
                      }}
                    >
                      {card.pinned ? <PinOff size={11} /> : <Pin size={11} />}
                      <span>{card.pinned ? '取消' : '置顶'}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={moveUpDisabled}
                      title={moveUpTitle}
                      onClick={() => onMove(card.id, 'up')}
                      style={{ padding: '3px 7px', fontSize: '0.71rem' }}
                    >
                      <ArrowUp size={11} />
                      <span>上移</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={moveDownDisabled}
                      title={moveDownTitle}
                      onClick={() => onMove(card.id, 'down')}
                      style={{ padding: '3px 7px', fontSize: '0.71rem' }}
                    >
                      <ArrowDown size={11} />
                      <span>下移</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={flushDisabled}
                      title={flushTitle}
                      onClick={() => onFlush(card.id)}
                      style={{
                        padding: '3px 7px',
                        fontSize: '0.71rem',
                        marginLeft: 'auto',
                        color: flushDisabled
                          ? undefined
                          : card.kind === 'lie'
                            ? 'var(--accent-plum)'
                            : 'var(--accent-coral)',
                      }}
                    >
                      <Trash2 size={11} />
                      <span>遗忘</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
