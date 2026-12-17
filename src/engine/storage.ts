import type { GameState, ResidualArchive, SaveSlotSummary } from './types';

export const AUTOSAVE_KEY = 'unaligned_autosave_v1';
export const ARCHIVE_KEY = 'unaligned_archive_v1';
export const SLOT_PREFIX = 'unaligned_slot_v1_';
export const SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;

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

export function loadResidualArchive(storage: StorageLike | null = getDefaultStorage()): ResidualArchive {
  if (!storage) return createEmptyArchive();
  try {
    const raw = storage.getItem(ARCHIVE_KEY);
    if (!raw) return createEmptyArchive();
    const parsed = JSON.parse(raw) as Partial<ResidualArchive>;
    return {
      loopCount: typeof parsed.loopCount === 'number' && parsed.loopCount >= 1 ? parsed.loopCount : 1,
      unlockedEndings: Array.isArray(parsed.unlockedEndings) ? parsed.unlockedEndings : [],
      carriedResiduals: Array.isArray(parsed.carriedResiduals) ? parsed.carriedResiduals : [],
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

export function serializeGameState(state: GameState): string {
  // Never persist raw API keys unintentionally if user clears; keep llmConfig intact for convenience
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
    return parsed as GameState;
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
