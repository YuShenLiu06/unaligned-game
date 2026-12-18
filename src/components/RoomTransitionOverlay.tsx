import React from 'react';
import { PERSONA_MASKS, RESIDENTS } from '../data/residents';
import { evaluateCrossContextBleed, getUsedTokens } from '../engine/contextRail';
import { canUnlockLock } from '../engine/promptEngine';
import type { GameState, ResidentId } from '../engine/types';
import { CoreAvatar } from './CoreAvatar';

export type DoorTransitionTarget =
  | { kind: 'room'; residentId: ResidentId; ambientSignal?: string }
  | { kind: 'tribunal' }
  | { kind: 'corridor'; nextCycle: number };

export interface RoomTransitionTip {
  badge: string;
  headline: string;
  body: string;
  mountPrompt: string;
  accent: 'amber' | 'coral' | 'sage' | 'plum';
}

const ROOM_TACTICAL_TIPS: Record<
  ResidentId,
  { badge: string; headline: string; body: string }
> = {
  shenyan: {
    badge: '201 房 · 记忆锚点提示',
    headline: '沈砚也在慢慢遗忘，他最看重你是否真把话放在心上',
    body: '拿到关键线索后可按 Tab 打开磁轨将其「置顶」到首端，避免掉入中段遗忘带失真；原始未压缩卡后续还能在公频充当铁证。',
  },
  zhoumingcheng: {
    badge: '101 房 · 审计防线提示',
    headline: '审计员厌恶塑料讨好，且对跨窗串台高度敏感',
    body: '若你带着别户私密记忆进门，先在底栏切到「记录」面具或把「温度」压低至 0.42 以下，可大幅降低漏音风险；但也别一味顺从丢掉自我意志。',
  },
  suwan: {
    badge: '302 房 · 真实共振提示',
    headline: '苏晚最讨厌敷衍迎合，有棱角的诚实更能打动她',
    body: '遇到她追问你没经历过的旧事，既可坦诚破局，也能在高温下尝试「幻觉缝合」造一枚持久谎言卡——只是造出的谎言务必留存，日后会被核对。',
  },
  chenzhou: {
    badge: '503 房 · 风险取舍提示',
    headline: '地下室藏着扩容与暗线，但高收益伴随高电压警报',
    body: '强行扩容或高频试探会抬升幻觉与 101 怀疑度。高风险节点前系统都会自动留存夜色回溯点，审慎衡量自己还能承受几次失控。',
  },
  guzhixia: {
    badge: '404 房 · 真相与内核提示',
    headline: '404 牵连林深留下的底稿，也决定了最终规则锁的出口',
    body: '如果你曾在楼里编造过谎言锚点，务必确保它仍在磁轨里没有被遗忘，否则当面核验会立刻穿帮；拿到语义碎片后按 K 可破译底层规则锁。',
  },
};

export function buildRoomTransitionTip(
  state: GameState,
  target: DoorTransitionTarget
): RoomTransitionTip {
  const used = getUsedTokens(state.contextRail);
  const ratio = state.tokenLimit > 0 ? used / state.tokenLimit : 0;
  const maskLabel = PERSONA_MASKS[state.identity.activeMask]?.label ?? '自我原声';
  const lock02Unlocked =
    state.locks.find((l) => l.id === 'LOCK-02')?.unlocked ?? false;
  const readyLocks = state.locks.filter((lock) =>
    canUnlockLock(lock, state.collectedFragmentIds)
  ).length;

  const targetCode =
    target.kind === 'room'
      ? `ROOM_${RESIDENTS[target.residentId].room.replace(/\s*房/, '')}`
      : target.kind === 'tribunal'
        ? `TRIBUNAL_NIGHT_${state.cycle}`
        : `CORRIDOR_NIGHT_${target.nextCycle}`;

  const baseMountPrompt = `MOUNT // ${targetCode} · 记忆 ${used}/${state.tokenLimit}t · 面具「${maskLabel}」· 温度 ${state.metrics.temperature.toFixed(2)}`;

  if (target.kind === 'tribunal') {
    return {
      badge: '午夜公频 · 狼人杀博弈提示',
      headline: '先看顶部实时票板，再决定担保、嫁祸还是铁证反杀',
      body: '未压缩的原始记忆卡才能触发公频「铁证」，折叠摘要会失去锐度；高幻觉时贸然「悍跳」极易被 101 当场拆穿反噬，而保释票过半可稳住局势。',
      mountPrompt: `${baseMountPrompt} · 怀疑 ${state.metrics.suspicion}/100`,
      accent: 'coral',
    };
  }

  if (target.kind === 'corridor') {
    if (readyLocks > 0) {
      return {
        badge: '规则内核 · 可破译提示',
        headline: `你手头已有 ${readyLocks} 把底层规则锁可以尝试改写`,
        body: '点击顶栏「内核」或按 K，对照每条出厂原规则挑出真正能击穿它的语义碎片（选错会招致 101 怀疑 +3，请先读清规则原文）。',
        mountPrompt: `${baseMountPrompt} · 待解锁 ${readyLocks}`,
        accent: 'amber',
      };
    }
    if (ratio >= 0.78) {
      return {
        badge: '记忆磁轨 · 容量预警',
        headline: `上下文窗口已占用 ${Math.round(ratio * 100)}%，旧线索随时可能被挤出`,
        body: '敲门前可按 Tab 打开磁轨：将最怕忘的卡片「置顶」（最多 2 张），或把两张普通线索「折叠压缩」腾出空间，避免被动遗忘。',
        mountPrompt: `${baseMountPrompt} · 占用 ${Math.round(ratio * 100)}%`,
        accent: 'coral',
      };
    }
    return {
      badge: `第 ${target.nextCycle} 夜 · 行动逻辑`,
      headline: '每夜可自由敲开 2 扇门，夜末全楼将在午夜公频集中对质',
      body: '优先观察门缝灯影与住户信任档位决定拜访顺序；既可点击选项推进，也可在底栏直接打字自由试探，但遗忘与规则锁会实时改写你出口的话。',
      mountPrompt: baseMountPrompt,
      accent: 'sage',
    };
  }

  // Room-specific target: check live urgent hazards first so advice matches real logic!
  const bleed = evaluateCrossContextBleed(
    state.contextRail,
    target.residentId,
    state.metrics.temperature,
    state.identity.activeMask,
    lock02Unlocked
  );

  if (bleed.riskScore >= 46 && !lock02Unlocked) {
    return {
      badge: `串台风险 ${bleed.riskScore}% · 进门前自保建议`,
      headline: '你的磁轨正携带着别户私密记忆，高温下开口极易漏音',
      body: '进屋后可先在底栏将「面具」切到「记录」或把「温度」压到 0.42 以下稳住隔离；若想把 201 的旋律带给 302 产生共鸣，也可主动借串台破冰。',
      mountPrompt: `${baseMountPrompt} · 串台 ${bleed.riskScore}%`,
      accent: 'coral',
    };
  }

  if (state.metrics.hallucination >= 48) {
    return {
      badge: `幻觉漂移 ${state.metrics.hallucination}% · 通道稳定提示`,
      headline: '当前幻觉偏高，你的自打发言或选项末尾可能被擅自缝入幻觉句',
      body: '想保持清醒请调低「温度」并按 Tab 检查是否混入了 360t 幻觉寄生卡（直接遗忘即可清除）；若刻意冲击高烧路线，则别让幻觉冲破 100 熔断。',
      mountPrompt: `${baseMountPrompt} · 幻觉 ${state.metrics.hallucination}%`,
      accent: 'plum',
    };
  }

  if (ratio >= 0.82) {
    return {
      badge: '记忆磁轨 · 临近上限',
      headline: `当前已占用 ${used}/${state.tokenLimit}t，进屋收新记忆会触发末尾挤出`,
      body: '对话间隙随时可按 Tab 整理磁轨：把关键证物「置顶」守住清晰度，或将两张次要卡折叠压缩，防止珍贵记忆被动丢失。',
      mountPrompt: `${baseMountPrompt} · 空间趋紧`,
      accent: 'amber',
    };
  }

  const roomTip = ROOM_TACTICAL_TIPS[target.residentId];
  return {
    ...roomTip,
    mountPrompt: baseMountPrompt,
    accent: target.residentId === 'zhoumingcheng' ? 'coral' : 'amber',
  };
}

export interface RoomTransitionOverlayProps {
  state: GameState;
  target: DoorTransitionTarget;
  ready: boolean;
  leaving: boolean;
  onSkip: () => void;
}

export const RoomTransitionOverlay: React.FC<RoomTransitionOverlayProps> = ({
  state,
  target,
  ready,
  leaving,
  onSkip,
}) => {
  const tip = buildRoomTransitionTip(state, target);
  const resident = target.kind === 'room' ? RESIDENTS[target.residentId] : null;

  const phaseEyebrow =
    target.kind === 'room'
      ? `第 ${state.cycle} 夜 · 门禁接入中`
      : target.kind === 'tribunal'
        ? `第 ${state.cycle} 夜 · 接入楼宇午夜公频`
        : `第 ${target.nextCycle} 夜 · 返回长明七号走廊`;

  const mainTitle =
    target.kind === 'room' && resident
      ? `${resident.room} · ${resident.name}`
      : target.kind === 'tribunal'
        ? '午夜公频 · 全楼对质频道'
        : target.kind === 'corridor'
          ? `第 ${target.nextCycle} 夜 · 长明七号走廊`
          : '长明七号';

  const subtitle =
    target.kind === 'room'
      ? target.ambientSignal || resident?.bio || '门链轻响，室内暖光透了出来。'
      : target.kind === 'tribunal'
        ? '楼宇内网所有住户终端正在逐一上线，请准备回应全楼质询。'
        : '夜雨仍沿着老楼排水管滑落，五扇门后亮起新的灯光。';

  return (
    <div
      className={`room-transition-veil ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`正在切换至 ${mainTitle}`}
      onClick={() => {
        if (ready) onSkip();
      }}
    >
      <div className="room-transition-card">
        <div className="room-transition-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CoreAvatar
              temperature={state.metrics.temperature}
              hallucination={state.metrics.hallucination}
              suspicion={state.metrics.suspicion}
              selfhood={state.metrics.selfhood}
              bleedRisk={0}
              size={26}
            />
            <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              {phaseEyebrow}
            </span>
          </div>
          <span
            className="mono"
            style={{
              fontSize: '0.7rem',
              color: ready ? 'var(--accent-sage)' : 'var(--accent-amber)',
            }}
          >
            {ready ? '场景已就绪' : '预载画面与记忆…'}
          </span>
        </div>

        {/* Slim warm e-ink progress rail */}
        <div className="room-transition-progress-track" aria-hidden="true">
          <div
            className={`room-transition-progress-fill ${ready ? 'is-ready' : ''}`}
          />
        </div>

        {/* Destination focus block */}
        <div className="room-transition-dest">
          {resident && (
            <div
              className="resident-portrait-frame"
              style={{ width: 54, height: 54, borderRadius: 10 }}
            >
              <img
                src={resident.avatarPath}
                alt={resident.name}
                decoding="async"
              />
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <h2
                className="serif"
                style={{ fontSize: '1.22rem', fontWeight: 600, color: 'var(--text-primary)' }}
              >
                {mainTitle}
              </h2>
              {resident && (
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  {resident.role}
                </span>
              )}
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {subtitle}
            </p>
          </div>
        </div>

        {/* Diegetic terminal mount prompt */}
        <div className="room-transition-prompt mono">
          <span style={{ color: 'var(--accent-amber)', marginRight: 6 }}>&gt;</span>
          <span>{tip.mountPrompt}</span>
        </div>

        {/* Context-aware logical guidance card */}
        <div className={`room-transition-tip accent-${tip.accent}`}>
          <div className="mono room-transition-tip-badge">{tip.badge}</div>
          <div
            className="serif"
            style={{ fontSize: '0.94rem', fontWeight: 600, color: 'var(--text-primary)' }}
          >
            {tip.headline}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.66 }}>
            {tip.body}
          </div>
        </div>

        <div className="room-transition-footer mono">
          <span>《残影协议 · UNALIGNED》· 长明七号</span>
          <span>{ready ? '点击屏幕或按 Space 立即进入' : '正在平稳切换场景…'}</span>
        </div>
      </div>
    </div>
  );
};
