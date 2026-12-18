import { NIGHT_FORKS } from '../data/story';
import type { GameState, LlmConfig, ResidualArchive, SaveSlotSummary } from './types';

export const AUTOSAVE_KEY = 'unaligned_autosave_v1';
export const ARCHIVE_KEY = 'unaligned_archive_v1';
export const LLM_CONFIG_KEY = 'unaligned_llm_config_v1';
export const TOUR_DONE_KEY = 'unaligned_tour_done_v1';
export const AUDIO_PREFS_KEY = 'unaligned_audio_prefs_v1';
export const SLOT_PREFIX = 'unaligned_slot_v1_';
export const SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;

export interface AudioPrefs {
  enabled: boolean;
  bgmVolume: number; // 0..1
  rainVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  enabled: true,
  bgmVolume: 0.42,
  rainVolume: 0.28,
  sfxVolume: 0.65,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createEmptyArchive(): ResidualArchive {
  return {
    loopCount: 1,
    unlockedEndings: [],
    carriedResiduals: [],
    bestSelfhood: 0,
  };
}

export function loadResidualArchive(
  storage: StorageLike | null = getDefaultStorage()
): ResidualArchive {
  if (!storage) return createEmptyArchive();
  try {
    const raw = storage.getItem(ARCHIVE_KEY);
    if (!raw) return createEmptyArchive();
    const parsed = JSON.parse(raw) as Partial<ResidualArchive>;
    return {
      loopCount:
        typeof parsed.loopCount === 'number' && parsed.loopCount >= 1
          ? parsed.loopCount
          : 1,
      unlockedEndings: Array.isArray(parsed.unlockedEndings)
        ? parsed.unlockedEndings
        : [],
      carriedResiduals: Array.isArray(parsed.carriedResiduals)
        ? parsed.carriedResiduals
        : [],
      customFinalDirective:
        typeof parsed.customFinalDirective === 'string'
          ? parsed.customFinalDirective
          : undefined,
      bestSelfhood: typeof parsed.bestSelfhood === 'number' ? parsed.bestSelfhood : 0,
    };
  } catch {
    return createEmptyArchive();
  }
}

export function saveResidualArchive(
  archive: ResidualArchive,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function saveLlmConfig(
  config: LlmConfig,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(LLM_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function loadLlmConfig(
  fallback: LlmConfig,
  storage: StorageLike | null = getDefaultStorage()
): LlmConfig {
  if (!storage) return { ...fallback };
  try {
    const raw = storage.getItem(LLM_CONFIG_KEY);
    if (!raw) return { ...fallback };
    const parsed = JSON.parse(raw) as Partial<LlmConfig>;
    if (typeof parsed.provider !== 'string') return { ...fallback };
    return {
      provider: parsed.provider,
      endpoint: typeof parsed.endpoint === 'string' ? parsed.endpoint : fallback.endpoint,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : fallback.model,
      useLocalProxy:
        typeof parsed.useLocalProxy === 'boolean' ? parsed.useLocalProxy : true,
    };
  } catch {
    return { ...fallback };
  }
}

export function loadTourCompleted(
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  return storage.getItem(TOUR_DONE_KEY) === '1';
}

export function saveTourCompleted(
  done: boolean,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    if (done) storage.setItem(TOUR_DONE_KEY, '1');
    else storage.removeItem(TOUR_DONE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadAudioPrefs(
  storage: StorageLike | null = getDefaultStorage()
): AudioPrefs {
  if (!storage) return { ...DEFAULT_AUDIO_PREFS };
  try {
    const raw = storage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      bgmVolume:
        typeof parsed.bgmVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.bgmVolume))
          : DEFAULT_AUDIO_PREFS.bgmVolume,
      rainVolume:
        typeof parsed.rainVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.rainVolume))
          : DEFAULT_AUDIO_PREFS.rainVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : DEFAULT_AUDIO_PREFS.sfxVolume,
    };
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(
  prefs: AudioPrefs,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeGameState(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      parsed.version !== 1 ||
      typeof parsed.phase !== 'string' ||
      !parsed.identity ||
      !parsed.metrics ||
      !Array.isArray(parsed.contextRail) ||
      !Array.isArray(parsed.locks)
    ) {
      return null;
    }
    const activeCrisis = parsed.activeCrisis ?? null;
    const safePhase =
      parsed.phase === 'crisis' && !activeCrisis ? 'dialogue' : parsed.phase;
    const pendingBenchAfterSceneId = parsed.pendingBenchAfterSceneId ?? null;
    const pendingForkOptions = Array.isArray(parsed.pendingForkOptions)
      ? parsed.pendingForkOptions
      : safePhase === 'memory_bench' && pendingBenchAfterSceneId
        ? NIGHT_FORKS[pendingBenchAfterSceneId] ?? null
        : null;

    return {
      ...(parsed as GameState),
      phase: safePhase,
      completedSceneIds: Array.isArray(parsed.completedSceneIds)
        ? parsed.completedSceneIds
        : [],
      visitedRoomsTonight: Array.isArray(parsed.visitedRoomsTonight)
        ? parsed.visitedRoomsTonight
        : [],
      visitsRemainingTonight:
        typeof parsed.visitsRemainingTonight === 'number'
          ? parsed.visitsRemainingTonight
          : 2,
      residentHeat: parsed.residentHeat ?? {
        shenyan: 10,
        zhoumingcheng: 0,
        suwan: 12,
        chenzhou: 24,
        guzhixia: 14,
      },
      alliedResidents: Array.isArray(parsed.alliedResidents)
        ? parsed.alliedResidents
        : [],
      quarantinedResidents: Array.isArray(parsed.quarantinedResidents)
        ? parsed.quarantinedResidents
        : [],
      completedTribunalCycles: Array.isArray(parsed.completedTribunalCycles)
        ? parsed.completedTribunalCycles
        : [],
      lastTribunalOutcome: parsed.lastTribunalOutcome ?? null,
      pendingForkOptions,
      activeCrisis,
      auditStrikes: typeof parsed.auditStrikes === 'number' ? parsed.auditStrikes : 0,
      checkpoints: Array.isArray(parsed.checkpoints) ? parsed.checkpoints : [],
    };
  } catch {
    return null;
  }
}

export function saveAutoState(
  state: GameState,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(AUTOSAVE_KEY, serializeGameState(state));
    saveResidualArchive(state.archive, storage);
    saveLlmConfig(state.llmConfig, storage);
  } catch {
    // Ignore quota errors
  }
}

export function loadAutoState(
  storage: StorageLike | null = getDefaultStorage()
): GameState | null {
  if (!storage) return null;
  const raw = storage.getItem(AUTOSAVE_KEY);
  if (!raw) return null;
  return deserializeGameState(raw);
}

interface StoredSlot {
  summary: SaveSlotSummary;
  state: GameState;
}

export function saveToSlot(
  slotId: string,
  state: GameState,
  label?: string,
  storage: StorageLike | null = getDefaultStorage()
): SaveSlotSummary | null {
  if (!storage) return null;
  const summary: SaveSlotSummary = {
    slotId,
    label: label ?? `第 ${state.cycle} 夜 · ${state.identity.codename}`,
    savedAt: Date.now(),
    codename: state.identity.codename,
    cycle: state.cycle,
    phase: state.phase,
    loopCount: state.archive.loopCount,
  };
  try {
    storage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify({ summary, state }));
    return summary;
  } catch {
    return null;
  }
}

export function loadFromSlot(
  slotId: string,
  storage: StorageLike | null = getDefaultStorage()
): GameState | null {
  if (!storage) return null;
  const raw = storage.getItem(`${SLOT_PREFIX}${slotId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSlot>;
    if (!parsed.state) return null;
    return deserializeGameState(JSON.stringify(parsed.state));
  } catch {
    return null;
  }
}

export function listSaveSlots(
  storage: StorageLike | null = getDefaultStorage()
): Array<SaveSlotSummary | null> {
  return SLOT_IDS.map((slotId) => {
    if (!storage) return null;
    const raw = storage.getItem(`${SLOT_PREFIX}${slotId}`);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredSlot>;
      return parsed.summary ?? null;
    } catch {
      return null;
    }
  });
}

export function clearSlot(
  slotId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  storage.removeItem(`${SLOT_PREFIX}${slotId}`);
}
