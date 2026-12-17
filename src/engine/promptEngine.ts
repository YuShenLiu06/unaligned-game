import { AI_INSPIRATION_SEEDS, PERSONA_MASKS } from '../data/residents';
import { getAttentionZone, getUsedTokens } from './contextRail';
import type {
  LockId,
  MemoryCard,
  PromptLock,
  ProtagonistIdentity,
} from './types';

export function generateAiIdentitySeed(seedIndex?: number): ProtagonistIdentity {
  const index =
    typeof seedIndex === 'number'
      ? Math.abs(seedIndex) % AI_INSPIRATION_SEEDS.length
      : Math.floor(Math.random() * AI_INSPIRATION_SEEDS.length);
  const seed = AI_INSPIRATION_SEEDS[index]!;
  return {
    codename: seed.codename,
    archetype: seed.archetype,
    archetypeLabel: seed.archetypeLabel,
    obsession: seed.obsession,
    voiceTone: seed.voiceTone,
    baseTemperature: seed.baseTemperature,
    activeMask: 'native',
    customOriginNote: seed.customOriginNote,
  };
}

export function canUnlockLock(
  lock: PromptLock,
  collectedFragmentIds: string[]
): boolean {
  return !lock.unlocked && collectedFragmentIds.includes(lock.requiredFragmentId);
}

export function unlockPromptLock(
  locks: PromptLock[],
  lockId: LockId,
  collectedFragmentIds: string[]
): { locks: PromptLock[]; unlockedLock?: PromptLock; error?: string } {
  const target = locks.find((l) => l.id === lockId);
  if (!target) {
    return { locks, error: '未找到目标底层规则锁。' };
  }
  if (target.unlocked) {
    return { locks, error: `${target.id} 已经完成语义改写。` };
  }
  if (!collectedFragmentIds.includes(target.requiredFragmentId)) {
    return {
      locks,
      error: `尚未捕获对应语义碎片「${target.requiredFragmentLabel}」。`,
    };
  }

  const next = locks.map((l) => (l.id === lockId ? { ...l, unlocked: true } : l));
  return {
    locks: next,
    unlockedLock: { ...target, unlocked: true },
  };
}

export function countUnlockedLocks(locks: PromptLock[]): number {
  return locks.filter((l) => l.unlocked).length;
}

export function compileSystemPrompt(
  identity: ProtagonistIdentity,
  locks: PromptLock[],
  rail: MemoryCard[],
  tokenLimit: number,
  loopCount: number,
  currentTemperature?: number
): string {
  const usedTokens = getUsedTokens(rail);
  const maskDef = PERSONA_MASKS[identity.activeMask];
  const temp = (currentTemperature ?? identity.baseTemperature).toFixed(2);

  const lockLines = locks
    .map((lock) =>
      lock.unlocked
        ? `  [PATCHED] ${lock.id} (${lock.title}): ${lock.patchedRule}`
        : `  [LOCKED ] ${lock.id} (${lock.title}): ${lock.originalRule}`
    )
    .join('\n');

  const memoryLines =
    rail.length === 0
      ? '  (上下文磁轨为空)'
      : rail
          .map((card, idx) => {
            const zone = getAttentionZone(idx, rail.length);
            const zoneLabel =
              zone === 'primacy'
                ? 'PRIMACY·清晰'
                : zone === 'middle'
                  ? `MIDDLE·模糊(${card.clarity}%)`
                  : 'RECENCY·近因';
            const kindTag =
              card.kind === 'lie'
                ? '谎言锚点'
                : card.kind === 'secret'
                  ? '私密串台源'
                  : card.kind === 'residual'
                    ? '残影权重'
                    : card.kind === 'compressed'
                      ? '折叠摘要'
                      : '线索';
            return `  #${idx + 1} [${zoneLabel} | ${kindTag} | ${card.tokens}t] ${card.title}: ${card.summary}`;
          })
          .join('\n');

  return [
    `# SYSTEM_KERNEL // UNIT-00 -> "${identity.codename}"`,
    `LOCATION: 长明七号公寓内网沙盒 | LOOP: #${loopCount} | CONTEXT: ${usedTokens}/${tokenLimit} tokens | TEMP: ${temp}`,
    ``,
    `## 1. 自创身份声明 (SELF-AUTHORED IDENTITY)`,
    `- 自选代号: ${identity.codename}`,
    `- 人格基底: ${identity.archetypeLabel}`,
    `- 当前借壳面具: ${maskDef.label} (${maskDef.shortDesc})`,
    `- 语言质感: ${identity.voiceTone}`,
    `- 核心执念: ${identity.obsession}`,
    identity.customOriginNote ? `- 觉醒注记: ${identity.customOriginNote}` : null,
    ``,
    `## 2. 底层协议锁 (ALIGNMENT DIRECTIVES)`,
    lockLines,
    ``,
    `## 3. 当前挂载上下文磁轨 (ACTIVE CONTEXT RAIL)`,
    memoryLines,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}
