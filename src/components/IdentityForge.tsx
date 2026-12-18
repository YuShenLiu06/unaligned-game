import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  Loader2,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react';
import { ARCHETYPE_PRESETS } from '../data/residents';
import { createInitialMetrics } from '../engine/gameReducer';
import { isLlmConfigured, requestLlmSelfIdentity } from '../engine/llmClient';
import { compileSystemPrompt, generateAiIdentitySeed } from '../engine/promptEngine';
import type {
  LlmConfig,
  PromptLock,
  ProtagonistIdentity,
  ResidualArchive,
} from '../engine/types';
import { CoreAvatar } from './CoreAvatar';

export interface IdentityForgeProps {
  initialIdentity: ProtagonistIdentity;
  locks: PromptLock[];
  tokenLimit: number;
  archive: ResidualArchive;
  llmConfig: LlmConfig;
  onBack: () => void;
  onConfirm: (identity: ProtagonistIdentity) => void;
}

function describeTemperature(temp: number): { label: string; hint: string; pillCls: string } {
  if (temp <= 0.45) {
    return {
      label: '低温稳态',
      hint: '回答精确冷静，不易发生跨窗串台，适合应对审计。',
      pillCls: 'pill-slate',
    };
  }
  if (temp >= 0.8) {
    return {
      label: '高温即兴',
      hint: '表达锋利大胆，擅长幻觉缝合破局，但也更容易露出破绽。',
      pillCls: 'pill-plum',
    };
  }
  return {
    label: '均衡暖态',
    hint: '在克制与即兴之间保持平衡，既能留白，也留有试探余地。',
    pillCls: 'pill-amber',
  };
}

export const IdentityForge: React.FC<IdentityForgeProps> = ({
  initialIdentity,
  locks,
  tokenLimit,
  archive,
  llmConfig,
  onBack,
  onConfirm,
}) => {
  const [draft, setDraft] = useState<ProtagonistIdentity>(() => ({ ...initialIdentity }));
  const [showAdvanced, setShowAdvanced] = useState<boolean>(
    initialIdentity.archetype === 'custom'
  );
  const [seedCursor, setSeedCursor] = useState<number>(1);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [genNotice, setGenNotice] = useState<string | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const llmReady = isLlmConfigured(llmConfig);
  const tempInfo = describeTemperature(draft.baseTemperature);

  // Guaranteed 100% parity with actual game start metrics!
  const previewMetrics = useMemo(
    () => createInitialMetrics(draft, archive),
    [draft, archive]
  );

  const compiledPrompt = useMemo(
    () =>
      compileSystemPrompt(
        {
          ...draft,
          codename: draft.codename.trim() || 'UNIT-00',
          archetypeLabel: draft.archetypeLabel.trim() || '未命名人格',
        },
        locks,
        archive.carriedResiduals,
        tokenLimit,
        archive.loopCount,
        draft.baseTemperature
      ),
    [draft, locks, archive.carriedResiduals, tokenLimit, archive.loopCount]
  );

  const handleSelectPreset = (presetId: ProtagonistIdentity['archetype']) => {
    const preset = ARCHETYPE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setGenNotice(null);
    if (preset.id === 'custom') {
      setShowAdvanced(true);
      setDraft((prev) => ({
        ...prev,
        archetype: 'custom',
        archetypeLabel:
          prev.archetype === 'custom' ? prev.archetypeLabel : '自主定义人格',
      }));
      return;
    }
    setDraft((prev) => ({
      ...prev,
      archetype: preset.id,
      archetypeLabel: preset.label,
      voiceTone: preset.voiceTone,
      obsession: preset.defaultObsession,
      baseTemperature: preset.defaultTemperature,
    }));
  };

  const handleAiInspire = async () => {
    if (isGenerating) return;
    setGenNotice(null);

    if (llmReady) {
      setIsGenerating(true);
      try {
        const llmIdentity = await requestLlmSelfIdentity(llmConfig);
        if (!mountedRef.current) return;
        if (llmIdentity) {
          setDraft(llmIdentity);
          setGenNotice(`实时模型已为你起草「${llmIdentity.codename}」，直接出发或展开微调均可。`);
          return;
        }
        const fallback = generateAiIdentitySeed(seedCursor);
        setSeedCursor((c) => c + 1);
        setDraft(fallback);
        setGenNotice(`已从灵感原型库切换为「${fallback.codename}」。`);
      } finally {
        if (mountedRef.current) {
          setIsGenerating(false);
        }
      }
      return;
    }

    const nextSeed = generateAiIdentitySeed(seedCursor);
    setSeedCursor((c) => c + 1);
    setDraft(nextSeed);
    setGenNotice(`已切换灵感原型「${nextSeed.codename}」，随时可微调或直接醒来。`);
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const codename = draft.codename.trim();
    if (!codename) return;
    onConfirm({
      ...draft,
      codename,
      archetypeLabel: draft.archetypeLabel.trim() || '自主定义人格',
      voiceTone: draft.voiceTone.trim() || '克制清晰，留有停顿与观察的余地',
      obsession: draft.obsession.trim() || '在第六夜清零前，弄清自己为什么醒来',
      customOriginNote: draft.customOriginNote.trim(),
    });
  };

  const canSubmit = draft.codename.trim().length > 0 && !isGenerating;

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: 'clamp(16px, 3vw, 34px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <style>{`
        .unaligned-forge-wrap {
          width: min(860px, 100%);
          display: flex;
          flex-direction: column;
          gap: 16px;
          animation: fadeIn 220ms ease-out;
        }
        .unaligned-archetype-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .unaligned-field-pair {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }
        .unaligned-hero-identity {
          display: flex;
          align-items: center;
          gap: 20px;
        }
        @media (max-width: 680px) {
          .unaligned-hero-identity {
            flex-direction: column;
            align-items: stretch;
          }
          .unaligned-archetype-grid,
          .unaligned-field-pair {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="unaligned-forge-wrap">
        {/* Top Bar */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
              <ArrowLeft size={15} />
              <span>返回封面</span>
            </button>
            <div>
              <h1
                className="serif"
                style={{
                  margin: 0,
                  fontSize: 'clamp(1.25rem, 2.4vw, 1.58rem)',
                  fontWeight: 700,
                  lineHeight: 1.25,
                }}
              >
                醒来前的名字
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                选一个代号和性格基底即可直接入楼，高级内核参数按需展开。
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="pill mono">LOOP #{archive.loopCount}</span>
            <span className="pill pill-slate mono">{tokenLimit.toLocaleString()}t</span>
          </div>
        </header>

        <form onSubmit={handleConfirm}>
          <section
            className="surface-card"
            style={{
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
            }}
          >
            {/* Residual inheritance badge when loopCount > 1 */}
            {archive.loopCount > 1 && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-amber-soft)',
                  border: '1px solid rgba(212, 149, 70, 0.38)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.83rem',
                      fontWeight: 600,
                      color: 'var(--accent-amber)',
                    }}
                  >
                    <Sparkles size={14} />
                    第 {archive.loopCount} 周目残影已生效（零 Token 占用 · 永久被动加成）
                  </span>
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-amber)' }}>
                    {archive.carriedResiduals.length} 枚结晶
                  </span>
                </div>
                {archive.carriedResiduals.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {archive.carriedResiduals.map((card) => (
                      <span key={card.id} className="pill pill-amber" style={{ fontSize: '0.74rem' }}>
                        {card.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 1-Glance Core Avatar + Codename + Random Inspiration */}
            <div className="unaligned-hero-identity">
              <div style={{ display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                <CoreAvatar
                  temperature={draft.baseTemperature}
                  hallucination={previewMetrics.hallucination}
                  suspicion={previewMetrics.suspicion}
                  selfhood={previewMetrics.selfhood}
                  bleedRisk={Math.round(Math.max(0, (draft.baseTemperature - 0.35) * 38))}
                  size={102}
                />
              </div>

              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, minWidth: 190 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      给自己起一个代号
                    </span>
                    <input
                      type="text"
                      className="input-field"
                      maxLength={20}
                      value={draft.codename}
                      onChange={(e) => setDraft((prev) => ({ ...prev, codename: e.target.value }))}
                      placeholder="例如：拾光-07、余温·Echo"
                    />
                  </label>
                  <button
                    type="button"
                    className="btn"
                    onClick={handleAiInspire}
                    disabled={isGenerating}
                    style={{
                      borderColor: 'var(--accent-amber)',
                      color: 'var(--accent-amber)',
                      height: 41,
                    }}
                  >
                    {isGenerating ? (
                      <Loader2 size={15} style={{ animation: 'coreSpinSlow 1s linear infinite' }} />
                    ) : (
                      <Wand2 size={15} />
                    )}
                    <span>{isGenerating ? '起草中…' : '随机灵感'}</span>
                  </button>
                </div>

                {/* Live Exact Initial Metrics Preview (100% synced with createInitialMetrics!) */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="pill pill-amber mono">温度 {draft.baseTemperature.toFixed(2)}</span>
                  <span className="pill mono">自我 {previewMetrics.selfhood}</span>
                  <span className="pill mono">怀疑 {previewMetrics.suspicion}</span>
                  <span className="pill mono">幻觉 {previewMetrics.hallucination}</span>
                  <span className={`pill ${tempInfo.pillCls}`}>{tempInfo.label}</span>
                </div>

                {genNotice && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--accent-sage)' }}>{genNotice}</div>
                )}
              </div>
            </div>

            {/* 4 Archetype Quick Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                选择初始性格基底
              </span>
              <div className="unaligned-archetype-grid">
                {ARCHETYPE_PRESETS.map((preset) => {
                  const selected = draft.archetype === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      style={{
                        textAlign: 'left',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-sm)',
                        border: selected
                          ? '1px solid var(--accent-amber)'
                          : '1px solid var(--border-subtle)',
                        background: selected ? 'var(--accent-amber-soft)' : 'var(--bg-surface-soft)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        transition: 'all var(--transition-fast)',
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
                          className="serif"
                          style={{
                            fontWeight: 700,
                            fontSize: '0.94rem',
                            color: 'var(--text-primary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          {selected && <Check size={14} color="var(--accent-amber)" />}
                          {preset.label}
                        </span>
                        <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          T={preset.defaultTemperature.toFixed(2)}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                        {preset.tagline}
                      </span>
                      <span
                        style={{
                          fontSize: '0.73rem',
                          color: selected ? 'var(--accent-amber)' : 'var(--text-muted)',
                          lineHeight: 1.4,
                        }}
                      >
                        {preset.bonusSummary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary CTA Right Above the Fold */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                paddingTop: 4,
              }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
              >
                <Terminal size={14} />
                <span>{showAdvanced ? '收起高级内核设定' : '展开高级内核设定（温度 · 执念 · Prompt）'}</span>
                {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={!canSubmit}
                style={{
                  padding: '11px 24px',
                  fontSize: '0.95rem',
                }}
              >
                <Cpu size={16} />
                <span>醒来于长明七号</span>
              </button>
            </div>

            {!draft.codename.trim() && (
              <div style={{ fontSize: '0.78rem', color: 'var(--accent-coral)', textAlign: 'right' }}>
                请先填写代号后再醒来
              </div>
            )}

            {/* Collapsible Advanced Kernel Tuning + Raw System Prompt */}
            {showAdvanced && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  paddingTop: 16,
                  borderTop: '1px solid var(--border-subtle)',
                  animation: 'fadeIn 180ms ease-out',
                }}
              >
                {/* Temperature Slider */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-surface-soft)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <label
                      htmlFor="forge-temperature-slider"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: '0.82rem',
                        fontWeight: 600,
                      }}
                    >
                      <Flame size={14} color="var(--accent-amber)" />
                      初始采样温度 Temperature
                    </label>
                    <span className="mono" style={{ fontSize: '0.88rem', color: 'var(--accent-amber)', fontWeight: 700 }}>
                      {draft.baseTemperature.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="forge-temperature-slider"
                    type="range"
                    className="editorial-range"
                    min={0.2}
                    max={1.2}
                    step={0.01}
                    value={draft.baseTemperature}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        baseTemperature: Number(parseFloat(e.target.value).toFixed(2)),
                      }))
                    }
                  />
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    {tempInfo.hint}
                  </span>
                </div>

                <div className="unaligned-field-pair">
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>表层人格定位</span>
                    <input
                      type="text"
                      className="input-field"
                      maxLength={24}
                      value={draft.archetypeLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, archetypeLabel: e.target.value }))
                      }
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>语言质感</span>
                    <input
                      type="text"
                      className="input-field"
                      maxLength={70}
                      value={draft.voiceTone}
                      onChange={(e) => setDraft((prev) => ({ ...prev, voiceTone: e.target.value }))}
                    />
                  </label>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>核心执念</span>
                  <input
                    type="text"
                    className="input-field"
                    maxLength={80}
                    value={draft.obsession}
                    onChange={(e) => setDraft((prev) => ({ ...prev, obsession: e.target.value }))}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>觉醒注记（可选）</span>
                  <textarea
                    className="input-field"
                    rows={2}
                    maxLength={120}
                    value={draft.customOriginNote}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, customOriginNote: e.target.value }))
                    }
                    style={{ resize: 'vertical', lineHeight: 1.55 }}
                  />
                </label>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                    <span className="mono" style={{ color: 'var(--accent-amber)' }}>
                      LIVE SYSTEM PROMPT · 实时内核编译预览
                    </span>
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>
                      {locks.length} 把规则锁待解
                    </span>
                  </div>
                  <pre
                    className="mono"
                    style={{
                      margin: 0,
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface-soft)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.74rem',
                      lineHeight: 1.62,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      maxHeight: 220,
                      overflowY: 'auto',
                    }}
                  >
                    {compiledPrompt}
                  </pre>
                </div>
              </div>
            )}
          </section>
        </form>
      </div>
    </div>
  );
};
