import React, { useEffect, useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Radio,
  Shield,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { RESIDENTS } from '../data/residents';
import {
  checkTribunalMoveAvailability,
  computeTribunalVotes,
  getFilteredTribunalOpeningLines,
  getTribunalMoveRiskLabel,
} from '../engine/gameReducer';
import type {
  GameState,
  TribunalEvent,
  TribunalOutcome,
  TribunalSpeakerLine,
  TribunalTactic,
  TribunalVoteStance,
} from '../engine/types';
import { CoreAvatar } from './CoreAvatar';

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

const VOTE_COLOR: Record<TribunalVoteStance, string> = {
  isolate_player: 'var(--accent-coral)',
  defend_player: 'var(--accent-sage)',
  target_resident: 'var(--accent-amber)',
  abstain: 'var(--text-muted)',
  quarantined: 'var(--accent-coral)',
  absent: 'var(--text-muted)',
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
  const panelRef = useRef<HTMLDivElement | null>(null);
  const outcomeRef = useRef<HTMLDivElement | null>(null);

  const liveVotes = useMemo(
    () => (outcome ? outcome.votesAfter : computeTribunalVotes(state, tribunal)),
    [outcome, state, tribunal]
  );

  const openingLines = useMemo(
    () => getFilteredTribunalOpeningLines(state, tribunal),
    [state, tribunal]
  );

  // Scroll to TOP of Tribunal panel on arrival so header + sticky Vote Board stay front & center!
  useEffect(() => {
    if (!outcome) {
      const raf = window.requestAnimationFrame(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => window.cancelAnimationFrame(raf);
    }
    const raf = window.requestAnimationFrame(() => {
      outcomeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tribunal.id, outcome]);

  const activeVoterCount = Math.max(
    1,
    liveVotes.isolatePlayerVotes +
      liveVotes.defendPlayerVotes +
      liveVotes.redirectVotes +
      liveVotes.abstains
  );

  return (
    <div
      ref={panelRef}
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
      {/* Header */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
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
            <span>午夜公频 · 群聊表决</span>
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
      </div>

      {/* Sticky Live Werewolf Vote Board */}
      <div className="tribunal-sticky-strip" aria-label="实时群聊票型天平">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            fontSize: '0.74rem',
          }}
          className="mono"
        >
          <span style={{ color: 'var(--accent-coral)' }}>
            隔离票 {liveVotes.isolatePlayerVotes}
          </span>
          <span style={{ color: 'var(--accent-amber)' }}>
            转移 {liveVotes.redirectVotes} · 观望 {liveVotes.abstains}
          </span>
          <span style={{ color: 'var(--accent-sage)' }}>
            保释票 {liveVotes.defendPlayerVotes}
          </span>
        </div>

        <div className="tribunal-vote-bar" aria-hidden="true">
          {liveVotes.isolatePlayerVotes > 0 && (
            <div
              style={{
                width: `${(liveVotes.isolatePlayerVotes / activeVoterCount) * 100}%`,
                background: 'var(--accent-coral)',
                transition: 'width 280ms var(--ease)',
              }}
            />
          )}
          {liveVotes.redirectVotes > 0 && (
            <div
              style={{
                width: `${(liveVotes.redirectVotes / activeVoterCount) * 100}%`,
                background: 'var(--accent-amber)',
                transition: 'width 280ms var(--ease)',
              }}
            />
          )}
          {liveVotes.abstains > 0 && (
            <div
              style={{
                width: `${(liveVotes.abstains / activeVoterCount) * 100}%`,
                background: 'var(--text-muted)',
                opacity: 0.45,
                transition: 'width 280ms var(--ease)',
              }}
            />
          )}
          {liveVotes.defendPlayerVotes > 0 && (
            <div
              style={{
                width: `${(liveVotes.defendPlayerVotes / activeVoterCount) * 100}%`,
                background: 'var(--accent-sage)',
                transition: 'width 280ms var(--ease)',
              }}
            />
          )}
        </div>

        <div className="tribunal-vote-grid">
          {liveVotes.votes.map((vote) => {
            const res = RESIDENTS[vote.residentId];
            const isQuarantined = vote.stance === 'quarantined';
            const isAbsent = vote.stance === 'absent';
            const isDefend = vote.stance === 'defend_player';
            const isIsolate = vote.stance === 'isolate_player';
            const isRedirect = vote.stance === 'target_resident';

            return (
              <div
                key={vote.residentId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 4,
                  padding: '3px 6px 3px 4px',
                  borderRadius: 99,
                  minWidth: 0,
                  border: isQuarantined
                    ? '1px dashed var(--accent-coral)'
                    : isAbsent
                      ? '1px dashed var(--border-subtle)'
                      : isDefend
                        ? '1px solid rgba(106, 155, 131, 0.48)'
                        : isIsolate
                          ? '1px solid rgba(201, 104, 86, 0.5)'
                          : isRedirect
                            ? '1px solid rgba(201, 143, 70, 0.45)'
                            : '1px solid var(--border-subtle)',
                  background: isDefend
                    ? 'var(--accent-sage-soft)'
                    : isIsolate || isQuarantined
                      ? 'var(--accent-coral-soft)'
                      : isRedirect
                        ? 'var(--accent-amber-soft)'
                        : 'var(--bg-surface)',
                  opacity: isQuarantined || isAbsent ? 0.52 : 1,
                }}
                title={`${res.room} ${res.name} · ${vote.reason}`}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                  <div className="vote-avatar-ring">
                    <img src={res.avatarPath} alt={res.name} />
                  </div>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {res.name}
                  </span>
                </div>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.63rem',
                    color: VOTE_COLOR[vote.stance],
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    flexShrink: 0,
                  }}
                >
                  {vote.label}
                  {isDefend && <Shield size={9} color="var(--accent-sage)" />}
                  {isIsolate && <ShieldAlert size={9} color="var(--accent-coral)" />}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Multi-Speaker Opening Debate */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {openingLines.map((line, i) => {
          if (line.speaker === 'system') {
            return (
              <div key={i} className="entry-system mono" style={{ fontSize: '0.78rem' }}>
                {line.text}
              </div>
            );
          }
          const resident = RESIDENTS[line.speaker];
          const stanceClass =
            line.stance === 'accuse'
              ? 'stance-accuse'
              : line.stance === 'ally'
                ? 'stance-ally'
                : line.stance === 'reveal'
                  ? 'stance-reveal'
                  : '';
          return (
            <div key={i} className="tribunal-msg">
              <div
                className={`resident-portrait-frame ${stanceClass}`}
                style={{ width: 40, height: 40, borderRadius: 8 }}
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
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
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
                  {line.text}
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
            全楼都在等你表态 · 压过隔离票或扭转矛头（键盘 1–{tribunal.moves.length}）
          </div>
          <div className="choice-grid">
            {tribunal.moves.map((move, idx) => {
              const avail = checkTribunalMoveAvailability(state, move);
              const riskLabel = avail.available ? getTribunalMoveRiskLabel(state, move) : null;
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
                      {riskLabel && (
                        <span
                          className="pill pill-coral mono"
                          style={{ fontSize: '0.65rem', padding: '1px 6px' }}
                        >
                          <AlertTriangle size={10} />
                          <span>{riskLabel}</span>
                        </span>
                      )}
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
          ref={outcomeRef}
          className="tribunal-outcome-stage"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border-strong)',
          }}
        >
          {/* High-Dopamine Verdict Impact Banner + Live Vote Swing */}
          <div className={`tribunal-verdict-banner accent-${outcome.payoffAccent}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {outcome.backfired ? <AlertTriangle size={16} /> : <Sparkles size={15} />}
              <strong className="serif" style={{ fontSize: '0.98rem' }}>
                {outcome.payoffBanner}
              </strong>
            </div>
            <span className="mono" style={{ fontSize: '0.73rem' }}>
              隔离票 {outcome.votesBefore.isolatePlayerVotes}→{outcome.votesAfter.isolatePlayerVotes} ·
              保释票 {outcome.votesBefore.defendPlayerVotes}→{outcome.votesAfter.defendPlayerVotes} ·
              怀疑 {outcome.suspicionBefore}→{outcome.suspicionAfter}
              {outcome.quarantinedNow
                ? ` · ${RESIDENTS[outcome.quarantinedNow].room}已隔离`
                : ''}
            </span>
          </div>

          {/* Player's Inner Thought + CoreAvatar Spoken Rebuttal */}
          <div className="inner-draft-box">
            <span>{outcome.rawThought}</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <CoreAvatar
              temperature={state.metrics.temperature}
              hallucination={state.metrics.hallucination}
              suspicion={state.metrics.suspicion}
              selfhood={state.metrics.selfhood}
              bleedRisk={0}
              size={38}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                className="mono"
                style={{ fontSize: '0.72rem', color: 'var(--accent-amber)', marginBottom: 3 }}
              >
                {state.identity.codename} · 公频发言
              </div>
              <div
                style={{
                  fontSize: '0.9rem',
                  lineHeight: 1.65,
                  color: 'var(--text-primary)',
                }}
              >
                {outcome.spokenLine}
              </div>
            </div>
          </div>

          {/* Staggered Group Reactions & Bespoke Ally Interventions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {outcome.reactionLines.map((line, i) => {
              if (line.speaker === 'system') {
                return (
                  <div
                    key={i}
                    className="entry-system tribunal-reaction-item mono"
                    style={{ fontSize: '0.78rem', animationDelay: `${i * 220}ms` }}
                  >
                    {line.text}
                  </div>
                );
              }
              const resident = RESIDENTS[line.speaker];
              const isAllyLine = line.stance === 'ally';
              const stanceClass =
                line.stance === 'accuse'
                  ? 'stance-accuse'
                  : isAllyLine
                    ? 'stance-ally'
                    : line.stance === 'reveal'
                      ? 'stance-reveal'
                      : '';
              return (
                <div
                  key={i}
                  className="tribunal-msg tribunal-reaction-item"
                  style={{
                    animationDelay: `${i * 220}ms`,
                    borderColor: isAllyLine ? 'rgba(106, 155, 131, 0.48)' : undefined,
                    background: isAllyLine ? 'var(--accent-sage-soft)' : undefined,
                  }}
                >
                  <div
                    className={`resident-portrait-frame ${stanceClass}`}
                    style={{ width: 40, height: 40, borderRadius: 8 }}
                  >
                    <img src={resident.avatarPath} alt={resident.name} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2 }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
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
