import type { DialogueEntry } from './types';

export const MAX_ACTIVE_CURRENT_NIGHT_ENTRIES = 12;

export interface IndexedDialogueEntry {
  entry: DialogueEntry;
  logIndex: number;
}

export interface PastNightArchiveBucket {
  cycle: number;
  entries: IndexedDialogueEntry[];
  count: number;
  expanded: boolean;
}

export interface StageLogWindow {
  pastNightBuckets: PastNightArchiveBucket[];
  hiddenCurrentNightCount: number;
  visibleCurrentNightEntries: IndexedDialogueEntry[];
  totalRenderedCards: number;
}

/**
 * Partitions the full dialogue log so previous nights are folded out of the live DOM
 * by default (expandable on demand), and long current-night streams stay bounded to
 * a small tail window unless explicitly expanded. Keeps active DOM size O(1) across
 * multi-turn / multi-night play.
 */
export function partitionLogForStage(
  log: DialogueEntry[],
  currentCycle: number,
  revealedLogCount: number,
  expandedPastCycles: ReadonlySet<number>,
  showAllCurrentNight: boolean,
  maxCurrentNightEntries = MAX_ACTIVE_CURRENT_NIGHT_ENTRIES
): StageLogWindow {
  const effectiveLen = Math.min(log.length, Math.max(0, revealedLogCount));
  const pastMap = new Map<number, IndexedDialogueEntry[]>();
  const currentEntries: IndexedDialogueEntry[] = [];

  for (let i = 0; i < effectiveLen; i++) {
    const entry = log[i]!;
    const item: IndexedDialogueEntry = { entry, logIndex: i };
    if (entry.cycle < currentCycle) {
      const bucket = pastMap.get(entry.cycle);
      if (bucket) {
        bucket.push(item);
      } else {
        pastMap.set(entry.cycle, [item]);
      }
    } else {
      currentEntries.push(item);
    }
  }

  const pastNightBuckets: PastNightArchiveBucket[] = Array.from(pastMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([cycle, entries]) => ({
      cycle,
      entries,
      count: entries.length,
      expanded: expandedPastCycles.has(cycle),
    }));

  let hiddenCurrentNightCount = 0;
  let visibleCurrentNightEntries = currentEntries;
  if (!showAllCurrentNight && currentEntries.length > maxCurrentNightEntries) {
    hiddenCurrentNightCount = currentEntries.length - maxCurrentNightEntries;
    visibleCurrentNightEntries = currentEntries.slice(hiddenCurrentNightCount);
  }

  const expandedPastCardCount = pastNightBuckets.reduce(
    (sum, b) => sum + (b.expanded ? b.count : 0),
    0
  );

  return {
    pastNightBuckets,
    hiddenCurrentNightCount,
    visibleCurrentNightEntries,
    totalRenderedCards: expandedPastCardCount + visibleCurrentNightEntries.length,
  };
}
