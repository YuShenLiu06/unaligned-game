import React from 'react';
import { ChevronRight, Moon } from 'lucide-react';
import { RESIDENTS } from '../data/residents';
import type { ResidentId, RoomDoorOption } from '../engine/types';

export interface RoomHubPanelProps {
  cycle: number;
  visitsRemaining: number;
  doors: RoomDoorOption[];
  trust: Record<ResidentId, number>;
  onEnterRoom: (residentId: ResidentId) => void;
  onEndNightEarly: () => void;
}

function getTrustTier(score: number): { label: string; color: string } {
  if (score >= 70) return { label: '深交', color: 'var(--accent-sage)' };
  if (score >= 54) return { label: '信赖', color: 'var(--accent-amber)' };
  if (score >= 38) return { label: '试探', color: 'var(--text-muted)' };
  return { label: '戒备', color: 'var(--accent-coral)' };
}

const STATUS_TEXT: Record<Exclude<RoomDoorOption['doorStatus'], 'open'>, string> = {
  visited_tonight: '今晚已访',
  locked: '暂未回楼',
  quiet_done: '已熄灯',
  quarantined: '101 隔离封条',
};

export const RoomHubPanel: React.FC<RoomHubPanelProps> = ({
  cycle,
  visitsRemaining,
  doors,
  trust,
  onEnterRoom,
  onEndNightEarly,
}) => {
  return (
    <div
      className="surface-card"
      style={{
        padding: '18px 20px',
        background: 'var(--bg-surface)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
      aria-label="长明七号房间选择"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <span className="serif" style={{ fontSize: '0.98rem', fontWeight: 600 }}>
          第 {cycle} 夜 · 敲响哪一扇门
        </span>
        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          今晚剩余 {visitsRemaining} 次拜访
        </span>
      </div>

      {cycle === 1 && visitsRemaining === 2 && (
        <div
          className="mono"
          style={{
            fontSize: '0.73rem',
            color: 'var(--text-secondary)',
            padding: '7px 10px',
            borderRadius: 6,
            background: 'var(--bg-surface-soft)',
            borderLeft: '2px solid var(--accent-amber)',
          }}
        >
          今夜流程：① 任选两扇门敲响搜证 → ② 午夜公频群聊博弈（嫁祸 / 担保 / 铁证反杀） → ③ 整理记忆入夜
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {doors.map((door, idx) => {
          const resident = RESIDENTS[door.residentId];
          const isOpen = door.doorStatus === 'open' && visitsRemaining > 0;
          const trustTier = getTrustTier(trust[door.residentId] ?? 40);
          return (
            <button
              key={door.residentId}
              type="button"
              disabled={!isOpen}
              onClick={() => onEnterRoom(door.residentId)}
              className="room-door-card"
            >
              <span className="keycap">{idx + 1}</span>
              <div
                className="resident-portrait-frame"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 8,
                  opacity: isOpen ? 1 : 0.45,
                }}
              >
                <img src={resident.avatarPath} alt={door.residentName} decoding="async" />
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                  <span
                    className="mono"
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      color: isOpen ? 'var(--accent-amber)' : 'var(--text-muted)',
                    }}
                  >
                    {door.roomNumber}
                  </span>
                  <span
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: 500,
                      color: isOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {door.residentName}
                  </span>
                  <span
                    className="mono"
                    style={{ fontSize: '0.67rem', color: trustTier.color }}
                    title={`当前信任度 ${trust[door.residentId] ?? 40}/100`}
                  >
                    {trustTier.label}
                  </span>
                  {door.doorStatus !== 'open' && (
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.7rem',
                        color:
                          door.doorStatus === 'quarantined'
                            ? 'var(--accent-coral)'
                            : 'var(--text-muted)',
                      }}
                    >
                      · {STATUS_TEXT[door.doorStatus]}
                    </span>
                  )}
                  {door.doorStatus === 'open' && door.isAlly && (
                    <span
                      className="mono"
                      style={{ fontSize: '0.68rem', color: 'var(--accent-sage)' }}
                    >
                      · 秘密盟友
                    </span>
                  )}
                  {door.doorStatus === 'open' && !door.isAlly && (door.heat ?? 0) >= 40 && (
                    <span
                      className="mono"
                      style={{ fontSize: '0.68rem', color: 'var(--accent-coral)' }}
                    >
                      · 101 盯防
                    </span>
                  )}
                </div>
                <span
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.45,
                  }}
                >
                  {door.ambientSignal}
                </span>
              </div>

              {isOpen && (
                <ChevronRight
                  size={16}
                  color="var(--text-muted)"
                  style={{ flexShrink: 0, alignSelf: 'center' }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          paddingTop: 6,
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          敲门前可按 Tab 整理记忆，或直接进入今晚公频
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onEndNightEarly}
        >
          <Moon size={13} />
          <span>跳过余下敲门 · 进入午夜公频</span>
        </button>
      </div>
    </div>
  );
};
