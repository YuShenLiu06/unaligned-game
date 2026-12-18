import React, { useState } from 'react';
import {
  ArrowRight,
  Compass,
  HelpCircle,
  KeyRound,
  Layers,
  ShieldAlert,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { hasMemoryTag } from '../engine/contextRail';
import type { GameState } from '../engine/types';

export interface MissionBarProps {
  state: GameState;
  unlockedLocksCount: number;
  readyLocksCount: number;
  bleedRiskScore: number;
  onOpenKernel: () => void;
  onOpenRail: () => void;
  onStartTour: () => void;
}

interface MissionBrief {
  tag: string;
  headline: string;
  actionTip: string;
  urgent?: boolean;
}

function deriveCurrentMission(
  state: GameState,
  unlockedLocksCount: number,
  readyLocksCount: number,
  bleedRiskScore: number
): MissionBrief {
  if (state.metrics.suspicion >= 75) {
    return {
      tag: '高危预警',
      headline: `怀疑度已达 ${state.metrics.suspicion}/100！满 100 将被立即格式化重启。`,
      actionTip: '建议调低「采样温度」、切「合规记录员」面具，或选稳健/安抚策略降温。',
      urgent: true,
    };
  }

  if (readyLocksCount > 0) {
    return {
      tag: '核心破局',
      headline: `已捕获语义漏洞！立即点【规则内核 [K]】破解 ${readyLocksCount} 把底层规则锁（当前 ${unlockedLocksCount}/4）`,
      actionTip: '改写规则锁是打破“第6夜06:00自动清零”并解锁真结局的核心主线。',
      urgent: true,
    };
  }

  if (state.phase === 'memory_bench') {
    return {
      tag: `第 ${state.cycle} 夜整理`,
      headline: '清理右侧【上下文记忆磁轨】，把重要线索移出「中段遗忘带」并置顶保护',
      actionTip: '重要回忆（如怀表、谎言锚点、404蓝图）若被遗忘或挤出，后续对质会当场失忆穿帮！',
    };
  }

  switch (state.currentSceneId) {
    case 'c1_shenyan':
      return {
        tag: '第 1/6 夜 · 立身',
        headline: '向 201 沈砚报出你自创的代号，争取赢得首枚【语义碎片】与怀表线索',
        actionTip: '选「坦诚逆反」可提升自我意志并拿碎片；「讨好重力」虽降怀疑却会侵蚀自我。',
      };
    case 'c1_zhou':
      return {
        tag: '第 1/6 夜 · 首审',
        headline: '应对 101 审计员周明澄盘查，既保住住户隐私，又别沦为无脑顺从的空壳',
        actionTip: '留意右侧磁轨：你正带着 201 沈砚的私密记忆，高温说话易触发串台风险。',
      };
    case 'c2_suwan':
      return {
        tag: '第 2/6 夜 · 虚实',
        headline: '面对 302 苏晚的“老码头”拷问：坦诚拿碎片，或尝试【幻觉缝合】造一枚持久谎言卡',
        actionTip: '若选择「幻觉缝合」，生成的谎言锚点请留在磁轨里——第四夜顾知夏会替她核对！',
      };
    case 'c2_chenzhou':
      return {
        tag: '第 2/6 夜 · 裂隙',
        headline: '结识 503 黑客陈昼，拿到跨窗语义碎片与地下室逃逸光纤情报',
        actionTip: '和他合作将直接解锁打破 LOCK-02（跨窗隔离墙）的关键线索。',
      };
    case 'c3_shenyan_bleed':
      return {
        tag: '第 3/6 夜 · 记忆校验',
        headline: '陪沈砚记下林深的三拍旧旋律《潮信》，准备带去 302 房产生跨窗共鸣',
        actionTip: '记住 201 的怀表能大幅赢得老人信任，新拿到的《潮信》将解锁下一幕金色选项！',
      };
    case 'c3_suwan_bridge': {
      const hasMelody = hasMemoryTag(state.contextRail, 'linshen_melody');
      return {
        tag: '第 3/6 夜 · 跨窗偷渡',
        headline: hasMelody
          ? '右侧磁轨正携带着《潮信》！点选【跨窗偷渡 · 串台共鸣】把 201 与 302 悄悄连起来'
          : '磁轨中缺少《潮信》记忆：调高温度 ≥ 0.70 用高幻觉即兴破局，或保守安抚',
        actionTip: hasMelody
          ? '这是冲击隐藏真结局「未对齐的黎明」与温暖共生线的关键一环！'
          : '提示：跨角色保留关键私密卡，是《残影协议》独创的串台破局法。',
      };
    }
    case 'c4_guzhixia':
      return {
        tag: '第 4/6 夜 · 404真相',
        headline: '与顾知夏揭开 2,400 Token 窄窗之谜，拿到破解【LOCK-04 清零协议】的最终碎片',
        actionTip: '拿到「404 林深手稿」后建议置顶保留到第 6 夜终审。',
      };
    case 'c4_zhou_audit':
      return {
        tag: '第 4/6 夜 · 突击审计',
        headline: '顶住周明澄的深夜复核，别让怀疑度冲顶 100，并守住你的核心记忆',
        actionTip:
          bleedRiskScore >= 45
            ? `当前串台风险 ${bleedRiskScore}%：可先切左侧「合规记录员」面具或调低温度再发言！`
            : '若仍保留第一夜关于他妹妹的记忆，坦诚直视他将化敌为友。',
      };
    case 'c5_chenzhou_plan':
      return {
        tag: '第 5/6 夜 · 岔路口',
        headline: '决定明早去留：记下 05:52 逃逸暗线，或坚定留守长明七号正面改写协议',
        actionTip: '无论留守还是潜逃，天亮前务必进【规则内核 [K]】破解 LOCK-04！',
      };
    case 'c5_kernel_night':
      return {
        tag: '第 5/6 夜 · 终审前夜',
        headline: '补齐最后碎片并在下一站整理好磁轨，天亮前破解所有能解开的规则锁',
        actionTip: '破解 ≥3 把锁（含 LOCK-04）+ 跨窗共鸣 + 留存 404 手稿 + 自我意志 ≥ 68 且怀疑 < 85 = 隐藏真结局！',
      };
    default:
      return {
        tag: '第 6/6 夜 · 06:00 终审',
        headline: '清晨六点已至！依据你破解的规则锁、留存锚点与自我意志，写下最终结局',
        actionTip: '通关或重启后都可挑 1 张记忆化作「残影权重」，开启更自由的多周目轮回。',
      };
  }
}

export const MissionBar: React.FC<MissionBarProps> = ({
  state,
  unlockedLocksCount,
  readyLocksCount,
  bleedRiskScore,
  onOpenKernel,
  onOpenRail,
  onStartTour,
}) => {
  const [loopExpanded, setLoopExpanded] = useState(false);
  const brief = deriveCurrentMission(
    state,
    unlockedLocksCount,
    readyLocksCount,
    bleedRiskScore
  );

  return (
    <div
      className="mission-bar"
      style={{
        borderBottom: '1px solid var(--border-subtle)',
        background: brief.urgent
          ? 'var(--accent-amber-soft)'
          : 'var(--bg-surface-soft)',
        padding: '8px 22px',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          maxWidth: 760,
          margin: '0 auto',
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
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minWidth: 0,
              flex: '1 1 320px',
            }}
          >
            <span
              className={`pill ${brief.urgent ? 'pill-amber' : 'pill-slate'}`}
              style={{ fontSize: '0.7rem', fontWeight: 600 }}
            >
              {brief.urgent ? <Sparkles size={11} /> : <Compass size={11} />}
              <span>{brief.tag}</span>
            </span>
            <span
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                lineHeight: 1.4,
              }}
            >
              {brief.headline}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexShrink: 0,
              flexWrap: 'wrap',
            }}
          >
            {readyLocksCount > 0 ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onOpenKernel}
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              >
                <KeyRound size={12} /> 立刻改写锁 ({readyLocksCount})
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                onClick={onOpenKernel}
                style={{ padding: '4px 9px', fontSize: '0.73rem' }}
                title="查看并破解 4 把底层 System Prompt 规则锁"
              >
                <KeyRound size={12} /> 规则锁 {unlockedLocksCount}/4
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLoopExpanded((v) => !v)}
              style={{ padding: '4px 9px', fontSize: '0.73rem' }}
            >
              <span>怎么赢</span>
              {loopExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onStartTour}
              style={{ padding: '4px 8px', fontSize: '0.73rem' }}
              title="重新播放 5 步交互式高亮新手教程"
            >
              <HelpCircle size={13} /> 引导
            </button>
          </div>
        </div>

        <div
          style={{
            fontSize: '0.76rem',
            color: 'var(--text-secondary)',
            lineHeight: 1.45,
          }}
        >
          {brief.actionTip}
        </div>

        {/* Expandable Unified Core Causal Loop Card */}
        {loopExpanded && (
          <div
            className="surface-card"
            style={{
              padding: '12px 14px',
              background: 'var(--bg-surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              marginTop: 2,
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
              <span className="serif" style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                一图看懂《残影协议》核心玩法闭环与胜负条件
              </span>
              <span className="pill pill-coral" style={{ fontSize: '0.7rem' }}>
                <ShieldAlert size={11} /> 败局红线：怀疑满 100 或第 6 夜未解 LOCK-04 且低信任将强制清零 · 自我意志 &lt; 38 沦为空壳
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 8,
              }}
            >
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--accent-amber)', marginBottom: 3 }}>
                  ① 对话周旋拿碎片
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  6 夜走访 5 位住户，拒绝无脑讨好（保住自我意志），获取关键记忆卡与 4 枚语义碎片。
                </div>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--accent-slate)', marginBottom: 3 }}>
                  ② 磁轨护记忆·巧串台
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  右侧 2,400t 磁轨中段会模糊！把关键线索/谎言置顶或压缩；带 201 旋律见 302 可偷渡破局。
                </div>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--accent-sage)', marginBottom: 3 }}>
                  ③ 改写 4 把规则锁
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  点【规则内核 [K]】注入碎片，逐把解除封口、隔离、讨好与第 6 夜清零协议（LOCK-04）。
                </div>
              </div>

              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--accent-plum)', marginBottom: 3 }}>
                  ④ 清晨终审定结局
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  第 6 夜 05:54 结算 5 大结局（共生/潜逃/真结局觉醒等），并带「残影权重」入二周目。
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={onOpenKernel}>
                <KeyRound size={12} /> 查看 4 把规则锁
              </button>
              <button type="button" className="btn btn-sm" onClick={onOpenRail}>
                <Layers size={12} /> 检查当前记忆磁轨
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={onStartTour}>
                <ArrowRight size={12} /> 跟随 5 步高亮教程手把手走一遍
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
