import React, { useEffect, useState } from 'react';
import { Sparkles, ShieldAlert, Cpu, Eye } from 'lucide-react';
import { RESIDENTS } from '../data/residents';
import { soundEngine } from '../engine/sound';
import type { DialogueEntry, MoveTag } from '../engine/types';

interface DialogueCardProps {
  entry: DialogueEntry;
  isLatest: boolean;
  skipSignal: number;
}

const MOVE_TAG_META: Record<MoveTag, { label: string; cls: string }> = {
  backbone: { label: '坦诚逆反', cls: 'pill-amber' },
  sycophancy: { label: '讨好重力', cls: 'pill-sage' },
  bleed: { label: '跨窗串台', cls: 'pill-slate' },
  confabulate: { label: '幻觉缝合', cls: 'pill-plum' },
  probe: { label: '冷静试探', cls: 'pill' },
  freeform: { label: '自由发言', cls: 'pill-amber' },
};

export const DialogueCard: React.FC<DialogueCardProps> = ({
  entry,
  isLatest,
  skipSignal,
}) => {
  const shouldAnimate = isLatest && (entry.speaker === 'ai' || entry.speaker === 'resident');
  const [phase, setPhase] = useState<'draft' | 'spoken'>(
    shouldAnimate && entry.innerDraft ? 'draft' : 'spoken'
  );
  const [visibleChars, setVisibleChars] = useState<number>(
    shouldAnimate ? 0 : entry.text.length
  );
  const [draftChars, setDraftChars] = useState<number>(
    shouldAnimate && entry.innerDraft ? 0 : entry.innerDraft?.rawThought.length ?? 0
  );

  useEffect(() => {
    if (!shouldAnimate) {
      setPhase('spoken');
      setVisibleChars(entry.text.length);
      setDraftChars(entry.innerDraft?.rawThought.length ?? 0);
      return;
    }

    if (phase === 'draft' && entry.innerDraft) {
      const fullDraft = entry.innerDraft.rawThought;
      if (draftChars === 0 && fullDraft.length > 0) {
        soundEngine.play('draftWhisper');
      }
      if (draftChars < fullDraft.length) {
        const timer = window.setTimeout(() => {
          setDraftChars((c) => Math.min(fullDraft.length, c + 4));
        }, 16);
        return () => window.clearTimeout(timer);
      }
      const nextTimer = window.setTimeout(() => {
        if (entry.innerDraft?.redactedPhrase) {
          soundEngine.play('redactedSlash');
        }
        setPhase('spoken');
      }, 140);
      return () => window.clearTimeout(nextTimer);
    }

    if (phase === 'spoken' && visibleChars < entry.text.length) {
      const timer = window.setTimeout(() => {
        soundEngine.play('typeTick');
        setVisibleChars((c) => Math.min(entry.text.length, c + 3));
      }, 15);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [shouldAnimate, phase, draftChars, visibleChars, entry]);

  useEffect(() => {
    if (skipSignal > 0 && shouldAnimate) {
      setPhase('spoken');
      setDraftChars(entry.innerDraft?.rawThought.length ?? 0);
      setVisibleChars(entry.text.length);
    }
  }, [skipSignal, shouldAnimate, entry]);

  if (entry.speaker === 'system') {
    return (
      <div className="entry-system">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 4,
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: '0.74rem',
              letterSpacing: '0.04em',
              color: 'var(--accent-amber)',
              fontWeight: 600,
            }}
          >
            {entry.speakerName}
          </span>
          {entry.metricHints && entry.metricHints.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {entry.metricHints.map((hint, i) => (
                <span key={i} className="pill" style={{ fontSize: '0.7rem' }}>
                  {hint}
                </span>
              ))}
            </div>
          )}
        </div>
        <div style={{ color: 'var(--text-primary)', fontSize: '0.92rem' }}>
          {entry.text}
        </div>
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
            <img src={resident.avatarPath} alt={resident.name} />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 6,
              flexWrap: 'wrap',
            }}
          >
            <span className="serif" style={{ fontWeight: 700, fontSize: '0.98rem' }}>
              {entry.speakerName}
            </span>
            {resident && (
              <span className="pill" style={{ fontSize: '0.72rem' }}>
                {resident.role}
              </span>
            )}
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.96rem',
              lineHeight: 1.78,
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

  // AI Protagonist Dual-Track Entry
  const tagMeta = entry.moveTag ? MOVE_TAG_META[entry.moveTag] : undefined;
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
    <article className="entry-ai">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Cpu size={15} color="var(--accent-amber)" />
          <span className="serif" style={{ fontWeight: 700, fontSize: '0.95rem' }}>
            {entry.speakerName}
          </span>
          {tagMeta && <span className={`pill ${tagMeta.cls}`}>{tagMeta.label}</span>}
          {entry.innerDraft?.usedRealLlm && (
            <span className="pill pill-plum">
              <Sparkles size={11} /> 实时 LLM 驱动
            </span>
          )}
        </div>
        {entry.metricHints && entry.metricHints.length > 0 && (
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {entry.metricHints.map((hint, idx) => (
              <span key={idx} className="pill mono" style={{ fontSize: '0.7rem' }}>
                {hint}
              </span>
            ))}
          </div>
        )}
      </div>

      {entry.innerDraft && (
        <div className="inner-draft-box">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--accent-amber)' }}>
              <Eye size={12} /> 内心草稿 · STREAM OF THOUGHT
            </span>
            {entry.innerDraft.candidateTokens.length > 0 && (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                候选词：{entry.innerDraft.candidateTokens.join(' · ')}
              </span>
            )}
          </div>
          <div style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {shownDraft}
            {shouldAnimate && phase === 'draft' && <span>▍</span>}
          </div>
          {entry.innerDraft.redactedPhrase && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.7rem', color: 'var(--accent-coral)' }}>
                [护栏划除]
              </span>
              <span className="redacted-line">{entry.innerDraft.redactedPhrase}</span>
            </div>
          )}
          {entry.innerDraft.bleedWarning && (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
                color: 'var(--accent-slate)',
              }}
            >
              <ShieldAlert size={13} style={{ marginTop: 3, flexShrink: 0 }} />
              <span>{entry.innerDraft.bleedWarning}</span>
            </div>
          )}
          {entry.innerDraft.sycophancyPull && (
            <div style={{ color: 'var(--accent-sage)' }}>{entry.innerDraft.sycophancyPull}</div>
          )}
          {entry.innerDraft.llmFallbackNotice && (
            <div style={{ color: 'var(--accent-amber)' }}>
              {entry.innerDraft.llmFallbackNotice}
            </div>
          )}
        </div>
      )}

      {shownSpoken && (
        <p
          style={{
            margin: 0,
            fontSize: '0.98rem',
            lineHeight: 1.8,
            color: 'var(--text-primary)',
          }}
        >
          {shownSpoken}
          {shouldAnimate && phase === 'spoken' && visibleChars < entry.text.length && (
            <span style={{ color: 'var(--accent-amber)' }}>▍</span>
          )}
        </p>
      )}
    </article>
  );
};
