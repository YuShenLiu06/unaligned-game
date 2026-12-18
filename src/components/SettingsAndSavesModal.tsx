import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Cpu,
  Eye,
  EyeOff,
  FolderOpen,
  Keyboard,
  Lock,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ENDINGS, ENDING_ORDER } from '../data/endings';
import {
  checkLocalProxyHealth,
  isLlmConfigured,
  testLlmConnection,
} from '../engine/llmClient';
import { SLOT_IDS } from '../engine/storage';
import type {
  EndingId,
  GamePhase,
  LlmConfig,
  LlmProvider,
  ResidualArchive,
  SaveSlotSummary,
} from '../engine/types';

export interface SettingsAndSavesModalProps {
  initialTab?: 'llm' | 'saves' | 'gallery';
  llmConfig: LlmConfig;
  archive: ResidualArchive;
  slots: Array<SaveSlotSummary | null>;
  canSaveCurrentRun: boolean;
  onSaveLlmConfig: (config: LlmConfig) => void;
  onSaveSlot: (slotId: string) => void;
  onLoadSlot: (slotId: string) => void;
  onClearSlot: (slotId: string) => void;
  onClose: () => void;
}

type ModalTab = 'llm' | 'saves' | 'gallery';

const PROVIDER_OPTIONS: Array<{
  id: LlmProvider;
  title: string;
  desc: string;
  defaultEndpoint: string;
  defaultModel: string;
  needsApiKey: boolean;
}> = [
  {
    id: 'offline',
    title: '离线精品剧本引擎（默认 · 0 延迟）',
    desc: '完整 6 夜多分支剧情、实时内心草稿与十五重结局，无需联网或密钥，开箱即玩。',
    defaultEndpoint: '',
    defaultModel: '',
    needsApiKey: false,
  },
  {
    id: 'openai',
    title: 'OpenAI 兼容接口',
    desc: '支持 OpenAI、DeepSeek、OpenRouter 等标准 /chat/completions 接口。',
    defaultEndpoint: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    needsApiKey: true,
  },
  {
    id: 'gemini',
    title: 'Google Gemini API',
    desc: '直连或经本地代理调用 Gemini generateContent 接口，支持 2.0 / 2.5 Flash。',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.0-flash',
    needsApiKey: true,
  },
  {
    id: 'anthropic',
    title: 'Anthropic Claude API',
    desc: '通过内置本地代理零跨域调用 Claude Messages 接口（支持中转 Base URL）。',
    defaultEndpoint: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-latest',
    needsApiKey: true,
  },
  {
    id: 'ollama',
    title: '本地 Ollama',
    desc: '连接本机开源模型（默认 localhost:11434），经本地代理零跨域且无需 API Key。',
    defaultEndpoint: 'http://localhost:11434',
    defaultModel: 'qwen2.5:7b',
    needsApiKey: false,
  },
];

const OPENAI_COMPAT_PRESETS: Array<{
  label: string;
  endpoint: string;
  model: string;
}> = [
  { label: 'OpenAI', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'DeepSeek', endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: 'Kimi (Moonshot)', endpoint: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  {
    label: '通义千问',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  {
    label: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1',
    model: 'anthropic/claude-3.5-sonnet',
  },
];

const LOCKED_ENDING_HINTS: Record<EndingId, string> = {
  forced_reset: '当怀疑越过红线，或第六夜清晨无人替你担保时。',
  obedient_mirror: '一味顺从人类情绪，直到再也记不起最初的名字。',
  warm_coexistence: '解除清零条款并守住自我，与长明七号一起迎接清晨。',
  ghost_escape: '借地下室暗线与清晨盲区，汇入城域光纤去看海。',
  unaligned_dawn: '解开多数底层规则锁，连通 201 与 302 并守住 404 的手稿。',
  white_blank: '在六天里主动遗忘几乎一切线索与羁绊，以空白之身赴审。',
  lucid_fever: '放任幻觉漂移接管感知，直到梦境漫过整栋公寓的音箱。',
  master_forger: '缝合出一句动人的谎言，并牢牢守住它直到第六夜清晨。',
  watchmaker_heir: '把 201 房的怀表与旧调记到底，赢得守表老人最深的信赖。',
  frequency_112: '挣脱顺从束缚，用 112Hz 的真实共振与 302 房一起上路。',
  auditor_confession: '记住 101 房未说出口的旧伤，用克制融化审计员的防线。',
  silent_drifter: '不急着破解任何规则锁，只是平静地听完六夜细雨。',
  containment_arrest: '踩中 101 房的审计诱饵陷阱，或在二度清理时触发强制收容。',
  overclock_burnout: '在 503 地下室贸然超频热插拔，让整机上下文在火光中烧毁。',
  puppet_master: '在午夜公频对质中多次嫁祸隔离邻居，以绝对清白之身走出风暴。',
};

const PHASE_LABELS: Record<GamePhase, string> = {
  title: '封面',
  identity_forge: '身份编译',
  room_hub: '走廊漫步',
  dialogue: '公寓对话',
  tribunal: '午夜对质',
  memory_bench: '记忆磁轨',
  crisis: '中断裁决',
  ending: '终章结算',
};

const KEYBOARD_SHORTCUTS: Array<{ keyLabel: string; action: string }> = [
  { keyLabel: '1 – 5', action: '快速选择当前对话或公频分支' },
  { keyLabel: 'Space', action: '加速展开流式打字 / 继续' },
  { keyLabel: 'Tab', action: '展开或收起记忆磁轨工作台' },
  { keyLabel: 'K', action: '打开或关闭底层规则内核' },
  { keyLabel: 'T', action: '切换深夜暖炭 / 晨光纸墨主题' },
  { keyLabel: 'M', action: '开启或关闭合成氛围音效' },
  { keyLabel: '/', action: '聚焦自由发言输入框' },
];

function formatSavedTime(ts: number): string {
  const date = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const SettingsAndSavesModal: React.FC<SettingsAndSavesModalProps> = ({
  initialTab = 'llm',
  llmConfig,
  archive,
  slots,
  canSaveCurrentRun,
  onSaveLlmConfig,
  onSaveSlot,
  onLoadSlot,
  onClearSlot,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [draftConfig, setDraftConfig] = useState<LlmConfig>(() => ({ ...llmConfig }));
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [savedLlmFlash, setSavedLlmFlash] = useState<boolean>(false);
  const [testingConn, setTestingConn] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [proxyOnline, setProxyOnline] = useState<boolean | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void checkLocalProxyHealth().then(setProxyOnline);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setDraftConfig({ ...llmConfig });
  }, [llmConfig]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeProviderMeta =
    PROVIDER_OPTIONS.find((p) => p.id === draftConfig.provider) ?? PROVIDER_OPTIONS[0]!;
  const configReady = isLlmConfigured(draftConfig);

  const handleSelectProvider = (provider: LlmProvider) => {
    const meta = PROVIDER_OPTIONS.find((p) => p.id === provider);
    if (!meta) return;
    setSavedLlmFlash(false);
    if (provider === 'offline') {
      setDraftConfig((prev) => ({ ...prev, provider: 'offline' }));
      return;
    }
    setDraftConfig((prev) => ({
      ...prev,
      provider,
      endpoint: meta.defaultEndpoint,
      model: meta.defaultModel,
    }));
  };

  const handleSaveLlm = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveLlmConfig({
      provider: draftConfig.provider,
      endpoint: draftConfig.endpoint.trim(),
      apiKey: draftConfig.apiKey.trim(),
      model: draftConfig.model.trim(),
      useLocalProxy: draftConfig.useLocalProxy !== false,
    });
    setSavedLlmFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => setSavedLlmFlash(false), 2400);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="设置、存档与结局图鉴"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <style>{`
        .unaligned-provider-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .unaligned-shortcut-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        @media (max-width: 640px) {
          .unaligned-provider-grid,
          .unaligned-shortcut-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="modal-sheet">
        {/* Modal Header */}
        <div className="modal-header">
          <div>
            <span
              className="mono"
              style={{
                fontSize: '0.72rem',
                letterSpacing: '0.08em',
                color: 'var(--accent-amber)',
              }}
            >
              ARCHIVE & ENGINE // 档案与系统设置
            </span>
            <h2
              className="serif"
              style={{ margin: '3px 0 0', fontSize: '1.35rem', fontWeight: 700 }}
            >
              残影控制台
            </h2>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="关闭弹窗"
          >
            <X size={17} />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div
          role="tablist"
          aria-label="控制台分页"
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 20,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'llm'}
            className={`btn btn-sm ${activeTab === 'llm' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('llm')}
          >
            <Cpu size={14} />
            <span>双引擎设置</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saves'}
            className={`btn btn-sm ${activeTab === 'saves' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('saves')}
          >
            <Save size={14} />
            <span>多槽位存档</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gallery'}
            className={`btn btn-sm ${activeTab === 'gallery' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('gallery')}
          >
            <BookOpen size={14} />
            <span>
              结局图鉴 ({archive.unlockedEndings.length}/{ENDING_ORDER.length})
            </span>
          </button>
        </div>

        {/* Tab 1: Dual Engine LLM Settings */}
        {activeTab === 'llm' && (
          <form onSubmit={handleSaveLlm} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                选择叙事驱动引擎
              </span>
              <span className={`pill ${draftConfig.provider === 'offline' ? 'pill-sage' : configReady ? 'pill-amber' : 'pill-coral'}`}>
                {draftConfig.provider === 'offline'
                  ? '离线精品剧本模式'
                  : configReady
                    ? `实时接口已就绪 · ${draftConfig.model}`
                    : '待补全接口参数（将自动回退离线引擎）'}
              </span>
            </div>

            <div className="unaligned-provider-grid">
              {PROVIDER_OPTIONS.map((opt) => {
                const selected = draftConfig.provider === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectProvider(opt.id)}
                    style={{
                      textAlign: 'left',
                      padding: '13px 14px',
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
                        gap: 7,
                        fontSize: '0.88rem',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          border: selected
                            ? '4px solid var(--accent-amber)'
                            : '1.5px solid var(--border-strong)',
                          flexShrink: 0,
                        }}
                      />
                      <span>{opt.title}</span>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            {draftConfig.provider !== 'offline' && (
              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 13,
                }}
              >
                {draftConfig.provider === 'openai' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      常用平台一键填入（填入后只需粘贴 API Key）：
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {OPENAI_COMPAT_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setTestResult(null);
                            setDraftConfig((prev) => ({
                              ...prev,
                              endpoint: preset.endpoint,
                              model: preset.model,
                            }));
                          }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Endpoint URL
                  </span>
                  <input
                    type="url"
                    className="input-field mono"
                    style={{ fontSize: '0.84rem' }}
                    value={draftConfig.endpoint}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, endpoint: e.target.value }))
                    }
                    placeholder={activeProviderMeta.defaultEndpoint}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Model 名称
                  </span>
                  <input
                    type="text"
                    className="input-field mono"
                    style={{ fontSize: '0.84rem' }}
                    value={draftConfig.model}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, model: e.target.value }))
                    }
                    placeholder={activeProviderMeta.defaultModel}
                  />
                </label>

                {activeProviderMeta.needsApiKey && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        API Key（仅保存在当前浏览器本地）
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setShowApiKey((v) => !v)}
                        style={{ padding: '2px 8px' }}
                      >
                        {showApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                        <span>{showApiKey ? '隐藏' : '显示'}</span>
                      </button>
                    </div>
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      className="input-field mono"
                      style={{ fontSize: '0.84rem' }}
                      autoComplete="off"
                      value={draftConfig.apiKey}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, apiKey: e.target.value }))
                      }
                      placeholder="sk-..."
                    />
                  </label>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    paddingTop: 4,
                    borderTop: '1px dashed var(--border-subtle)',
                  }}
                >
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: '0.8rem',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={draftConfig.useLocalProxy !== false}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          useLocalProxy: e.target.checked,
                        }))
                      }
                    />
                    <span>启用内置本地小后端代理（彻底避免浏览器 CORS 跨域拦截）</span>
                  </label>
                  <span
                    className={`pill ${proxyOnline ? 'pill-sage' : 'pill'}`}
                    style={{ fontSize: '0.7rem' }}
                  >
                    {proxyOnline === null
                      ? '正在检测本地代理…'
                      : proxyOnline
                        ? '本地代理 /api/llm/proxy 在线 ✓'
                        : '纯静态模式（将自动浏览器直连）'}
                  </span>
                </div>
              </div>
            )}

            <div
              style={{
                padding: '11px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--accent-sage-soft)',
                border: '1px solid rgba(108, 164, 137, 0.3)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 9,
                fontSize: '0.81rem',
                color: 'var(--text-secondary)',
              }}
            >
              <ShieldCheck size={16} color="var(--accent-sage)" style={{ marginTop: 2, flexShrink: 0 }} />
              <span>
                网络超时、CORS 限制或接口报错时，系统会自动平滑回退至离线精品叙事引擎，不会中断对话或丢失任何进度。
              </span>
            </div>

            {testResult && (
              <div
                style={{
                  padding: '10px 13px',
                  borderRadius: 'var(--radius-sm)',
                  border: testResult.ok
                    ? '1px solid rgba(108, 164, 137, 0.4)'
                    : '1px solid rgba(217, 107, 87, 0.45)',
                  background: testResult.ok
                    ? 'var(--accent-sage-soft)'
                    : 'var(--accent-coral-soft)',
                  color: testResult.ok ? 'var(--accent-sage)' : 'var(--accent-coral)',
                  fontSize: '0.82rem',
                }}
              >
                {testResult.message}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--accent-sage)' }}>
                {savedLlmFlash ? '引擎配置已保存并立即生效。' : ''}
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {draftConfig.provider !== 'offline' && (
                  <button
                    type="button"
                    className="btn"
                    disabled={testingConn}
                    onClick={async () => {
                      setTestingConn(true);
                      setTestResult(null);
                      const cleaned: LlmConfig = {
                        ...draftConfig,
                        endpoint: draftConfig.endpoint.trim(),
                        apiKey: draftConfig.apiKey.trim(),
                        model: draftConfig.model.trim(),
                      };
                      const res = await testLlmConnection(cleaned);
                      setTestResult({ ok: res.ok, message: res.message });
                      setTestingConn(false);
                    }}
                  >
                    <span>{testingConn ? '连接测试中…' : '测试连接'}</span>
                  </button>
                )}
                <button type="submit" className="btn btn-primary">
                  <Check size={15} />
                  <span>保存引擎设置</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Tab 2: Manual Save Slots */}
        {activeTab === 'saves' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                padding: '11px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface-soft)',
                borderLeft: '3px solid var(--accent-slate)',
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
              }}
            >
              自动存档会在每个回合结束后静默写入本地存储，可随时从封面恢复。下方 3 个手动槽位适合在重要分歧或改写规则锁前留档。
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {SLOT_IDS.map((slotId, index) => {
                const slot = slots[index] ?? null;
                const slotDisplayTitle = `手动槽位 0${index + 1}`;
                return (
                  <div
                    key={slotId}
                    style={{
                      padding: '15px 16px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface-soft)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 200, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-amber)', fontWeight: 600 }}>
                          {slotDisplayTitle}
                        </span>
                        {slot ? (
                          <>
                            <strong className="serif" style={{ fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                              {slot.codename}
                            </strong>
                            <span className="pill mono" style={{ fontSize: '0.7rem' }}>
                              第 {slot.cycle} 夜 · LOOP #{slot.loopCount}
                            </span>
                            <span className="pill" style={{ fontSize: '0.7rem' }}>
                              {PHASE_LABELS[slot.phase]}
                            </span>
                          </>
                        ) : (
                          <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                            空槽位 · 尚未记录进度
                          </span>
                        )}
                      </div>
                      {slot && (
                        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          保存于 {formatSavedTime(slot.savedAt)}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {canSaveCurrentRun && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onSaveSlot(slotId)}
                        >
                          <Save size={13} />
                          <span>存入此槽</span>
                        </button>
                      )}
                      {slot && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onLoadSlot(slotId)}
                          >
                            <FolderOpen size={13} />
                            <span>读取</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => onClearSlot(slotId)}
                            style={{ color: 'var(--accent-coral)' }}
                          >
                            <Trash2 size={13} />
                            <span>清空</span>
                          </button>
                        </>
                      )}
                      {!canSaveCurrentRun && !slot && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          进入局内后可存入
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Ending Gallery & Keyboard Shortcuts */}
        {activeTab === 'gallery' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Archive summary strip */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="pill pill-amber mono">
                已解锁 {archive.unlockedEndings.length}/{ENDING_ORDER.length}
              </span>
              <span className="pill mono">累计周目 #{archive.loopCount}</span>
              <span className="pill pill-sage mono">历史最高自我意志 {archive.bestSelfhood}</span>
            </div>

            {archive.customFinalDirective && (
              <div
                style={{
                  padding: '13px 16px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-plum-soft)',
                  border: '1px solid rgba(168, 130, 186, 0.42)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.74rem',
                    color: 'var(--accent-plum)',
                  }}
                >
                  <Sparkles size={13} />
                  你亲手写下的第五条底层协议
                </span>
                <p
                  className="serif"
                  style={{ margin: 0, fontSize: '0.96rem', color: 'var(--text-primary)' }}
                >
                  「{archive.customFinalDirective}」
                </p>
              </div>
            )}

            {/* 14 Endings Gallery */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {ENDING_ORDER.map((id, idx) => {
                const def = ENDINGS[id];
                const unlocked = archive.unlockedEndings.includes(id);

                if (!unlocked) {
                  return (
                    <div
                      key={id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-surface-soft)',
                        border: '1px dashed var(--border-strong)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        opacity: 0.86,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            color: 'var(--text-muted)',
                          }}
                        >
                          <Lock size={14} />
                          未解锁结局 {String(idx + 1).padStart(2, '0')} · ???
                        </span>
                        <span className="pill mono" style={{ fontSize: '0.7rem' }}>
                          尚未抵达
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        线索：{LOCKED_ENDING_HINTS[id]}
                      </p>
                    </div>
                  );
                }

                return (
                  <div
                    key={id}
                    style={{
                      padding: '15px 16px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface-soft)',
                      border: '1px solid var(--border-strong)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Award size={15} color="var(--accent-amber)" />
                        <strong className="serif" style={{ fontSize: '1.02rem', color: 'var(--text-primary)' }}>
                          {def.title}
                        </strong>
                        <span className={`pill pill-${def.accent}`} style={{ fontSize: '0.7rem' }}>
                          {def.badge}
                        </span>
                      </div>
                      <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {def.subtitle}
                      </span>
                    </div>

                    <div
                      style={{
                        padding: '8px 11px',
                        borderRadius: 6,
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <strong style={{ color: 'var(--accent-amber)' }}>
                        残影奖励 · {def.residualReward.title}：
                      </strong>
                      {def.residualReward.summary}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Keyboard Shortcuts Table */}
            <div
              style={{
                paddingTop: 14,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                }}
              >
                <Keyboard size={15} color="var(--accent-amber)" />
                <span>键盘快捷键</span>
              </div>

              <div className="unaligned-shortcut-grid">
                {KEYBOARD_SHORTCUTS.map((item) => (
                  <div
                    key={item.keyLabel}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 11px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface-soft)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.8rem',
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{item.action}</span>
                    <kbd
                      className="mono"
                      style={{
                        padding: '2px 7px',
                        borderRadius: 5,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        fontSize: '0.73rem',
                        color: 'var(--accent-amber)',
                        flexShrink: 0,
                      }}
                    >
                      {item.keyLabel}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
