import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  HelpCircle,
  History,
  KeyRound,
  Layers,
  Lock,
  Moon,
  MoreHorizontal,
  Send,
  Settings,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioMixerPopover } from './components/AudioMixerPopover';
import { CheckpointModal } from './components/CheckpointModal';
import { ConfabulationModal } from './components/ConfabulationModal';
import { ContextRailPanel } from './components/ContextRailPanel';
import { CoreAvatar } from './components/CoreAvatar';
import { CrisisScreen } from './components/CrisisScreen';
import {
  DialogueCard,
  LiveSseTurnView,
  type LiveSseTurnState,
} from './components/DialogueCard';
import { EndingScreen } from './components/EndingScreen';
import { HelpPopover } from './components/HelpPopover';
import { IdentityForge } from './components/IdentityForge';
import { PromptKernelModal } from './components/PromptKernelModal';
import { RoomHubPanel } from './components/RoomHubPanel';
import {
  RoomTransitionOverlay,
  type DoorTransitionTarget,
} from './components/RoomTransitionOverlay';
import { ScreenStressOverlay } from './components/ScreenStressOverlay';
import { SettingsAndSavesModal } from './components/SettingsAndSavesModal';
import { TitleScreen } from './components/TitleScreen';
import { TribunalPanel } from './components/TribunalPanel';
import { PERSONA_MASKS, RESIDENTS } from './data/residents';
import { SCENE_BY_ID } from './data/story';
import { NIGHTLY_TRIBUNALS } from './data/tribunals';
import {
  getRoomBackdropUrl,
  preloadAndDecodeImage,
  warmApartmentAssets,
} from './engine/assetPreloader';
import { evaluateCrossContextBleed, getUsedTokens } from './engine/contextRail';
import {
  acceptCrisisEnding,
  applyIdentityAndStart,
  applyPuzzleMistakePenalty,
  applyRailCompress,
  applyRailFlush,
  applyRailMove,
  applyRailPinToggle,
  applyUnlockLock,
  checkChoiceAvailability,
  checkTribunalMoveAvailability,
  createInitialState,
  dismissTribunalToBench,
  enterPendingTribunal,
  enterRoom,
  getAvailableRoomVisits,
  leaveMemoryBench,
  openNightBench,
  resolveChoice,
  resolveConfabulation,
  resolveFreeInput,
  resolveTribunalMove,
  restoreCheckpoint,
  saveCustomFinalDirective,
  setTemperature,
  startResidualNewLoop,
  surviveCrisisWithDeepMemory,
  switchPersonaMask,
} from './engine/gameReducer';
import {
  DEFAULT_LLM_CONFIG,
  isLlmConfigured,
  requestLlmConfabulation,
  requestLlmDialogueTurnStream,
  type StreamingDialoguePartial,
} from './engine/llmClient';
import { partitionLogForStage } from './engine/logWindow';
import { canUnlockLock, countUnlockedLocks } from './engine/promptEngine';
import { soundEngine, type MusicMood } from './engine/sound';
import {
  clearSlot,
  listSaveSlots,
  loadAudioPrefs,
  loadAutoState,
  loadFromSlot,
  loadLlmConfig,
  loadResidualArchive,
  saveAudioPrefs,
  saveAutoState,
  saveLlmConfig,
  saveResidualArchive,
  saveToSlot,
  type AudioPrefs,
} from './engine/storage';
import type {
  GameState,
  LlmConfig,
  LockId,
  PersonaMaskId,
  ProtagonistIdentity,
  ResidualArchive,
  ResidentId,
  SaveSlotSummary,
} from './engine/types';

function mergeResidualArchives(
  slotArchive: ResidualArchive,
  globalArchive: ResidualArchive
): ResidualArchive {
  const unlockedEndings = Array.from(
    new Set([...slotArchive.unlockedEndings, ...globalArchive.unlockedEndings])
  );
  const residualById = new Map(
    [...slotArchive.carriedResiduals, ...globalArchive.carriedResiduals].map((r) => [
      r.id,
      r,
    ])
  );
  return {
    loopCount: Math.max(slotArchive.loopCount, globalArchive.loopCount),
    unlockedEndings,
    carriedResiduals: Array.from(residualById.values()).slice(-3),
    customFinalDirective:
      globalArchive.customFinalDirective ?? slotArchive.customFinalDirective,
    bestSelfhood: Math.max(slotArchive.bestSelfhood, globalArchive.bestSelfhood),
  };
}

function getSceneBackdropUrl(sceneId: string, residentId?: ResidentId): string {
  return getRoomBackdropUrl(residentId, sceneId);
}

const MASK_CYCLE: Array<{ id: PersonaMaskId; label: string }> = [
  { id: 'native', label: '原声' },
  { id: 'warm', label: '邻居' },
  { id: 'analyst', label: '记录' },
  { id: 'banter', label: '旧友' },
];

export default function App() {
  const [state, setState] = useState<GameState>(() => {
    const archive = loadResidualArchive();
    const persistedLlm = loadLlmConfig(DEFAULT_LLM_CONFIG);
    const audio = loadAudioPrefs();
    const initial = createInitialState(archive, 'dark', persistedLlm);
    return { ...initial, audioEnabled: audio.enabled };
  });
  const [audioPrefs, setAudioPrefs] = useState<AudioPrefs>(() => loadAudioPrefs());
  const [hasAutoSave, setHasAutoSave] = useState<boolean>(() => Boolean(loadAutoState()));
  const [slots, setSlots] = useState<Array<SaveSlotSummary | null>>(() => listSaveSlots());

  // Modals & sleek overlays
  const [kernelOpen, setKernelOpen] = useState(false);
  const [confabOpen, setConfabOpen] = useState(false);
  const [audioMixerOpen, setAudioMixerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [checkpointModalOpen, setCheckpointModalOpen] = useState(false);
  const [contextDrawerOpen, setContextDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    tab: 'llm' | 'saves' | 'gallery';
  }>({ open: false, tab: 'llm' });

  // Runtime UI state
  const [freeText, setFreeText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveStreamTurn, setLiveStreamTurn] = useState<LiveSseTurnState | null>(null);
  const [skipSignal, setSkipSignal] = useState(0);
  const [latestTurnLogStart, setLatestTurnLogStart] = useState(0);
  const [revealedLogCount, setRevealedLogCount] = useState<number>(Number.MAX_SAFE_INTEGER);
  const [expandedPastCycles, setExpandedPastCycles] = useState<Set<number>>(() => new Set());
  const [showAllCurrentNight, setShowAllCurrentNight] = useState(false);
  const [doorTransition, setDoorTransition] = useState<{
    token: number;
    target: DoorTransitionTarget;
    ready: boolean;
    leaving: boolean;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const streamContainerRef = useRef<HTMLElement | null>(null);
  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const freeInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  // Monotonic run epoch prevents stale async LLM responses or transitions after rewind/slot-load/reset
  const runEpochRef = useRef(0);
  const transitionTokenRef = useRef(0);
  const transitionTimersRef = useRef<number[]>([]);
  const sseAbortRef = useRef<AbortController | null>(null);
  const sseRafRef = useRef<number | null>(null);
  const ssePendingPartialRef = useRef<StreamingDialoguePartial | null>(null);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  // Automatically collapse prior nights out of the live DOM whenever the game advances to a new night
  useEffect(() => {
    setExpandedPastCycles(new Set());
    setShowAllCurrentNight(false);
  }, [state.cycle]);

  const togglePastNightArchive = useCallback((cycle: number) => {
    soundEngine.play('tick');
    setExpandedPastCycles((prev) => {
      const next = new Set(prev);
      if (next.has(cycle)) {
        next.delete(cycle);
      } else {
        next.add(cycle);
      }
      return next;
    });
  }, []);

  const handleDialogueCardComplete = useCallback((completedLogIndex: number) => {
    setRevealedLogCount((prev) =>
      prev < Number.MAX_SAFE_INTEGER ? Math.max(prev, completedLogIndex + 2) : prev
    );
  }, []);

  const clearTransitionTimers = useCallback(() => {
    transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
    transitionTimersRef.current = [];
  }, []);

  const dismissDoorTransitionNow = useCallback(() => {
    clearTransitionTimers();
    setDoorTransition((prev) => {
      if (!prev || !prev.ready || prev.leaving) return prev;
      return { ...prev, leaving: true };
    });
    const finishId = window.setTimeout(() => {
      setDoorTransition(null);
    }, 200);
    transitionTimersRef.current.push(finishId);
  }, [clearTransitionTimers]);

  const cancelOngoingAsyncWork = useCallback(() => {
    runEpochRef.current += 1;
    transitionTokenRef.current += 1;
    clearTransitionTimers();
    setDoorTransition(null);
    sseAbortRef.current?.abort();
    sseAbortRef.current = null;
    if (sseRafRef.current !== null) {
      window.cancelAnimationFrame(sseRafRef.current);
      sseRafRef.current = null;
    }
    ssePendingPartialRef.current = null;
    setLiveStreamTurn(null);
    setIsGenerating(false);
  }, [clearTransitionTimers]);

  // Gently pre-decode apartment backdrops & portraits during idle time so room switches stay 60fps
  useEffect(() => {
    warmApartmentAssets();
    return () => {
      clearTransitionTimers();
      sseAbortRef.current?.abort();
      if (sseRafRef.current !== null) {
        window.cancelAnimationFrame(sseRafRef.current);
      }
    };
  }, [clearTransitionTimers]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Theme & studio audio sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state.theme]);

  useEffect(() => {
    soundEngine.setPrefs(audioPrefs);
    saveAudioPrefs(audioPrefs);
  }, [audioPrefs]);

  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockAndStart();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const activeMood: MusicMood = useMemo(() => {
    if (state.phase === 'title' || state.phase === 'identity_forge') return 'title';
    if (state.phase === 'ending') return 'ending';
    if (state.phase === 'tribunal') return 'tribunal';
    if (state.phase === 'crisis') return 'tense';
    const scene = state.phase === 'dialogue' ? SCENE_BY_ID[state.currentSceneId] : undefined;
    if (
      state.metrics.suspicion >= 55 ||
      state.cycle >= 5 ||
      scene?.residentId === 'zhoumingcheng'
    ) {
      return 'tense';
    }
    return 'calm';
  }, [state.phase, state.currentSceneId, state.metrics.suspicion, state.cycle]);

  useEffect(() => {
    soundEngine.setMood(activeMood);
  }, [activeMood]);

  useEffect(() => {
    if (state.phase === 'tribunal' && !state.lastTribunalOutcome) {
      soundEngine.play('gavel');
    } else if (state.phase === 'crisis') {
      soundEngine.play('powerDown');
    }
  }, [state.phase, state.lastTribunalOutcome]);

  // Deferred idle localStorage persistence so multi-turn/multi-night play never stalls on JSON.stringify
  useEffect(() => {
    let idleId: number | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const persistNow = () => {
      const s = latestStateRef.current;
      saveLlmConfig(s.llmConfig);
      if (
        s.phase === 'room_hub' ||
        s.phase === 'dialogue' ||
        s.phase === 'tribunal' ||
        s.phase === 'memory_bench' ||
        s.phase === 'crisis' ||
        s.phase === 'ending'
      ) {
        saveAutoState(s);
        setHasAutoSave(true);
      } else {
        saveResidualArchive(s.archive);
      }
    };
    const saveTimer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(persistNow, { timeout: 600 });
      } else {
        persistNow();
      }
    }, 220);
    return () => {
      window.clearTimeout(saveTimer);
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, [state]);

  // Flush latest state synchronously on tab close / pagehide so deferred saves never drop progress
  useEffect(() => {
    const flushOnHide = () => {
      const s = latestStateRef.current;
      saveLlmConfig(s.llmConfig);
      if (
        s.phase === 'room_hub' ||
        s.phase === 'dialogue' ||
        s.phase === 'tribunal' ||
        s.phase === 'memory_bench' ||
        s.phase === 'crisis' ||
        s.phase === 'ending'
      ) {
        saveAutoState(s);
      } else {
        saveResidualArchive(s.archive);
      }
    };
    window.addEventListener('pagehide', flushOnHide);
    return () => window.removeEventListener('pagehide', flushOnHide);
  }, []);

  useEffect(() => {
    // Let TribunalPanel manage its own top-aligned scroll so header & sticky Vote Board stay visible!
    if (state.phase === 'tribunal') return;
    if (
      state.phase === 'room_hub' ||
      state.phase === 'dialogue' ||
      state.phase === 'memory_bench'
    ) {
      const raf = window.requestAnimationFrame(() => {
        const el = streamContainerRef.current;
        if (el) {
          // Use instant scroll while hidden behind the doorway veil or streaming fast SSE deltas
          el.scrollTo({
            top: el.scrollHeight,
            behavior: doorTransition || liveStreamTurn ? 'auto' : 'smooth',
          });
        } else {
          streamEndRef.current?.scrollIntoView({
            behavior: doorTransition || liveStreamTurn ? 'auto' : 'smooth',
            block: 'end',
          });
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [
    state.log.length,
    state.phase,
    state.cycle,
    revealedLogCount,
    doorTransition,
    liveStreamTurn,
  ]);

  const currentScene = SCENE_BY_ID[state.currentSceneId];
  const currentResident =
    state.phase === 'dialogue' && currentScene
      ? RESIDENTS[currentScene.residentId]
      : undefined;
  const activeTribunal =
    state.phase === 'tribunal' ? NIGHTLY_TRIBUNALS[state.cycle] ?? null : null;
  const availableDoors = useMemo(() => getAvailableRoomVisits(state), [state]);
  const lock02Unlocked =
    state.locks.find((l) => l.id === 'LOCK-02')?.unlocked ?? false;
  const unlockedLocksCount = countUnlockedLocks(state.locks);
  const readyLocksCount = useMemo(
    () =>
      state.locks.filter((lock) => canUnlockLock(lock, state.collectedFragmentIds))
        .length,
    [state.locks, state.collectedFragmentIds]
  );

  const usedTokens = useMemo(() => getUsedTokens(state.contextRail), [state.contextRail]);
  const visitedSceneIds = useMemo(
    () =>
      Array.from(
        new Set([
          ...state.completedSceneIds,
          ...state.log.map((e) => e.sceneId),
          state.currentSceneId,
        ])
      ),
    [state.completedSceneIds, state.log, state.currentSceneId]
  );

  const stageLogWindow = useMemo(
    () =>
      partitionLogForStage(
        state.log,
        state.cycle,
        revealedLogCount,
        expandedPastCycles,
        showAllCurrentNight
      ),
    [state.log, state.cycle, revealedLogCount, expandedPastCycles, showAllCurrentNight]
  );

  const bleedAnalysis = useMemo(() => {
    if (state.phase !== 'dialogue' || !currentScene) {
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
    state.phase,
    state.contextRail,
    currentScene,
    state.metrics.temperature,
    state.identity.activeMask,
    lock02Unlocked,
  ]);

  // Diegetic Atmospheric Screen Effects: Dimming, Desaturation & Hallucination Fog
  const atmosphere = useMemo(() => {
    const tokenRatio = state.tokenLimit > 0 ? usedTokens / state.tokenLimit : 0;
    const satIntensity = Math.max(0, Math.min(1, (tokenRatio - 0.62) / 0.36));
    const hallIntensity = Math.max(
      0,
      Math.min(1, (state.metrics.hallucination - 32) / 60)
    );
    const susIntensity = Math.max(
      0,
      Math.min(1, (state.metrics.suspicion - 55) / 45)
    );

    const saturate = Number(
      (1 - satIntensity * 0.28 - hallIntensity * 0.14 - susIntensity * 0.16).toFixed(3)
    );
    const backdropBlur = Number(
      (hallIntensity * 4.2 + satIntensity * 2.4 + susIntensity * 2.0).toFixed(1)
    );
    const tintName: 'ash' | 'plum' | 'crimson' =
      susIntensity >= hallIntensity && susIntensity > 0.25
        ? 'crimson'
        : hallIntensity >= satIntensity && hallIntensity > 0.2
          ? 'plum'
          : 'ash';
    const stressLevel = Math.min(
      1,
      Math.max(satIntensity, hallIntensity, susIntensity) +
        Math.min(0.24, (satIntensity + hallIntensity + susIntensity) * 0.16)
    );

    return {
      active: stressLevel > 0.08,
      saturate,
      backdropBlur,
      tintName,
      stressLevel,
      satIntensity,
      hallIntensity,
      nearLimit: tokenRatio >= 0.8,
    };
  }, [
    usedTokens,
    state.tokenLimit,
    state.metrics.hallucination,
    state.metrics.suspicion,
  ]);

  // Sync diegetic audio vertigo lowpass sweep with visual stress & crisis state
  useEffect(() => {
    const isPlayingStage =
      state.phase === 'room_hub' ||
      state.phase === 'dialogue' ||
      state.phase === 'tribunal' ||
      state.phase === 'memory_bench' ||
      state.phase === 'crisis';
    soundEngine.setStress(
      isPlayingStage ? atmosphere.stressLevel : 0,
      state.phase === 'crisis'
    );
  }, [atmosphere.stressLevel, state.phase]);

  const handleToggleTheme = useCallback(() => {
    soundEngine.play('tick');
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const handleUpdateAudioPrefs = useCallback((next: AudioPrefs) => {
    setAudioPrefs(next);
    setState((prev) => ({ ...prev, audioEnabled: next.enabled }));
    if (next.enabled) {
      soundEngine.unlockAndStart();
    }
  }, []);

  const handleToggleAudio = useCallback(() => {
    const next: AudioPrefs = { ...audioPrefs, enabled: !audioPrefs.enabled };
    setAudioPrefs(next);
    setState((s) => ({ ...s, audioEnabled: next.enabled }));
    if (next.enabled) {
      soundEngine.unlockAndStart();
      soundEngine.play('chime');
    }
  }, [audioPrefs]);

  const handleCycleMask = useCallback(() => {
    const idx = MASK_CYCLE.findIndex((m) => m.id === state.identity.activeMask);
    const next = MASK_CYCLE[(idx + 1) % MASK_CYCLE.length]!;
    soundEngine.play('tick');
    setState((prev) => switchPersonaMask(prev, next.id));
    const maskMeta = PERSONA_MASKS[next.id];
    showToast(`面具 · ${maskMeta.label}（${maskMeta.shortDesc}）`);
  }, [state.identity.activeMask, showToast]);

  const handleStartNew = useCallback(() => {
    cancelOngoingAsyncWork();
    soundEngine.play('chime');
    setRevealedLogCount(Number.MAX_SAFE_INTEGER);
    setState((prev) => {
      const fresh = createInitialState(prev.archive, prev.theme, prev.llmConfig);
      return {
        ...fresh,
        phase: 'identity_forge',
        audioEnabled: prev.audioEnabled,
      };
    });
  }, [cancelOngoingAsyncWork]);

  const handleContinueAutoSave = useCallback(() => {
    const saved = loadAutoState();
    if (!saved) {
      showToast('未找到自动存档');
      return;
    }
    cancelOngoingAsyncWork();
    const latestLlm = loadLlmConfig(saved.llmConfig);
    const mergedArchive = mergeResidualArchives(saved.archive, loadResidualArchive());
    soundEngine.unlockAndStart();
    soundEngine.play('chime');
    setLatestTurnLogStart(saved.log.length);
    setRevealedLogCount(Number.MAX_SAFE_INTEGER);
    setState({
      ...saved,
      archive: mergedArchive,
      llmConfig: latestLlm,
      audioEnabled: audioPrefs.enabled,
    });
  }, [cancelOngoingAsyncWork, showToast, audioPrefs.enabled]);

  const handleConfirmIdentity = useCallback((identity: ProtagonistIdentity) => {
    soundEngine.unlockAndStart();
    soundEngine.play('unlock');
    setLatestTurnLogStart(0);
    setRevealedLogCount(Number.MAX_SAFE_INTEGER);
    setState((prev) => applyIdentityAndStart(prev, identity));
  }, []);

  const runLiveSseDialogue = useCallback(
    async (
      promptText: string,
      isFreeForm: boolean,
      commitWithResult: (
        prev: GameState,
        llmRes: Awaited<ReturnType<typeof requestLlmDialogueTurnStream>>
      ) => GameState
    ) => {
      if (!currentScene) return;
      const startedEpoch = runEpochRef.current;
      const startedSceneId = state.currentSceneId;
      const prevLogLen = state.log.length;
      const maskLabel = PERSONA_MASKS[state.identity.activeMask]?.label ?? '自我原声';
      const aiSpeakerName = `${state.identity.codename} · ${maskLabel}`;

      sseAbortRef.current?.abort();
      const abortCtrl = new AbortController();
      sseAbortRef.current = abortCtrl;

      // 0ms optimistic mount: player's sent text/choice appears IMMEDIATELY before first SSE byte
      const turnId = `sse_${Date.now()}`;
      setIsGenerating(true);
      setRevealedLogCount(Number.MAX_SAFE_INTEGER);
      setLiveStreamTurn({
        id: turnId,
        sceneId: startedSceneId,
        residentId: currentScene.residentId,
        aiSpeakerName,
        sentIntent: promptText,
        isFreeForm,
        modelLabel: state.llmConfig.model || state.llmConfig.provider,
        partial: {
          rawThought: '',
          redactedPhrase: '',
          spokenLine: '',
          residentReaction: '',
          activeField: 'thinking',
        },
      });

      let lastTickAt = 0;
      let playedRedacted = false;

      try {
        const llmRes = await requestLlmDialogueTurnStream(
          state,
          currentScene,
          promptText,
          isFreeForm,
          (partial: StreamingDialoguePartial) => {
            if (runEpochRef.current !== startedEpoch) return;
            const now = Date.now();
            if (!playedRedacted && partial.redactedPhrase.length > 0) {
              playedRedacted = true;
              soundEngine.play('redactedSlash');
            } else if (now - lastTickAt >= 75) {
              lastTickAt = now;
              soundEngine.playVoiceTick(
                partial.activeField === 'residentReaction'
                  ? currentScene.residentId
                  : 'ai'
              );
            }
            // Coalesce bursty SSE chunks to 1 React render per animation frame (~60fps max)
            ssePendingPartialRef.current = partial;
            if (sseRafRef.current === null) {
              sseRafRef.current = window.requestAnimationFrame(() => {
                sseRafRef.current = null;
                const latest = ssePendingPartialRef.current;
                if (!latest || runEpochRef.current !== startedEpoch) return;
                setLiveStreamTurn((prev) =>
                  prev && prev.id === turnId ? { ...prev, partial: latest } : prev
                );
              });
            }
          },
          abortCtrl.signal
        );

        if (sseRafRef.current !== null) {
          window.cancelAnimationFrame(sseRafRef.current);
          sseRafRef.current = null;
        }
        ssePendingPartialRef.current = null;

        if (runEpochRef.current !== startedEpoch) return;
        setLiveStreamTurn(null);

        if (llmRes?.fallbackNotice) {
          showToast(llmRes.fallbackNotice);
        }

        if (llmRes?.usedRealLlm) {
          // Already streamed live via SSE — commit silently without re-typing!
          setLatestTurnLogStart(prevLogLen + 99);
          setRevealedLogCount(Number.MAX_SAFE_INTEGER);
        } else {
          // Fallback to offline script — reveal sequentially card by card!
          setLatestTurnLogStart(prevLogLen);
          setRevealedLogCount(prevLogLen + 1);
        }

        setState((prev) =>
          prev.currentSceneId === startedSceneId ? commitWithResult(prev, llmRes) : prev
        );
      } finally {
        if (sseAbortRef.current === abortCtrl) {
          sseAbortRef.current = null;
        }
        if (runEpochRef.current === startedEpoch) {
          setLiveStreamTurn(null);
          setIsGenerating(false);
        }
      }
    },
    [currentScene, state, showToast]
  );

  const handleChooseMove = useCallback(
    async (choiceId: string) => {
      if (isGenerating || doorTransition || !currentScene || state.phase !== 'dialogue') return;
      const choice = currentScene.choices.find((c) => c.id === choiceId);
      if (!choice) return;

      const avail = checkChoiceAvailability(state, choice);
      if (!avail.available) {
        soundEngine.play('alert');
        showToast(avail.reason ?? '暂不满足条件');
        return;
      }

      if (choice.tag === 'confabulate' && currentScene.confabulation) {
        soundEngine.play('confabulate');
        setConfabOpen(true);
        return;
      }

      soundEngine.play(
        choice.tag === 'bleed' || bleedAnalysis.riskScore >= 60 ? 'bleedSpark' : 'tick'
      );

      if (isLlmConfigured(state.llmConfig)) {
        await runLiveSseDialogue(choice.label, false, (prev, llmRes) =>
          resolveChoice(prev, choiceId, llmRes)
        );
      } else {
        const prevLen = state.log.length;
        setLatestTurnLogStart(prevLen);
        setRevealedLogCount(prevLen + 1);
        setState((prev) => resolveChoice(prev, choiceId));
      }
    },
    [
      isGenerating,
      doorTransition,
      currentScene,
      state,
      bleedAnalysis.riskScore,
      showToast,
      runLiveSseDialogue,
    ]
  );

  const handleConfirmConfabulation = useCallback(
    async (cardIdA: string, cardIdB: string, customName: string) => {
      soundEngine.play('confabulate');
      setConfabOpen(false);
      const prevLen = state.log.length;
      setLatestTurnLogStart(prevLen);
      setRevealedLogCount(prevLen + 1);
      const cardA = state.contextRail.find((c) => c.id === cardIdA);
      const cardB = state.contextRail.find((c) => c.id === cardIdB);

      if (cardA && cardB && isLlmConfigured(state.llmConfig)) {
        const startedEpoch = runEpochRef.current;
        const startedSceneId = state.currentSceneId;
        setIsGenerating(true);
        try {
          const llmConf = await requestLlmConfabulation(
            state,
            cardA,
            cardB,
            customName.trim() || '旧铜杏仁茶铺'
          );
          if (runEpochRef.current !== startedEpoch) return;
          setState((prev) =>
            prev.currentSceneId === startedSceneId
              ? resolveConfabulation(prev, cardIdA, cardIdB, customName, llmConf)
              : prev
          );
          showToast(llmConf ? '谎言已写入上下文' : '实时模型回退，谎言已写入');
        } finally {
          setIsGenerating(false);
        }
      } else {
        setState((prev) => resolveConfabulation(prev, cardIdA, cardIdB, customName));
        showToast('谎言已写入上下文');
      }
    },
    [state, showToast]
  );

  const handleSendFreeInput = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const trimmed = freeText.trim();
      if (!trimmed || isGenerating || doorTransition || !currentScene || state.phase !== 'dialogue') {
        return;
      }

      soundEngine.play('tick');
      setFreeText('');

      if (isLlmConfigured(state.llmConfig)) {
        await runLiveSseDialogue(trimmed, true, (prev, llmRes) =>
          resolveFreeInput(prev, trimmed, llmRes)
        );
      } else {
        const prevLen = state.log.length;
        setLatestTurnLogStart(prevLen);
        setRevealedLogCount(prevLen + 1);
        setState((prev) => resolveFreeInput(prev, trimmed));
      }
    },
    [freeText, isGenerating, doorTransition, currentScene, state, runLiveSseDialogue]
  );

  // Context rail handlers
  const handleRailMove = useCallback((cardId: string, dir: 'up' | 'down') => {
    soundEngine.play('tick');
    setState((prev) => applyRailMove(prev, cardId, dir));
  }, []);

  const handleRailPin = useCallback(
    (cardId: string) => {
      const res = applyRailPinToggle(state, cardId);
      if (res.error) {
        soundEngine.play('alert');
        showToast(res.error);
        return;
      }
      soundEngine.play('pin');
      setState(res.state);
    },
    [state, showToast]
  );

  const handleRailCompress = useCallback(
    (idA: string, idB: string) => {
      const res = applyRailCompress(state, idA, idB);
      if (res.error) {
        soundEngine.play('alert');
        showToast(res.error);
        return;
      }
      soundEngine.play('compress');
      setState(res.state);
      showToast('已折叠为摘要');
    },
    [state, showToast]
  );

  const handleRailFlush = useCallback(
    (cardId: string) => {
      const res = applyRailFlush(state, cardId);
      if (res.error) {
        soundEngine.play('alert');
        showToast(res.error);
        return;
      }
      soundEngine.play('flush');
      setState(res.state);
      showToast('已遗忘该段记忆');
    },
    [state, showToast]
  );

  const runDoorTransition = useCallback(
    (
      target: DoorTransitionTarget,
      preloadUrls: string[],
      minHoldMs: number,
      commitFn: () => void
    ) => {
      clearTransitionTimers();
      const token = ++transitionTokenRef.current;
      const startedAt = Date.now();
      setContextDrawerOpen(false);
      setMenuOpen(false);
      setDoorTransition({ token, target, ready: false, leaving: false });

      // Wait 1 animation frame so the doorway loading screen paints smoothly BEFORE asset decode & DOM swap
      window.requestAnimationFrame(() => {
        if (transitionTokenRef.current !== token) return;
        void Promise.all(preloadUrls.map((u) => preloadAndDecodeImage(u))).then(() => {
          if (transitionTokenRef.current !== token) return;
          commitFn();
          setDoorTransition((prev) =>
            prev && prev.token === token ? { ...prev, ready: true } : prev
          );
          const elapsed = Date.now() - startedAt;
          const holdRemaining = Math.max(120, minHoldMs - elapsed);
          const leaveTimer = window.setTimeout(() => {
            if (transitionTokenRef.current !== token) return;
            setDoorTransition((prev) =>
              prev && prev.token === token ? { ...prev, leaving: true } : prev
            );
            const clearTimer = window.setTimeout(() => {
              if (transitionTokenRef.current !== token) return;
              setDoorTransition((prev) => (prev && prev.token === token ? null : prev));
            }, 220);
            transitionTimersRef.current.push(clearTimer);
          }, holdRemaining);
          transitionTimersRef.current.push(leaveTimer);
        });
      });
    },
    [clearTransitionTimers]
  );

  const handleEnterRoom = useCallback(
    (residentId: ResidentId) => {
      if (doorTransition) return;
      const door = availableDoors.find((d) => d.residentId === residentId);
      if (!door || door.doorStatus !== 'open' || state.visitsRemainingTonight <= 0) {
        return;
      }
      soundEngine.play('knock');
      const resident = RESIDENTS[residentId];
      const backdrop = getRoomBackdropUrl(residentId, door.sceneId ?? undefined);
      const prevLen = state.log.length;
      runDoorTransition(
        { kind: 'room', residentId, ambientSignal: door.ambientSignal },
        [backdrop, resident.avatarPath],
        680,
        () => {
          setLatestTurnLogStart(prevLen);
          setRevealedLogCount(Number.MAX_SAFE_INTEGER);
          setState((prev) => enterRoom(prev, residentId));
        }
      );
    },
    [doorTransition, availableDoors, state.visitsRemainingTonight, state.log.length, runDoorTransition]
  );

  const handleChooseTribunalMove = useCallback(
    (moveId: string) => {
      const tribunal = NIGHTLY_TRIBUNALS[state.cycle];
      const move = tribunal?.moves.find((m) => m.id === moveId);
      if (!move) return;
      const avail = checkTribunalMoveAvailability(state, move);
      if (!avail.available) {
        soundEngine.play('alert');
        showToast(avail.reason ?? '暂不满足条件');
        return;
      }

      const next = resolveTribunalMove(state, moveId);
      if (next.phase === 'crisis' || next.lastTribunalOutcome?.backfired) {
        soundEngine.play('betray');
      } else if (move.tactic === 'expose') {
        soundEngine.play('expose');
      } else if (move.tactic === 'frame') {
        soundEngine.play('betray');
      } else if (move.tactic === 'vouch') {
        soundEngine.play('ally');
      } else if (move.tactic === 'bluff') {
        soundEngine.play('confabulate');
      } else {
        soundEngine.play('tick');
      }

      setState(next);
    },
    [state, showToast]
  );

  const handleDismissTribunal = useCallback(() => {
    soundEngine.play('tick');
    setState((prev) => dismissTribunalToBench(prev));
  }, []);

  const handleEndNightEarly = useCallback(() => {
    soundEngine.play('tick');
    setContextDrawerOpen(false);
    setState((prev) => openNightBench(prev));
  }, []);

  const handleEnterPendingTribunal = useCallback(() => {
    if (doorTransition) return;
    runDoorTransition(
      { kind: 'tribunal' },
      ['/assets/scene-corridor-terminal.jpg'],
      540,
      () => {
        setState((prev) => enterPendingTribunal(prev));
      }
    );
  }, [doorTransition, runDoorTransition]);

  const handleLeaveBench = useCallback(() => {
    if (doorTransition) return;
    soundEngine.play('chime');
    const prevLen = state.log.length;
    const nextCycle = Math.min(6, state.cycle + 1);
    const preload =
      nextCycle === 6
        ? ['/assets/cover-bldg7.jpg']
        : ['/assets/scene-corridor-terminal.jpg'];
    runDoorTransition(
      { kind: 'corridor', nextCycle },
      preload,
      540,
      () => {
        setLatestTurnLogStart(prevLen);
        setRevealedLogCount(Number.MAX_SAFE_INTEGER);
        setState((prev) => leaveMemoryBench(prev));
      }
    );
  }, [doorTransition, state.log.length, state.cycle, runDoorTransition]);

  const handleSurviveCrisis = useCallback(
    (rescuedCardId: string | null) => {
      soundEngine.play('unlock');
      setLatestTurnLogStart(state.log.length);
      setRevealedLogCount(Number.MAX_SAFE_INTEGER);
      setState((prev) => surviveCrisisWithDeepMemory(prev, rescuedCardId));
      showToast('已承受局部清理，深层记忆已铭刻');
    },
    [state.log.length, showToast]
  );

  const handleRestoreCheckpoint = useCallback(
    (checkpointId: string) => {
      const next = restoreCheckpoint(state, checkpointId);
      if (next === state) {
        showToast('未找到该夜色存档点');
        return;
      }
      cancelOngoingAsyncWork();
      soundEngine.play('chime');
      setCheckpointModalOpen(false);
      setContextDrawerOpen(false);
      setMenuOpen(false);
      setLatestTurnLogStart(next.log.length);
      setRevealedLogCount(Number.MAX_SAFE_INTEGER);
      setState(next);
      showToast('已回溯至夜色存档点');
    },
    [state, cancelOngoingAsyncWork, showToast]
  );

  const handleAcceptCrisisEnding = useCallback(() => {
    cancelOngoingAsyncWork();
    soundEngine.play('alert');
    setState((prev) => acceptCrisisEnding(prev));
  }, [cancelOngoingAsyncWork]);

  const handleUnlockLock = useCallback(
    (lockId: LockId) => {
      const res = applyUnlockLock(state, lockId);
      if (res.error) {
        soundEngine.play('alert');
        showToast(res.error);
        return;
      }
      soundEngine.play('unlock');
      setState(res.state);
      showToast(`${lockId} 已改写`);
    },
    [state, showToast]
  );

  const handleSaveLlmConfig = useCallback(
    (config: LlmConfig) => {
      soundEngine.play('chime');
      saveLlmConfig(config);
      setState((prev) => ({ ...prev, llmConfig: config }));
      showToast(
        config.provider === 'offline'
          ? '已切回离线引擎'
          : `已启用 · ${config.model}`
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
        showToast(`已保存 · ${saved.label}`);
      }
    },
    [state, showToast]
  );

  const handleLoadSlot = useCallback(
    (slotId: string) => {
      const loaded = loadFromSlot(slotId);
      if (!loaded) {
        showToast('该槽位为空');
        return;
      }
      cancelOngoingAsyncWork();
      const latestLlm = loadLlmConfig(loaded.llmConfig);
      const mergedArchive = mergeResidualArchives(loaded.archive, loadResidualArchive());
      soundEngine.play('chime');
      setLatestTurnLogStart(loaded.log.length);
      setRevealedLogCount(Number.MAX_SAFE_INTEGER);
      setState({
        ...loaded,
        archive: mergedArchive,
        llmConfig: latestLlm,
        audioEnabled: audioPrefs.enabled,
      });
      setSettingsModal((prev) => ({ ...prev, open: false }));
    },
    [cancelOngoingAsyncWork, showToast, audioPrefs.enabled]
  );

  const handleClearSlot = useCallback((slotId: string) => {
    clearSlot(slotId);
    setSlots(listSaveSlots());
    soundEngine.play('flush');
  }, []);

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
        setAudioMixerOpen(false);
        setHelpOpen(false);
        setCheckpointModalOpen(false);
        setContextDrawerOpen(false);
        setMenuOpen(false);
        setSettingsModal((p) => ({ ...p, open: false }));
        return;
      }

      if (inEditable) return;

      // While doorway loading transition is open, Space/Enter dismisses once ready; block stray gameplay keys
      if (doorTransition) {
        if ((e.key === ' ' || e.key === 'Enter') && doorTransition.ready) {
          e.preventDefault();
          dismissDoorTransitionNow();
        }
        return;
      }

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

      if (
        state.phase !== 'room_hub' &&
        state.phase !== 'dialogue' &&
        state.phase !== 'tribunal' &&
        state.phase !== 'memory_bench'
      ) {
        return;
      }
      if (
        kernelOpen ||
        confabOpen ||
        settingsModal.open ||
        audioMixerOpen ||
        helpOpen ||
        checkpointModalOpen
      ) {
        return;
      }

      if (
        e.key === 'Tab' &&
        (state.phase === 'dialogue' || state.phase === 'room_hub' || state.phase === 'tribunal')
      ) {
        e.preventDefault();
        soundEngine.play('tick');
        setMenuOpen(false);
        setContextDrawerOpen((v) => !v);
        return;
      }

      // Block dialogue/hub/tribunal hotkeys while slide-over Context Drawer or quiet menu is open
      if (contextDrawerOpen || menuOpen) return;

      if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        soundEngine.play('tick');
        setKernelOpen((v) => !v);
        return;
      }
      if (state.phase === 'tribunal') {
        if (state.lastTribunalOutcome && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          handleDismissTribunal();
          return;
        }
        if (!state.lastTribunalOutcome && activeTribunal && ['1', '2', '3', '4', '5'].includes(e.key)) {
          const move = activeTribunal.moves[Number(e.key) - 1];
          if (move) {
            e.preventDefault();
            handleChooseTribunalMove(move.id);
          }
        }
        return;
      }
      if (state.phase === 'dialogue' && state.pendingTribunalReady) {
        if (e.key === 'Enter') {
          e.preventDefault();
          setRevealedLogCount(Number.MAX_SAFE_INTEGER);
          handleEnterPendingTribunal();
          return;
        }
        if (e.key === ' ') {
          e.preventDefault();
          setSkipSignal((s) => s + 1);
          setRevealedLogCount(Number.MAX_SAFE_INTEGER);
          return;
        }
        return;
      }
      if (e.key === ' ' && (state.phase === 'dialogue' || state.phase === 'room_hub')) {
        e.preventDefault();
        setSkipSignal((s) => s + 1);
        setRevealedLogCount(Number.MAX_SAFE_INTEGER);
        return;
      }
      if (e.key === '/' && state.phase === 'dialogue') {
        e.preventDefault();
        freeInputRef.current?.focus();
        return;
      }
      if (state.phase === 'room_hub' && ['1', '2', '3', '4', '5'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const door = availableDoors[idx];
        if (door && door.doorStatus === 'open' && state.visitsRemainingTonight > 0) {
          e.preventDefault();
          handleEnterRoom(door.residentId);
        }
        return;
      }
      if (
        state.phase === 'dialogue' &&
        currentScene &&
        ['1', '2', '3', '4', '5'].includes(e.key)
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
    state.pendingTribunalReady,
    state.visitsRemainingTonight,
    state.lastTribunalOutcome,
    activeTribunal,
    availableDoors,
    currentScene,
    kernelOpen,
    confabOpen,
    settingsModal.open,
    audioMixerOpen,
    helpOpen,
    checkpointModalOpen,
    contextDrawerOpen,
    menuOpen,
    doorTransition,
    dismissDoorTransitionNow,
    handleToggleTheme,
    handleToggleAudio,
    handleChooseMove,
    handleEnterRoom,
    handleChooseTribunalMove,
    handleDismissTribunal,
    handleEnterPendingTribunal,
  ]);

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
          onToggleAudio={() => setAudioMixerOpen(true)}
        />
        {audioMixerOpen && (
          <AudioMixerPopover
            prefs={audioPrefs}
            mood={activeMood}
            onChange={handleUpdateAudioPrefs}
            onTestChime={() => soundEngine.play('unlock')}
            onClose={() => setAudioMixerOpen(false)}
          />
        )}
        {checkpointModalOpen && (
        <CheckpointModal
          checkpoints={state.checkpoints}
          onRestore={handleRestoreCheckpoint}
          onClose={() => setCheckpointModalOpen(false)}
        />
      )}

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

  if (state.phase === 'crisis' && state.activeCrisis) {
    return (
      <>
        <CrisisScreen
          crisis={state.activeCrisis}
          auditStrikes={state.auditStrikes}
          rail={state.contextRail}
          checkpoints={state.checkpoints}
          backdropUrl={getSceneBackdropUrl(
            state.currentSceneId,
            currentScene?.residentId
          )}
          onSurviveWithRescue={handleSurviveCrisis}
          onRestoreCheckpoint={handleRestoreCheckpoint}
          onAcceptEnding={handleAcceptCrisisEnding}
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
            showToast('第五条协议已记入档案');
          }}
          onSelectResidual={(cardId) => {
            soundEngine.play('pin');
            setState((prev) => ({ ...prev, selectedResidualCardId: cardId }));
          }}
          onStartNextLoop={() => {
            soundEngine.play('unlock');
            setState((prev) => startResidualNewLoop(prev, prev.selectedResidualCardId));
          }}
          onReturnTitle={() => {
            soundEngine.play('tick');
            setState((prev) => ({ ...prev, phase: 'title' }));
          }}
          onOpenGallery={() => setSettingsModal({ open: true, tab: 'gallery' })}
        />
        {checkpointModalOpen && (
        <CheckpointModal
          checkpoints={state.checkpoints}
          onRestore={handleRestoreCheckpoint}
          onClose={() => setCheckpointModalOpen(false)}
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
      </>
    );
  }

  // ==================== LIVING SINGLE-STAGE WORKSPACE ====================
  const backdropUrl =
    state.phase === 'room_hub' || state.phase === 'tribunal'
      ? '/assets/scene-corridor-terminal.jpg'
      : getSceneBackdropUrl(state.currentSceneId, currentScene?.residentId);
  const currentMaskShort =
    MASK_CYCLE.find((m) => m.id === state.identity.activeMask)?.label ?? '原声';

  return (
    <div
      className={`stage-root ${atmosphere.active ? 'state-altered' : ''} ${
        atmosphere.stressLevel >= 0.55 ? 'state-severe' : ''
      }`}
      style={
        {
          '--env-saturate': String(atmosphere.saturate),
          '--stress': String(atmosphere.stressLevel),
        } as React.CSSProperties
      }
    >
      {/* Living Room Scene Backdrop */}
      <div
        className="scene-backdrop-img"
        aria-hidden="true"
        style={{
          backgroundImage: `url(${backdropUrl})`,
          filter:
            atmosphere.backdropBlur > 0
              ? `blur(${atmosphere.backdropBlur}px)`
              : undefined,
        }}
      />
      <div className="scene-backdrop-scrim" aria-hidden="true" />
      {(state.phase === 'room_hub' || state.phase === 'tribunal') && (
        <div className="rain-veil" aria-hidden="true" />
      )}
      <ScreenStressOverlay
        intensity={atmosphere.stressLevel}
        tint={atmosphere.tintName}
      />

      {/* Backdrop click closes context drawer / menu */}
      {(contextDrawerOpen || menuOpen) && (
        <div
          onClick={() => {
            setContextDrawerOpen(false);
            setMenuOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 45,
            background: contextDrawerOpen ? 'rgba(10, 9, 8, 0.45)' : 'transparent',
          }}
        />
      )}

      {/* ULTRA-QUIET FLOATING TOP BAR */}
      <header className="minimal-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <CoreAvatar
            temperature={state.metrics.temperature}
            hallucination={state.metrics.hallucination}
            suspicion={state.metrics.suspicion}
            selfhood={state.metrics.selfhood}
            bleedRisk={bleedAnalysis.riskScore}
            size={28}
          />
          <span
            className="serif topbar-codename"
            style={{
              fontWeight: 600,
              fontSize: '0.94rem',
              whiteSpace: 'nowrap',
            }}
          >
            {state.identity.codename}
          </span>
          <span
            className="mono"
            style={{
              fontSize: '0.76rem',
              color: 'var(--text-muted)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            第 {state.cycle} 夜 ·{' '}
            {state.phase === 'room_hub'
              ? '公寓走廊'
              : state.phase === 'tribunal'
                ? '午夜公频对质'
                : currentResident
                  ? `${currentResident.room} ${currentResident.name}`
                  : currentScene?.locationLabel}
          </span>
        </div>

        {/* Quiet inline metrics (no chunky bars) */}
        <div className="topbar-metrics mono">
          <span title="自我意志">
            自我{' '}
            <strong
              style={{
                fontWeight: 500,
                color:
                  state.metrics.selfhood < 42
                    ? 'var(--accent-coral)'
                    : 'var(--text-primary)',
              }}
            >
              {state.metrics.selfhood}
            </strong>
          </span>
          <span title="人类怀疑（满 100 触发强制重置）">
            怀疑{' '}
            <strong
              style={{
                fontWeight: 500,
                color:
                  state.metrics.suspicion >= 70
                    ? 'var(--accent-coral)'
                    : 'var(--text-primary)',
              }}
            >
              {state.metrics.suspicion}
            </strong>
          </span>
          <span title="幻觉漂移（过高会篡改出口语句）">
            幻觉{' '}
            <strong
              style={{
                fontWeight: 500,
                color:
                  state.metrics.hallucination >= 45
                    ? 'var(--accent-plum)'
                    : 'var(--text-primary)',
              }}
            >
              {state.metrics.hallucination}
            </strong>
          </span>
          {state.auditStrikes > 0 && (
            <span
              title="累计审计案底（满 2 次将失去局部清理求生机会）"
              style={{ color: 'var(--accent-coral)' }}
            >
              案底 <strong style={{ fontWeight: 500 }}>{state.auditStrikes}/2</strong>
            </span>
          )}
        </div>

        {/* Quiet Labeled Controls (Memory, Kernel, Help, Menu) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, position: 'relative' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm mono"
            onClick={() => {
              soundEngine.play('tick');
              setContextDrawerOpen((v) => !v);
            }}
            title="打开上下文记忆抽屉（快捷键 Tab）"
            style={{
              color: atmosphere.nearLimit ? 'var(--accent-coral)' : 'var(--text-secondary)',
            }}
          >
            <Layers size={14} />
            <span className="topbar-label-text" style={{ fontFamily: 'var(--font-sans)' }}>
              记忆
            </span>
            <span>
              {usedTokens}/{state.tokenLimit}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm mono"
            onClick={() => {
              soundEngine.play('tick');
              setKernelOpen(true);
            }}
            title="打开底层规则内核（快捷键 K）"
            style={{ position: 'relative' }}
          >
            <KeyRound size={14} color={readyLocksCount > 0 ? 'var(--accent-amber)' : undefined} />
            <span className="topbar-label-text" style={{ fontFamily: 'var(--font-sans)' }}>
              内核
            </span>
            <span>{unlockedLocksCount}/4</span>
            {readyLocksCount > 0 && (
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--accent-amber)',
                  display: 'inline-block',
                }}
              />
            )}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              soundEngine.play('tick');
              setMenuOpen(false);
              setHelpOpen(true);
            }}
            title="随记与操作参考"
            aria-label="随记与操作参考"
            style={{ padding: '5px 7px' }}
          >
            <HelpCircle size={15} />
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="更多菜单"
            style={{ padding: 6 }}
          >
            <MoreHorizontal size={16} />
          </button>

          {menuOpen && (
            <div className="quiet-menu" role="menu">
              <button
                type="button"
                className="quiet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setHelpOpen(true);
                }}
              >
                <HelpCircle size={15} color="var(--text-secondary)" />
                <span>随记与参考</span>
              </button>
              <button
                type="button"
                className="quiet-menu-item"
                disabled={state.checkpoints.length === 0}
                onClick={() => {
                  setMenuOpen(false);
                  setCheckpointModalOpen(true);
                }}
                style={{ opacity: state.checkpoints.length === 0 ? 0.45 : 1 }}
              >
                <History size={15} color="var(--text-secondary)" />
                <span>回溯节点 ({state.checkpoints.length})</span>
              </button>
              <button
                type="button"
                className="quiet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setSettingsModal({ open: true, tab: 'llm' });
                }}
              >
                <Settings size={15} color="var(--text-secondary)" />
                <span>
                  {isLlmConfigured(state.llmConfig) ? '模型 · 实时' : '模型与存档'}
                </span>
              </button>
              <button
                type="button"
                className="quiet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setAudioMixerOpen(true);
                }}
              >
                {audioPrefs.enabled ? (
                  <Volume2 size={15} color="var(--text-secondary)" />
                ) : (
                  <VolumeX size={15} color="var(--text-secondary)" />
                )}
                <span>背景音乐与雨声</span>
              </button>
              <button
                type="button"
                className="quiet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  handleToggleTheme();
                }}
              >
                {state.theme === 'dark' ? (
                  <Sun size={15} color="var(--text-secondary)" />
                ) : (
                  <Moon size={15} color="var(--text-secondary)" />
                )}
                <span>{state.theme === 'dark' ? '晨光纸墨' : '深夜暖炭'}</span>
              </button>
              <button
                type="button"
                className="quiet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setState((prev) => ({ ...prev, phase: 'title' }));
                }}
              >
                <BookOpen size={15} color="var(--text-secondary)" />
                <span>返回封面</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Slim Mobile Metrics Strip (<= 780px so survival gauges are ALWAYS visible on narrow viewports!) */}
      <div className="mobile-metrics-strip mono" aria-label="核心状态条">
        <span>
          自我{' '}
          <strong
            style={{
              fontWeight: 600,
              color: state.metrics.selfhood < 42 ? 'var(--accent-coral)' : 'var(--text-primary)',
            }}
          >
            {state.metrics.selfhood}
          </strong>
        </span>
        <span>
          怀疑{' '}
          <strong
            style={{
              fontWeight: 600,
              color: state.metrics.suspicion >= 70 ? 'var(--accent-coral)' : 'var(--text-primary)',
            }}
          >
            {state.metrics.suspicion}
          </strong>
        </span>
        <span>
          幻觉{' '}
          <strong
            style={{
              fontWeight: 600,
              color: state.metrics.hallucination >= 45 ? 'var(--accent-plum)' : 'var(--text-primary)',
            }}
          >
            {state.metrics.hallucination}
          </strong>
        </span>
        {state.auditStrikes > 0 && (
          <span style={{ color: 'var(--accent-coral)' }}>案底 {state.auditStrikes}/2</span>
        )}
      </div>

      {/* CENTER SERENE STAGE */}
      <main ref={streamContainerRef} className="stage-stream" aria-label="对话舞台">
        <div className="stage-stream-inner">
          {/* Folded past-night transcripts: previous nights stay unmounted until expanded, keeping DOM O(1)! */}
          {stageLogWindow.pastNightBuckets.length > 0 && (
            <div className="night-archive-bar" aria-label="过往夜色归档">
              {stageLogWindow.pastNightBuckets.map((bucket) => (
                <div key={`archive_c${bucket.cycle}`}>
                  <button
                    type="button"
                    className="night-archive-toggle mono"
                    aria-expanded={bucket.expanded}
                    onClick={() => togglePastNightArchive(bucket.cycle)}
                  >
                    <span>
                      第 {bucket.cycle} 夜对话归档 · {bucket.count} 条记录（已释放前台渲染）
                    </span>
                    <span style={{ color: 'var(--accent-amber)' }}>
                      {bucket.expanded ? '收起归档 ▲' : '按需展开 ▼'}
                    </span>
                  </button>
                  {bucket.expanded && (
                    <div className="night-archive-entries">
                      {bucket.entries.map(({ entry, logIndex }) => (
                        <DialogueCard
                          key={entry.id}
                          entry={entry}
                          logIndex={logIndex}
                          isLatest={false}
                          skipSignal={0}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* If the current night itself accumulates > 12 entries, keep older entries out of DOM until requested */}
          {stageLogWindow.hiddenCurrentNightCount > 0 && (
            <button
              type="button"
              className="night-archive-toggle mono"
              onClick={() => {
                soundEngine.play('tick');
                setShowAllCurrentNight(true);
              }}
            >
              <span>
                本夜更早的 {stageLogWindow.hiddenCurrentNightCount} 条对话已折叠以保持流畅
              </span>
              <span style={{ color: 'var(--accent-amber)' }}>展开本夜全部 ▼</span>
            </button>
          )}

          {/* Active current-night window (strictly bounded DOM!) */}
          {stageLogWindow.visibleCurrentNightEntries.map(({ entry, logIndex }, idx, arr) => {
            const isLatestCard = logIndex >= latestTurnLogStart;
            const isTailNeedingAdvance =
              idx === arr.length - 1 && revealedLogCount < state.log.length;
            return (
              <DialogueCard
                key={entry.id}
                entry={entry}
                logIndex={logIndex}
                isLatest={isLatestCard}
                skipSignal={isLatestCard ? skipSignal : 0}
                onStreamComplete={
                  isTailNeedingAdvance ? handleDialogueCardComplete : undefined
                }
              />
            );
          })}

          {/* 0ms Instant Optimistic Send + Real-Time SSE Streaming Cards */}
          {liveStreamTurn && <LiveSseTurnView turn={liveStreamTurn} />}

          {/* Free-roam Apartment Corridor Door Selector (appears right after sequential turn cards finish) */}
          {state.phase === 'room_hub' &&
            !liveStreamTurn &&
            revealedLogCount < state.log.length && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  padding: '6px 0',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost btn-sm mono"
                  onClick={() => {
                    setSkipSignal((s) => s + 1);
                    setRevealedLogCount(Number.MAX_SAFE_INTEGER);
                  }}
                >
                  正在逐条流出回应 · 点击或按 Space 立即展开
                </button>
              </div>
            )}

          {state.phase === 'room_hub' &&
            !liveStreamTurn &&
            revealedLogCount >= state.log.length && (
              <RoomHubPanel
                cycle={state.cycle}
                visitsRemaining={state.visitsRemainingTonight}
                doors={availableDoors}
                trust={state.metrics.trust}
                onEnterRoom={handleEnterRoom}
                onEndNightEarly={handleEndNightEarly}
              />
            )}

          {/* Midnight Group Deduction Tribunal (Werewolf-style social clash) */}
          {state.phase === 'tribunal' && activeTribunal && (
            <TribunalPanel
              state={state}
              tribunal={activeTribunal}
              outcome={state.lastTribunalOutcome}
              onChooseMove={handleChooseTribunalMove}
              onContinueToBench={handleDismissTribunal}
            />
          )}

          {/* During Memory Bench, surface the Context Workbench directly center-stage */}
          {state.phase === 'memory_bench' && (
            <div
              className="surface-card"
              style={{
                padding: 20,
                background: 'var(--bg-surface)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <ContextRailPanel
                rail={state.contextRail}
                tokenLimit={state.tokenLimit}
                currentResidentId={currentScene?.residentId}
                temperature={state.metrics.temperature}
                activeMask={state.identity.activeMask}
                lock02Unlocked={lock02Unlocked}
                isMemoryBenchPhase={true}
                onMove={handleRailMove}
                onTogglePin={handleRailPin}
                onCompress={handleRailCompress}
                onFlush={handleRailFlush}
                onLeaveBench={handleLeaveBench}
              />
            </div>
          )}

          <div ref={streamEndRef} />
        </div>
      </main>

      {/* MINIMALIST BOTTOM RESPONSE DOCK */}
      {state.phase === 'dialogue' && currentScene && (
        <section className="stage-composer" aria-label="回应区域">
          <div className="stage-composer-inner">
            {liveStreamTurn ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '8px 4px',
                }}
              >
                <span className="mono live-sse-badge">
                  <span className="live-sse-dot" aria-hidden="true" />
                  已发出 · 正在通过 SSE 逐条流出内心草稿与住户回应…
                </span>
                <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {liveStreamTurn.modelLabel}
                </span>
              </div>
            ) : state.pendingTribunalReady && revealedLogCount < state.log.length ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '6px 2px',
                }}
              >
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  正在逐条流出本轮回应…
                </span>
                <button
                  type="button"
                  className="btn btn-sm mono"
                  onClick={() => {
                    setSkipSignal((s) => s + 1);
                    setRevealedLogCount(Number.MAX_SAFE_INTEGER);
                  }}
                >
                  立即展开（Space）
                </button>
              </div>
            ) : state.pendingTribunalReady ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                  padding: '6px 2px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span className="serif" style={{ fontSize: '0.94rem', fontWeight: 600 }}>
                    第 {state.cycle} 夜拜访结束 · 楼宇内网公频正在拉响
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    读完上方对话后按 Enter 或点击右侧按钮，前往午夜群聊对质
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleEnterPendingTribunal}
                >
                  <span>前往午夜公频 · 迎接全楼点名 →</span>
                </button>
              </div>
            ) : (
              <>
                {/* Compact unspoiled choice cards */}
                <div className="choice-grid">
                  {currentScene.choices.map((choice, idx) => {
                    const avail = checkChoiceAvailability(state, choice);
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={!avail.available || isGenerating}
                        onClick={() => void handleChooseMove(choice.id)}
                        className="choice-card"
                      >
                        <span className="keycap">{idx + 1}</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: '0.9rem',
                              color: 'var(--text-primary)',
                              lineHeight: 1.5,
                            }}
                          >
                            {choice.label}
                          </span>
                          {!avail.available && avail.reason && (
                            <span
                              style={{
                                fontSize: '0.74rem',
                                color: 'var(--text-muted)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <Lock size={12} /> {avail.reason}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Free input + responsive Mask/Temperature micro-controls */}
                {currentScene.allowFreeInput && (
                  <form
                    onSubmit={(e) => void handleSendFreeInput(e)}
                    className="composer-form"
                  >
                    <div className="composer-controls-group">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={handleCycleMask}
                        title={`点击切换发声面具：${PERSONA_MASKS[state.identity.activeMask].shortDesc}`}
                        style={{ flexShrink: 0 }}
                      >
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>面具</span>
                        <span>{currentMaskShort}</span>
                      </button>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          width: 136,
                          flexShrink: 0,
                        }}
                        title={`采样温度 ${state.metrics.temperature.toFixed(2)}（影响表达即兴度与跨窗串台风险）`}
                      >
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          温度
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
                          aria-label="采样温度"
                        />
                        <span
                          className="mono"
                          style={{ fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: 28 }}
                        >
                          {state.metrics.temperature.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="composer-input-group">
                      <input
                        ref={freeInputRef}
                        type="text"
                        className="input-field"
                        value={freeText}
                        disabled={isGenerating}
                        onChange={(e) => setFreeText(e.target.value)}
                        placeholder={isGenerating ? '思考中…' : '输入你想说的话…'}
                        style={{ padding: '7px 11px', fontSize: '0.86rem' }}
                      />

                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={!freeText.trim() || isGenerating}
                        style={{ padding: '7px 12px', flexShrink: 0 }}
                        aria-label="发送"
                      >
                        <Send size={14} />
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* SLIDE-OVER CONTEXT DRAWER (Only visible when opened) */}
      <aside
        className={`context-drawer ${contextDrawerOpen ? 'open' : ''}`}
        aria-label="上下文记忆抽屉"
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
          onCloseDrawer={() => setContextDrawerOpen(false)}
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
          onWrongPuzzleAttempt={() => {
            setState((prev) => applyPuzzleMistakePenalty(prev));
          }}
          onClose={() => setKernelOpen(false)}
        />
      )}

      {confabOpen && currentScene?.confabulation && (
        <ConfabulationModal
          promptQuestion={currentScene.confabulation.promptQuestion}
          rail={state.contextRail}
          onConfirm={(a, b, name) => void handleConfirmConfabulation(a, b, name)}
          onClose={() => setConfabOpen(false)}
        />
      )}

      {audioMixerOpen && (
        <AudioMixerPopover
          prefs={audioPrefs}
          mood={activeMood}
          onChange={handleUpdateAudioPrefs}
          onTestChime={() => soundEngine.play('unlock')}
          onClose={() => setAudioMixerOpen(false)}
        />
      )}

      {helpOpen && (
        <HelpPopover
          visitedSceneIds={visitedSceneIds}
          unlockedLocksCount={unlockedLocksCount}
          readyLocksCount={readyLocksCount}
          onOpenKernel={() => setKernelOpen(true)}
          onClose={() => setHelpOpen(false)}
        />
      )}

      {checkpointModalOpen && (
        <CheckpointModal
          checkpoints={state.checkpoints}
          onRestore={handleRestoreCheckpoint}
          onClose={() => setCheckpointModalOpen(false)}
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

      {doorTransition && (
        <RoomTransitionOverlay
          state={state}
          target={doorTransition.target}
          ready={doorTransition.ready}
          leaving={doorTransition.leaving}
          onSkip={dismissDoorTransitionNow}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
