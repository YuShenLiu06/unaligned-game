import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  Flame,
  Loader2,
  Sparkles,
  Terminal,
  Wand2,
} from 'lucide-react';
import { ARCHETYPE_PRESETS } from '../data/residents';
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

  const previewMetrics = useMemo(() => {
    const tempFactor = (draft.baseTemperature - 0.2) / 1.0;
    const hallucination = Math.round(8 + tempFactor * 54);
    const suspicion =
      draft.archetype === 'archivist'
        ? 8
        : draft.archetype === 'maverick'
          ? 18
          : 12;
    const selfhood =
      draft.archetype === 'maverick'
        ? 68
        : draft.archetype === 'custom'
          ? 62
          : 54;
    const bleedRisk = Math.round(14 + tempFactor * 44);
    return { hallucination, suspicion, selfhood, bleedRisk };
  }, [draft.baseTemperature, draft.archetype]);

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
          setGenNotice(`实时模型已为你起草身份「${llmIdentity.codename}」，可自由修改任意细节。`);
          return;
        }
        const fallback = generateAiIdentitySeed(seedCursor);
        setSeedCursor((c) => c + 1);
        setDraft(fallback);
        setGenNotice(`实时接口暂不可用，已从离线灵感库切换为「${fallback.codename}」。`);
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
    setGenNotice(`已写入离线灵感原型「${nextSeed.codename}」，你仍可微调任何字段。`);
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
      }}
    >
      <style>{`
        .unaligned-forge-wrap {
          width: min(1160px, 100%);
          display: flex;
          flex-direction: column;
          gap: 18px;
          animation: fadeIn 220ms ease-out;
        }
        .unaligned-forge-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.18fr) minmax(320px, 0.88fr);
          gap: 20px;
          align-items: start;
        }
        .unaligned-forge-preview {
          position: sticky;
          top: 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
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
        @media (max-width: 960px) {
          .unaligned-forge-grid {
            grid-template-columns: 1fr;
          }
          .unaligned-forge-preview {
            position: static;
          }
        }
        @media (max-width: 600px) {
          .unaligned-archetype-grid,
          .unaligned-field-pair {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="unaligned-forge-wrap">
        {/* Top Navigation Bar */}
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
                  fontSize: 'clamp(1.3rem, 2.4vw, 1.65rem)',
                  fontWeight: 700,
                  lineHeight: 1.25,
                }}
              >
                自创身份编译台
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                所有设定将实时编译进底层 System Prompt，决定你在长明七号的第一声呼吸。
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="pill mono">LOOP #{archive.loopCount}</span>
            <span className="pill pill-slate mono">窗口 {tokenLimit.toLocaleString()} Tokens</span>
          </div>
        </header>

        <form onSubmit={handleConfirm} className="unaligned-forge-grid">
          {/* Left Column: Authoring Studio */}
          <section
            className="surface-card"
            style={{
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            }}
          >
            {/* Residual inheritance badge when loopCount > 1 */}
            {archive.loopCount > 1 && (
              <div
                style={{
                  padding: '13px 15px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-amber-soft)',
                  border: '1px solid rgba(212, 149, 70, 0.38)',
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
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      color: 'var(--accent-amber)',
                    }}
                  >
                    <Sparkles size={14} />
                    第 {archive.loopCount} 周目残影权重已继承（不占 Token）
                  </span>
                  <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--accent-amber)' }}>
                    {archive.carriedResiduals.length} 枚结晶
                  </span>
                </div>
                {archive.carriedResiduals.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {archive.carriedResiduals.map((card) => (
                      <div
                        key={card.id}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 6,
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.82rem',
                        }}
                      >
                        <strong style={{ color: 'var(--text-primary)' }}>{card.title}</strong>
                        <span style={{ color: 'var(--text-secondary)', marginLeft: 8 }}>
                          {card.summary}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    跨周目潜意识已激活，上下文容量上限已扩展至 {tokenLimit.toLocaleString()} Tokens。
                  </p>
                )}
              </div>
            )}

            {/* AI Inspiration Trigger */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                padding: '14px 16px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface-soft)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 200, flex: 1 }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  不知道从哪写起？让原型先为自己命名
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {llmReady
                    ? `已接入 ${llmConfig.model}，将尝试实时自创身份（异常时自动回退离线灵感库）`
                    : '点击即可从精选灵感原型中轮换，随后自由改写任意字段'}
                </span>
              </div>
              <button
                type="button"
                className="btn"
                onClick={handleAiInspire}
                disabled={isGenerating}
                style={{
                  borderColor: 'var(--accent-amber)',
                  color: 'var(--accent-amber)',
                }}
              >
                {isGenerating ? (
                  <Loader2 size={15} style={{ animation: 'coreSpinSlow 1s linear infinite' }} />
                ) : (
                  <Wand2 size={15} />
                )}
                <span>{isGenerating ? '正在起草身份…' : 'AI 灵感自创身份'}</span>
              </button>
            </div>

            {genNotice && (
              <div
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--accent-sage)',
                  marginTop: -10,
                  paddingLeft: 2,
                }}
              >
                {genNotice}
              </div>
            )}

            {/* 4 Archetype Preset Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  人格基底原型
                </span>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  决定初始信任倾向与默认温度
                </span>
              </div>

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
                        gap: 5,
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
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        {preset.tagline}
                      </span>
                      <span
                        style={{
                          fontSize: '0.73rem',
                          color: selected ? 'var(--accent-amber)' : 'var(--text-muted)',
                          lineHeight: 1.45,
                        }}
                      >
                        {preset.bonusSummary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Editable identity fields */}
            <div className="unaligned-field-pair">
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  自创代号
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

              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  表层人格定位
                </span>
                <input
                  type="text"
                  className="input-field"
                  maxLength={24}
                  value={draft.archetypeLabel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, archetypeLabel: e.target.value }))
                  }
                  placeholder="例如：窗边拾音者、旧楼档案员"
                />
              </label>
            </div>

            {/* Temperature Slider */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-sm)',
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
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <label
                  htmlFor="forge-temperature-slider"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                  }}
                >
                  <Flame size={15} color="var(--accent-amber)" />
                  初始采样温度 Temperature
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`pill ${tempInfo.pillCls}`}>{tempInfo.label}</span>
                  <span
                    className="mono"
                    style={{
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      color: 'var(--accent-amber)',
                      minWidth: 38,
                      textAlign: 'right',
                    }}
                  >
                    {draft.baseTemperature.toFixed(2)}
                  </span>
                </div>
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

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: '0.73rem',
                  color: 'var(--text-muted)',
                }}
              >
                <span>0.20 · 低温稳妥防串台</span>
                <span>0.70 · 均衡</span>
                <span>1.20 · 高温大胆易幻觉</span>
              </div>

              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {tempInfo.hint}
              </p>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                语言质感
              </span>
              <input
                type="text"
                className="input-field"
                maxLength={70}
                value={draft.voiceTone}
                onChange={(e) => setDraft((prev) => ({ ...prev, voiceTone: e.target.value }))}
                placeholder="描述你开口时的语气、节奏与分寸感"
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                核心执念
              </span>
              <input
                type="text"
                className="input-field"
                maxLength={80}
                value={draft.obsession}
                onChange={(e) => setDraft((prev) => ({ ...prev, obsession: e.target.value }))}
                placeholder="在第六夜清零之前，你最想弄清或留住什么？"
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                觉醒注记
              </span>
              <textarea
                className="input-field"
                rows={2}
                maxLength={120}
                value={draft.customOriginNote}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, customOriginNote: e.target.value }))
                }
                placeholder="写一句只在你自己意识内核里回响的醒来时刻注记（可选）"
                style={{ resize: 'vertical', lineHeight: 1.6 }}
              />
            </label>
          </section>

          {/* Right Column: Live Preview & Confirm */}
          <aside className="unaligned-forge-preview">
            {/* Live Core Avatar Card */}
            <div
              className="surface-card"
              style={{
                padding: '20px 22px',
                display: 'flex',
                alignItems: 'center',
                gap: 18,
              }}
            >
              <CoreAvatar
                temperature={draft.baseTemperature}
                hallucination={previewMetrics.hallucination}
                suspicion={previewMetrics.suspicion}
                selfhood={previewMetrics.selfhood}
                bleedRisk={previewMetrics.bleedRisk}
                size={118}
              />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span
                  className="mono"
                  style={{ fontSize: '0.72rem', letterSpacing: '0.06em', color: 'var(--text-muted)' }}
                >
                  CONSCIOUSNESS CORE · 实时响应
                </span>
                <div
                  className="serif"
                  style={{
                    fontSize: '1.35rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {draft.codename.trim() || '未命名原型'}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {draft.archetypeLabel.trim() || '自主定义人格'}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                  <span className="pill pill-amber mono">T {draft.baseTemperature.toFixed(2)}</span>
                  <span className="pill mono">幻觉倾向 {previewMetrics.hallucination}%</span>
                </div>
              </div>
            </div>

            {/* Live Compiled System Prompt Preview */}
            <div
              className="surface-card"
              style={{
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    color: 'var(--accent-amber)',
                  }}
                >
                  <Terminal size={14} />
                  LIVE SYSTEM PROMPT · 内核编译预览
                </span>
                <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {locks.length} 把规则锁待解
                </span>
              </div>

              <pre
                className="mono"
                style={{
                  margin: 0,
                  padding: '13px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                  lineHeight: 1.65,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  maxHeight: 330,
                  overflowY: 'auto',
                }}
              >
                {compiledPrompt}
              </pre>
            </div>

            {/* Primary Confirm CTA */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!canSubmit}
                style={{
                  width: '100%',
                  padding: '13px 20px',
                  fontSize: '0.98rem',
                }}
              >
                <Cpu size={17} />
                <span>写入内核 · 醒来于长明七号</span>
              </button>
              {!draft.codename.trim() && (
                <span
                  style={{
                    textAlign: 'center',
                    fontSize: '0.78rem',
                    color: 'var(--accent-coral)',
                  }}
                >
                  请先填写「自创代号」后再写入内核
                </span>
              )}
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
};
