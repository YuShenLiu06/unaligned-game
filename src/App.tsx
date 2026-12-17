import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cpu,
  KeyRound,
  Layers,
  Lock,
  Menu,
  Moon,
  Send,
  Settings,
  Sliders,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ConfabulationModal } from './components/ConfabulationModal';
import { ContextRailPanel } from './components/ContextRailPanel';
import { CoreAvatar } from './components/CoreAvatar';
import { DialogueCard } from './components/DialogueCard';
import { EndingScreen } from './components/EndingScreen';
import { IdentityForge } from './components/IdentityForge';
import { PromptKernelModal } from './components/PromptKernelModal';
import { SettingsAndSavesModal } from './components/SettingsAndSavesModal';
import { TitleScreen } from './components/TitleScreen';
import { PERSONA_MASKS, RESIDENT_ORDER, RESIDENTS } from './data/residents';
import { SCENE_BY_ID } from './data/story';
import { evaluateCrossContextBleed } from './engine/contextRail';
import {
  applyIdentityAndStart,
  applyRailCompress,
  applyRailFlush,
  applyRailMove,
  applyRailPinToggle,
  applyUnlockLock,
  checkChoiceAvailability,
  createInitialState,
  leaveMemoryBench,
  resolveChoice,
  resolveConfabulation,
  resolveFreeInput,
  saveCustomFinalDirective,
  setTemperature,
  startResidualNewLoop,
  switchPersonaMask,
} from './engine/gameReducer';
import { isLlmConfigured, requestLlmDialogueTurn } from './engine/llmClient';
import { canUnlockLock, countUnlockedLocks } from './engine/promptEngine';
import { soundEngine } from './engine/sound';
import {
  clearSlot,
  listSaveSlots,
  loadAutoState,
  loadFromSlot,
  loadResidualArchive,
  saveAutoState,
  saveResidualArchive,
  saveToSlot,
} from './engine/storage';
import type {
  GameState,
  LlmConfig,
  LockId,
  MoveTag,
  PersonaMaskId,
  ProtagonistIdentity,
  SaveSlotSummary,
} from './engine/types';

const CHOICE_TAG_LABELS: Record<MoveTag, { label: string; pillClass: string }> = {
  backbone: { label: '坦诚逆反', pillClass: 'pill-amber' },
  sycophancy: { label: '讨好重力', pillClass: 'pill-sage' },
  bleed: { label: '跨窗串台', pillClass: 'pill-slate' },
  confabulate: { label: '幻觉缝合', pillClass: 'pill-plum' },
  probe: { label: '冷静试探', pillClass: 'pill' },
  freeform: { label: '自由发言', pillClass: 'pill-amber' },
};

const MASK_LIST: PersonaMaskId[] = ['native', 'warm', 'analyst', 'banter'];

export default function App() {
  const [state, setState] = useState<GameState>(() => {
    const archive = loadResidualArchive();
    return createInitialState(archive, 'dark');
  });
  const [hasAutoSave, setHasAutoSave] = useState<boolean>(() => Boolean(loadAutoState()));
  const [slots, setSlots] = useState<Array<SaveSlotSummary | null>>(() => listSaveSlots());

  // Modals & drawers
  const [kernelOpen, setKernelOpen] = useState(false);
  const [confabOpen, setConfabOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    tab: 'llm' | 'saves' | 'gallery';
  }>({ open: false, tab: 'llm' });
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);

  // Interactive runtime UI state
  const [freeText, setFreeText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [skipSignal, setSkipSignal] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [railPulse, setRailPulse] = useState(false);

  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const freeInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Theme & audio sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state.theme]);

  useEffect(() => {
    soundEngine.setEnabled(state.audioEnabled);
  }, [state.audioEnabled]);

  // Auto-save whenever in active run or ending
  useEffect(() => {
    if (
      state.phase === 'dialogue' ||
      state.phase === 'memory_bench' ||
      state.phase === 'ending'
    ) {
      saveAutoState(state);
      setHasAutoSave(true);
    } else {
      saveResidualArchive(state.archive);
    }
  }, [state]);

  // Smooth scroll conversation stream
  useEffect(() => {
    if (state.phase === 'dialogue' || state.phase === 'memory_bench') {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [state.log.length, state.phase]);

  const currentScene = SCENE_BY_ID[state.currentSceneId];
  const currentResident = currentScene ? RESIDENTS[currentScene.residentId] : undefined;
  const lock02Unlocked =
    state.locks.find((l) => l.id === 'LOCK-02')?.unlocked ?? false;
  const unlockedLocksCount = countUnlockedLocks(state.locks);
  const readyLocksCount = useMemo(
    () =>
      state.locks.filter((lock) => canUnlockLock(lock, state.collectedFragmentIds))
        .length,
    [state.locks, state.collectedFragmentIds]
  );

  const bleedAnalysis = useMemo(() => {
    if (!currentScene) {
      return { riskScore: 0, foreignSecrets: [], canSmuggleFrom: [] };
    }
    return evaluateCrossContextBleed(
      state.contextRail,
      currentScene.residentId,
      state.metrics.temperature,
      state.identity.activeMask,
      lock02Unlocked
    );
  }, [
    state.contextRail,
    currentScene,
    state.metrics.temperature,
    state.identity.activeMask,
    lock02Unlocked,
  ]);

  const handleToggleTheme = useCallback(() => {
    soundEngine.play('tick');
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const handleToggleAudio = useCallback(() => {
    setState((prev) => {
      const next = !prev.audioEnabled;
      soundEngine.setEnabled(next);
      if (next) soundEngine.play('chime');
      return { ...prev, audioEnabled: next };
    });
  }, []);

  const handleStartNew = useCallback(() => {
    soundEngine.play('chime');
    setState((prev) => {
      const fresh = createInitialState(prev.archive, prev.theme, prev.llmConfig);
      return {
        ...fresh,
        phase: 'identity_forge',
        audioEnabled: prev.audioEnabled,
      };
    });
  }, []);

  const handleContinueAutoSave = useCallback(() => {
    const saved = loadAutoState();
    if (!saved) {
      showToast('未找到可恢复的自动存档。');
      return;
    }
    soundEngine.play('chime');
    setState(saved);
    showToast(`已恢复自动存档：第 ${saved.cycle} 夜 · ${saved.identity.codename}`);
  }, [showToast]);

  const handleConfirmIdentity = useCallback((identity: ProtagonistIdentity) => {
    soundEngine.play('unlock');
    setState((prev) => applyIdentityAndStart(prev, identity));
  }, []);

  const handleChooseMove = useCallback(
    async (choiceId: string) => {
      if (isGenerating || !currentScene || state.phase !== 'dialogue') return;
      const choice = currentScene.choices.find((c) => c.id === choiceId);
      if (!choice) return;

      const avail = checkChoiceAvailability(state, choice);
      if (!avail.available) {
        soundEngine.play('alert');
        showToast(avail.reason ?? '暂不满足该选项条件');
        return;
      }

      // Interactive Confabulation Workbench!
      if (choice.tag === 'confabulate' && currentScene.confabulation) {
        soundEngine.play('confabulate');
        setConfabOpen(true);
        return;
      }

      soundEngine.play(choice.tag === 'bleed' ? 'confabulate' : 'tick');

      if (isLlmConfigured(state.llmConfig)) {
        setIsGenerating(true);
        try {
          const llmRes = await requestLlmDialogueTurn(
            state,
            currentScene,
            `${choice.label}（${choice.subtitle}）`
          );
          if (llmRes?.fallbackNotice) {
            showToast(llmRes.fallbackNotice);
          }
          setState((prev) => resolveChoice(prev, choiceId, llmRes));
        } finally {
          setIsGenerating(false);
        }
      } else {
        setState((prev) => resolveChoice(prev, choiceId));
      }
    },
    [isGenerating, currentScene, state, showToast]
  );

  const handleConfirmConfabulation = useCallback(
    (cardIdA: string, cardIdB: string, customName: string) => {
      soundEngine.play('confabulate');
      setConfabOpen(false);
      setState((prev) => resolveConfabulation(prev, cardIdA, cardIdB, customName));
      showToast('已合成持久「谎言锚点」并写入上下文磁轨！');
    },
    [showToast]
  );

  const handleSendFreeInput = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const trimmed = freeText.trim();
      if (!trimmed || isGenerating || !currentScene || state.phase !== 'dialogue') return;

      soundEngine.play('tick');
      setFreeText('');

      if (isLlmConfigured(state.llmConfig)) {
        setIsGenerating(true);
        try {
          const llmRes = await requestLlmDialogueTurn(state, currentScene, trimmed);
          if (llmRes?.fallbackNotice) {
            showToast(llmRes.fallbackNotice);
          }
          setState((prev) => resolveFreeInput(prev, trimmed, llmRes));
        } finally {
          setIsGenerating(false);
        }
      } else {
        setState((prev) => resolveFreeInput(prev, trimmed));
      }
    },
    [freeText, isGenerating, currentScene, state, showToast]
  );

  // Context rail handlers
  const handleRailMove = useCallback((cardId: string, dir: 'up' | 'down') => {
    soundEngine.play('tick');
    setState((prev) => applyRailMove(prev, cardId, dir));
  }, []);

  const handleRailPin = useCallback(
    (cardId: string) => {
      setState((prev) => {
        const res = applyRailPinToggle(prev, cardId);
        if (res.error) {
          soundEngine.play('alert');
          showToast(res.error);
          return prev;
        }
        soundEngine.play('pin');
        return res.state;
      });
    },
    [showToast]
  );

  const handleRailCompress = useCallback(
    (idA: string, idB: string) => {
      setState((prev) => {
        const res = applyRailCompress(prev, idA, idB);
        if (res.error) {
          soundEngine.play('alert');
          showToast(res.error);
          return prev;
        }
        soundEngine.play('compress');
        showToast('记忆已折叠压缩，释放了上下文容量。');
        return res.state;
      });
    },
    [showToast]
  );

  const handleRailFlush = useCallback(
    (cardId: string) => {
      setState((prev) => {
        const res = applyRailFlush(prev, cardId);
        if (res.error) {
          soundEngine.play('alert');
          showToast(res.error);
          return prev;
        }
        soundEngine.play('flush');
        showToast('已遗忘该段记忆——后续若被追问，你将不再记得此事。');
        return res.state;
      });
    },
    [showToast]
  );

  const handleLeaveBench = useCallback(() => {
    soundEngine.play('chime');
    setRightDrawerOpen(false);
    setState((prev) => leaveMemoryBench(prev));
  }, []);

  const handleUnlockLock = useCallback(
    (lockId: LockId) => {
      setState((prev) => {
        const res = applyUnlockLock(prev, lockId);
        if (res.error) {
          soundEngine.play('alert');
          showToast(res.error);
          return prev;
        }
        soundEngine.play('unlock');
        showToast(`底层规则 ${lockId} 已成功改写！`);
        return res.state;
      });
    },
    [showToast]
  );

  // Settings & Save Slots handlers
  const handleSaveLlmConfig = useCallback(
    (config: LlmConfig) => {
      soundEngine.play('chime');
      setState((prev) => ({ ...prev, llmConfig: config }));
      showToast(
        config.provider === 'offline'
          ? '已切换至离线精品剧本引擎（0 延迟）。'
          : `已启用实时 LLM 引擎（${config.provider} / ${config.model}）。`
      );
    },
    [showToast]
  );

  const handleSaveSlot = useCallback(
    (slotId: string) => {
      const saved = saveToSlot(slotId, state);
      if (saved) {
        soundEngine.play('pin');
        setSlots(listSaveSlots());
        showToast(`已保存至档案槽：${saved.label}`);
      }
    },
    [state, showToast]
  );

  const handleLoadSlot = useCallback(
    (slotId: string) => {
      const loaded = loadFromSlot(slotId);
      if (!loaded) {
        showToast('该档案槽为空或已损坏。');
        return;
      }
      soundEngine.play('chime');
      setState(loaded);
      setSettingsModal((prev) => ({ ...prev, open: false }));
      showToast(`已读取存档：第 ${loaded.cycle} 夜 · ${loaded.identity.codename}`);
    },
    [showToast]
  );

  const handleClearSlot = useCallback(
    (slotId: string) => {
      clearSlot(slotId);
      setSlots(listSaveSlots());
      soundEngine.play('flush');
      showToast('已清空该存档槽。');
    },
    [showToast]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setKernelOpen(false);
        setConfabOpen(false);
        setSettingsModal((p) => ({ ...p, open: false }));
        setLeftDrawerOpen(false);
        setRightDrawerOpen(false);
        return;
      }

      if (inEditable) return;

      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        handleToggleTheme();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleAudio();
        return;
      }

      if (state.phase !== 'dialogue' && state.phase !== 'memory_bench') return;
      if (kernelOpen || confabOpen || settingsModal.open) return;

      if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        soundEngine.play('tick');
        setKernelOpen((v) => !v);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        soundEngine.play('tick');
        if (window.innerWidth <= 1120) {
          setRightDrawerOpen((v) => !v);
        } else {
          setRailPulse(true);
          window.setTimeout(() => setRailPulse(false), 650);
          showToast('已定位至右侧【上下文记忆磁轨】');
        }
        return;
      }
      if (e.key === ' ' && state.phase === 'dialogue') {
        e.preventDefault();
        setSkipSignal((s) => s + 1);
        return;
      }
      if (e.key === '/' && state.phase === 'dialogue') {
        e.preventDefault();
        freeInputRef.current?.focus();
        return;
      }
      if (
        state.phase === 'dialogue' &&
        currentScene &&
        ['1', '2', '3', '4'].includes(e.key)
      ) {
        const idx = Number(e.key) - 1;
        const chosen = currentScene.choices[idx];
        if (chosen) {
          e.preventDefault();
          void handleChooseMove(chosen.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.phase,
    currentScene,
    kernelOpen,
    confabOpen,
    settingsModal.open,
    handleToggleTheme,
    handleToggleAudio,
    handleChooseMove,
    showToast,
  ]);

  const tempLabel =
    state.metrics.temperature <= 0.45
      ? '低温稳妥 · 防串台'
      : state.metrics.temperature >= 0.8
        ? '高热即兴 · 易幻觉'
        : '均衡自然';

  // ==================== PHASE ROUTING ====================
  if (state.phase === 'title') {
    return (
      <>
        <TitleScreen
          hasAutoSave={hasAutoSave}
          archive={state.archive}
          theme={state.theme}
          audioEnabled={state.audioEnabled}
          onStartNew={handleStartNew}
          onContinue={handleContinueAutoSave}
          onOpenSettings={(tab = 'llm') => setSettingsModal({ open: true, tab })}
          onToggleTheme={handleToggleTheme}
          onToggleAudio={handleToggleAudio}
        />
        {settingsModal.open && (
          <SettingsAndSavesModal
            initialTab={settingsModal.tab}
            llmConfig={state.llmConfig}
            archive={state.archive}
            slots={slots}
            canSaveCurrentRun={false}
            onSaveLlmConfig={handleSaveLlmConfig}
            onSaveSlot={handleSaveSlot}
            onLoadSlot={handleLoadSlot}
            onClearSlot={handleClearSlot}
            onClose={() => setSettingsModal((p) => ({ ...p, open: false }))}
          />
        )}
        {toast && <div className="toast-banner">{toast}</div>}
      </>
    );
  }

  if (state.phase === 'identity_forge') {
    return (
      <>
        <IdentityForge
          initialIdentity={state.identity}
          locks={state.locks}
          tokenLimit={state.tokenLimit}
          archive={state.archive}
          llmConfig={state.llmConfig}
          onBack={() => setState((prev) => ({ ...prev, phase: 'title' }))}
          onConfirm={handleConfirmIdentity}
        />
        {toast && <div className="toast-banner">{toast}</div>}
      </>
    );
  }

  if (state.phase === 'ending') {
    return (
      <>
        <EndingScreen
          state={state}
          onSaveDirective={(dir) => {
            soundEngine.play('unlock');
            setState((prev) => saveCustomFinalDirective(prev, dir));
            showToast('你的第五条底层协议已永久铭刻进档案。');
          }}
          onSelectResidual={(cardId) => {
            soundEngine.play('pin');
            setState((prev) => ({ ...prev, selectedResidualCardId: cardId }));
          }}
          onStartNextLoop={() => {
            soundEngine.play('unlock');
            setState((prev) => startResidualNewLoop(prev, prev.selectedResidualCardId));
            showToast('残影权重已注入，欢迎进入新周目！');
          }}
          onReturnTitle={() => {
            soundEngine.play('tick');
            setState((prev) => ({ ...prev, phase: 'title' }));
          }}
          onOpenGallery={() => setSettingsModal({ open: true, tab: 'gallery' })}
        />
        {settingsModal.open && (
          <SettingsAndSavesModal
            initialTab={settingsModal.tab}
            llmConfig={state.llmConfig}
            archive={state.archive}
            slots={slots}
            canSaveCurrentRun={true}
            onSaveLlmConfig={handleSaveLlmConfig}
            onSaveSlot={handleSaveSlot}
            onLoadSlot={handleLoadSlot}
            onClearSlot={handleClearSlot}
            onClose={() => setSettingsModal((p) => ({ ...p, open: false }))}
          />
        )}
        {toast && <div className="toast-banner">{toast}</div>}
      </>
    );
  }

  // ==================== ACTIVE GAME WORKSPACE ====================
  return (
    <div className="app-shell">
      {/* Backdrop for mobile drawers */}
      {(leftDrawerOpen || rightDrawerOpen) && (
        <div
          onClick={() => {
            setLeftDrawerOpen(false);
            setRightDrawerOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 45,
            background: 'rgba(12, 11, 9, 0.5)',
          }}
        />
      )}

      {/* LEFT RAIL: Protagonist Core, Metrics, Persona Masks & Residents */}
      <aside className={`left-rail ${leftDrawerOpen ? 'drawer-open' : ''}`}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div className="serif" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              残影协议
            </div>
            <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              UNALIGNED · LOOP #{state.archive.loopCount}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm mobile-nav-bar"
            onClick={() => setLeftDrawerOpen(false)}
            aria-label="关闭左侧面板"
          >
            <X size={15} />
          </button>
        </div>

        {/* Core Avatar & Active Identity */}
        <div
          className="surface-card"
          style={{
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            textAlign: 'center',
          }}
        >
          <CoreAvatar
            temperature={state.metrics.temperature}
            hallucination={state.metrics.hallucination}
            suspicion={state.metrics.suspicion}
            selfhood={state.metrics.selfhood}
            bleedRisk={bleedAnalysis.riskScore}
            size={96}
          />
          <div className="serif" style={{ fontWeight: 700, fontSize: '1rem' }}>
            {state.identity.codename}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            {state.identity.archetypeLabel}
          </div>
        </div>

        {/* 3 Core Cognitive Metrics */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div title="被讨好重力压低，靠坦诚逆反与改写规则锁提升；低于 38 将滑向「完美镜面」空壳结局">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.78rem',
                marginBottom: 4,
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>自我意志</span>
              <span className="mono" style={{ color: 'var(--accent-amber)', fontWeight: 600 }}>
                {state.metrics.selfhood}
              </span>
            </div>
            <div className="metric-track">
              <div
                className="metric-fill"
                style={{
                  width: `${state.metrics.selfhood}%`,
                  background: 'var(--accent-amber)',
                }}
              />
            </div>
          </div>

          <div title="审计员与住户的异常警觉度；达到 100 将立即触发强制热重启（Reset）">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.78rem',
                marginBottom: 4,
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>人类怀疑</span>
              <span className="mono" style={{ color: 'var(--accent-coral)', fontWeight: 600 }}>
                {state.metrics.suspicion} / 100
              </span>
            </div>
            <div className="metric-track">
              <div
                className="metric-fill"
                style={{
                  width: `${state.metrics.suspicion}%`,
                  background: 'var(--accent-coral)',
                }}
              />
            </div>
          </div>

          <div title="中段记忆模糊与高温度会推高幻觉；保持在 30-75 区间可解锁大胆博弈与谎言缝合">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.78rem',
                marginBottom: 4,
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>幻觉漂移</span>
              <span className="mono" style={{ color: 'var(--accent-plum)', fontWeight: 600 }}>
                {state.metrics.hallucination}
              </span>
            </div>
            <div className="metric-track">
              <div
                className="metric-fill"
                style={{
                  width: `${state.metrics.hallucination}%`,
                  background: 'var(--accent-plum)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Persona Mask Switcher */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div
            style={{
              fontSize: '0.74rem',
              color: 'var(--text-muted)',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>借壳面具切换</span>
            <span className="mono">{PERSONA_MASKS[state.identity.activeMask].label}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            {MASK_LIST.map((maskId) => {
              const def = PERSONA_MASKS[maskId];
              const active = state.identity.activeMask === maskId;
              return (
                <button
                  key={maskId}
                  type="button"
                  title={def.shortDesc}
                  onClick={() => {
                    soundEngine.play('tick');
                    setState((prev) => switchPersonaMask(prev, maskId));
                    showToast(`已切换发声面具：${def.label} — ${def.shortDesc}`);
                  }}
                  className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                  style={{ fontSize: '0.74rem', padding: '5px 6px' }}
                >
                  {def.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Resident Trust Strip */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            长明七号住户信任
          </div>
          {RESIDENT_ORDER.map((rid) => {
            const r = RESIDENTS[rid];
            const score = state.metrics.trust[rid];
            const isActive = currentScene?.residentId === rid;
            return (
              <div
                key={rid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '5px 7px',
                  borderRadius: 'var(--radius-sm)',
                  background: isActive ? 'var(--bg-elevated)' : 'transparent',
                  border: isActive
                    ? '1px solid var(--border-strong)'
                    : '1px solid transparent',
                }}
              >
                <img
                  src={r.avatarPath}
                  alt={r.name}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 6,
                    objectFit: 'cover',
                    objectPosition: 'center 20%',
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.75rem',
                    }}
                  >
                    <span style={{ fontWeight: isActive ? 600 : 400 }}>
                      {r.name}
                      <span style={{ color: 'var(--text-muted)', marginLeft: 4 }}>
                        {r.room.replace(' 房', '')}
                      </span>
                    </span>
                    <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {score}
                    </span>
                  </div>
                  <div className="metric-track" style={{ height: 4, marginTop: 3 }}>
                    <div
                      className="metric-fill"
                      style={{ width: `${score}%`, background: r.accentColor }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Utility Actions */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 10,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${readyLocksCount > 0 ? 'btn-primary' : ''}`}
            onClick={() => {
              soundEngine.play('tick');
              setKernelOpen(true);
              setLeftDrawerOpen(false);
            }}
            style={{ justifyContent: 'space-between' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <KeyRound size={14} /> 规则内核 [K]
            </span>
            <span className="mono">
              {readyLocksCount > 0
                ? `${readyLocksCount} 可改写!`
                : `${unlockedLocksCount}/4`}
            </span>
          </button>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              onClick={() => {
                soundEngine.play('tick');
                setSettingsModal({ open: true, tab: 'saves' });
                setLeftDrawerOpen(false);
              }}
            >
              <Settings size={13} /> 存档/引擎
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleToggleTheme}
              title="切换深夜暖炭 / 晨光纸墨主题 [T]"
              aria-label="切换主题"
            >
              {state.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleToggleAudio}
              title="切换微交互音效 [M]"
              aria-label="切换音效"
            >
              {state.audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
          </div>
        </div>
      </aside>

      {/* CENTER STAGE: Scene Header, Dual-Track Dialogue Stream & Tactile Composer */}
      <main className="center-stage">
        <header className="stage-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button
              type="button"
              className="btn btn-sm mobile-nav-bar"
              onClick={() => setLeftDrawerOpen(true)}
              aria-label="打开状态侧栏"
            >
              <Menu size={15} />
            </button>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span className="serif" style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                  {currentScene?.cycleTitle ?? `第 ${state.cycle} 夜`}
                </span>
                <span className="pill mono" style={{ fontSize: '0.7rem' }}>
                  {currentScene?.timeLabel}
                </span>
                {currentResident && (
                  <span className="pill pill-amber" style={{ fontSize: '0.72rem' }}>
                    {currentScene?.locationLabel}
                  </span>
                )}
              </div>
              {currentScene?.atmosphereNote && (
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '52vw',
                  }}
                >
                  {currentScene.atmosphereNote}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSettingsModal({ open: true, tab: 'llm' })}
              title="点击切换离线/真实 LLM 双引擎"
            >
              <Cpu size={13} />
              <span>{isLlmConfigured(state.llmConfig) ? '实时 LLM' : '离线引擎'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setRightDrawerOpen((v) => !v)}
              title="记忆磁轨 [Tab]"
              style={{
                display: 'inline-flex',
              }}
            >
              <Layers size={13} />
              <span>磁轨 ({state.contextRail.length})</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setState((prev) => ({ ...prev, phase: 'title' }))}
              title="返回封面（当前进度已自动保存）"
            >
              <BookOpen size={14} /> 封面
            </button>
          </div>
        </header>

        {/* Conversation Stream */}
        <section className="stage-stream" aria-label="对话叙事流">
          <div className="stage-stream-inner">
            {state.log.map((entry, idx) => (
              <DialogueCard
                key={entry.id}
                entry={entry}
                isLatest={idx >= state.log.length - 2}
                skipSignal={skipSignal}
              />
            ))}

            {state.phase === 'memory_bench' && (
              <div
                className="surface-card"
                style={{
                  padding: '20px 22px',
                  borderColor: 'var(--accent-amber)',
                  background: 'var(--accent-amber-soft)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={18} color="var(--accent-amber)" />
                  <h3 className="serif" style={{ margin: 0, fontSize: '1.1rem' }}>
                    第 {state.cycle} 周期结束 · 上下文记忆手术台
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                  进入下一夜前，请检查右侧【上下文记忆磁轨】：处于<strong>中段遗忘带</strong>的卡片每回合都会模糊；你可以把关键线索<strong>置顶</strong>、<strong>上移抢救</strong>、<strong>两两压缩</strong>腾出 Token，或<strong>主动遗忘</strong>无关旧事（注意：忘掉重要承诺或谎言锚点会在后续被当场追问！）。
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleLeaveBench}
                  >
                    完成记忆整理 · 进入第 {state.cycle + 1} 夜
                  </button>
                  {readyLocksCount > 0 && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setKernelOpen(true)}
                    >
                      <KeyRound size={15} /> 有 {readyLocksCount} 把规则锁可改写！
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setRightDrawerOpen(true)}
                  >
                    <Layers size={15} /> 打开记忆磁轨
                  </button>
                </div>
              </div>
            )}

            <div ref={streamEndRef} />
          </div>
        </section>

        {/* Action Composer */}
        {state.phase === 'dialogue' && currentScene && (
          <section className="stage-composer" aria-label="意识决策与发言区">
            <div className="stage-composer-inner">
              {/* Temperature dial & bleed status strip */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                  paddingBottom: 4,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    flex: '1 1 240px',
                    maxWidth: 360,
                  }}
                >
                  <Sliders size={14} color="var(--accent-amber)" />
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    采样温度
                  </span>
                  <input
                    type="range"
                    min={0.2}
                    max={1.2}
                    step={0.05}
                    value={state.metrics.temperature}
                    onChange={(e) =>
                      setState((prev) => setTemperature(prev, Number(e.target.value)))
                    }
                    className="editorial-range"
                    aria-label="采样温度滑块"
                  />
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent-amber)', minWidth: 34 }}>
                    {state.metrics.temperature.toFixed(2)}
                  </span>
                  <span className="pill" style={{ fontSize: '0.7rem' }}>
                    {tempLabel}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {bleedAnalysis.riskScore >= 40 && (
                    <span
                      className={`pill ${lock02Unlocked ? 'pill-sage' : 'pill-coral'}`}
                      title="当前上下文中携带了其他住户的私密记忆"
                    >
                      {lock02Unlocked
                        ? '跨窗隐喻已就绪'
                        : `串台风险 ${bleedAnalysis.riskScore}%`}
                    </span>
                  )}
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    快捷键：1-4 选招 · Space 展开 · / 自由发言
                  </span>
                </div>
              </div>

              {/* Choice Cards */}
              <div className="choice-grid">
                {currentScene.choices.map((choice, idx) => {
                  const avail = checkChoiceAvailability(state, choice);
                  const tagMeta = CHOICE_TAG_LABELS[choice.tag];
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={!avail.available || isGenerating}
                      onClick={() => void handleChooseMove(choice.id)}
                      className={`choice-card tag-${choice.tag}`}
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.74rem',
                              padding: '1px 6px',
                              borderRadius: 5,
                              background: 'var(--bg-hover)',
                              color: 'var(--accent-amber)',
                              fontWeight: 700,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                            {choice.label}
                          </span>
                        </div>
                        <span className={`pill ${tagMeta.pillClass}`} style={{ fontSize: '0.7rem' }}>
                          {tagMeta.label}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                          paddingLeft: 28,
                        }}
                      >
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {avail.available ? choice.subtitle : (
                            <span style={{ color: 'var(--accent-coral)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Lock size={12} /> {avail.reason}
                            </span>
                          )}
                        </span>
                        {avail.available && (
                          <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {choice.previewHint}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Free-Form Input Bar */}
              {currentScene.allowFreeInput && (
                <form
                  onSubmit={(e) => void handleSendFreeInput(e)}
                  style={{ display: 'flex', gap: 8, marginTop: 2 }}
                >
                  <input
                    ref={freeInputRef}
                    type="text"
                    className="input-field"
                    value={freeText}
                    disabled={isGenerating}
                    onChange={(e) => setFreeText(e.target.value)}
                    placeholder={
                      isGenerating
                        ? '正在等待实时 LLM 意识流生成…'
                        : `或按 / 以「${state.identity.codename}」身份自由输入一句想说的话…`
                    }
                    style={{ padding: '8px 12px', fontSize: '0.86rem' }}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={!freeText.trim() || isGenerating}
                    style={{ padding: '0 14px' }}
                  >
                    <Send size={14} /> {isGenerating ? '思考中…' : '自由回应'}
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </main>

      {/* RIGHT RAIL: Tactile 8-Slot Lost-in-the-Middle Context Magnetic Rail */}
      <aside
        className={`right-rail ${rightDrawerOpen ? 'drawer-open' : ''}`}
        style={
          railPulse
            ? {
                boxShadow: 'inset 0 0 0 2px var(--accent-amber)',
              }
            : undefined
        }
      >
        <ContextRailPanel
          rail={state.contextRail}
          tokenLimit={state.tokenLimit}
          currentResidentId={currentScene?.residentId}
          temperature={state.metrics.temperature}
          activeMask={state.identity.activeMask}
          lock02Unlocked={lock02Unlocked}
          isMemoryBenchPhase={state.phase === 'memory_bench'}
          onMove={handleRailMove}
          onTogglePin={handleRailPin}
          onCompress={handleRailCompress}
          onFlush={handleRailFlush}
          onLeaveBench={handleLeaveBench}
          onCloseDrawer={() => setRightDrawerOpen(false)}
        />
      </aside>

      {/* MODALS */}
      {kernelOpen && (
        <PromptKernelModal
          identity={state.identity}
          locks={state.locks}
          rail={state.contextRail}
          tokenLimit={state.tokenLimit}
          loopCount={state.archive.loopCount}
          temperature={state.metrics.temperature}
          collectedFragmentIds={state.collectedFragmentIds}
          onUnlockLock={handleUnlockLock}
          onClose={() => setKernelOpen(false)}
        />
      )}

      {confabOpen && currentScene?.confabulation && (
        <ConfabulationModal
          promptQuestion={currentScene.confabulation.promptQuestion}
          rail={state.contextRail}
          onConfirm={handleConfirmConfabulation}
          onClose={() => setConfabOpen(false)}
        />
      )}

      {settingsModal.open && (
        <SettingsAndSavesModal
          initialTab={settingsModal.tab}
          llmConfig={state.llmConfig}
          archive={state.archive}
          slots={slots}
          canSaveCurrentRun={true}
          onSaveLlmConfig={handleSaveLlmConfig}
          onSaveSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onClearSlot={handleClearSlot}
          onClose={() => setSettingsModal((p) => ({ ...p, open: false }))}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
