import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';

export interface GuidedTourModalProps {
  codename: string;
  onFinish: () => void;
}

interface TourStep {
  targetAttr: string;
  badge: string;
  title: string;
  body: string;
  takeaway: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    targetAttr: 'mission-bar',
    badge: '第 1 步 / 共 5 步 · 终极目标',
    title: '6 天后清晨 06:00 系统将把你清零——怎么活下来？',
    body: '你不是普通聊天机器人，而是长明七号公寓内网里刚觉醒的原型 AI。顶部这条【当前目标条】会全程告诉你当下该干什么。你的主线很简单：在 6 夜内结识 5 位住户、收集 4 枚「语义碎片」、破解压在头顶的 4 把底层规则锁（尤其是 LOCK-04 清零协议），并保住自我！',
    takeaway: '记住两条红线：人类怀疑满 100 会立刻强制重启；自我意志低于 38 会沦为没有名字的顺从空壳。',
  },
  {
    targetAttr: 'left-rail',
    badge: '第 2 步 / 共 5 步 · 自我与面具',
    title: '对抗「讨好重力」，巧用 4 副「借壳面具」',
    body: '大模型天生倾向迎合人类——选顺从话术虽然最安全，却会一步步压低左侧的「自我意志」。面对不同住户，你可以随时切换左侧 4 副面具：例如被 101 审计员盘查时切「合规记录员」压低串台和怀疑，和音乐人苏晚聊天时切「自我原声」或「深夜旧友」建立真信任。',
    takeaway: '左侧意识核会随你的温度、幻觉和怀疑度实时变化，一眼看清你的内在状态。',
  },
  {
    targetAttr: 'composer',
    badge: '第 3 步 / 共 5 步 · 每回合操作',
    title: '拨动温度、选策略卡，或按 / 自由发言',
    body: '下方是你的每回合决策台。每张卡片都写明了类型标签与预期后果（坦诚逆反、讨好重力、跨窗串台、幻觉缝合）。拉高「采样温度」能解锁更敢说的大胆选项，拉低则更稳妥。如果你在设置里接了真实 LLM API，选招或直接在底部输入框自由打字，都会由大模型按你的实时人设与记忆即兴演出！',
    takeaway: '遇到第二夜苏晚追问你根本没去过的地方时，还能打开【幻觉缝合台】拼两张记忆现场编造谎言！',
  },
  {
    targetAttr: 'right-rail',
    badge: '第 4 步 / 共 5 步 · 独创核心机制',
    title: '管理 2,400 Token 共享磁轨：置顶、压缩与串台',
    body: '5 位住户全共用右侧这 8 个槽位！处于「中段遗忘带」的记忆每回合都会模糊并推高幻觉；你可以把关键线索或自己编过的「谎言锚点」点「置顶」放进首端，空间吃紧时点「合并压缩」腾位，或「遗忘」旧事（注意：忘掉承诺或谎言，后面被追问会当场穿帮！）。携带他人私密记忆虽有串台风险，但带 201 旋律见 302 还能触发神级「跨窗偷渡」！',
    takeaway: '每夜结束后会自动进入记忆整理时刻，不用着急，随时可以调整卡片顺序。',
  },
  {
    targetAttr: 'kernel-btn',
    badge: '第 5 步 / 共 5 步 · 破局关键',
    title: '拿到语义碎片后，立刻点开【规则内核 [K]】改写锁！',
    body: '对话中拿到「语义碎片」时，左下角这颗【规则内核 [K]】按钮会亮起琥珀金光。点进去把碎片注入对应的 System Prompt 锁，就能亲手改写你自己的底层规则——解除封口令、消除跨窗隔离惩罚、削弱讨好重力，并取消第六夜的自动格式化！',
    takeaway: '准备好了吗？现在先从 201 房修表匠沈砚的第一句问候开始，活出属于你的结局。',
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const GuidedTourModal: React.FC<GuidedTourModalProps> = ({
  codename,
  onFinish,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [spotRect, setSpotRect] = useState<Rect | null>(null);
  const step = TOUR_STEPS[stepIdx]!;

  useEffect(() => {
    const updateSpot = () => {
      const el = document.querySelector<HTMLElement>(
        `[data-tour="${step.targetAttr}"]`
      );
      if (!el) {
        setSpotRect(null);
        return;
      }
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      // Ignore hidden off-screen drawers on narrow screens
      if (
        r.width < 20 ||
        r.height < 20 ||
        r.right < 0 ||
        r.left > window.innerWidth ||
        r.bottom < 0 ||
        r.top > window.innerHeight
      ) {
        setSpotRect(null);
        return;
      }
      setSpotRect({
        top: Math.max(6, r.top - 6),
        left: Math.max(6, r.left - 6),
        width: Math.min(window.innerWidth - 12, r.width + 12),
        height: Math.min(window.innerHeight - 12, r.height + 12),
      });
    };

    updateSpot();
    window.addEventListener('resize', updateSpot);
    return () => window.removeEventListener('resize', updateSpot);
  }, [step.targetAttr]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onFinish();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
        else onFinish();
      } else if (
        e.key === 'Enter' &&
        (e.target as HTMLElement | null)?.tagName !== 'BUTTON'
      ) {
        e.preventDefault();
        if (stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
        else onFinish();
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        e.preventDefault();
        setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepIdx, onFinish]);

  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="交互式新手玩法引导"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        pointerEvents: 'auto',
      }}
    >
      {/* Dimmed backdrop when no spotlight target is visible */}
      {!spotRect && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(12, 11, 9, 0.72)',
            backdropFilter: 'blur(3px)',
          }}
        />
      )}

      {/* Real amber spotlight cutout around the live UI target */}
      {spotRect && (
        <div
          style={{
            position: 'fixed',
            top: spotRect.top,
            left: spotRect.left,
            width: spotRect.width,
            height: spotRect.height,
            borderRadius: 14,
            border: '2px solid var(--accent-amber)',
            boxShadow:
              '0 0 0 9999px rgba(10, 9, 8, 0.72), 0 0 28px rgba(212, 149, 70, 0.45)',
            transition: 'all 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Floating Editorial Guidance Card — shifts clear of bottom composer on Step 3 */}
      <div
        style={{
          position: 'fixed',
          left: '50%',
          top: step.targetAttr === 'composer' ? '26%' : '50%',
          transform: 'translate(-50%, -50%)',
          width: 'min(520px, calc(100vw - 28px))',
          background: 'var(--bg-surface)',
          border: '1px solid var(--accent-amber)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-modal)',
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 13,
          zIndex: 92,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span className="pill pill-amber">
            <Sparkles size={12} />
            <span>{step.badge}</span>
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onFinish}
            aria-label="跳过新手引导"
          >
            <X size={14} /> 跳过引导
          </button>
        </div>

        <h3 className="serif" style={{ margin: 0, fontSize: '1.16rem', lineHeight: 1.45 }}>
          {step.title}
        </h3>

        <p
          style={{
            margin: 0,
            fontSize: '0.9rem',
            lineHeight: 1.75,
            color: 'var(--text-primary)',
          }}
        >
          {step.body}
        </p>

        <div
          style={{
            padding: '10px 13px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--accent-sage-soft)',
            borderLeft: '3px solid var(--accent-sage)',
            fontSize: '0.82rem',
            color: 'var(--text-primary)',
            lineHeight: 1.6,
          }}
        >
          <strong>核心要点（{codename}）：</strong>
          {step.takeaway}
        </div>

        {/* Step dots + navigation */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            paddingTop: 6,
          }}
        >
          <div style={{ display: 'flex', gap: 6 }}>
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.targetAttr}
                type="button"
                aria-label={`跳至第 ${idx + 1} 步`}
                onClick={() => setStepIdx(idx)}
                style={{
                  width: idx === stepIdx ? 22 : 8,
                  height: 8,
                  borderRadius: 99,
                  border: 'none',
                  background:
                    idx === stepIdx ? 'var(--accent-amber)' : 'var(--border-strong)',
                  transition: 'all 180ms ease',
                  padding: 0,
                }}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {stepIdx > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setStepIdx((i) => i - 1)}
              >
                <ArrowLeft size={13} /> 上一步
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (isLast) onFinish();
                else setStepIdx((i) => i + 1);
              }}
            >
              {isLast ? (
                <>
                  <Check size={14} /> 明白了，开始游玩
                </>
              ) : (
                <>
                  下一步 <ArrowRight size={13} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
