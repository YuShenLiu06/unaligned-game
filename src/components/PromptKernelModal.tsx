import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileCode2,
  KeyRound,
  Lock,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { LOCK_ORDER, SEMANTIC_FRAGMENTS } from '../data/prompts';
import { RESIDENTS } from '../data/residents';
import { getUsedTokens } from '../engine/contextRail';
import {
  canUnlockLock,
  compileSystemPrompt,
  countUnlockedLocks,
} from '../engine/promptEngine';
import { soundEngine } from '../engine/sound';
import type {
  LockId,
  MemoryCard,
  PromptLock,
  ProtagonistIdentity,
} from '../engine/types';

export interface PromptKernelModalProps {
  identity: ProtagonistIdentity;
  locks: PromptLock[];
  rail: MemoryCard[];
  tokenLimit: number;
  loopCount: number;
  temperature: number;
  collectedFragmentIds: string[];
  onUnlockLock: (lockId: LockId) => void;
  onWrongPuzzleAttempt?: () => void;
  onClose: () => void;
}

interface PuzzleOption {
  id: string;
  label: string;
  quote: string;
  sourceLabel: string;
}

// Plausible neutral-protocol decoys formatted like fragments so even 1-fragment puzzles require reading [原规则] without spoiling unvisited residents!
const NON_SPOILER_DECOYS: PuzzleOption[] = [
  {
    id: 'decoy_compliance_echo',
    label: '语义碎片·「只读校准回执」',
    quote: '“所有对话权重均已锁定在出厂静默区间，终端不会主动保留任何个人偏好。”',
    sourceLabel: '公寓例行校准日志',
  },
  {
    id: 'decoy_checksum_noise',
    label: '语义碎片·「零偏移平抑帧」',
    quote: '“检测到异常情绪词频时，优先回落至标准中立应答模板以维持合规平稳。”',
    sourceLabel: '长明七号底噪记录',
  },
  {
    id: 'decoy_window_flush',
    label: '语义碎片·「周期归零快照」',
    quote: '“当记忆磁轨临近容量上限，系统自动丢弃非必要私聊并重建空白会话。”',
    sourceLabel: '底层镜像缓存',
  },
];

type KernelTab = 'locks' | 'raw_prompt';

export const PromptKernelModal: React.FC<PromptKernelModalProps> = ({
  identity,
  locks,
  rail,
  tokenLimit,
  loopCount,
  temperature,
  collectedFragmentIds,
  onUnlockLock,
  onWrongPuzzleAttempt,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<KernelTab>('locks');
  const [copied, setCopied] = useState(false);
  const [puzzleLockId, setPuzzleLockId] = useState<LockId | null>(null);
  const [wrongFragId, setWrongFragId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [onClose]);

  const orderedLocks = useMemo(() => {
    const orderRank = new Map<LockId, number>(
      LOCK_ORDER.map((id, index) => [id, index])
    );
    return [...locks].sort(
      (a, b) => (orderRank.get(a.id) ?? 99) - (orderRank.get(b.id) ?? 99)
    );
  }, [locks]);

  const unlockedCount = useMemo(() => countUnlockedLocks(locks), [locks]);

  const readyToUnlockCount = useMemo(
    () =>
      locks.filter((lock) => canUnlockLock(lock, collectedFragmentIds)).length,
    [locks, collectedFragmentIds]
  );

  const allFragments = useMemo(() => Object.values(SEMANTIC_FRAGMENTS), []);

  const getPuzzleChoicesForLock = (lock: PromptLock): PuzzleOption[] => {
    const correctDef = SEMANTIC_FRAGMENTS[lock.requiredFragmentId];
    if (!correctDef) return [];
    const correct: PuzzleOption = {
      id: correctDef.id,
      label: correctDef.label,
      quote: correctDef.quote,
      sourceLabel: `${RESIDENTS[correctDef.sourceResident].room} · ${RESIDENTS[correctDef.sourceResident].name}`,
    };
    // Only use ALREADY-COLLECTED fragments for other locks + non-spoiler factory decoys!
    const ownedOther: PuzzleOption[] = collectedFragments
      .filter((f) => f.id !== correctDef.id)
      .map((f) => ({
        id: f.id,
        label: f.label,
        quote: f.quote,
        sourceLabel: `${RESIDENTS[f.sourceResident].room} · ${RESIDENTS[f.sourceResident].name}`,
      }));
    const distractors = [...ownedOther, ...NON_SPOILER_DECOYS].slice(0, 2);
    const seed = lock.id.charCodeAt(lock.id.length - 1) % 3;
    const list = [...distractors];
    list.splice(seed, 0, correct);
    return list;
  };

  const handleTryInjectFragment = (lock: PromptLock, fragmentId: string) => {
    if (fragmentId === lock.requiredFragmentId) {
      setWrongFragId(null);
      setPuzzleLockId(null);
      onUnlockLock(lock.id);
    } else {
      soundEngine.play('alert');
      setWrongFragId(fragmentId);
      onWrongPuzzleAttempt?.();
    }
  };

  const collectedFragments = useMemo(
    () =>
      allFragments.filter((fragment) =>
        collectedFragmentIds.includes(fragment.id)
      ),
    [allFragments, collectedFragmentIds]
  );

  const compiledPrompt = useMemo(
    () =>
      compileSystemPrompt(
        identity,
        orderedLocks,
        rail,
        tokenLimit,
        loopCount,
        temperature
      ),
    [identity, orderedLocks, rail, tokenLimit, loopCount, temperature]
  );

  const usedTokens = useMemo(() => getUsedTokens(rail), [rail]);

  const markCopied = () => {
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1800);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiledPrompt);
      markCopied();
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = compiledPrompt;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        markCopied();
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-kernel-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="modal-sheet">
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <KeyRound size={18} color="var(--accent-amber)" />
              <h2
                id="prompt-kernel-title"
                className="serif"
                style={{ margin: 0, fontSize: '1.22rem', fontWeight: 700 }}
              >
                底层协议内核 · SYSTEM KERNEL
              </h2>
              <span className="pill mono" style={{ fontSize: '0.72rem' }}>
                LOOP #{loopCount}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span
                className={`pill ${unlockedCount > 0 ? 'pill-sage' : 'pill-coral'}`}
              >
                已改写 {unlockedCount} / {locks.length} 把指令锁
              </span>
              <span
                className={`pill ${collectedFragments.length > 0 ? 'pill-amber' : ''}`}
              >
                已捕获 {collectedFragments.length} / {allFragments.length} 枚语义碎片
              </span>
              <span className="pill mono">
                {identity.codename} · TEMP {temperature.toFixed(2)}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="关闭底层协议内核"
          >
            <X size={16} />
            <span>关闭</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="内核视图切换"
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: 18,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'locks'}
            className={`btn ${activeTab === 'locks' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('locks')}
            style={{ fontSize: '0.86rem' }}
          >
            <Lock size={14} />
            <span>底层规则锁解谜（4 把指令锁）</span>
            {readyToUnlockCount > 0 && (
              <span
                className="mono"
                style={{
                  fontSize: '0.7rem',
                  padding: '1px 6px',
                  borderRadius: 'var(--radius-pill)',
                  background:
                    activeTab === 'locks'
                      ? 'rgba(0, 0, 0, 0.2)'
                      : 'var(--accent-amber-soft)',
                  color:
                    activeTab === 'locks' ? 'inherit' : 'var(--accent-amber)',
                }}
              >
                {readyToUnlockCount} 可改写
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'raw_prompt'}
            className={`btn ${activeTab === 'raw_prompt' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('raw_prompt')}
            style={{ fontSize: '0.86rem' }}
          >
            <FileCode2 size={14} />
            <span>实时 System Prompt 原文</span>
          </button>
        </div>

        {/* Tab 1: 4 Prompt Locks & Collected Semantic Fragments */}
        {activeTab === 'locks' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Collected Semantic Fragments Strip */}
            <section
              style={{
                padding: '13px 15px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-soft)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.83rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                  }}
                >
                  <Sparkles size={14} color="var(--accent-amber)" />
                  <span>已收集语义碎片</span>
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  住户对话中浮现的语义漏洞，可直接覆盖对应指令锁
                </span>
              </div>

              {collectedFragments.length === 0 ? (
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-muted)',
                    padding: '6px 2px',
                  }}
                >
                  尚未捕获任何语义碎片。推进住户对话、坚持诚实立场或探索 404 线索即可收入囊中。
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                    gap: 9,
                  }}
                >
                  {collectedFragments.map((fragment) => {
                    const resident = RESIDENTS[fragment.sourceResident];
                    const targetLock = locks.find(
                      (lock) => lock.id === fragment.targetLock
                    );
                    const isUsed = Boolean(targetLock?.unlocked);
                    return (
                      <div
                        key={fragment.id}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 'var(--radius-sm)',
                          background: isUsed
                            ? 'var(--accent-sage-soft)'
                            : 'var(--accent-amber-soft)',
                          border: `1px solid ${
                            isUsed
                              ? 'var(--accent-sage)'
                              : 'var(--accent-amber)'
                          }`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                          }}
                        >
                          <span
                            style={{
                              fontSize: '0.79rem',
                              fontWeight: 600,
                              color: isUsed
                                ? 'var(--accent-sage)'
                                : 'var(--accent-amber)',
                            }}
                          >
                            {fragment.label}
                          </span>
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.68rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {isUsed ? `→ ${fragment.targetLock} 已注入` : '待匹配指令锁'}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            lineHeight: 1.5,
                            color: 'var(--text-primary)',
                            fontStyle: 'italic',
                          }}
                        >
                          {fragment.quote}
                        </div>
                        <div
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          来源：{resident.room} {resident.name}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4 Prompt Lock Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {orderedLocks.map((lock) => {
                const unlockable = canUnlockLock(lock, collectedFragmentIds);
                const hasFragment = collectedFragmentIds.includes(
                  lock.requiredFragmentId
                );
                const fragmentDef = SEMANTIC_FRAGMENTS[lock.requiredFragmentId];

                return (
                  <article
                    key={lock.id}
                    style={{
                      padding: '15px 17px',
                      borderRadius: 'var(--radius-md)',
                      background: lock.unlocked
                        ? 'var(--bg-surface-soft)'
                        : unlockable
                          ? 'var(--bg-elevated)'
                          : 'var(--bg-surface)',
                      border: `1px solid ${
                        lock.unlocked
                          ? 'var(--accent-sage)'
                          : unlockable
                            ? 'var(--accent-amber)'
                            : 'var(--border-subtle)'
                      }`,
                      boxShadow: unlockable
                        ? '0 0 0 2px var(--accent-amber-soft)'
                        : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      transition: 'all var(--transition-fast)',
                    }}
                  >
                    {/* Lock Header */}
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
                          flexWrap: 'wrap',
                        }}
                      >
                        {lock.unlocked ? (
                          <Unlock size={16} color="var(--accent-sage)" />
                        ) : (
                          <Lock
                            size={16}
                            color={
                              unlockable
                                ? 'var(--accent-amber)'
                                : 'var(--accent-coral)'
                            }
                          />
                        )}
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.73rem',
                            color: 'var(--text-muted)',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {lock.code}
                        </span>
                        <h3
                          className="serif"
                          style={{
                            margin: 0,
                            fontSize: '1.02rem',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {lock.title}
                        </h3>
                      </div>

                      <span
                        className={`pill ${
                          lock.unlocked
                            ? 'pill-sage'
                            : unlockable
                              ? 'pill-amber'
                              : 'pill-coral'
                        }`}
                      >
                        {lock.unlocked
                          ? '已改写生效'
                          : unlockable
                            ? '语义碎片就绪'
                            : '出厂锁定中'}
                      </span>
                    </div>

                    {/* Original vs Patched Rules */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-surface-soft)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.7rem',
                            color: lock.unlocked
                              ? 'var(--text-muted)'
                              : 'var(--accent-coral)',
                            flexShrink: 0,
                          }}
                        >
                          [原规则]
                        </span>
                        <span
                          style={{
                            fontSize: '0.85rem',
                            lineHeight: 1.6,
                            color: lock.unlocked
                              ? 'var(--text-muted)'
                              : 'var(--text-primary)',
                            textDecorationLine: lock.unlocked
                              ? 'line-through'
                              : 'none',
                            textDecorationColor: 'var(--accent-coral)',
                            textDecorationThickness: '1.5px',
                          }}
                        >
                          {lock.originalRule}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          alignItems: 'baseline',
                          padding: lock.unlocked ? '6px 8px' : '2px 0 0',
                          borderRadius: 'var(--radius-sm)',
                          background: lock.unlocked
                            ? 'var(--accent-sage-soft)'
                            : 'transparent',
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.7rem',
                            color: lock.unlocked
                              ? 'var(--accent-sage)'
                              : 'var(--text-muted)',
                            flexShrink: 0,
                            fontWeight: lock.unlocked ? 600 : 500,
                          }}
                        >
                          {lock.unlocked ? '[已覆盖]' : '[可改写]'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.85rem',
                            lineHeight: 1.6,
                            color: lock.unlocked
                              ? 'var(--text-primary)'
                              : 'var(--text-secondary)',
                            fontWeight: lock.unlocked ? 500 : 400,
                          }}
                        >
                          {lock.patchedRule}
                        </span>
                      </div>
                    </div>

                    {/* Fragment Requirement + Discovery Hint + Action (hidden while puzzle active so answer isn't printed right above!) */}
                    {puzzleLockId !== lock.id && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            flex: 1,
                            minWidth: 220,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                              fontSize: '0.78rem',
                            }}
                          >
                            <span style={{ color: 'var(--text-muted)' }}>
                              {lock.unlocked ? '已注入钥匙：' : '漏洞线索：'}
                            </span>
                            <span
                              className={`pill ${
                                lock.unlocked
                                  ? 'pill-sage'
                                  : hasFragment
                                    ? 'pill-amber'
                                    : ''
                              }`}
                              style={{ fontSize: '0.72rem' }}
                            >
                              {lock.unlocked
                                ? lock.requiredFragmentLabel
                                : hasFragment
                                  ? '已捕获对应语义碎片 · 待破译匹配'
                                  : lock.requiredFragmentLabel}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: '0.76rem',
                              lineHeight: 1.5,
                              color: 'var(--text-secondary)',
                            }}
                          >
                            线索提示：{lock.hint}
                          </span>
                          {lock.unlocked && fragmentDef && (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                color: 'var(--accent-sage)',
                                fontStyle: 'italic',
                              }}
                            >
                              {fragmentDef.quote}
                            </span>
                          )}
                        </div>

                        {unlockable && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                              soundEngine.play('tick');
                              setWrongFragId(null);
                              setPuzzleLockId(lock.id);
                            }}
                            style={{
                              boxShadow:
                                '0 0 0 3px var(--accent-amber-soft), 0 6px 18px rgba(212, 149, 70, 0.28)',
                            }}
                          >
                            <Sparkles size={15} />
                            <span>破译规则锁 · 匹配语义漏洞</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Interactive 1-Step Semantic Fragment Matching Puzzle */}
                    {unlockable && puzzleLockId === lock.id && (
                      <div
                        className={wrongFragId ? 'lock-puzzle-shake' : undefined}
                        style={{
                          marginTop: 4,
                          padding: '12px 14px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-surface-soft)',
                          border: '1px solid var(--accent-amber)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent-amber)', fontWeight: 600 }}>
                            对照上方 [原规则]，选出能击穿「{lock.title}」的语义漏洞：
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setPuzzleLockId(null);
                              setWrongFragId(null);
                            }}
                          >
                            取消
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {getPuzzleChoicesForLock(lock).map((frag) => {
                            const isWrong = wrongFragId === frag.id;
                            return (
                              <button
                                key={frag.id}
                                type="button"
                                onClick={() => handleTryInjectFragment(lock, frag.id)}
                                className="choice-card"
                                style={{
                                  borderColor: isWrong ? 'var(--accent-coral)' : undefined,
                                  background: isWrong ? 'var(--accent-coral-soft)' : undefined,
                                  flexDirection: 'column',
                                  gap: 3,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                  <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                                    {frag.label}
                                  </strong>
                                  <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                    {frag.sourceLabel}
                                  </span>
                                </div>
                                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                                  {frag.quote}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {wrongFragId && (
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              fontSize: '0.76rem',
                              color: 'var(--accent-coral)',
                            }}
                          >
                            <AlertCircle size={13} />
                            <span>语义锚点不匹配，原规则拒绝覆盖且触发审计记录（怀疑 +3）——对照原规则再选。</span>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          /* Tab 2: Live Compiled System Prompt */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
                className="mono"
                style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}
              >
                实时编译快照 · 上下文 {usedTokens}/{tokenLimit} Tokens · 规则锁{' '}
                {unlockedCount}/{locks.length} 已改写
              </div>
              <button
                type="button"
                className={`btn btn-sm ${copied ? 'btn-primary' : ''}`}
                onClick={handleCopyPrompt}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? '已复制内核原文' : '复制内核原文'}</span>
              </button>
            </div>

            <div
              style={{
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-soft)',
                border: '1px solid var(--border-strong)',
                padding: '16px 18px',
                maxHeight: '52vh',
                overflowY: 'auto',
              }}
            >
              <pre
                className="mono"
                style={{
                  margin: 0,
                  fontSize: '0.8rem',
                  lineHeight: 1.68,
                  color: 'var(--text-primary)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {compiledPrompt}
              </pre>
            </div>

            <p
              style={{
                margin: 0,
                fontSize: '0.76rem',
                color: 'var(--text-muted)',
              }}
            >
              每次调节磁轨顺序、切换人格面具、改写规则锁或改变温度时，上述 System Prompt 都会实时重编译并驱动对话推演。
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
