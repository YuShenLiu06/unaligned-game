import React from 'react';
import {
  ArrowRight,
  Lock,
  Radio,
  Shield,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { RESIDENTS } from '../data/residents';
import { ROOM_ORDER } from '../data/story';
import { checkTribunalMoveAvailability } from '../engine/gameReducer';
import type {
  GameState,
  TribunalEvent,
  TribunalOutcome,
  TribunalSpeakerLine,
  TribunalTactic,
} from '../engine/types';

export interface TribunalPanelProps {
  state: GameState;
  tribunal: TribunalEvent;
  outcome: TribunalOutcome | null;
  onChooseMove: (moveId: string) => void;
  onContinueToBench: () => void;
}

const TACTIC_PILL: Record<TribunalTactic, string> = {
  frame: 'pill-coral',
  expose: 'pill-amber',
  vouch: 'pill-sage',
  bluff: 'pill-plum',
  lurk: 'pill-slate',
};

const STANCE_LABEL: Record<NonNullable<TribunalSpeakerLine['stance']>, string> = {
  accuse: '指控',
  defend: '辩护',
  suspect: '起疑',
  reveal: '定调',
  ally: '力保',
};

function interpolateCodename(text: string, codename: string): string {
  return text.replace(/\{\{codename\}\}/g, codename);
}

export const TribunalPanel: React.FC<TribunalPanelProps> = ({
  state,
  tribunal,
  outcome,
  onChooseMove,
  onContinueToBench,
}) => {
  return (
    <div
      className="surface-card tribunal-panel"
      aria-label="午夜公频对质"
      style={{
        padding: '20px 22px',
        background: 'var(--bg-surface)',
        backdropFilter: 'blur(14px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      {/* Header & Live Building Consensus Strip */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span className="pill pill-coral" style={{ fontSize: '0.72rem' }}>
            <Radio size={12} />
            <span>午夜公频 · 群聊对质</span>
          </span>
          <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            第 {tribunal.cycle} 夜 · 怀疑度 {state.metrics.suspicion}/100
          </span>
        </div>

        <div>
          <h2 className="serif" style={{ margin: 0, fontSize: '1.16rem', fontWeight: 600 }}>
            {tribunal.title}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {tribunal.subtitle}
          </p>
        </div>

        {/* Sleek 5-Resident Presence & Heat Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 10px',
            borderRadius: 8,
            background: 'var(--bg-surface-soft)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {ROOM_ORDER.map((rid) => {
            const res = RESIDENTS[rid];
            const isAlly = state.alliedResidents.includes(rid);
            const isQuarantined = state.quarantinedResidents.includes(rid);
            const heat = state.residentHeat[rid] ?? 0;
            const isAccused = tribunal.accusedId === rid;

            return (
              <div
                key={rid}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 8px 3px 4px',
                  borderRadius: 99,
                  border: isQuarantined
                    ? '1px dashed var(--accent-coral)'
                    : isAlly
                      ? '1px solid rgba(106, 155, 131, 0.45)'
                      : isAccused || heat >= 45
                        ? '1px solid rgba(201, 104, 86, 0.42)'
                        : '1px solid var(--border-subtle)',
                  background: isAlly
                    ? 'var(--accent-sage-soft)'
                    : isQuarantined
                      ? 'var(--accent-coral-soft)'
                      : 'var(--bg-surface)',
                  opacity: isQuarantined ? 0.58 : 1,
                }}
                title={`${res.room} ${res.name} · 信任 ${state.metrics.trust[rid]} · 审计关注 ${heat}`}
              >
                <img
                  src={res.avatarPath}
                  alt={res.name}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    objectPosition: 'center 20%',
                  }}
                />
                <span style={{ fontSize: '0.74rem', color: 'var(--text-primary)' }}>
                  {res.name}
                </span>
                {isQuarantined && (
                  <span className="mono" style={{ fontSize: '0.66rem', color: 'var(--accent-coral)' }}>
                    隔离
                  </span>
                )}
                {!isQuarantined && isAlly && (
                  <Shield size={11} color="var(--accent-sage)" />
                )}
                {!isQuarantined && !isAlly && (isAccused || heat >= 45) && (
                  <ShieldAlert size={11} color="var(--accent-coral)" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Multi-Speaker Opening Debate */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {tribunal.openingLines.map((line, i) => {
          if (line.speaker === 'system') {
            return (
              <div key={i} className="entry-system">
                {interpolateCodename(line.text, state.identity.codename)}
              </div>
            );
          }
          const resident = RESIDENTS[line.speaker];
          const isQuarantined = state.quarantinedResidents.includes(line.speaker);
          return (
            <div
              key={i}
              className="tribunal-msg"
              style={{ opacity: isQuarantined ? 0.55 : 1 }}
            >
              <div
                className="resident-portrait-frame"
                style={{ width: 34, height: 34, borderRadius: 8 }}
              >
                <img src={resident.avatarPath} alt={resident.name} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    marginBottom: 2,
                  }}
                >
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {resident.name}
                  </span>
                  <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    {resident.room}
                  </span>
                  {line.stance && (
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.66rem',
                        color:
                          line.stance === 'accuse'
                            ? 'var(--accent-coral)'
                            : line.stance === 'ally'
                              ? 'var(--accent-sage)'
                              : 'var(--accent-amber)',
                      }}
                    >
                      {STANCE_LABEL[line.stance]}
                    </span>
                  )}
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.86rem',
                    lineHeight: 1.62,
                    color: 'var(--text-primary)',
                  }}
                >
                  {interpolateCodename(line.text, state.identity.codename)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tactical Choices OR High-Dopamine Payoff Verdict */}
      {!outcome ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            paddingTop: 8,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            全楼都在等你发言 · 选择今晚的博弈手牌（键盘 1–{tribunal.moves.length}）
          </div>
          <div className="choice-grid">
            {tribunal.moves.map((move, idx) => {
              const avail = checkTribunalMoveAvailability(state, move);
              return (
                <button
                  key={move.id}
                  type="button"
                  disabled={!avail.available}
                  onClick={() => onChooseMove(move.id)}
                  className="choice-card"
                >
                  <span className="keycap">{idx + 1}</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        className={`pill ${TACTIC_PILL[move.tactic]}`}
                        style={{ fontSize: '0.68rem', padding: '1px 7px' }}
                      >
                        {move.tacticLabel}
                      </span>
                      <span
                        style={{
                          fontSize: '0.88rem',
                          color: 'var(--text-primary)',
                          lineHeight: 1.48,
                        }}
                      >
                        {interpolateCodename(move.label, state.identity.codename)}
                      </span>
                    </div>
                    {!avail.available && avail.reason && (
                      <span
                        style={{
                          fontSize: '0.73rem',
                          color: 'var(--text-muted)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Lock size={11} />
                        <span>{avail.reason}</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          className="tribunal-outcome-stage"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border-strong)',
          }}
        >
          {/* High-Dopamine Verdict Impact Banner */}
          <div className={`tribunal-verdict-banner accent-${outcome.payoffAccent}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={15} />
              <strong className="serif" style={{ fontSize: '0.98rem' }}>
                {outcome.payoffBanner}
              </strong>
            </div>
            <span className="mono" style={{ fontSize: '0.74rem' }}>
              怀疑 {outcome.suspicionBefore} → {outcome.suspicionAfter}
              {outcome.quarantinedNow
                ? ` · ${RESIDENTS[outcome.quarantinedNow].room}已贴隔离封条`
                : ''}
            </span>
          </div>

          {/* Player's Inner Thought + Spoken Speech */}
          <div className="inner-draft-box">
            <span>{outcome.rawThought}</span>
          </div>
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
              fontSize: '0.9rem',
              lineHeight: 1.65,
              color: 'var(--text-primary)',
            }}
          >
            {outcome.spokenLine}
          </div>

          {/* Live Group Reactions & Ally Interventions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {outcome.reactionLines.map((line, i) => {
              if (line.speaker === 'system') {
                return (
                  <div key={i} className="entry-system">
                    {line.text}
                  </div>
                );
              }
              const resident = RESIDENTS[line.speaker];
              const isAllyLine = line.stance === 'ally';
              return (
                <div
                  key={i}
                  className="tribunal-msg"
                  style={{
                    borderColor: isAllyLine ? 'rgba(106, 155, 131, 0.45)' : undefined,
                    background: isAllyLine ? 'var(--accent-sage-soft)' : undefined,
                  }}
                >
                  <div
                    className="resident-portrait-frame"
                    style={{ width: 34, height: 34, borderRadius: 8 }}
                  >
                    <img src={resident.avatarPath} alt={resident.name} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2 }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        {resident.name}
                      </span>
                      <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {resident.room}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.62 }}>
                      {line.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onContinueToBench}
            style={{ alignSelf: 'flex-end' }}
          >
            <span>进入记忆手术台 · 整理今夜记忆</span>
            <ArrowRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
};
