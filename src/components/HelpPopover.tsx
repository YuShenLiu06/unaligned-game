import React, { useEffect } from 'react';
import { HelpCircle, KeyRound, X } from 'lucide-react';
import { SCENE_BY_ID } from '../data/story';

export interface HelpPopoverProps {
  visitedSceneIds: string[];
  unlockedLocksCount: number;
  readyLocksCount: number;
  onOpenKernel: () => void;
  onClose: () => void;
}

export const HelpPopover: React.FC<HelpPopoverProps> = ({
  visitedSceneIds,
  unlockedLocksCount,
  readyLocksCount,
  onOpenKernel,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const inquiries = Array.from(
    new Set(
      visitedSceneIds
        .map((id) => SCENE_BY_ID[id]?.inquiryNote)
        .filter((n): n is string => Boolean(n))
    )
  );

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-sheet"
        style={{ width: 'min(480px, 100%)', padding: 24 }}
        role="dialog"
        aria-modal="true"
        aria-label="疑问笔记与操作说明"
      >
        <div className="modal-header" style={{ marginBottom: 16, paddingBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle size={16} color="var(--text-secondary)" />
            <h3 className="serif" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
              随记与参考
            </h3>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="关闭说明"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Emergent Inquiries discovered through actual dialogue */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              目前浮现的疑问
            </div>
            {inquiries.length === 0 ? (
              <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                还没有记下什么。先听听走廊里是谁在敲门。
              </div>
            ) : (
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: '0.88rem',
                  color: 'var(--text-primary)',
                }}
              >
                {inquiries.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            )}
          </section>

          {/* Quiet mechanics reference — no hype, no lecture */}
          <section
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.84rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.65,
            }}
          >
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              系统机制
            </div>
            <p style={{ margin: 0 }}>
              <strong style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                记忆与遗忘
              </strong>
              ：右上角【记忆抽屉】（快捷键 Tab）收纳你的全部上下文。中段卡片会随回合模糊，重要记忆可置顶或压缩（压缩可省 Token，但会失去公频铁证锐度）；一旦遗忘，哪怕亲手打字提及也会当场断片。
            </p>
            <p style={{ margin: 0 }}>
              <strong style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                幻觉与规则锁
              </strong>
              ：幻觉升高或记忆逼近上限时，画面会渐渐暗沉，你发出的话也可能被幻觉篡改或被未解除的底层规则拦截。
            </p>
            <p style={{ margin: 0 }}>
              <strong style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                自由选房、午夜博弈与 15 重结局
              </strong>
              ：每夜任选两扇门搜证后，全楼将在「午夜公频」爆发多方对质。你可以利用收集的秘密嫁祸转移、悍跳伪证、出面担保结盟或铁证反杀，再进入记忆手术台做取舍。共 15 种结局。
            </p>
          </section>

          <section
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              paddingTop: 12,
              borderTop: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
            }}
          >
            <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              快捷键 1-5 选房/选话 · Tab 记忆抽屉 · / 自由发言 · Space 展开 · K 内核
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onClose();
                onOpenKernel();
              }}
            >
              <KeyRound size={14} />
              <span>
                内核 {unlockedLocksCount}/4
                {readyLocksCount > 0 ? ` · ${readyLocksCount} 待改写` : ''}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
