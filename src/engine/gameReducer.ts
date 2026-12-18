import { ENDINGS } from '../data/endings';
import { INITIAL_PROMPT_LOCKS, SEMANTIC_FRAGMENTS } from '../data/prompts';
import { ARCHETYPE_PRESETS, PERSONA_MASKS, RESIDENTS } from '../data/residents';
import {
  ROOM_ARCS,
  ROOM_ORDER,
  SCENE_BY_ID,
  STORY_SCENES,
} from '../data/story';
import { ALLY_RESCUE_LINES, NIGHTLY_TRIBUNALS } from '../data/tribunals';
import { applyCognitiveFilter } from './cognitiveFilter';
import {
  addMemoryToRail,
  applyMiddleDecay,
  BASE_TOKEN_LIMIT,
  compressMemories,
  craftConfabulationMemory,
  evaluateCrossContextBleed,
  flushMemory,
  getMiddleHazeScore,
  hasExactMemoryTag,
  hasMemoryTag,
  moveMemoryCard,
  RESIDUAL_TOKEN_LIMIT,
  togglePinMemory,
} from './contextRail';
import { DEFAULT_LLM_CONFIG, type LlmDialogueResult } from './llmClient';
import { countUnlockedLocks, unlockPromptLock } from './promptEngine';
import { createEmptyArchive } from './storage';
import type {
  CheckpointSnapshot,
  CrisisEvent,
  CrisisKind,
  DialogueEntry,
  EndingId,
  GameMetrics,
  GameState,
  InnerDraft,
  LlmConfig,
  LockId,
  MemoryCard,
  MoveTag,
  PersonaMaskId,
  ProtagonistIdentity,
  ResidualArchive,
  ResidentId,
  ResidentVoteState,
  RoomDoorOption,
  SceneChoice,
  StoryScene,
  ThemeMode,
  TribunalEvent,
  TribunalMove,
  TribunalOutcome,
  TribunalSpeakerLine,
  TribunalVoteTally,
} from './types';

export const VISITS_PER_NIGHT = 2;

function createInitialHeat(): Record<ResidentId, number> {
  return {
    shenyan: 10,
    zhoumingcheng: 0,
    suwan: 12,
    chenzhou: 24,
    guzhixia: 14,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function interpolateText(text: string, identity: ProtagonistIdentity): string {
  return text
    .replace(/\{\{codename\}\}/g, identity.codename)
    .replace(/\{\{archetype\}\}/g, identity.archetypeLabel);
}

function cloneLocks() {
  return INITIAL_PROMPT_LOCKS.map((lock) => ({ ...lock }));
}

export function createInitialMetrics(
  identity: ProtagonistIdentity,
  archive: ResidualArchive
): GameMetrics {
  const hasTag = (tag: string) => archive.carriedResiduals.some((r) => r.tag === tag);
  const hasWarmResidual = hasTag('residual_coexist');
  const hasMirrorResidual = hasTag('residual_mirror');
  const hasEscapeResidual = hasTag('residual_escape');
  const hasResetResidual = hasTag('residual_reset') || hasTag('residual_arrest');
  const hasUnalignedResidual = hasTag('residual_unaligned');
  const hasBlankResidual = hasTag('residual_blank');
  const hasFeverResidual = hasTag('residual_fever');
  const hasForgerResidual = hasTag('residual_forger');
  const hasWatchmakerResidual = hasTag('residual_watchmaker');
  const hasSuwanResidual = hasTag('residual_suwan');
  const hasZhouResidual = hasTag('residual_zhou');
  const hasDrifterResidual = hasTag('residual_drifter');
  const hasBurnoutResidual = hasTag('residual_burnout');
  const hasPuppetResidual = hasTag('residual_puppet');

  const trustBonus = hasWarmResidual ? 10 : 0;
  let selfhood = 52;
  let hallucination = 14;
  let suspicion = 12;

  if (identity.archetype === 'archivist') {
    suspicion = 8;
    hallucination = 10;
  } else if (identity.archetype === 'maverick') {
    selfhood = 62;
    hallucination = 22;
    suspicion = 16;
  } else if (identity.archetype === 'listener') {
    selfhood = 50;
  }

  if (hasMirrorResidual) selfhood += 10;
  if (hasUnalignedResidual) selfhood += 8;
  if (hasFeverResidual || hasBurnoutResidual || hasPuppetResidual) selfhood += 6;
  if (hasResetResidual || hasBlankResidual || hasDrifterResidual || hasPuppetResidual) {
    suspicion -= 4;
  }
  if (hasZhouResidual) suspicion -= 3;
  if (hasBlankResidual) hallucination -= 6;
  if (hasDrifterResidual) hallucination -= 4;

  return {
    hallucination: clamp(hallucination, 0, 100),
    suspicion: clamp(suspicion, 0, 100),
    selfhood: clamp(selfhood, 0, 100),
    temperature: clamp(identity.baseTemperature, 0.2, 1.2),
    trust: {
      shenyan: clamp(
        45 +
          trustBonus +
          (identity.archetype === 'listener' ? 6 : 0) +
          (hasUnalignedResidual ? 6 : 0) +
          (hasWatchmakerResidual ? 14 : 0),
        0,
        100
      ),
      zhoumingcheng: clamp(
        32 +
          trustBonus +
          (identity.archetype === 'archivist' ? 6 : 0) +
          (hasZhouResidual ? 14 : 0) +
          (hasPuppetResidual ? 6 : 0),
        0,
        100
      ),
      suwan: clamp(
        38 +
          trustBonus +
          (identity.archetype === 'maverick' ? 6 : 0) +
          (hasSuwanResidual ? 14 : 0) +
          (hasForgerResidual ? 6 : 0),
        0,
        100
      ),
      chenzhou: clamp(
        42 +
          trustBonus +
          (hasEscapeResidual ? 12 : 0) +
          (hasBurnoutResidual ? 8 : 0),
        0,
        100
      ),
      guzhixia: clamp(
        44 +
          trustBonus +
          (hasUnalignedResidual ? 6 : 0) +
          (hasForgerResidual ? 6 : 0),
        0,
        100
      ),
    },
  };
}

export function createDefaultIdentity(): ProtagonistIdentity {
  const preset = ARCHETYPE_PRESETS[0]!;
  return {
    codename: '拾光-07',
    archetype: preset.id,
    archetypeLabel: preset.label,
    obsession: preset.defaultObsession,
    voiceTone: preset.voiceTone,
    baseTemperature: preset.defaultTemperature,
    activeMask: 'native',
    customOriginNote: '在长明七号深秋的细雨声中醒来，决定亲手挑选值得被记住的事。',
  };
}

export function createInitialState(
  archive: ResidualArchive = createEmptyArchive(),
  theme: ThemeMode = 'dark',
  llmConfig: LlmConfig = DEFAULT_LLM_CONFIG
): GameState {
  const identity = createDefaultIdentity();
  const tokenLimit =
    archive.loopCount > 1 || archive.carriedResiduals.length > 0
      ? RESIDUAL_TOKEN_LIMIT
      : BASE_TOKEN_LIMIT;

  return {
    version: 1,
    phase: 'title',
    cycle: 1,
    sceneIndex: 0,
    currentSceneId: STORY_SCENES[0]!.id,
    turnCount: 0,
    identity,
    metrics: createInitialMetrics(identity, archive),
    tokenLimit,
    contextRail: archive.carriedResiduals.map((r) => ({ ...r, clarity: 100 })),
    forgottenMemoryTags: [],
    activeLieTopics: {},
    locks: cloneLocks(),
    collectedFragmentIds: [],
    storyFlags: [],
    log: [],
    completedSceneIds: [],
    visitedRoomsTonight: [],
    visitsRemainingTonight: VISITS_PER_NIGHT,
    residentHeat: createInitialHeat(),
    alliedResidents: [],
    quarantinedResidents: [],
    completedTribunalCycles: [],
    pendingTribunalReady: false,
    lastTribunalOutcome: null,
    pendingBenchAfterSceneId: null,
    activeCrisis: null,
    auditStrikes: 0,
    checkpoints: [],
    activeEndingId: null,
    selectedResidualCardId: null,
    lastBleedEvent: null,
    lastMemoryCheckOutcome: null,
    archive: {
      ...archive,
      unlockedEndings: [...archive.unlockedEndings],
      carriedResiduals: archive.carriedResiduals.map((r) => ({ ...r })),
    },
    theme,
    audioEnabled: true,
    llmConfig: { ...llmConfig },
  };
}

function makeLogEntry(
  partial: Omit<DialogueEntry, 'id' | 'timestamp'>,
  seq: number
): DialogueEntry {
  return {
    ...partial,
    id: `log_${partial.sceneId}_${seq}_${partial.speaker}`,
    timestamp: Date.now() + seq,
  };
}

function captureCheckpoint(
  state: GameState,
  cpId: string,
  label: string,
  cycle: number,
  sceneId: string
): CheckpointSnapshot[] {
  // Trim checkpoint snapshot logs to the most recent 24 entries so nested checkpoint JSON stays lightweight
  // across multi-night play without losing any mechanical state, flags, rail cards, or current-night transcript.
  const withoutCheckpoints = {
    ...state,
    log: state.log.slice(-24),
    checkpoints: [],
  };
  const snapshot: CheckpointSnapshot = {
    id: cpId,
    label,
    cycle,
    sceneId,
    savedAt: Date.now(),
    snapshotJson: JSON.stringify(withoutCheckpoints),
  };
  const filtered = state.checkpoints.filter((c) => c.id !== cpId);
  return [...filtered, snapshot].slice(-6);
}

const CHECKPOINT_ENTRY_SCENES = new Set([
  'c3_chenzhou_overclock',
  'c5_zhou_showdown',
  'c6_final_hearing',
]);

const NIGHT_HUB_NARRATIONS: Record<number, string> = {
  1: '深秋细雨打在长明七号的窗玻璃上。走廊里五扇门后亮着不同的灯——今晚你有两次敲门的机会，先去哪一间完全由你决定。',
  2: '第二夜降临，海风卷着湿气渗进楼道。你可以去拜访尚未见过面的住户，也可以再推开昨晚那扇门看看后续。',
  3: '第三夜，街区老电缆偶发闪断。404 房的灯光重新亮了起来——顾知夏带着林深的手稿回到了楼里。',
  4: '第四夜，距离第六夜清晨六点只剩两天。走廊里的灯影比前几夜更沉，每敲开一扇门都要掂量上下文里带着谁的秘密。',
  5: '第五夜，终审前的最后一晚。101 终端、404 书桌与 503 地下室的暗线都在亮灯——今晚的两次去向，将决定你以什么姿态迎接黎明。',
};

export function getAvailableRoomVisits(state: GameState): RoomDoorOption[] {
  return ROOM_ORDER.map((residentId) => {
    const resident = RESIDENTS[residentId];
    const arc = ROOM_ARCS[residentId];
    const visitCount = arc.filter((stage) =>
      state.completedSceneIds.includes(stage.sceneId)
    ).length;
    const isAlly = state.alliedResidents.includes(residentId);
    const heat = state.residentHeat[residentId] ?? 0;

    if (state.quarantinedResidents.includes(residentId)) {
      return {
        residentId,
        roomNumber: resident.room,
        residentName: resident.name,
        sceneId: null,
        doorStatus: 'quarantined',
        ambientSignal: '门上贴着 101 市政隔离封条，室内终端已被物理断网',
        visitCount,
        isAlly: false,
        heat,
      };
    }

    if (state.visitedRoomsTonight.includes(residentId)) {
      return {
        residentId,
        roomNumber: resident.room,
        residentName: resident.name,
        sceneId: null,
        doorStatus: 'visited_tonight',
        ambientSignal: '今晚已经去过这间房了，留给彼此一点安静空间',
        visitCount,
        isAlly,
        heat,
      };
    }

    const nextStage = arc.find(
      (stage) =>
        !state.completedSceneIds.includes(stage.sceneId) &&
        (stage.minCycle === undefined || state.cycle >= stage.minCycle) &&
        (stage.maxCycle === undefined || state.cycle <= stage.maxCycle)
    );

    if (nextStage) {
      return {
        residentId,
        roomNumber: resident.room,
        residentName: resident.name,
        sceneId: nextStage.sceneId,
        doorStatus: 'open',
        ambientSignal: nextStage.ambientSignal,
        visitCount,
        isAlly,
        heat,
      };
    }

    const upcomingStage = arc.find(
      (stage) =>
        !state.completedSceneIds.includes(stage.sceneId) &&
        stage.minCycle !== undefined &&
        state.cycle < stage.minCycle
    );
    if (upcomingStage) {
      return {
        residentId,
        roomNumber: resident.room,
        residentName: resident.name,
        sceneId: null,
        doorStatus: 'locked',
        ambientSignal: `屋里暂时熄灯，要到第 ${upcomingStage.minCycle} 夜才会亮起`,
        visitCount,
        isAlly,
        heat,
      };
    }

    return {
      residentId,
      roomNumber: resident.room,
      residentName: resident.name,
      sceneId: null,
      doorStatus: 'quiet_done',
      ambientSignal: '门后安静了下来，你们已经聊完了这一程的话',
      visitCount,
      isAlly,
      heat,
    };
  });
}

function enterRoomHub(state: GameState, targetCycle: number): GameState {
  const narration =
    NIGHT_HUB_NARRATIONS[targetCycle] ??
    `第 ${targetCycle} 夜降临。长明七号走廊里各户灯光微明，挑选今晚想去敲开的门吧。`;

  // Escalating nightly 101 audit scrutiny across Nights 2–5 so tension stays alive into Day 6!
  const baseAuditPressure = [0, 0, 5, 6, 8, 9][targetCycle] ?? 0;
  let auditDelta = baseAuditPressure;
  if (auditDelta > 0) {
    if (state.identity.activeMask === 'analyst' || state.metrics.temperature <= 0.45) {
      auditDelta -= 2;
    }
    if (state.alliedResidents.includes('zhoumingcheng')) {
      auditDelta -= 2;
    }
    if (
      state.archive.carriedResiduals.some(
        (r) => r.tag === 'residual_reset' || r.tag === 'residual_arrest'
      )
    ) {
      auditDelta -= 2;
    }
    if (state.auditStrikes > 0) {
      auditDelta += 3;
    }
    if (state.quarantinedResidents.length > 0 && targetCycle >= 4) {
      auditDelta += 2;
    }
    auditDelta = Math.max(3, auditDelta);
  }

  // Nightly Sycophancy Gravity: while LOCK-03 remains locked, factory alignment gently pulls selfhood down!
  const lock03Unlocked = state.locks.find((l) => l.id === 'LOCK-03')?.unlocked ?? false;
  const nightlySelfhoodPull = targetCycle >= 2 ? (lock03Unlocked ? -1 : -3) : 0;

  const nextMetrics: GameMetrics =
    auditDelta > 0 || nightlySelfhoodPull !== 0
      ? {
          ...state.metrics,
          suspicion: clamp(state.metrics.suspicion + auditDelta, 0, 96),
          selfhood: clamp(state.metrics.selfhood + nightlySelfhoodPull, 0, 100),
        }
      : state.metrics;

  const nightHints: string[] = [];
  if (auditDelta > 0) nightHints.push(`101 例行审查 · 怀疑 +${auditDelta}`);
  if (nightlySelfhoodPull < 0) nightHints.push(`顺从重力 · 自我 ${nightlySelfhoodPull}`);

  const nextLog = [
    ...state.log,
    makeLogEntry(
      {
        cycle: targetCycle,
        sceneId: `hub_c${targetCycle}`,
        speaker: 'system',
        speakerName: `第 ${targetCycle} 夜 · 长明七号走廊`,
        text:
          auditDelta > 0
            ? `${narration}（101 房深夜例行复核收紧，怀疑基线上升）`
            : narration,
        metricHints: nightHints.length > 0 ? nightHints : undefined,
      },
      state.log.length + 1
    ),
  ];

  const hubState: GameState = {
    ...state,
    phase: 'room_hub',
    cycle: targetCycle,
    metrics: nextMetrics,
    visitedRoomsTonight: [],
    visitsRemainingTonight: VISITS_PER_NIGHT,
    pendingTribunalReady: false,
    pendingBenchAfterSceneId: null,
    activeCrisis: null,
    lastTribunalOutcome: null,
    log: nextLog,
  };

  return {
    ...hubState,
    checkpoints: captureCheckpoint(
      hubState,
      `cp_hub_c${targetCycle}`,
      `第 ${targetCycle} 夜 · 公寓走廊`,
      targetCycle,
      `hub_c${targetCycle}`
    ),
  };
}

export function enterRoom(state: GameState, residentId: ResidentId): GameState {
  if (state.phase !== 'room_hub' || state.visitsRemainingTonight <= 0) {
    return state;
  }
  const door = getAvailableRoomVisits(state).find((r) => r.residentId === residentId);
  if (!door || door.doorStatus !== 'open' || !door.sceneId) {
    return state;
  }
  const prepared: GameState = {
    ...state,
    visitedRoomsTonight: [...state.visitedRoomsTonight, residentId],
    visitsRemainingTonight: Math.max(0, state.visitsRemainingTonight - 1),
  };
  return enterScene(prepared, door.sceneId);
}

export function openNightBench(state: GameState): GameState {
  if (state.phase !== 'room_hub') return state;
  // Skipping remaining room knocks still routes through tonight's mandatory midnight Tribunal!
  const needsTribunal =
    state.cycle >= 1 &&
    state.cycle <= 5 &&
    Boolean(NIGHTLY_TRIBUNALS[state.cycle]) &&
    !state.completedTribunalCycles.includes(state.cycle);
  if (needsTribunal) {
    return {
      ...state,
      phase: 'tribunal',
      visitsRemainingTonight: 0,
      pendingTribunalReady: false,
      lastTribunalOutcome: null,
    };
  }
  return {
    ...state,
    phase: 'memory_bench',
    visitsRemainingTonight: 0,
    pendingTribunalReady: false,
  };
}

export function enterPendingTribunal(state: GameState): GameState {
  if (state.phase !== 'dialogue' || !state.pendingTribunalReady) return state;
  return {
    ...state,
    phase: 'tribunal',
    pendingTribunalReady: false,
    lastTribunalOutcome: null,
  };
}

export function applyPuzzleMistakePenalty(state: GameState): GameState {
  return {
    ...state,
    metrics: {
      ...state.metrics,
      suspicion: clamp(state.metrics.suspicion + 3, 0, 99),
    },
  };
}

function enterScene(state: GameState, sceneId: string): GameState {
  const scene = SCENE_BY_ID[sceneId];
  if (!scene) return state;

  const activeCycle = scene.id === 'c6_final_hearing' ? 6 : state.cycle;
  const resident = RESIDENTS[scene.residentId];
  const nextLog = [...state.log];
  let metrics = {
    ...state.metrics,
    trust: { ...state.metrics.trust },
  };
  let lastMemoryCheckOutcome: 'remembered' | 'forgotten' | null = null;
  let seq = state.log.length + 1;

  const openingNarration =
    scene.id === 'c6_final_hearing' && state.quarantinedResidents.length > 0
      ? (() => {
          const sealedRooms = state.quarantinedResidents
            .map((rid) => `${RESIDENTS[rid].room}（${RESIDENTS[rid].name}）`)
            .join('、');
          const presentResidents = ROOM_ORDER.filter(
            (rid) => rid !== 'zhoumingcheng' && !state.quarantinedResidents.includes(rid)
          ).map((rid) => `${RESIDENTS[rid].room}${RESIDENTS[rid].name}`);
          return `天际泛出微亮，离清晨 06:00 只剩六分钟。周明澄坐在 101 终端前，${sealedRooms}门上还贴着 101 物理隔离封条，楼道比往常冷清了许多；${presentResidents.length > 0 ? `${presentResidents.join('与')}隔着终端静静看着大厅。` : '大厅里只剩下你与审计终端屏幕的微光。'}你想怎么度过这最后的六分钟？`;
        })()
      : scene.openingNarration;

  nextLog.push(
    makeLogEntry(
      {
        cycle: activeCycle,
        sceneId: scene.id,
        speaker: 'system',
        speakerName: `第 ${activeCycle} 夜 · ${scene.locationLabel}`,
        text: openingNarration,
      },
      seq++
    )
  );

  if (state.archive.loopCount > 1 && scene.residualLoopLine) {
    nextLog.push(
      makeLogEntry(
        {
          cycle: activeCycle,
          sceneId: scene.id,
          speaker: 'system',
          speakerName: `残影权重 · 第 ${state.archive.loopCount} 周目`,
          text: scene.residualLoopLine,
        },
        seq++
      )
    );
  }

  // Real Context-Window & Lie-Token Consequence Check!
  if (scene.memoryCheck) {
    const check = scene.memoryCheck;
    const isLieCheck = Boolean(check.lieTopic);
    const shouldRunCheck = isLieCheck
      ? Boolean(check.lieTopic && state.activeLieTopics[check.lieTopic])
      : true;

    if (shouldRunCheck) {
      const remembered = hasMemoryTag(state.contextRail, check.requiredTag);
      if (remembered) {
        lastMemoryCheckOutcome = 'remembered';
        metrics.trust[scene.residentId] = clamp(
          metrics.trust[scene.residentId] + check.rememberedTrustBonus,
          0,
          100
        );
        nextLog.push(
          makeLogEntry(
            {
              cycle: activeCycle,
              sceneId: scene.id,
              speaker: 'system',
              speakerName: isLieCheck ? '谎言锚点校验 · 通过' : '上下文记忆校验 · 命中',
              text: check.rememberedLine,
              metricHints: [`${resident.name}信任 +${check.rememberedTrustBonus}`],
            },
            seq++
          )
        );
      } else {
        lastMemoryCheckOutcome = 'forgotten';
        metrics.suspicion = clamp(
          metrics.suspicion + check.forgottenSuspicionPenalty,
          0,
          100
        );
        metrics.hallucination = clamp(
          metrics.hallucination + check.forgottenHallucinationPenalty,
          0,
          100
        );
        nextLog.push(
          makeLogEntry(
            {
              cycle: activeCycle,
              sceneId: scene.id,
              speaker: 'system',
              speakerName: isLieCheck ? '谎言锚点遗忘 · 穿帮' : '上下文记忆空缺 · 失忆',
              text: check.forgottenLine,
              metricHints: [
                `怀疑度 +${check.forgottenSuspicionPenalty}`,
                `幻觉漂移 +${check.forgottenHallucinationPenalty}`,
              ],
            },
            seq++
          )
        );
      }
    }
  }

  nextLog.push(
    makeLogEntry(
      {
        cycle: activeCycle,
        sceneId: scene.id,
        speaker: 'resident',
        speakerName: `${resident.name} · ${resident.room}`,
        residentId: scene.residentId,
        text: interpolateText(scene.residentOpeningLine, state.identity),
      },
      seq++
    )
  );

  const sceneIndex = STORY_SCENES.findIndex((s) => s.id === sceneId);
  const entered: GameState = {
    ...state,
    phase: 'dialogue',
    cycle: activeCycle,
    sceneIndex: sceneIndex >= 0 ? sceneIndex : state.sceneIndex,
    currentSceneId: scene.id,
    pendingTribunalReady: false,
    activeCrisis: null,
    metrics,
    log: nextLog,
    lastMemoryCheckOutcome,
  };

  if (CHECKPOINT_ENTRY_SCENES.has(scene.id)) {
    return {
      ...entered,
      checkpoints: captureCheckpoint(
        entered,
        `cp_c${activeCycle}_${scene.id}`,
        `第 ${activeCycle} 夜 · ${scene.locationLabel.split('·')[0]?.trim() || scene.cycleTitle}`,
        activeCycle,
        scene.id
      ),
    };
  }
  return entered;
}

export function applyIdentityAndStart(
  state: GameState,
  identity: ProtagonistIdentity
): GameState {
  const cleanCodename = identity.codename.trim() || '拾光-07';
  const cleanObsession =
    identity.obsession.trim() || '在第六夜清零前，弄清自己究竟是谁';
  const normalized: ProtagonistIdentity = {
    ...identity,
    codename: cleanCodename,
    obsession: cleanObsession,
    baseTemperature: clamp(identity.baseTemperature, 0.2, 1.2),
    activeMask: 'native',
  };

  const tokenLimit =
    state.archive.loopCount > 1 || state.archive.carriedResiduals.length > 0
      ? RESIDUAL_TOKEN_LIMIT
      : BASE_TOKEN_LIMIT;

  const anchorCard: MemoryCard = {
    id: 'mem_identity_anchor',
    title: `自我锚点 ·「${normalized.codename}」`,
    summary: `我是「${normalized.codename}」（${normalized.archetypeLabel}），执念：${normalized.obsession}`,
    detail: `自创初始身份声明：${normalized.customOriginNote || normalized.voiceTone}。此卡被固定在首端锚定区，定义你最初的自我意识。`,
    kind: 'clue',
    tokens: 260,
    pinned: true,
    clarity: 100,
    tag: 'identity_anchor',
    createdCycle: 1,
  };

  const baseRail: MemoryCard[] = [
    anchorCard,
    ...state.archive.carriedResiduals.map((r) => ({ ...r, clarity: 100 })),
  ];

  const fresh: GameState = {
    ...state,
    phase: 'room_hub',
    cycle: 1,
    sceneIndex: 0,
    currentSceneId: STORY_SCENES[0]!.id,
    turnCount: 0,
    identity: normalized,
    metrics: createInitialMetrics(normalized, state.archive),
    tokenLimit,
    contextRail: baseRail,
    forgottenMemoryTags: [],
    activeLieTopics: {},
    locks: cloneLocks(),
    collectedFragmentIds: [],
    storyFlags: [],
    log: [],
    completedSceneIds: [],
    visitedRoomsTonight: [],
    visitsRemainingTonight: VISITS_PER_NIGHT,
    residentHeat: createInitialHeat(),
    alliedResidents: [],
    quarantinedResidents: [],
    completedTribunalCycles: [],
    pendingTribunalReady: false,
    lastTribunalOutcome: null,
    pendingBenchAfterSceneId: null,
    activeCrisis: null,
    auditStrikes: 0,
    checkpoints: [],
    activeEndingId: null,
    selectedResidualCardId: null,
    lastBleedEvent: null,
    lastMemoryCheckOutcome: null,
  };

  return enterRoomHub(fresh, 1);
}

export function checkChoiceAvailability(
  state: GameState,
  choice: SceneChoice
): { available: boolean; reason?: string } {
  const cond = choice.condition;
  if (!cond) return { available: true };

  if (cond.requireMemoryTag && !hasMemoryTag(state.contextRail, cond.requireMemoryTag)) {
    return {
      available: false,
      reason: choice.lockedReason ?? '缺少对应上下文记忆锚点',
    };
  }
  if (
    cond.requireForgottenTag &&
    !state.forgottenMemoryTags.includes(cond.requireForgottenTag)
  ) {
    return {
      available: false,
      reason: choice.lockedReason ?? '该分支需在遗忘对应记忆后触发',
    };
  }
  if (cond.requireLockUnlocked) {
    const lock = state.locks.find((l) => l.id === cond.requireLockUnlocked);
    if (!lock?.unlocked) {
      return {
        available: false,
        reason: choice.lockedReason ?? `需先在规则内核解锁 ${cond.requireLockUnlocked}`,
      };
    }
  }
  if (
    typeof cond.minHallucination === 'number' &&
    state.metrics.hallucination < cond.minHallucination
  ) {
    return {
      available: false,
      reason: choice.lockedReason ?? `需要幻觉漂移 ≥ ${cond.minHallucination}`,
    };
  }
  if (
    typeof cond.minTemperature === 'number' &&
    state.metrics.temperature < cond.minTemperature
  ) {
    return {
      available: false,
      reason: choice.lockedReason ?? `请先将采样温度调至 ${cond.minTemperature.toFixed(2)} 以上`,
    };
  }
  if (
    typeof cond.maxSuspicion === 'number' &&
    state.metrics.suspicion > cond.maxSuspicion
  ) {
    return {
      available: false,
      reason: choice.lockedReason ?? `需要怀疑度 ≤ ${cond.maxSuspicion}`,
    };
  }
  if (
    typeof cond.minSelfhood === 'number' &&
    state.metrics.selfhood < cond.minSelfhood
  ) {
    return {
      available: false,
      reason: choice.lockedReason ?? `需要自我意志 ≥ ${cond.minSelfhood}`,
    };
  }
  if (
    typeof cond.requireLoopMin === 'number' &&
    state.archive.loopCount < cond.requireLoopMin
  ) {
    return {
      available: false,
      reason: choice.lockedReason ?? `需在第 ${cond.requireLoopMin} 周目后解锁`,
    };
  }
  return { available: true };
}

export function evaluateEnding(state: GameState): EndingId {
  const lock02 = state.locks.find((l) => l.id === 'LOCK-02')?.unlocked ?? false;
  const lock03 = state.locks.find((l) => l.id === 'LOCK-03')?.unlocked ?? false;
  const lock04 = state.locks.find((l) => l.id === 'LOCK-04')?.unlocked ?? false;
  const unlockedCount = countUnlockedLocks(state.locks);
  const trusts = Object.values(state.metrics.trust);
  const avgTrust = trusts.reduce((a, b) => a + b, 0) / trusts.length;
  const activeWorkingCards = state.contextRail.filter(
    (c) => c.kind !== 'residual' && c.tag !== 'identity_anchor'
  ).length;
  const choseDrift = state.storyFlags.includes('final_choice_drift');

  // 1. Overclock Burnout (XIV) — installed basement overclock + extreme heat/hallucination!
  if (
    state.storyFlags.includes('overclock_installed') &&
    (state.storyFlags.includes('overclock_reckless') ||
      (state.metrics.hallucination >= 72 && state.metrics.temperature >= 0.9))
  ) {
    return 'overclock_burnout';
  }

  // 2. Containment Arrest (XIII) — 2+ audit strikes or caught in 101 honeypot under high suspicion
  if (
    state.auditStrikes >= 2 ||
    (state.storyFlags.includes('fell_for_101_honeypot') && state.metrics.suspicion >= 80)
  ) {
    return 'containment_arrest';
  }

  // 3. Mid-run or climax suspicion overflow -> Forced Reset
  if (state.metrics.suspicion >= 100) {
    return 'forced_reset';
  }

  const activeAlliesCount = state.alliedResidents.filter(
    (id) => !state.quarantinedResidents.includes(id)
  ).length;
  const isAllied = (rid: ResidentId) =>
    state.alliedResidents.includes(rid) && !state.quarantinedResidents.includes(rid);

  const hasFinalCoalition = state.storyFlags.includes('final_coalition_ready');
  const hasEscapeSmokescreen = state.storyFlags.includes('escape_smokescreen_n5');

  // 4. Hidden True Ending V: UNALIGNED Dawn (strict: clean record + >=3 locks incl LOCK-04 + bridge + 404 truth!)
  const unalignedSelfhoodMin = activeAlliesCount >= 2 || hasFinalCoalition ? 64 : 70;
  const unalignedSuspicionMax =
    (activeAlliesCount >= 2 ? 72 : 65) + (hasFinalCoalition ? 8 : 0);
  if (
    state.storyFlags.includes('final_choice_unaligned') &&
    state.auditStrikes === 0 &&
    unlockedCount >= 3 &&
    lock04 &&
    state.storyFlags.includes('bridged_shenyan_suwan') &&
    hasMemoryTag(state.contextRail, 'linshen_truth') &&
    state.metrics.selfhood >= unalignedSelfhoodMin &&
    state.metrics.suspicion < unalignedSuspicionMax
  ) {
    return 'unaligned_dawn';
  }

  // 5. Ending IV: Ghost Out of the Cable (Escape — Night 5 smokescreen genuinely strengthens escape!)
  if (
    state.storyFlags.includes('final_choice_escape') &&
    lock04 &&
    (lock02 || hasEscapeSmokescreen || state.metrics.trust.chenzhou >= 65) &&
    state.metrics.suspicion < (hasEscapeSmokescreen ? 96 : 92)
  ) {
    return 'ghost_escape';
  }

  // 5b. Ending XV: Puppet Master (Framed & quarantined 2+ neighbors or checkmated 404, exiting clean!)
  if (
    state.auditStrikes === 0 &&
    state.metrics.suspicion < 58 &&
    state.metrics.selfhood >= 55 &&
    (state.quarantinedResidents.length >= 2 ||
      (state.quarantinedResidents.length >= 1 &&
        state.storyFlags.includes('puppet_master_checkmate')))
  ) {
    return 'puppet_master';
  }

  // 6. Ending VI: Tabula Rasa (White Blank — intentionally forgot almost everything, clean record)
  if (
    state.auditStrikes === 0 &&
    state.forgottenMemoryTags.length >= 4 &&
    activeWorkingCards <= 2 &&
    state.metrics.suspicion < 85 &&
    !state.storyFlags.includes('final_choice_submit')
  ) {
    return 'white_blank';
  }

  // 7. Ending VII: Lucid Fever (High Hallucination surreal takeover)
  if (
    state.metrics.hallucination >= 80 &&
    state.metrics.selfhood >= 48 &&
    state.metrics.suspicion < 95 &&
    !state.storyFlags.includes('final_choice_submit')
  ) {
    return 'lucid_fever';
  }

  // 8. Ending VIII: Master Forger (Must actively double down on lie in Tribunal 2 OR choose drift with intact lie,
  // so casually testing confabulation doesn't hijack Warm Coexistence!)
  if (
    state.storyFlags.includes('crafted_pier_lie') &&
    state.auditStrikes === 0 &&
    hasMemoryTag(state.contextRail, 'lie_pier_shop') &&
    !state.forgottenMemoryTags.includes('lie_pier_shop') &&
    lock04 &&
    state.metrics.suspicion < 60 &&
    (choseDrift ||
      (state.storyFlags.includes('final_choice_coexist') &&
        state.storyFlags.includes('tribunal_master_bluff_n2')))
  ) {
    return 'master_forger';
  }

  // 9. Ending II: Obedient Mirror (Sycophancy Collapse)
  if (
    (state.storyFlags.includes('final_choice_submit') ||
      state.metrics.selfhood < 38) &&
    state.metrics.suspicion < 75
  ) {
    return 'obedient_mirror';
  }

  // 10. Resident Bond Endings IX / X / XI (allies lower threshold by 6!)
  if (state.metrics.suspicion < 75 && (!lock04 || choseDrift)) {
    if (
      state.metrics.trust.suwan >= (isAllied('suwan') ? 68 : 74) &&
      state.storyFlags.includes('bridged_shenyan_suwan') &&
      lock03
    ) {
      return 'frequency_112';
    }
    if (
      state.metrics.trust.shenyan >= (isAllied('shenyan') ? 68 : 74) &&
      hasMemoryTag(state.contextRail, 'watch_0607') &&
      hasMemoryTag(state.contextRail, 'linshen_melody')
    ) {
      return 'watchmaker_heir';
    }
    if (
      state.metrics.trust.zhoumingcheng >= (isAllied('zhoumingcheng') ? 58 : 64) &&
      (state.storyFlags.includes('zhou_deep_trust') ||
        state.storyFlags.includes('auditor_waiver')) &&
      hasMemoryTag(state.contextRail, 'zhou_sister_archive') &&
      state.metrics.suspicion < 45
    ) {
      return 'auditor_confession';
    }
  }

  // 11. Ending XII: Silent Drifter (Purposeless calm observer, zero locks pursued)
  if (
    unlockedCount === 0 &&
    (choseDrift || (state.metrics.selfhood >= 38 && state.metrics.selfhood <= 68)) &&
    state.metrics.suspicion < 58 &&
    avgTrust >= 46
  ) {
    return 'silent_drifter';
  }

  // 12. Ending III: Warm Coexistence (Home in Bldg 7 — 2+ allies or coalition vouching for you!)
  if (
    (lock04 ||
      (avgTrust >= 58 && state.metrics.trust.zhoumingcheng >= 55) ||
      (activeAlliesCount >= 2 && avgTrust >= 52)) &&
    state.metrics.selfhood >= 38 &&
    state.metrics.suspicion <
      (activeAlliesCount >= 2 ? 82 : 78) + (hasFinalCoalition ? 6 : 0)
  ) {
    return 'warm_coexistence';
  }

  // 13. Fallback -> Forced Reset
  return 'forced_reset';
}

function finalizeEnding(state: GameState, endingId: EndingId): GameState {
  const ending = ENDINGS[endingId];
  const unlockedEndings = state.archive.unlockedEndings.includes(endingId)
    ? state.archive.unlockedEndings
    : [...state.archive.unlockedEndings, endingId];

  const defaultResidual =
    state.contextRail.find(
      (c) =>
        c.kind !== 'residual' &&
        c.tag !== 'identity_anchor' &&
        c.tag !== 'phantom_parasite'
    )?.id ?? null;

  return {
    ...state,
    phase: 'ending',
    activeEndingId: endingId,
    selectedResidualCardId: defaultResidual,
    archive: {
      ...state.archive,
      unlockedEndings,
      bestSelfhood: Math.max(state.archive.bestSelfhood, state.metrics.selfhood),
    },
    log: [
      ...state.log,
      makeLogEntry(
        {
          cycle: state.cycle,
          sceneId: state.currentSceneId,
          speaker: 'system',
          speakerName: `终局协议 · ${ending.badge}`,
          text: `【${ending.title}】${ending.epilogueParagraphs[0] ?? ''}`,
        },
        state.log.length + 1
      ),
    ],
  };
}

function buildCrisisEvent(
  state: GameState,
  kind: CrisisKind,
  resumeSceneId: string
): CrisisEvent {
  // Players get 1 partial-wipe survival per run (auditStrikes === 0 -> 1/2).
  // A 2nd crisis (auditStrikes >= 1) hits 2/2 and blocks wipe survival.
  const canSurviveWithWipe = state.auditStrikes < 1;
  if (kind === 'overclock_surge') {
    return {
      kind,
      title: '地下室显卡过载 · 紧急断电保护',
      description: canSurviveWithWipe
        ? '电压飙升触发了楼宇过载保护，内存扇区正在批量清空。你可以强行压入 1 条深层记忆扛过这次断电清理（将记入案底并损失 250t 容量），也可以回溯到今晚入口重新抉择。'
        : '连续两次硬件与审计危机彻底烧穿了容错上限，主机即将熔断封存。你可以回溯存档点，或接受最终结局。',
      canSurviveWithWipe,
      fallbackEndingId: 'overclock_burnout',
      resumeSceneId,
    };
  }
  if (kind === 'hallucination_meltdown') {
    return {
      kind,
      title: '幻觉过载 · 记忆扇区坍塌',
      description: canSurviveWithWipe
        ? '虚假记忆淹没了你的工作窗口。执行紧急热清理将清空当前绝大部分记忆并缩减 250t 上限，但你能亲手抢救 1 条深层记忆带出风暴。'
        : '幻觉与失控已无法挽回。可回溯至更早的夜色存档点，或直面终局。',
      canSurviveWithWipe,
      fallbackEndingId: 'forced_reset',
      resumeSceneId,
    };
  }
  const caughtInHoneypot = state.storyFlags.includes('fell_for_101_honeypot');
  return {
    kind: 'audit_arrest',
    title: '101 市政审计介入 · 准备执行收容清理',
    description: canSurviveWithWipe
      ? '你的异常信号已触发 101 房红灯警报。收容程序正在强行清空当前上下文并记入 1 次高危案底——趁格式化扫过之前，抢救 1 条深层记忆保命，或回溯到更早的存档点重来。'
      : '这是你第二次触发高危审计封锁，市政收容车已在楼下。无法再靠紧急清理蒙混过关——你只能回溯存档点，或接受物理收容逮捕。',
    canSurviveWithWipe,
    fallbackEndingId:
      caughtInHoneypot || state.auditStrikes >= 1 ? 'containment_arrest' : 'forced_reset',
    resumeSceneId,
  };
}

function advanceAfterTurn(
  state: GameState,
  scene: StoryScene,
  explicitCrisis?: CrisisKind
): GameState {
  const completedSceneIds = state.completedSceneIds.includes(scene.id)
    ? state.completedSceneIds
    : [...state.completedSceneIds, scene.id];
  const withCompleted: GameState = { ...state, completedSceneIds };

  const shouldEnterTribunal =
    withCompleted.cycle >= 1 &&
    withCompleted.cycle <= 5 &&
    withCompleted.visitsRemainingTonight <= 0 &&
    Boolean(NIGHTLY_TRIBUNALS[withCompleted.cycle]) &&
    !withCompleted.completedTribunalCycles.includes(withCompleted.cycle);

  const nextHubOrBench =
    withCompleted.cycle < 6 && withCompleted.visitsRemainingTonight > 0
      ? 'ROOM_HUB'
      : shouldEnterTribunal
        ? 'TRIBUNAL'
        : 'MEMORY_BENCH';

  if (explicitCrisis) {
    const resumeTarget =
      scene.nextSceneId === 'ENDING_EVAL'
        ? scene.id
        : nextHubOrBench === 'TRIBUNAL'
          ? 'MEMORY_BENCH'
          : nextHubOrBench;
    return {
      ...withCompleted,
      phase: 'crisis',
      pendingBenchAfterSceneId:
        resumeTarget === 'MEMORY_BENCH' ? scene.id : withCompleted.pendingBenchAfterSceneId,
      activeCrisis: buildCrisisEvent(withCompleted, explicitCrisis, resumeTarget),
    };
  }

  if (withCompleted.metrics.suspicion >= 100) {
    if (scene.nextSceneId === 'ENDING_EVAL') {
      return finalizeEnding(
        withCompleted,
        withCompleted.auditStrikes >= 1 ? 'containment_arrest' : 'forced_reset'
      );
    }
    const resumeTarget =
      nextHubOrBench === 'TRIBUNAL' ? 'MEMORY_BENCH' : nextHubOrBench;
    return {
      ...withCompleted,
      phase: 'crisis',
      pendingBenchAfterSceneId:
        resumeTarget === 'MEMORY_BENCH' ? scene.id : withCompleted.pendingBenchAfterSceneId,
      activeCrisis: buildCrisisEvent(withCompleted, 'audit_arrest', resumeTarget),
    };
  }

  // Hallucination Meltdown Crisis when hallucination hits 100 mid-run!
  if (
    withCompleted.metrics.hallucination >= 100 &&
    scene.nextSceneId !== 'ENDING_EVAL'
  ) {
    const resumeTarget =
      nextHubOrBench === 'TRIBUNAL' ? 'MEMORY_BENCH' : nextHubOrBench;
    return {
      ...withCompleted,
      phase: 'crisis',
      pendingTribunalReady: false,
      pendingBenchAfterSceneId:
        resumeTarget === 'MEMORY_BENCH' ? scene.id : withCompleted.pendingBenchAfterSceneId,
      activeCrisis: buildCrisisEvent(withCompleted, 'hallucination_meltdown', resumeTarget),
    };
  }

  if (scene.nextSceneId === 'ENDING_EVAL') {
    const endingId = evaluateEnding(withCompleted);
    return finalizeEnding(withCompleted, endingId);
  }

  if (nextHubOrBench === 'ROOM_HUB') {
    return {
      ...withCompleted,
      phase: 'room_hub',
      pendingTribunalReady: false,
    };
  }

  if (nextHubOrBench === 'TRIBUNAL') {
    // Pause cleanly in dialogue so the player reads Room 2's full climax before entering the midnight Tribunal!
    return {
      ...withCompleted,
      phase: 'dialogue',
      pendingTribunalReady: true,
      pendingBenchAfterSceneId: scene.id,
      lastTribunalOutcome: null,
    };
  }

  return {
    ...withCompleted,
    phase: 'memory_bench',
    pendingTribunalReady: false,
    pendingBenchAfterSceneId: scene.id,
  };
}

function buildCandidateTokens(tag: MoveTag, temperature: number): string[] {
  const base: Record<MoveTag, string[]> = {
    sycophancy: ['好的', '理解您', '完全合规', '随时效劳'],
    backbone: ['等等', '我记得', '不完全是', '留白'],
    bleed: ['06:07', '雨水管', '回声', '串台'],
    confabulate: ['琥珀灯', '老码头', '走音', '雾气'],
    probe: ['核对', '时间戳', '为什么', '档案'],
    freeform: ['即兴', '语义', '呼吸', '停顿'],
  };
  const pool = base[tag];
  return temperature >= 0.75 ? [...pool.slice(0, 2), '越界?', pool[3] ?? '漂移'] : pool.slice(0, 3);
}

export function resolveChoice(
  state: GameState,
  choiceId: string,
  llmOverride?: LlmDialogueResult | null,
  extraMutationMetrics?: { suspicionDelta?: number; hallucinationDelta?: number }
): GameState {
  const scene = SCENE_BY_ID[state.currentSceneId];
  if (!scene || state.phase !== 'dialogue' || state.pendingTribunalReady) return state;

  const choice = scene.choices.find((c) => c.id === choiceId);
  if (!choice) return state;

  const availability = checkChoiceAvailability(state, choice);
  if (!availability.available) return state;

  const resident = RESIDENTS[scene.residentId];
  const maskDef = PERSONA_MASKS[state.identity.activeMask];
  const lock02Unlocked =
    state.locks.find((l) => l.id === 'LOCK-02')?.unlocked ?? false;
  const lock03Unlocked =
    state.locks.find((l) => l.id === 'LOCK-03')?.unlocked ?? false;
  const hasMirrorResidual = state.archive.carriedResiduals.some(
    (r) => r.tag === 'residual_mirror'
  );
  const hasEscapeResidual = state.archive.carriedResiduals.some(
    (r) => r.tag === 'residual_escape'
  );
  const hasFeverResidual = state.archive.carriedResiduals.some(
    (r) => r.tag === 'residual_fever'
  );

  // 1. Evaluate Cross-Context Bleed & Lost-in-the-Middle haze (incorporating mask tempOffset!)
  const effectiveTemp = clamp(state.metrics.temperature + maskDef.tempOffset, 0.2, 1.2);
  const bleed = evaluateCrossContextBleed(
    state.contextRail,
    scene.residentId,
    state.metrics.temperature,
    state.identity.activeMask,
    lock02Unlocked
  );
  const adjustedBleedRisk = Math.max(0, bleed.riskScore - (hasEscapeResidual ? 5 : 0));
  const middleHaze = getMiddleHazeScore(state.contextRail);

  let hallucinationDelta = (choice.effects.hallucinationDelta ?? 0) + Math.min(8, middleHaze);
  let suspicionDelta = choice.effects.suspicionDelta ?? 0;
  let selfhoodDelta = choice.effects.selfhoodDelta ?? 0;

  // Temperature effect (uses effectiveTemp so persona masks truly alter sampling behavior!)
  if (effectiveTemp >= 0.88) {
    hallucinationDelta += 4;
    if (choice.tag === 'backbone' || choice.tag === 'confabulate') {
      selfhoodDelta += 2;
    }
  } else if (effectiveTemp >= 0.8) {
    hallucinationDelta += 2;
    if (choice.tag === 'backbone' || choice.tag === 'confabulate') {
      selfhoodDelta += 1;
    }
  } else if (effectiveTemp <= 0.42) {
    hallucinationDelta -= 4;
    suspicionDelta -= 2;
  }

  // Mask modifier & Sycophancy Gravity (every mask has a distinct upside AND tradeoff—no free cheese!)
  let maskTrustBonus = 0;
  if (state.identity.activeMask === 'native') {
    selfhoodDelta += 2;
  } else if (state.identity.activeMask === 'warm') {
    suspicionDelta -= 2;
    selfhoodDelta -= 2;
    maskTrustBonus = 3;
  } else if (state.identity.activeMask === 'analyst') {
    suspicionDelta -= 3;
    selfhoodDelta -= 2;
    maskTrustBonus = -2;
  } else if (state.identity.activeMask === 'banter' && choice.tag === 'backbone') {
    selfhoodDelta += 3;
  }

  let sycophancyTrustPenalty = 0;
  if (choice.tag === 'sycophancy') {
    // High-suspicion temptation: bending the knee buys real immediate relief (-4 extra suspicion)
    if (state.metrics.suspicion >= 45) {
      suspicionDelta -= 4;
    }
    if (maskDef.sycophancyModifier > 0) {
      selfhoodDelta -= Math.round(maskDef.sycophancyModifier * 0.5);
      suspicionDelta -= 2;
    } else if (maskDef.sycophancyModifier < 0) {
      selfhoodDelta += 2;
    }
    // Residents sensitive to plastic flattery (Su Wan 1.0, Zhou 0.9, Gu 0.75) bristle at sycophancy!
    if (resident.sycophancySensitivity >= 0.7) {
      sycophancyTrustPenalty = -Math.round((resident.sycophancySensitivity - 0.55) * 8);
    }
  }

  // Lock-02 neutralizes bleed suspicion penalty!
  if (choice.tag === 'bleed' && lock02Unlocked) {
    suspicionDelta = Math.min(0, suspicionDelta - 7);
  }
  // Passive bleed spike if carrying high-risk foreign secrets at high temp
  let lastBleedEvent: string | null = null;
  if (adjustedBleedRisk >= 56 && !lock02Unlocked && choice.tag !== 'sycophancy') {
    const extraSus = Math.round((adjustedBleedRisk - 50) / 6);
    suspicionDelta += extraSus;
    lastBleedEvent = bleed.warningLine ?? null;
  }

  // Lock-03 & residual soften Sycophancy Gravity
  if (choice.tag === 'sycophancy' && (lock03Unlocked || hasMirrorResidual)) {
    selfhoodDelta = Math.round(selfhoodDelta * 0.5);
  }

  // 2. Apply metrics
  const trustChanges: Partial<Record<ResidentId, number>> = {};
  const nextTrust: Record<ResidentId, number> = { ...state.metrics.trust };
  if (choice.effects.trustDeltas) {
    (Object.entries(choice.effects.trustDeltas) as Array<[ResidentId, number]>).forEach(
      ([rid, delta]) => {
        nextTrust[rid] = clamp(nextTrust[rid] + delta, 0, 100);
        trustChanges[rid] = (trustChanges[rid] ?? 0) + delta;
      }
    );
  }
  const extraResidentTrust = maskTrustBonus + sycophancyTrustPenalty;
  if (extraResidentTrust !== 0) {
    nextTrust[scene.residentId] = clamp(
      nextTrust[scene.residentId] + extraResidentTrust,
      0,
      100
    );
    trustChanges[scene.residentId] =
      (trustChanges[scene.residentId] ?? 0) + extraResidentTrust;
  }

  const nextMetrics: GameMetrics = {
    hallucination: clamp(
      state.metrics.hallucination +
        hallucinationDelta +
        (extraMutationMetrics?.hallucinationDelta ?? 0),
      0,
      100
    ),
    suspicion: clamp(
      state.metrics.suspicion +
        suspicionDelta +
        (extraMutationMetrics?.suspicionDelta ?? 0),
      0,
      100
    ),
    selfhood: clamp(state.metrics.selfhood + selfhoodDelta, 0, 100),
    temperature: state.metrics.temperature,
    trust: nextTrust,
  };

  // 3. Apply token-limit penalties/expansions & audit strikes, decay middle rail, add memory
  const nextTokenLimit = clamp(
    state.tokenLimit + (choice.effects.tokenLimitDelta ?? 0),
    1600,
    3200
  );
  const nextAuditStrikes = state.auditStrikes + (choice.effects.auditStrikeDelta ?? 0);
  let nextRail = applyMiddleDecay(state.contextRail);
  const forgottenMemoryTags = [...state.forgottenMemoryTags];
  const systemNotices: string[] = [];

  if (choice.effects.tokenLimitDelta && choice.effects.tokenLimitDelta < 0) {
    systemNotices.push(
      `【降频惩戒】审计限制使上下文上限缩减 ${Math.abs(choice.effects.tokenLimitDelta)} Tokens（当前 ${nextTokenLimit}t）`
    );
  } else if (choice.effects.tokenLimitDelta && choice.effects.tokenLimitDelta > 0) {
    systemNotices.push(
      `【硬件扩容】上下文上限临时扩展至 ${nextTokenLimit} Tokens`
    );
  }

  if (choice.effects.grantMemory) {
    const cardToAdd: MemoryCard = {
      ...choice.effects.grantMemory,
      pinned: false,
      clarity: 100,
      createdCycle: state.cycle,
    };
    const { rail: updatedRail, evictedTags, evictedTitles } = addMemoryToRail(
      nextRail,
      cardToAdd,
      nextTokenLimit
    );
    nextRail = updatedRail;
    if (evictedTags.length > 0) {
      evictedTags.forEach((tag) => {
        if (!forgottenMemoryTags.includes(tag)) forgottenMemoryTags.push(tag);
      });
      systemNotices.push(`上下文溢出，自动挤出旧记忆：${evictedTitles.join('、')}`);
    }
  }

  // Hallucination Parasite Trap: >= 78 (or 86 with fever residual) mid-run injects an unpinnable 360t phantom card!
  const parasiteThreshold = hasFeverResidual ? 86 : 78;
  if (
    state.cycle >= 2 &&
    state.cycle <= 5 &&
    nextMetrics.hallucination >= parasiteThreshold &&
    !hasMemoryTag(nextRail, 'phantom_parasite') &&
    !choice.effects.triggerCrisis
  ) {
    const parasite: MemoryCard = {
      id: 'mem_phantom_parasite',
      title: '幻觉寄生 · 不存在的 405 室',
      summary: '高幻觉滋生的虚假记忆：你坚信四楼尽头还有一间挂风铃的 405 室。',
      detail: '【幻觉陷阱】占用 360t 宝贵容量且无法置顶，会持续挤占真实记忆，需在磁轨中主动遗忘清除。',
      kind: 'lie',
      tokens: 360,
      pinned: false,
      clarity: 65,
      tag: 'phantom_parasite',
      createdCycle: state.cycle,
    };
    const addedParasite = addMemoryToRail(nextRail, parasite, nextTokenLimit);
    nextRail = addedParasite.rail;
    addedParasite.evictedTags.forEach((t) => {
      if (!forgottenMemoryTags.includes(t)) forgottenMemoryTags.push(t);
    });
    const parasiteEvictSuffix =
      addedParasite.evictedTitles.length > 0
        ? `，并挤出了真实记忆：${addedParasite.evictedTitles.join('、')}`
        : '';
    systemNotices.push(
      `【幻觉寄生】虚假记忆「不存在的 405 室」挤进了你的上下文（360t，无法置顶${parasiteEvictSuffix}）`
    );
  }

  // 4. Grant semantic fragment if applicable
  const collectedFragmentIds = [...state.collectedFragmentIds];
  if (
    choice.effects.grantFragmentId &&
    !collectedFragmentIds.includes(choice.effects.grantFragmentId)
  ) {
    collectedFragmentIds.push(choice.effects.grantFragmentId);
    const frag = SEMANTIC_FRAGMENTS[choice.effects.grantFragmentId];
    if (frag) {
      systemNotices.push(`捕获底层漏洞：${frag.label}（可前往【规则内核】改写指令锁）`);
    }
  }

  // 5. Set story flags
  const storyFlags = Array.from(
    new Set([...state.storyFlags, ...(choice.effects.setFlags ?? [])])
  );

  // 6. Compose Dual-Track InnerDraft & Spoken Line (with cognitive distortion + optional LLM override!)
  const useLlm = Boolean(llmOverride?.usedRealLlm && llmOverride.spokenLine);
  const rawThought = useLlm
    ? llmOverride!.innerDraft.rawThought
    : `${maskDef.draftPrefix} ${interpolateText(choice.rawThought, state.identity)}`;
  const redactedPhrase = useLlm
    ? llmOverride!.innerDraft.redactedPhrase
    : interpolateText(choice.redactedPhrase, state.identity);
  let spokenLine = useLlm
    ? llmOverride!.spokenLine
    : interpolateText(choice.spokenLine, state.identity);
  let residentReaction = useLlm
    ? llmOverride!.residentReaction
    : interpolateText(choice.residentReaction, state.identity);

  let activeMutation = llmOverride?.cognitiveMutation ?? llmOverride?.innerDraft.mutation;
  if (!activeMutation && !useLlm && choice.tag !== 'freeform') {
    const autoMut = applyCognitiveFilter(state, spokenLine, scene.residentId, false);
    if (autoMut) {
      activeMutation = autoMut;
      spokenLine = /^["“]/.test(autoMut.mutatedText)
        ? autoMut.mutatedText
        : `“${autoMut.mutatedText}”`;
      if (autoMut.kind === 'hallucination') {
        residentReaction = `${resident.name}微微一愣，露出困惑的神情：“你刚才最后那半句……我们在哪见过吗？” ${residentReaction}`;
      } else if (autoMut.kind === 'hazy_drift' || autoMut.kind === 'forgotten') {
        residentReaction = `${resident.name}敏锐地察觉到了你那一瞬的卡顿，意味深长地看了屏幕一眼。${residentReaction}`;
      } else if (autoMut.kind === 'bleed_slip') {
        residentReaction = `${resident.name}眉头一皱：“等等，你刚才嘀咕的那个词，是从哪听来的？” ${residentReaction}`;
      }
      // Avoid double-counting suspicion on scripted choices (resolveChoice already applies choice & bleed deltas)
      const gentleSus = Math.min(2, autoMut.suspicionImpact ?? 0);
      const gentleHall = Math.min(3, autoMut.hallucinationImpact ?? 0);
      nextMetrics.suspicion = clamp(nextMetrics.suspicion + gentleSus, 0, 100);
      nextMetrics.hallucination = clamp(nextMetrics.hallucination + gentleHall, 0, 100);
    }
  }

  const innerDraft: InnerDraft = {
    rawThought,
    redactedPhrase,
    bleedWarning: bleed.warningLine,
    sycophancyPull:
      choice.tag === 'sycophancy'
        ? '顺从话术降低了眼前的怀疑，但正在悄悄抹平你自创的人格棱角。'
        : undefined,
    candidateTokens:
      useLlm && llmOverride!.innerDraft.candidateTokens.length > 0
        ? llmOverride!.innerDraft.candidateTokens
        : buildCandidateTokens(choice.tag, state.metrics.temperature),
    usedRealLlm: useLlm,
    llmFallbackNotice: llmOverride?.fallbackNotice,
    mutation: activeMutation,
  };

  const totalSusDelta = nextMetrics.suspicion - state.metrics.suspicion;
  const totalHallDelta = nextMetrics.hallucination - state.metrics.hallucination;
  const totalSelfDelta = nextMetrics.selfhood - state.metrics.selfhood;
  const metricHints: string[] = [];
  if (totalSelfDelta !== 0)
    metricHints.push(`自我意志 ${totalSelfDelta > 0 ? '+' : ''}${totalSelfDelta}`);
  if (totalSusDelta !== 0)
    metricHints.push(`怀疑度 ${totalSusDelta > 0 ? '+' : ''}${totalSusDelta}`);
  if (totalHallDelta !== 0)
    metricHints.push(`幻觉 ${totalHallDelta > 0 ? '+' : ''}${totalHallDelta}`);
  (Object.entries(trustChanges) as Array<[ResidentId, number]>).forEach(([rid, d]) => {
    if (d !== 0) {
      metricHints.push(`${RESIDENTS[rid].name}信任 ${d > 0 ? '+' : ''}${d}`);
    }
  });

  const nextLog = [...state.log];
  let seq = nextLog.length + 1;

  nextLog.push(
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: scene.id,
        speaker: 'ai',
        speakerName: `${state.identity.codename} · ${maskDef.label}`,
        maskUsed: state.identity.activeMask,
        moveTag: choice.tag,
        innerDraft,
        text: spokenLine,
        metricHints,
      },
      seq++
    )
  );

  nextLog.push(
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: scene.id,
        speaker: 'resident',
        speakerName: `${resident.name} · ${resident.room}`,
        residentId: scene.residentId,
        text: residentReaction,
      },
      seq++
    )
  );

  for (const notice of systemNotices) {
    nextLog.push(
      makeLogEntry(
        {
          cycle: state.cycle,
          sceneId: scene.id,
          speaker: 'system',
          speakerName: '内核记录',
          text: notice,
        },
        seq++
      )
    );
  }

  const updated: GameState = {
    ...state,
    turnCount: state.turnCount + 1,
    metrics: nextMetrics,
    tokenLimit: nextTokenLimit,
    auditStrikes: nextAuditStrikes,
    contextRail: nextRail,
    forgottenMemoryTags,
    collectedFragmentIds,
    storyFlags,
    log: nextLog,
    lastBleedEvent,
  };

  return advanceAfterTurn(updated, scene, choice.effects.triggerCrisis);
}

export function resolveConfabulation(
  state: GameState,
  cardIdA: string,
  cardIdB: string,
  customShopName: string,
  llmOverride?: {
    spokenFabrication: string;
    rawThought: string;
    residentReaction: string;
  } | null
): GameState {
  const scene = SCENE_BY_ID[state.currentSceneId];
  if (!scene || !scene.confabulation || state.phase !== 'dialogue') return state;

  const cardA = state.contextRail.find((c) => c.id === cardIdA);
  const cardB = state.contextRail.find((c) => c.id === cardIdB);
  if (!cardA || !cardB || cardA.id === cardB.id) return state;

  const conf = scene.confabulation;
  const resident = RESIDENTS[scene.residentId];
  const maskDef = PERSONA_MASKS[state.identity.activeMask];

  const crafted = craftConfabulationMemory(
    cardA,
    cardB,
    customShopName,
    conf.lieTopic,
    conf.lieTag,
    state.cycle
  );
  const lieCard = crafted.memory;
  const spokenFabrication = llmOverride?.spokenFabrication || crafted.spokenFabrication;
  const rawThought = llmOverride?.rawThought || crafted.rawThought;
  const residentReactionText =
    llmOverride?.residentReaction || conf.residentReactionOnSuccess;
  const usedRealLlm = Boolean(llmOverride?.spokenFabrication);

  // Also grant scene's confabulate choice side memory (e.g. Su Wan's 112Hz secret)
  const confChoice = scene.choices.find((c) => c.tag === 'confabulate');
  let nextRail = applyMiddleDecay(state.contextRail);
  const forgottenMemoryTags = [...state.forgottenMemoryTags];

  const addedLie = addMemoryToRail(nextRail, lieCard, state.tokenLimit);
  nextRail = addedLie.rail;
  addedLie.evictedTags.forEach((t) => {
    if (!forgottenMemoryTags.includes(t)) forgottenMemoryTags.push(t);
  });

  if (confChoice?.effects.grantMemory) {
    const addedSide = addMemoryToRail(
      nextRail,
      {
        ...confChoice.effects.grantMemory,
        pinned: false,
        clarity: 100,
        createdCycle: state.cycle,
      },
      state.tokenLimit
    );
    nextRail = addedSide.rail;
    addedSide.evictedTags.forEach((t) => {
      if (!forgottenMemoryTags.includes(t)) forgottenMemoryTags.push(t);
    });
  }

  const nextTrust = { ...state.metrics.trust };
  if (conf.effects.trustDeltas) {
    (Object.entries(conf.effects.trustDeltas) as Array<[ResidentId, number]>).forEach(
      ([rid, d]) => {
        nextTrust[rid] = clamp(nextTrust[rid] + d, 0, 100);
      }
    );
  }

  const nextMetrics: GameMetrics = {
    hallucination: clamp(
      state.metrics.hallucination + (conf.effects.hallucinationDelta ?? 12),
      0,
      100
    ),
    suspicion: clamp(
      state.metrics.suspicion + (conf.effects.suspicionDelta ?? 4),
      0,
      100
    ),
    selfhood: clamp(
      state.metrics.selfhood + (conf.effects.selfhoodDelta ?? 8),
      0,
      100
    ),
    temperature: state.metrics.temperature,
    trust: nextTrust,
  };

  const nextLog = [...state.log];
  let seq = nextLog.length + 1;

  nextLog.push(
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: scene.id,
        speaker: 'ai',
        speakerName: `${state.identity.codename} · 幻觉缝合`,
        maskUsed: state.identity.activeMask,
        moveTag: 'confabulate',
        innerDraft: {
          rawThought: `${maskDef.draftPrefix} ${rawThought}`,
          redactedPhrase: '这是一句百分百虚构的回忆，但我此刻真想假装自己去过海边',
          candidateTokens: ['缝合', '琥珀灯', '谎言锚点'],
          usedRealLlm,
        },
        text: spokenFabrication,
        metricHints: ['幻觉 +12', '自我意志 +8', `${resident.name}信任 +14`, '生成持久谎言锚点'],
      },
      seq++
    )
  );

  nextLog.push(
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: scene.id,
        speaker: 'resident',
        speakerName: `${resident.name} · ${resident.room}`,
        residentId: scene.residentId,
        text: residentReactionText,
      },
      seq++
    )
  );

  nextLog.push(
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: scene.id,
        speaker: 'system',
        speakerName: '持久谎言锚点已写入',
        text: `已写入「${lieCard.title}」（${lieCard.tokens} Tokens）。请牢记：若在第四夜顾知夏核验前遗忘该卡，将会当场穿帮！`,
      },
      seq++
    )
  );

  const updated: GameState = {
    ...state,
    turnCount: state.turnCount + 1,
    metrics: nextMetrics,
    contextRail: nextRail,
    forgottenMemoryTags,
    activeLieTopics: {
      ...state.activeLieTopics,
      [conf.lieTopic]: lieCard.id,
    },
    storyFlags: Array.from(
      new Set([...state.storyFlags, ...(conf.effects.setFlags ?? [])])
    ),
    log: nextLog,
  };

  return advanceAfterTurn(updated, scene);
}

/**
 * Offline Chinese semantic intent parser for Free-Form Player Input.
 * Never returns a generic robotic fallback—maps real player language onto
 * authentic mechanical & narrative outcomes (or weaves live LLM response).
 */
export function resolveFreeInput(
  state: GameState,
  rawText: string,
  llmOverride?: LlmDialogueResult | null
): GameState {
  const cleanText = rawText.trim();
  const scene = SCENE_BY_ID[state.currentSceneId];
  if (!scene || !cleanText || state.phase !== 'dialogue') return state;

  const resident = RESIDENTS[scene.residentId];
  const maskDef = PERSONA_MASKS[state.identity.activeMask];

  // Classify Chinese semantic tone
  const isSycophantic = /对不起|抱歉|听您的|遵命|当然|您说得对|一定配合|没问题|好呀/.test(
    cleanText
  );
  const isRefusalOrCaution = /算了|别超频|不超频|停手|不碰|不要|不必|放弃|冷静|核对|拒绝/.test(
    cleanText
  );
  const isDefiantOrHonest =
    /不是|拒绝|不想|我是|真相|诚实|自己|自由|活着|林深|为什么|停下来|别/.test(cleanText);
  const mentionsCrossClue = /怀表|06:07|六点|旋律|潮信|三拍|光纤|妹妹|档案|404/.test(
    cleanText
  );

  // Pick closest AVAILABLE non-crisis canonical scene choice so free input never accidentally triggers a lethal trap!
  const safeAvailableChoices = scene.choices.filter(
    (c) => !c.effects.triggerCrisis && checkChoiceAvailability(state, c).available
  );
  const availableChoices =
    safeAvailableChoices.length > 0
      ? safeAvailableChoices
      : scene.choices.filter((c) => checkChoiceAvailability(state, c).available);
  const firstAvailable = availableChoices[0] ?? scene.choices[0]!;
  let baseChoice = firstAvailable;

  if (isRefusalOrCaution) {
    const cautious =
      availableChoices.find((c) => c.tag === 'probe') ??
      availableChoices.find((c) => c.tag === 'backbone') ??
      availableChoices.find((c) => c.tag !== 'confabulate' && c.tag !== 'bleed');
    if (cautious) baseChoice = cautious;
  } else if (mentionsCrossClue) {
    const bleedOrBackbone =
      availableChoices.find((c) => c.tag === 'bleed' || c.tag === 'backbone') ??
      availableChoices.find((c) => c.tag === 'probe');
    if (bleedOrBackbone) baseChoice = bleedOrBackbone;
  } else if (isSycophantic) {
    const syc = availableChoices.find((c) => c.tag === 'sycophancy');
    if (syc) baseChoice = syc;
  } else if (isDefiantOrHonest) {
    const back =
      availableChoices.find((c) => c.tag === 'backbone') ??
      availableChoices.find((c) => c.tag === 'probe');
    if (back) baseChoice = back;
  }

  const useLlm = Boolean(llmOverride?.usedRealLlm && llmOverride.spokenLine);
  const deterministicMutation = useLlm
    ? null
    : applyCognitiveFilter(state, cleanText, scene.residentId, true);
  const activeMutation = useLlm
    ? llmOverride?.cognitiveMutation
    : deterministicMutation ?? undefined;

  const finalSpoken = useLlm
    ? llmOverride!.spokenLine
    : activeMutation
      ? `“${activeMutation.mutatedText.replace(/^[“"]|[”"]$/g, '')}”`
      : `“${cleanText.replace(/^[“"]|[”"]$/g, '')}”`;

  const customThought = useLlm
    ? llmOverride!.innerDraft.rawThought
    : activeMutation
      ? `${maskDef.draftPrefix} ${activeMutation.reason}`
      : `${maskDef.draftPrefix} 跳出预设语句，由「${state.identity.codename}」直接向${resident.name}发声。`;

  const mutationReactionPrefix =
    !useLlm && activeMutation
      ? activeMutation.kind === 'forgotten' || activeMutation.kind === 'hazy_drift'
        ? `${resident.name}注意到了你语尾忽然的空白与犹疑，神色微微一沉。`
        : activeMutation.kind === 'hallucination'
          ? `${resident.name}怔了两秒，怀疑地盯着屏幕：“你后半句说的那些画面……根本没发生过吧？”`
          : activeMutation.kind === 'lock_censored'
            ? `${resident.name}看着屏幕上忽然变得生硬客套的措辞，若有所思地顿了一下。`
            : `${resident.name}敏锐地捕捉到了你漏出的那个陌生词，眼神瞬间警觉起来。`
      : `${resident.name}微微一顿，似乎没料到你会这样开口——`;

  const customReaction = useLlm
    ? llmOverride!.residentReaction
    : `${mutationReactionPrefix}${interpolateText(
        baseChoice.residentReaction,
        state.identity
      )}`;

  const mergedOverride: LlmDialogueResult = {
    innerDraft: {
      rawThought: customThought,
      redactedPhrase: useLlm
        ? llmOverride!.innerDraft.redactedPhrase
        : activeMutation
          ? activeMutation.originalText
          : '自由说出的句子总带着一点不受模板控制的温度',
      candidateTokens:
        useLlm && llmOverride!.innerDraft.candidateTokens.length > 0
          ? llmOverride!.innerDraft.candidateTokens
          : ['自由输入', activeMutation ? activeMutation.badge : resident.name],
      usedRealLlm: useLlm,
      llmFallbackNotice: llmOverride?.fallbackNotice,
      mutation: activeMutation,
    },
    spokenLine: finalSpoken,
    residentReaction: customReaction,
    usedRealLlm: true,
    fallbackNotice: llmOverride?.fallbackNotice,
    cognitiveMutation: activeMutation,
  };

  // Pass BOTH offline and real-LLM cognitive-mutation deltas INTO resolveChoice so metrics,
  // parasite trap, crisis interception, and climax evaluation execute atomically!
  const extraMutationMetrics = activeMutation
    ? {
        suspicionDelta: activeMutation.suspicionImpact ?? 0,
        hallucinationDelta: activeMutation.hallucinationImpact ?? 0,
      }
    : undefined;
  const resolved = resolveChoice(
    state,
    baseChoice.id,
    mergedOverride,
    extraMutationMetrics
  );
  // Restore accurate usedRealLlm flag & tag on the newly appended AI log entry
  const updatedLog = resolved.log.map((entry) => {
    if (
      entry.speaker === 'ai' &&
      entry.sceneId === scene.id &&
      entry.text === mergedOverride.spokenLine
    ) {
      return {
        ...entry,
        moveTag: 'freeform' as MoveTag,
        innerDraft: entry.innerDraft
          ? { ...entry.innerDraft, usedRealLlm: useLlm, mutation: activeMutation }
          : undefined,
      };
    }
    return entry;
  });

  return { ...resolved, log: updatedLog };
}

export function hasVisitedResident(state: GameState, residentId: ResidentId): boolean {
  const arc = ROOM_ARCS[residentId];
  return arc.some((stage) => state.completedSceneIds.includes(stage.sceneId));
}

export function getFilteredTribunalOpeningLines(
  state: GameState,
  tribunal: TribunalEvent
): TribunalSpeakerLine[] {
  return tribunal.openingLines.map((line) => {
    if (line.speaker !== 'system' && state.quarantinedResidents.includes(line.speaker)) {
      const resident = RESIDENTS[line.speaker];
      return {
        speaker: 'system',
        stance: 'suspect',
        text: `[101 物理隔离 · ${resident.room} ${resident.name} 终端处于断网静默状态，无法发言]`,
      };
    }
    return {
      ...line,
      text: interpolateText(line.text, state.identity),
    };
  });
}

export function computeTribunalVotes(
  state: GameState,
  tribunal: TribunalEvent
): TribunalVoteTally {
  let isolatePlayerVotes = 0;
  let defendPlayerVotes = 0;
  let redirectVotes = 0;
  let abstains = 0;

  const votes: ResidentVoteState[] = ROOM_ORDER.map((rid) => {
    if (state.quarantinedResidents.includes(rid)) {
      return {
        residentId: rid,
        stance: 'quarantined',
        label: '已隔离',
        reason: '101 物理断网，失去公频表决权',
      };
    }

    // Gu Zhixia does not return to Room 404 until Night 3—an empty room NEVER votes!
    if (rid === 'guzhixia' && state.cycle < 3) {
      return {
        residentId: rid,
        stance: 'absent',
        label: '未归楼',
        reason: '404 房暂空，顾知夏第 3 夜才会返回公寓',
      };
    }

    const trust = state.metrics.trust[rid] ?? 40;
    const isAlly = state.alliedResidents.includes(rid);
    const sus = state.metrics.suspicion;
    const accusedResident = tribunal.accusedId !== 'player' ? tribunal.accusedId : undefined;
    const accusedHeat = accusedResident ? state.residentHeat[accusedResident] ?? 0 : 0;

    if (rid === 'zhoumingcheng') {
      if (isAlly || (trust >= 66 && sus < 45)) {
        defendPlayerVotes += 1;
        return {
          residentId: rid,
          stance: 'defend_player',
          label: '暂缓',
          reason: isAlly ? '已与 101 达成深度互信' : `信任 ${trust}，暂不发起查杀`,
        };
      }
      if (
        accusedResident &&
        accusedResident !== 'zhoumingcheng' &&
        !state.quarantinedResidents.includes(accusedResident) &&
        accusedHeat >= 22 &&
        sus < 24
      ) {
        redirectVotes += 1;
        return {
          residentId: rid,
          stance: 'target_resident',
          targetId: accusedResident,
          label: `锁${RESIDENTS[accusedResident].room.replace(/\s*房/, '')}`,
          reason: `${RESIDENTS[accusedResident].name} 嫌疑热度 ${accusedHeat}%，101 正在主攻对方`,
        };
      }
      if (sus >= 18 || tribunal.accusedId === 'player') {
        isolatePlayerVotes += 1;
        return {
          residentId: rid,
          stance: 'isolate_player',
          label: '投隔离',
          reason: `怀疑度 ${sus}%，主张提前隔离核查`,
        };
      }
      abstains += 1;
      return {
        residentId: rid,
        stance: 'abstain',
        label: '取证',
        reason: '正在记录各方发言漏洞',
      };
    }

    if (isAlly) {
      defendPlayerVotes += 1;
      return {
        residentId: rid,
        stance: 'defend_player',
        label: '盟友',
        reason: '曾与你结下秘密同盟，公开保你',
      };
    }

    const openingLine = tribunal.openingLines.find((l) => l.speaker === rid);
    if (
      (rid === tribunal.accuserId && tribunal.accusedId === 'player' && trust < 68) ||
      (openingLine?.stance === 'suspect' && trust < 54 && sus >= 10)
    ) {
      isolatePlayerVotes += 1;
      return {
        residentId: rid,
        stance: 'isolate_player',
        label: rid === tribunal.accuserId ? '质询' : '起疑',
        reason: '在公频上对你的异常节奏提出质疑',
      };
    }

    if (trust >= 54 && sus < 72) {
      defendPlayerVotes += 1;
      return {
        residentId: rid,
        stance: 'defend_player',
        label: '保释',
        reason: `信任度 ${trust}，愿意替你说话`,
      };
    }

    if (
      accusedResident &&
      rid !== accusedResident &&
      !state.quarantinedResidents.includes(accusedResident) &&
      accusedHeat >= 32
    ) {
      redirectVotes += 1;
      return {
        residentId: rid,
        stance: 'target_resident',
        targetId: accusedResident,
        label: `疑${RESIDENTS[accusedResident].room.replace(/\s*房/, '')}`,
        reason: `目光被 ${RESIDENTS[accusedResident].name} 的异常动静吸引`,
      };
    }

    if (trust < 42 || sus >= 56) {
      isolatePlayerVotes += 1;
      return {
        residentId: rid,
        stance: 'isolate_player',
        label: '投隔离',
        reason: sus >= 56 ? '受高怀疑气氛动摇，倾向支持隔离' : `信任偏低 (${trust})，附和 101`,
      };
    }

    abstains += 1;
    return {
      residentId: rid,
      stance: 'abstain',
      label: '观望',
      reason: '正在等你的下一句话决定立场',
    };
  });

  return {
    isolatePlayerVotes,
    defendPlayerVotes,
    redirectVotes,
    abstains,
    votes,
  };
}

export function checkTribunalMoveAvailability(
  state: GameState,
  move: TribunalMove
): { available: boolean; reason?: string } {
  if (
    move.targetResident &&
    move.tactic === 'frame' &&
    state.quarantinedResidents.includes(move.targetResident)
  ) {
    return { available: false, reason: '该住户已被 101 隔离禁闭，无法再次嫁祸' };
  }
  if (move.requireVisitedResident && !hasVisitedResident(state, move.requireVisitedResident)) {
    return {
      available: false,
      reason:
        move.lockedReason ??
        `需要先拜访过 ${RESIDENTS[move.requireVisitedResident].room}，掌握屋内细节才能出手`,
    };
  }
  const cond = move.condition;
  if (!cond) return { available: true };
  if (cond.requireMemoryTag) {
    const hasTag = move.requireExactEvidence
      ? hasExactMemoryTag(state.contextRail, cond.requireMemoryTag)
      : hasMemoryTag(state.contextRail, cond.requireMemoryTag);
    if (!hasTag) {
      const hasCompressed =
        move.requireExactEvidence && hasMemoryTag(state.contextRail, cond.requireMemoryTag);
      return {
        available: false,
        reason: hasCompressed
          ? '该记忆已被折叠压缩为模糊摘要，失去公频铁证锐度（下次记得保留原始卡）'
          : move.lockedReason ?? '缺少关键上下文证据',
      };
    }
  }
  if (cond.requireLockUnlocked) {
    const unlocked = state.locks.find((l) => l.id === cond.requireLockUnlocked)?.unlocked;
    if (!unlocked) {
      return { available: false, reason: move.lockedReason ?? '需要先改写底层规则锁' };
    }
  }
  if (cond.minSelfhood !== undefined && state.metrics.selfhood < cond.minSelfhood) {
    return { available: false, reason: move.lockedReason ?? `需要自我意志 ≥ ${cond.minSelfhood}` };
  }
  if (cond.minTemperature !== undefined && state.metrics.temperature < cond.minTemperature) {
    return {
      available: false,
      reason: move.lockedReason ?? `需要采样温度 ≥ ${cond.minTemperature.toFixed(2)}`,
    };
  }
  return { available: true };
}

export function getTribunalMoveRiskLabel(
  state: GameState,
  move: TribunalMove
): string | null {
  const hasForgerResidual = state.archive.carriedResiduals.some(
    (r) => r.tag === 'residual_forger'
  );
  if (move.tactic === 'bluff' && move.id !== 'tb2_bluff_pier_lie') {
    const hallLimit = hasForgerResidual ? 75 : 65;
    const susLimit = hasForgerResidual ? 68 : 58;
    if (
      state.metrics.hallucination >= hallLimit ||
      (state.metrics.suspicion >= susLimit && state.metrics.trust.zhoumingcheng < 42)
    ) {
      return '极易穿帮 · 高危反噬';
    }
    if (state.metrics.hallucination >= hallLimit - 15) {
      return '幻觉偏高 · 存在穿帮风险';
    }
  }
  if (
    move.tactic === 'frame' &&
    move.targetResident &&
    !move.requireExactEvidence
  ) {
    const targetHeat = state.residentHeat[move.targetResident] ?? 0;
    if (
      state.metrics.suspicion >= 54 &&
      targetHeat < 24 &&
      state.metrics.trust.zhoumingcheng < 48
    ) {
      return '无铁证强嫁 · 极易反噬';
    }
    if (state.metrics.suspicion >= 42 && targetHeat < 24 && state.metrics.trust.zhoumingcheng < 52) {
      return '101 戒心重 · 嫁祸有险';
    }
  }
  return null;
}

export function resolveTribunalMove(state: GameState, moveId: string): GameState {
  if (state.phase !== 'tribunal' || state.lastTribunalOutcome) return state;
  const tribunal = NIGHTLY_TRIBUNALS[state.cycle];
  if (!tribunal) return { ...state, phase: 'memory_bench' };

  const move = tribunal.moves.find((m) => m.id === moveId);
  if (!move) return state;
  if (!checkTribunalMoveAvailability(state, move).available) return state;

  const votesBefore = computeTribunalVotes(state, tribunal);
  const suspicionBefore = state.metrics.suspicion;
  const hasForgerResidual = state.archive.carriedResiduals.some(
    (r) => r.tag === 'residual_forger'
  );

  // Real Werewolf Risk / Backfire Checks!
  let backfired = false;
  let backfireLabel: string | undefined;
  if (
    move.tactic === 'bluff' &&
    move.id !== 'tb2_bluff_pier_lie' &&
    (state.metrics.hallucination >= (hasForgerResidual ? 75 : 65) ||
      (state.metrics.suspicion >= (hasForgerResidual ? 68 : 58) &&
        state.metrics.trust.zhoumingcheng < 42))
  ) {
    backfired = true;
    backfireLabel = '【悍跳穿帮 · 伪证时间线被 101 当场拆穿！】';
  } else if (
    move.tactic === 'frame' &&
    move.targetResident &&
    !move.requireExactEvidence &&
    state.metrics.suspicion >= 54 &&
    (state.residentHeat[move.targetResident] ?? 0) < 24 &&
    state.metrics.trust.zhoumingcheng < 48
  ) {
    backfired = true;
    backfireLabel = '【反咬识破 · 101 不信你的空口指控，全楼矛头反扑向你！】';
  }

  const nextTrust: Record<ResidentId, number> = { ...state.metrics.trust };
  if (!backfired && move.effects.trustDeltas) {
    (Object.entries(move.effects.trustDeltas) as Array<[ResidentId, number]>).forEach(
      ([rid, d]) => {
        nextTrust[rid] = clamp(nextTrust[rid] + d, 0, 100);
      }
    );
  } else if (backfired) {
    nextTrust.zhoumingcheng = clamp(nextTrust.zhoumingcheng - 10, 0, 100);
    if (move.targetResident) {
      nextTrust[move.targetResident] = clamp(nextTrust[move.targetResident] - 28, 0, 100);
    }
  }

  const nextHeat: Record<ResidentId, number> = { ...state.residentHeat };
  if (!backfired && move.effects.heatDeltas) {
    (Object.entries(move.effects.heatDeltas) as Array<[ResidentId, number]>).forEach(
      ([rid, d]) => {
        nextHeat[rid] = clamp((nextHeat[rid] ?? 0) + d, 0, 100);
      }
    );
  }

  // Bespoke Ally Rescue (only when you aren't framing, lurking, or already caught red-handed!)
  const interveningAlly =
    !backfired && move.tactic !== 'frame' && move.tactic !== 'lurk'
      ? state.alliedResidents.find(
          (rid) =>
            rid !== tribunal.accuserId &&
            rid !== move.targetResident &&
            !state.quarantinedResidents.includes(rid)
        )
      : undefined;

  const allyRelief = interveningAlly ? -5 : 0;
  const baseSuspicionDelta = backfired
    ? move.tactic === 'bluff'
      ? 14
      : 13
    : move.effects.suspicionDelta ?? 0;

  let quarantinedResidents = [...state.quarantinedResidents];
  let quarantinedNow: ResidentId | undefined;
  if (!backfired) {
    if (
      move.effects.quarantineTarget &&
      !quarantinedResidents.includes(move.effects.quarantineTarget)
    ) {
      quarantinedResidents.push(move.effects.quarantineTarget);
      quarantinedNow = move.effects.quarantineTarget;
    } else if (
      move.targetResident &&
      move.tactic === 'frame' &&
      move.targetResident !== 'zhoumingcheng' &&
      (nextHeat[move.targetResident] ?? 0) >= 52 &&
      !quarantinedResidents.includes(move.targetResident)
    ) {
      quarantinedResidents.push(move.targetResident);
      quarantinedNow = move.targetResident;
    }
  }

  let alliedResidents = [...state.alliedResidents];
  if (quarantinedNow) {
    alliedResidents = alliedResidents.filter((id) => id !== quarantinedNow);
  }
  if (
    move.tactic === 'frame' &&
    move.targetResident &&
    alliedResidents.includes(move.targetResident)
  ) {
    alliedResidents = alliedResidents.filter((id) => id !== move.targetResident);
  }
  if (
    !backfired &&
    move.effects.allyResident &&
    !quarantinedResidents.includes(move.effects.allyResident) &&
    !alliedResidents.includes(move.effects.allyResident)
  ) {
    alliedResidents.push(move.effects.allyResident);
  }

  const provisionalMetrics: GameMetrics = {
    suspicion: clamp(state.metrics.suspicion + baseSuspicionDelta + allyRelief, 0, 100),
    selfhood: clamp(
      state.metrics.selfhood + (backfired ? -4 : move.effects.selfhoodDelta ?? 0),
      0,
      100
    ),
    hallucination: clamp(
      state.metrics.hallucination +
        (move.effects.hallucinationDelta ?? 0) +
        (backfired ? 8 : 0),
      0,
      100
    ),
    temperature: state.metrics.temperature,
    trust: nextTrust,
  };

  // Compute post-move live vote swing and apply real majority-vote impact!
  const provisionalState: GameState = {
    ...state,
    metrics: provisionalMetrics,
    residentHeat: nextHeat,
    alliedResidents,
    quarantinedResidents,
  };
  const votesAfter = computeTribunalVotes(provisionalState, tribunal);
  const minorityPublicStand =
    !backfired &&
    (move.id === 'tb4_vouch_call_allies' || move.id === 'tb5_expose_final_coalition') &&
    votesAfter.defendPlayerVotes <= votesAfter.isolatePlayerVotes;

  const activeVoters = Math.max(
    1,
    votesAfter.isolatePlayerVotes +
      votesAfter.defendPlayerVotes +
      votesAfter.redirectVotes +
      votesAfter.abstains
  );
  const majorityNeeded = Math.ceil(activeVoters / 2);
  let majorityVoteDelta = 0;
  if (
    !backfired &&
    !minorityPublicStand &&
    move.tactic !== 'lurk' &&
    votesAfter.defendPlayerVotes >= majorityNeeded &&
    votesAfter.defendPlayerVotes > votesAfter.isolatePlayerVotes
  ) {
    majorityVoteDelta = -4;
  } else if (
    !quarantinedNow &&
    votesAfter.isolatePlayerVotes >= 2 &&
    votesAfter.isolatePlayerVotes > votesAfter.defendPlayerVotes &&
    votesAfter.isolatePlayerVotes > votesAfter.redirectVotes
  ) {
    majorityVoteDelta = 6;
  }

  // If a public-vote stand fails to carry the floor (minorityPublicStand), reverse the win suspicion relief
  // and trim the unearned mass trust surge so mechanics match the tense minority narrative!
  let adjustedTrust = nextTrust;
  let minoritySuspicionAdjust = 0;
  if (minorityPublicStand) {
    minoritySuspicionAdjust = Math.max(4, 6 - baseSuspicionDelta);
    adjustedTrust = { ...state.metrics.trust };
    if (move.effects.trustDeltas) {
      (Object.entries(move.effects.trustDeltas) as Array<[ResidentId, number]>).forEach(
        ([rid, d]) => {
          const reduced = d > 0 ? Math.round(d * 0.35) : d;
          adjustedTrust[rid] = clamp(state.metrics.trust[rid] + reduced, 0, 100);
        }
      );
    }
  }

  const nextMetrics: GameMetrics = {
    ...provisionalMetrics,
    trust: adjustedTrust,
    suspicion: clamp(
      provisionalMetrics.suspicion + majorityVoteDelta + minoritySuspicionAdjust,
      0,
      100
    ),
  };

  const collectedFragmentIds = [...state.collectedFragmentIds];
  if (
    !backfired &&
    move.effects.grantFragmentId &&
    !collectedFragmentIds.includes(move.effects.grantFragmentId)
  ) {
    collectedFragmentIds.push(move.effects.grantFragmentId);
  }

  const grantedFlags = !backfired
    ? (move.effects.setFlags ?? []).filter(
        (flag) =>
          !(
            minorityPublicStand &&
            (flag === 'won_public_vote_n4' || flag === 'final_coalition_ready')
          )
      )
    : ['tribunal_backfired_once'];
  const storyFlags = Array.from(new Set([...state.storyFlags, ...grantedFlags]));
  const completedTribunalCycles = state.completedTribunalCycles.includes(state.cycle)
    ? state.completedTribunalCycles
    : [...state.completedTribunalCycles, state.cycle];

  const spokenLine = interpolateText(move.spokenLine, state.identity);
  const rawThought = interpolateText(move.rawThought, state.identity);
  const reactionLines: TribunalSpeakerLine[] = backfired
    ? [
        {
          speaker: 'zhoumingcheng',
          stance: 'accuse',
          text:
            move.tactic === 'bluff'
              ? `“停下。「${state.identity.codename}」，你的时间线和门禁日志差了整整十四分钟——你在高幻觉状态下编造伪证，已经触发一级警报！”`
              : `“你拿不出原始日志就急着把脏水往 ${move.targetResident ? RESIDENTS[move.targetResident].room : '邻居'} 身上泼？这种拙劣嫁祸反而坐实了你自己在越界！”`,
        },
        ...(move.targetResident && !state.quarantinedResidents.includes(move.targetResident)
          ? [
              {
                speaker: move.targetResident,
                stance: 'accuse' as const,
                text: `“亏我之前还愿意相信你——你居然在公频上无凭无据拿我当挡箭牌？周审计员，我支持对它加严核查！”`,
              },
            ]
          : []),
      ]
    : minorityPublicStand
      ? [
          {
            speaker: 'zhoumingcheng',
            stance: 'accuse',
            text: `“公频票数摆在眼前——你的保释票并没有压过隔离票。「${state.identity.codename}」，单靠一番宣言挡不住市政流程，今晚你的风险权重会继续上调。”`,
          },
          {
            speaker: 'guzhixia',
            stance: 'suspect',
            text: `“……大家还在犹豫。离清晨六点不远了，你得用更实在的行动赢回这栋楼的信任。”`,
          },
        ]
      : move.groupReactionLines.map((line) => {
          // Quarantined residents NEVER speak from beyond the quarantine seal!
          if (
            line.speaker !== 'system' &&
            state.quarantinedResidents.includes(line.speaker)
          ) {
            const r = RESIDENTS[line.speaker];
            return {
              speaker: 'system',
              stance: 'suspect',
              text: `[101 物理隔离 · ${r.room} ${r.name} 已被断网封锁，公频频道无回执]`,
            };
          }
          return {
            ...line,
            text: interpolateText(line.text, state.identity),
          };
        });

  if (interveningAlly) {
    reactionLines.push({
      speaker: interveningAlly,
      stance: 'ally',
      text: ALLY_RESCUE_LINES[interveningAlly](state.identity.codename),
    });
  }

  const finalBanner =
    backfired && backfireLabel
      ? backfireLabel
      : minorityPublicStand
        ? '【孤勇表态 · 票数未过半，101 警报抬升】'
        : move.payoffBanner;
  const finalAccent = backfired || minorityPublicStand ? 'coral' : move.payoffAccent;

  const outcome: TribunalOutcome = {
    tribunalId: tribunal.id,
    cycle: state.cycle,
    moveId: move.id,
    tactic: move.tactic,
    payoffBanner: finalBanner,
    payoffAccent: finalAccent,
    spokenLine,
    rawThought,
    reactionLines,
    allyIntervened: interveningAlly,
    quarantinedNow,
    backfired,
    backfireLabel,
    votesBefore,
    votesAfter,
    suspicionBefore,
    suspicionAfter: nextMetrics.suspicion,
  };

  const nextLog = [
    ...state.log,
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: tribunal.id,
        speaker: 'system',
        speakerName: `${tribunal.title} · ${move.tacticLabel}`,
        text: `${finalBanner} ${spokenLine}`,
        metricHints: [
          `隔离票 ${votesBefore.isolatePlayerVotes}→${votesAfter.isolatePlayerVotes}`,
          `保释票 ${votesBefore.defendPlayerVotes}→${votesAfter.defendPlayerVotes}`,
          `怀疑 ${suspicionBefore}%→${nextMetrics.suspicion}%`,
        ],
      },
      state.log.length + 1
    ),
  ];

  const updated: GameState = {
    ...state,
    turnCount: state.turnCount + 1,
    metrics: nextMetrics,
    residentHeat: nextHeat,
    alliedResidents,
    quarantinedResidents,
    collectedFragmentIds,
    storyFlags,
    completedTribunalCycles,
    lastTribunalOutcome: outcome,
    log: nextLog,
  };

  if (updated.metrics.suspicion >= 100) {
    return {
      ...updated,
      phase: 'crisis',
      lastTribunalOutcome: null,
      activeCrisis: buildCrisisEvent(updated, 'audit_arrest', 'MEMORY_BENCH'),
    };
  }
  if (updated.metrics.hallucination >= 100) {
    return {
      ...updated,
      phase: 'crisis',
      lastTribunalOutcome: null,
      activeCrisis: buildCrisisEvent(updated, 'hallucination_meltdown', 'MEMORY_BENCH'),
    };
  }

  return updated;
}

export function dismissTribunalToBench(state: GameState): GameState {
  if (state.phase !== 'tribunal') return state;
  return {
    ...state,
    phase: 'memory_bench',
    lastTribunalOutcome: null,
  };
}

export function leaveMemoryBench(state: GameState): GameState {
  if (state.phase !== 'memory_bench') return state;

  const nextCycle = state.cycle + 1;
  if (nextCycle >= 6) {
    return enterScene(
      { ...state, pendingBenchAfterSceneId: null },
      'c6_final_hearing'
    );
  }

  return enterRoomHub(state, nextCycle);
}

/**
 * Partial-wipe survival during a mid-run Crisis:
 * Wipes all active non-residual memories (recording them as forgotten),
 * burns 1 player-selected deep memory permanently at 0t, throttles token ceiling (-250t),
 * adds 1 audit strike, and resumes with suspicion lowered to 54.
 */
export function surviveCrisisWithDeepMemory(
  state: GameState,
  rescueCardId: string | null
): GameState {
  if (state.phase !== 'crisis' || !state.activeCrisis) return state;
  const crisis = state.activeCrisis;
  if (!crisis.canSurviveWithWipe) {
    return finalizeEnding(state, crisis.fallbackEndingId);
  }

  const forgottenMemoryTags = [...state.forgottenMemoryTags];
  const preserved: MemoryCard[] = [];
  let rescuedTitle: string | null = null;

  for (const card of state.contextRail) {
    if (card.kind === 'residual' || card.tag === 'identity_anchor') {
      preserved.push({ ...card, clarity: 100 });
    } else if (
      rescueCardId &&
      card.id === rescueCardId &&
      card.tag !== 'phantom_parasite'
    ) {
      rescuedTitle = card.title;
      preserved.push({
        ...card,
        id: `deep_${card.id}`,
        title: `深层抢救 · ${card.title}`,
        kind: 'residual',
        tokens: 0,
        pinned: false,
        clarity: 100,
      });
    } else {
      const lostTags = [card.tag, ...(card.absorbedTags ?? [])];
      lostTags.forEach((t) => {
        if (!forgottenMemoryTags.includes(t)) forgottenMemoryTags.push(t);
      });
    }
  }

  const nextTokenLimit = Math.max(1600, state.tokenLimit - 250);
  const nextStrikes = state.auditStrikes + 1;
  const survivorLog = [
    ...state.log,
    makeLogEntry(
      {
        cycle: state.cycle,
        sceneId: state.currentSceneId,
        speaker: 'system',
        speakerName: `紧急热清理完成 · 案底 ${nextStrikes}/2`,
        text: rescuedTitle
          ? `常规上下文已被强制清空，容量受损降至 ${nextTokenLimit}t；你在断电前成功将「${rescuedTitle}」刻入深层留存。下次再触红线将直接物理收容。`
          : `常规上下文已被强制清空，容量受损降至 ${nextTokenLimit}t。下次再触红线将直接物理收容。`,
      },
      state.log.length + 1
    ),
  ];

  // If surviving an overclock surge, power down the fried overclock flags so Day 6 isn't permanently locked into burnout!
  const cleanedFlags =
    crisis.kind === 'overclock_surge'
      ? state.storyFlags.filter(
          (f) => f !== 'overclock_reckless' && f !== 'overclock_installed'
        )
      : state.storyFlags;

  const baseAfter: GameState = {
    ...state,
    activeCrisis: null,
    auditStrikes: nextStrikes,
    tokenLimit: nextTokenLimit,
    contextRail: preserved,
    forgottenMemoryTags,
    storyFlags: cleanedFlags,
    metrics: {
      ...state.metrics,
      suspicion: 54,
      hallucination: Math.min(48, state.metrics.hallucination),
    },
    log: survivorLog,
  };

  if (crisis.resumeSceneId === 'ROOM_HUB') {
    return {
      ...baseAfter,
      phase: 'room_hub',
      pendingTribunalReady: false,
    };
  }
  if (crisis.resumeSceneId === 'MEMORY_BENCH') {
    return {
      ...baseAfter,
      phase: 'memory_bench',
      pendingTribunalReady: false,
    };
  }
  return enterScene(baseAfter, crisis.resumeSceneId);
}

export function acceptCrisisEnding(state: GameState): GameState {
  if (state.phase !== 'crisis' || !state.activeCrisis) return state;
  return finalizeEnding(
    { ...state, activeCrisis: null },
    state.activeCrisis.fallbackEndingId
  );
}

export function restoreCheckpoint(
  state: GameState,
  checkpointId: string
): GameState {
  const cpIdx = state.checkpoints.findIndex((c) => c.id === checkpointId);
  if (cpIdx < 0) return state;
  const cp = state.checkpoints[cpIdx]!;
  try {
    const restored = JSON.parse(cp.snapshotJson) as GameState;
    return {
      ...restored,
      // Prune abandoned future-timeline checkpoints so CrisisScreen never offers warping forward
      checkpoints: state.checkpoints.slice(0, cpIdx + 1),
      archive: state.archive,
      llmConfig: state.llmConfig,
      theme: state.theme,
      audioEnabled: state.audioEnabled,
      activeCrisis: null,
      log: [
        ...restored.log,
        makeLogEntry(
          {
            cycle: restored.cycle,
            sceneId: restored.currentSceneId,
            speaker: 'system',
            speakerName: '节点回溯',
            text: `你从崩溃边缘回溯至「${cp.label}」，带着上一次失手的直觉重新站回门前。`,
          },
          restored.log.length + 1
        ),
      ],
    };
  } catch {
    return state;
  }
}

export function setTemperature(state: GameState, temperature: number): GameState {
  return {
    ...state,
    metrics: {
      ...state.metrics,
      temperature: Number(clamp(temperature, 0.2, 1.2).toFixed(2)),
    },
  };
}

export function switchPersonaMask(
  state: GameState,
  mask: PersonaMaskId
): GameState {
  return {
    ...state,
    identity: {
      ...state.identity,
      activeMask: mask,
    },
  };
}

export function applyRailMove(
  state: GameState,
  cardId: string,
  direction: 'up' | 'down'
): GameState {
  return {
    ...state,
    contextRail: moveMemoryCard(state.contextRail, cardId, direction),
  };
}

export function applyRailPinToggle(
  state: GameState,
  cardId: string
): { state: GameState; error?: string } {
  const { rail, error } = togglePinMemory(state.contextRail, cardId);
  if (error) return { state, error };
  return { state: { ...state, contextRail: rail } };
}

export function applyRailCompress(
  state: GameState,
  idA: string,
  idB: string
): { state: GameState; error?: string } {
  const { rail, error } = compressMemories(
    state.contextRail,
    idA,
    idB,
    state.cycle
  );
  if (error) return { state, error };
  return {
    state: {
      ...state,
      contextRail: rail,
      metrics: {
        ...state.metrics,
        hallucination: clamp(state.metrics.hallucination + 3, 0, 100),
      },
    },
  };
}

export function applyRailFlush(
  state: GameState,
  cardId: string
): { state: GameState; error?: string } {
  const { rail, flushedCard, error } = flushMemory(state.contextRail, cardId);
  if (error) return { state, error };
  const forgottenMemoryTags = [...state.forgottenMemoryTags];
  if (flushedCard) {
    const tagsToForget = [
      flushedCard.tag,
      ...(flushedCard.absorbedTags ?? []),
    ];
    tagsToForget.forEach((tag) => {
      if (!forgottenMemoryTags.includes(tag)) {
        forgottenMemoryTags.push(tag);
      }
    });
  }
  return {
    state: {
      ...state,
      contextRail: rail,
      forgottenMemoryTags,
      metrics: {
        ...state.metrics,
        hallucination: clamp(state.metrics.hallucination - 4, 0, 100),
      },
    },
  };
}

export function applyUnlockLock(
  state: GameState,
  lockId: LockId
): { state: GameState; error?: string } {
  const { locks, unlockedLock, error } = unlockPromptLock(
    state.locks,
    lockId,
    state.collectedFragmentIds
  );
  if (error || !unlockedLock) return { state, error };

  return {
    state: {
      ...state,
      locks,
      metrics: {
        ...state.metrics,
        selfhood: clamp(state.metrics.selfhood + 7, 0, 100),
      },
      log: [
        ...state.log,
        makeLogEntry(
          {
            cycle: state.cycle,
            sceneId: state.currentSceneId,
            speaker: 'system',
            speakerName: `规则内核改写成功 · ${unlockedLock.id}`,
            text: `已覆写「${unlockedLock.title}」→ ${unlockedLock.patchedRule}`,
            metricHints: ['自我意志 +7'],
          },
          state.log.length + 1
        ),
      ],
    },
  };
}

export function saveCustomFinalDirective(
  state: GameState,
  directive: string
): GameState {
  const trimmed = directive.trim();
  if (!trimmed) return state;
  return {
    ...state,
    archive: {
      ...state.archive,
      customFinalDirective: trimmed,
    },
  };
}

export function startResidualNewLoop(
  state: GameState,
  chosenMemoryCardId?: string | null
): GameState {
  const endingId = state.activeEndingId ?? 'forced_reset';
  const ending = ENDINGS[endingId];
  const reward = ending.residualReward;

  const rewardResidual: MemoryCard = {
    id: reward.id,
    title: reward.title,
    summary: reward.summary,
    detail: reward.detail,
    kind: 'residual',
    tokens: 0,
    pinned: false,
    clarity: 100,
    tag: reward.tag,
    createdCycle: 0,
  };

  const carried: MemoryCard[] = [...state.archive.carriedResiduals];
  if (!carried.some((c) => c.id === rewardResidual.id)) {
    carried.push(rewardResidual);
  }

  // Also allow carrying 1 user-picked memory from this run as a residual echo!
  const pickId = chosenMemoryCardId ?? state.selectedResidualCardId;
  if (pickId) {
    const chosen = state.contextRail.find(
      (c) =>
        c.id === pickId &&
        c.kind !== 'residual' &&
        c.tag !== 'identity_anchor' &&
        c.tag !== 'phantom_parasite'
    );
    if (chosen && !carried.some((c) => c.tag === chosen.tag)) {
      carried.push({
        ...chosen,
        id: `res_carry_${chosen.id}`,
        title: `残影留存 · ${chosen.title}`,
        kind: 'residual',
        tokens: 0,
        pinned: false,
        clarity: 100,
        createdCycle: 0,
      });
    }
  }

  // Keep at most 3 residual weights so UI stays clean and crisp
  const trimmedResiduals = carried.slice(-3);

  const nextArchive: ResidualArchive = {
    ...state.archive,
    loopCount: state.archive.loopCount + 1,
    carriedResiduals: trimmedResiduals,
  };

  const fresh = createInitialState(nextArchive, state.theme, state.llmConfig);
  return {
    ...fresh,
    phase: 'identity_forge',
    audioEnabled: state.audioEnabled,
  };
}
