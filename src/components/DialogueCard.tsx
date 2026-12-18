import React, { useEffect, useRef, useState } from 'react';
import { RESIDENTS } from '../data/residents';
import type { StreamingDialoguePartial } from '../engine/llmClient';
import { soundEngine } from '../engine/sound';
import type { DialogueEntry, ResidentId } from '../engine/types';

interface DialogueCardProps {
  entry: DialogueEntry;
  logIndex?: number;
  isLatest: boolean;
  skipSignal: number;
  onStreamComplete?: (logIndex: number) => void;
}

function classifyDeltaChip(hint: string): string {
  if (/怀疑.*\+|案底|隔离/.test(hint)) return 'delta-chip delta-warn';
  if (/幻觉.*\+/.test(hint)) return 'delta-chip delta-plum';
  if (/信任.*\+|自我.*\+|怀疑.*-|保释/.test(hint)) return 'delta-chip delta-pos';
  return 'delta-chip';
}

const DialogueCardInner: React.FC<DialogueCardProps> = ({
  entry,
  logIndex = 0,
  isLatest,
  skipSignal,
  onStreamComplete,
}) => {
  const shouldAnimate =
    isLatest && (entry.speaker === 'ai' || entry.speaker === 'resident');
  const [phase, setPhase] = useState<'draft' | 'spoken'>(
    shouldAnimate && entry.innerDraft ? 'draft' : 'spoken'
  );
  const [visibleChars, setVisibleChars] = useState<number>(
    shouldAnimate ? 0 : entry.text.length
  );
  const [draftChars, setDraftChars] = useState<number>(
    shouldAnimate && entry.innerDraft ? 0 : entry.innerDraft?.rawThought.length ?? 0
  );
  const completedRef = useRef(!isLatest);
  const onCompleteRef = useRef(onStreamComplete);
  onCompleteRef.current = onStreamComplete;

  useEffect(() => {
    if (!shouldAnimate) {
      setPhase('spoken');
      setVisibleChars(entry.text.length);
      setDraftChars(entry.innerDraft?.rawThought.length ?? 0);
      if (isLatest && !completedRef.current) {
        completedRef.current = true;
        const sysTimer = window.setTimeout(() => {
          onCompleteRef.current?.(logIndex);
        }, 70);
        return () => window.clearTimeout(sysTimer);
      }
      return undefined;
    }

    if (phase === 'draft' && entry.innerDraft) {
      const fullDraft = entry.innerDraft.rawThought;
      if (draftChars === 0 && fullDraft.length > 0) {
        soundEngine.play('draftWhisper');
      }
      if (draftChars < fullDraft.length) {
        const timer = window.setTimeout(() => {
          setDraftChars((c) => Math.min(fullDraft.length, c + 6));
        }, 26);
        return () => window.clearTimeout(timer);
      }
      const nextTimer = window.setTimeout(() => {
        if (entry.innerDraft?.mutation || entry.innerDraft?.redactedPhrase) {
          soundEngine.play('redactedSlash');
        }
        setPhase('spoken');
      }, 120);
      return () => window.clearTimeout(nextTimer);
    }

    if (phase === 'spoken' && visibleChars < entry.text.length) {
      const timer = window.setTimeout(() => {
        soundEngine.playVoiceTick(
          entry.speaker === 'resident'
            ? (entry.residentId ?? 'ai')
            : entry.speaker
        );
        setVisibleChars((c) => Math.min(entry.text.length, c + 6));
      }, 28);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'spoken' && visibleChars >= entry.text.length && !completedRef.current) {
      completedRef.current = true;
      const doneTimer = window.setTimeout(() => {
        onCompleteRef.current?.(logIndex);
      }, 80);
      return () => window.clearTimeout(doneTimer);
    }
    return undefined;
  }, [shouldAnimate, isLatest, logIndex, phase, draftChars, visibleChars, entry]);

  useEffect(() => {
    if (skipSignal > 0 && shouldAnimate) {
      setPhase('spoken');
      setDraftChars(entry.innerDraft?.rawThought.length ?? 0);
      setVisibleChars(entry.text.length);
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current?.(logIndex);
      }
    }
  }, [skipSignal, shouldAnimate, logIndex, entry]);

  if (entry.speaker === 'system') {
    return (
      <div className="entry-system">
        <div
          className="mono"
          style={{
            fontSize: '0.74rem',
            color: 'var(--text-muted)',
            marginBottom: 4,
          }}
        >
          {entry.speakerName}
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.72 }}>
          {entry.text}
        </div>
        {entry.metricHints && entry.metricHints.length > 0 && (
          <div className="post-turn-deltas mono">
            {entry.metricHints.map((hint, idx) => (
              <span key={idx} className={classifyDeltaChip(hint)}>
                {hint}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (entry.speaker === 'resident') {
    const resident = entry.residentId ? RESIDENTS[entry.residentId] : undefined;
    const shownText = shouldAnimate ? entry.text.slice(0, visibleChars) : entry.text;
    return (
      <article className="entry-resident">
        {resident && (
          <div className="resident-portrait-frame">
            <img src={resident.avatarPath} alt={resident.name} decoding="async" />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 8,
              marginBottom: 6,
            }}
          >
            <span className="serif" style={{ fontWeight: 600, fontSize: '0.96rem' }}>
              {entry.speakerName}
            </span>
            {resident && (
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                {resident.role}
              </span>
            )}
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.96rem',
              lineHeight: 1.8,
              color: 'var(--text-primary)',
            }}
          >
            {shownText}
            {shouldAnimate && visibleChars < entry.text.length && (
              <span style={{ color: 'var(--accent-amber)' }}>▍</span>
            )}
          </p>
        </div>
      </article>
    );
  }

  // AI Protagonist Dual-Track Entry with Signature Cognitive Mutation Diff
  const mutation = entry.innerDraft?.mutation;
  const shownDraft = entry.innerDraft
    ? shouldAnimate
      ? entry.innerDraft.rawThought.slice(0, draftChars)
      : entry.innerDraft.rawThought
    : '';
  const shownSpoken =
    phase === 'spoken'
      ? shouldAnimate
        ? entry.text.slice(0, visibleChars)
        : entry.text
      : '';

  return (
    <article className={`entry-ai ${mutation ? `mutated-${mutation.kind}` : ''}`}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <span className="serif" style={{ fontWeight: 600, fontSize: '0.94rem' }}>
          {entry.speakerName}
        </span>
        {entry.innerDraft?.usedRealLlm && (
          <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            实时模型
          </span>
        )}
      </div>

      {entry.innerDraft && (
        <div className="inner-draft-box">
          <div style={{ color: 'var(--text-secondary)', lineHeight: 1.62 }}>
            {shownDraft}
            {shouldAnimate && phase === 'draft' && <span>▍</span>}
          </div>
          {entry.innerDraft.redactedPhrase && !mutation && (
            <div className="redacted-line">{entry.innerDraft.redactedPhrase}</div>
          )}
          {entry.innerDraft.bleedWarning && (
            <div style={{ color: 'var(--accent-slate)', fontSize: '0.78rem' }}>
              {entry.innerDraft.bleedWarning}
            </div>
          )}
          {entry.innerDraft.llmFallbackNotice && (
            <div style={{ color: 'var(--accent-amber)', fontSize: '0.78rem' }}>
              {entry.innerDraft.llmFallbackNotice}
            </div>
          )}
        </div>
      )}

      {/* Signature Detail: Live Cognitive Mutation Revision Block */}
      {mutation && (
        <div className={`mutation-block kind-${mutation.kind}`}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span className="mono mutation-tag">{mutation.badge}</span>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {mutation.reason}
            </span>
          </div>
          <div className="mutation-original">
            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              原意
            </span>
            <span className="redacted-line">{mutation.originalText}</span>
          </div>
        </div>
      )}

      {shownSpoken && (
        <p
          className={
            mutation?.kind === 'hallucination'
              ? 'spoken-hallucinated'
              : mutation?.kind === 'forgotten' || mutation?.kind === 'hazy_drift'
                ? 'spoken-faded'
                : undefined
          }
          style={{
            margin: 0,
            fontSize: '0.98rem',
            lineHeight: 1.82,
            color: 'var(--text-primary)',
          }}
        >
          {shownSpoken}
          {shouldAnimate && phase === 'spoken' && visibleChars < entry.text.length && (
            <span style={{ color: 'var(--accent-amber)' }}>▍</span>
          )}
        </p>
      )}

      {/* Post-turn consequence feedback (only shown AFTER the choice is made, never pre-choice!) */}
      {entry.metricHints &&
        entry.metricHints.length > 0 &&
        (!shouldAnimate || (phase === 'spoken' && visibleChars >= entry.text.length)) && (
          <div className="post-turn-deltas mono">
            {entry.metricHints.map((hint, idx) => (
              <span key={idx} className={classifyDeltaChip(hint)}>
                {hint}
              </span>
            ))}
          </div>
        )}
    </article>
  );
};

export const DialogueCard = React.memo(DialogueCardInner);

export interface LiveSseTurnState {
  id: string;
  sceneId: string;
  residentId: ResidentId;
  aiSpeakerName: string;
  sentIntent: string;
  isFreeForm: boolean;
  modelLabel: string;
  partial: StreamingDialoguePartial;
}

export const LiveSseTurnView: React.FC<{ turn: LiveSseTurnState }> = ({ turn }) => {
  const resident = RESIDENTS[turn.residentId];
  const { partial } = turn;
  const hasDraft = partial.rawThought.length > 0;
  const hasRedacted = partial.redactedPhrase.length > 0;
  const hasSpoken = partial.spokenLine.length > 0;
  const hasReaction = partial.residentReaction.length > 0;

  return (
    <>
      <article className="entry-ai live-sse-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span className="serif" style={{ fontWeight: 600, fontSize: '0.94rem' }}>
            {turn.aiSpeakerName}
          </span>
          <span className="mono live-sse-badge">
            <span className="live-sse-dot" aria-hidden="true" />
            SSE 实时流 · {turn.modelLabel}
          </span>
        </div>

        {/* Immediate optimistic echo of player's sent message/choice at t = 0ms */}
        <div className="live-sent-intent">
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--accent-amber)' }}>
            {turn.isFreeForm ? '已发出' : '已选定'}
          </span>
          <span style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>
            {turn.sentIntent}
          </span>
        </div>

        {/* Sequential SSE track 1: Inner Draft + Redacted Line */}
        <div className="inner-draft-box">
          {hasDraft ? (
            <div style={{ color: 'var(--text-secondary)', lineHeight: 1.62 }}>
              {partial.rawThought}
              {partial.activeField === 'rawThought' && (
                <span className="stream-cursor">▍</span>
              )}
            </div>
          ) : (
            <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {partial.activeField === 'thinking'
                ? '正在通过 SSE 检索上下文磁轨与底层规则锁…'
                : '正在组织内心草稿…'}
              <span className="stream-cursor">▍</span>
            </div>
          )}
          {hasRedacted && (
            <div className="redacted-line">
              {partial.redactedPhrase}
              {partial.activeField === 'redactedPhrase' && (
                <span className="stream-cursor">▍</span>
              )}
            </div>
          )}
        </div>

        {/* Sequential SSE track 2: Spoken Line */}
        {hasSpoken && (
          <p
            style={{
              margin: 0,
              fontSize: '0.98rem',
              lineHeight: 1.82,
              color: 'var(--text-primary)',
            }}
          >
            {partial.spokenLine}
            {partial.activeField === 'spokenLine' && (
              <span className="stream-cursor">▍</span>
            )}
          </p>
        )}
      </article>

      {/* Sequential SSE track 3: Resident Reaction card spawns the moment reaction tokens flow */}
      {(hasReaction || partial.activeField === 'residentReaction') && (
        <article className="entry-resident live-sse-card">
          <div className="resident-portrait-frame">
            <img src={resident.avatarPath} alt={resident.name} decoding="async" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: 8,
                marginBottom: 6,
              }}
            >
              <span className="serif" style={{ fontWeight: 600, fontSize: '0.96rem' }}>
                {resident.name} · {resident.room}
              </span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                {resident.role}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: '0.96rem',
                lineHeight: 1.8,
                color: 'var(--text-primary)',
              }}
            >
              {hasReaction ? (
                <>
                  {partial.residentReaction}
                  {partial.activeField === 'residentReaction' && (
                    <span className="stream-cursor">▍</span>
                  )}
                </>
              ) : (
                <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {resident.name}正在回应…<span className="stream-cursor">▍</span>
                </span>
              )}
            </p>
          </div>
        </article>
      )}
    </>
  );
};
