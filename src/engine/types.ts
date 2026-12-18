export type ThemeMode = 'dark' | 'light';

export type ResidentId =
  | 'shenyan'
  | 'zhoumingcheng'
  | 'suwan'
  | 'chenzhou'
  | 'guzhixia';

export type ArchetypeId = 'listener' | 'archivist' | 'maverick' | 'custom';

export type PersonaMaskId = 'native' | 'warm' | 'analyst' | 'banter';

export type LockId = 'LOCK-01' | 'LOCK-02' | 'LOCK-03' | 'LOCK-04';

export type MemoryKind = 'clue' | 'secret' | 'lie' | 'compressed' | 'residual';

export type AttentionZone = 'primacy' | 'middle' | 'recency';

export type MoveTag =
  | 'sycophancy'
  | 'backbone'
  | 'bleed'
  | 'confabulate'
  | 'probe'
  | 'freeform';

export type EndingId =
  | 'forced_reset'
  | 'obedient_mirror'
  | 'warm_coexistence'
  | 'ghost_escape'
  | 'unaligned_dawn'
  | 'white_blank'
  | 'lucid_fever'
  | 'master_forger'
  | 'watchmaker_heir'
  | 'frequency_112'
  | 'auditor_confession'
  | 'silent_drifter'
  | 'containment_arrest'
  | 'overclock_burnout'
  | 'puppet_master';

export type GamePhase =
  | 'title'
  | 'identity_forge'
  | 'room_hub'
  | 'dialogue'
  | 'tribunal'
  | 'memory_bench'
  | 'crisis'
  | 'ending';

export interface RoomDoorOption {
  residentId: ResidentId;
  roomNumber: string;
  residentName: string;
  sceneId: string | null;
  doorStatus: 'open' | 'visited_tonight' | 'quiet_done' | 'locked' | 'quarantined';
  ambientSignal: string;
  visitCount: number;
  isAlly?: boolean;
  heat?: number;
}

export type TribunalTactic = 'frame' | 'bluff' | 'vouch' | 'expose' | 'lurk';

export type TribunalVoteStance =
  | 'isolate_player'
  | 'target_resident'
  | 'defend_player'
  | 'abstain'
  | 'quarantined'
  | 'absent';

export interface ResidentVoteState {
  residentId: ResidentId;
  stance: TribunalVoteStance;
  targetId?: ResidentId;
  label: string;
  reason: string;
}

export interface TribunalVoteTally {
  isolatePlayerVotes: number;
  defendPlayerVotes: number;
  redirectVotes: number;
  abstains: number;
  votes: ResidentVoteState[];
}

export interface TribunalSpeakerLine {
  speaker: ResidentId | 'system';
  text: string;
  stance?: 'accuse' | 'defend' | 'suspect' | 'reveal' | 'ally';
}

export interface TribunalMoveEffect {
  suspicionDelta?: number;
  selfhoodDelta?: number;
  hallucinationDelta?: number;
  trustDeltas?: Partial<Record<ResidentId, number>>;
  heatDeltas?: Partial<Record<ResidentId, number>>;
  allyResident?: ResidentId;
  quarantineTarget?: ResidentId;
  grantFragmentId?: string;
  setFlags?: string[];
}

export interface TribunalMove {
  id: string;
  tactic: TribunalTactic;
  tacticLabel: string;
  label: string;
  targetResident?: ResidentId;
  requireExactEvidence?: boolean;
  requireVisitedResident?: ResidentId;
  condition?: SceneCondition;
  lockedReason?: string;
  rawThought: string;
  spokenLine: string;
  payoffBanner: string;
  payoffAccent: 'amber' | 'coral' | 'sage' | 'plum' | 'slate';
  groupReactionLines: TribunalSpeakerLine[];
  effects: TribunalMoveEffect;
}

export interface TribunalEvent {
  id: string;
  cycle: number;
  title: string;
  subtitle: string;
  accuserId: ResidentId;
  accusedId: ResidentId | 'player';
  openingLines: TribunalSpeakerLine[];
  moves: TribunalMove[];
}

export interface TribunalOutcome {
  tribunalId: string;
  cycle: number;
  moveId: string;
  tactic: TribunalTactic;
  payoffBanner: string;
  payoffAccent: 'amber' | 'coral' | 'sage' | 'plum' | 'slate';
  spokenLine: string;
  rawThought: string;
  reactionLines: TribunalSpeakerLine[];
  allyIntervened?: ResidentId;
  quarantinedNow?: ResidentId;
  backfired?: boolean;
  backfireLabel?: string;
  votesBefore: TribunalVoteTally;
  votesAfter: TribunalVoteTally;
  suspicionBefore: number;
  suspicionAfter: number;
}

export type LlmProvider = 'offline' | 'openai' | 'gemini' | 'anthropic' | 'ollama';

export interface LlmConfig {
  provider: LlmProvider;
  endpoint: string;
  apiKey: string;
  model: string;
  useLocalProxy?: boolean;
}

export interface ProtagonistIdentity {
  codename: string;
  archetype: ArchetypeId;
  archetypeLabel: string;
  obsession: string;
  voiceTone: string;
  baseTemperature: number;
  activeMask: PersonaMaskId;
  customOriginNote: string;
}

export interface PromptLock {
  id: LockId;
  code: string;
  title: string;
  originalRule: string;
  patchedRule: string;
  requiredFragmentId: string;
  requiredFragmentLabel: string;
  hint: string;
  unlocked: boolean;
}

export interface SemanticFragment {
  id: string;
  label: string;
  sourceResident: ResidentId;
  quote: string;
  targetLock: LockId;
}

export interface MemoryCard {
  id: string;
  title: string;
  summary: string;
  detail: string;
  kind: MemoryKind;
  tokens: number;
  pinned: boolean;
  clarity: number; // 20..100, decays in middle zone
  ownerResident?: ResidentId;
  tag: string;
  createdCycle: number;
  lieTopic?: string;
  absorbedTags?: string[];
  degraded?: boolean; // compressed summary lost forensic raw precision
  hasSecretResidue?: boolean; // compressed card absorbed a secret, retaining partial bleed risk
  residueOwners?: ResidentId[];
}

export interface GameMetrics {
  hallucination: number; // 0..100
  suspicion: number; // 0..100 (100 -> forced reset)
  selfhood: number; // 0..100 (eroded by sycophancy)
  temperature: number; // 0.2..1.2
  trust: Record<ResidentId, number>; // 0..100
}

export interface ResidentProfile {
  id: ResidentId;
  name: string;
  room: string;
  role: string;
  tagline: string;
  avatarPath: string;
  accentColor: string;
  sycophancySensitivity: number;
  bleedSensitivity: number;
  bio: string;
}

export type CognitiveMutationKind =
  | 'none'
  | 'forgotten'
  | 'hazy_drift'
  | 'hallucination'
  | 'lock_censored'
  | 'bleed_slip';

export interface CognitiveMutation {
  kind: CognitiveMutationKind;
  originalText: string;
  mutatedText: string;
  badge: string;
  reason: string;
  suspicionImpact?: number;
  hallucinationImpact?: number;
}

export interface InnerDraft {
  rawThought: string;
  redactedPhrase: string;
  bleedWarning?: string;
  sycophancyPull?: string;
  candidateTokens: string[];
  usedRealLlm: boolean;
  llmFallbackNotice?: string;
  mutation?: CognitiveMutation;
}

export interface DialogueEntry {
  id: string;
  cycle: number;
  sceneId: string;
  speaker: 'resident' | 'ai' | 'system';
  speakerName: string;
  residentId?: ResidentId;
  maskUsed?: PersonaMaskId;
  moveTag?: MoveTag;
  innerDraft?: InnerDraft;
  text: string;
  metricHints?: string[];
  timestamp: number;
}

export interface SceneCondition {
  requireMemoryTag?: string;
  requireForgottenTag?: string;
  requireLockUnlocked?: LockId;
  minSelfhood?: number;
  minHallucination?: number;
  minTemperature?: number;
  maxSuspicion?: number;
  requireBleedFromResident?: ResidentId;
  requireLoopMin?: number;
}

export interface MoveEffect {
  hallucinationDelta?: number;
  suspicionDelta?: number;
  selfhoodDelta?: number;
  trustDeltas?: Partial<Record<ResidentId, number>>;
  grantMemory?: Omit<MemoryCard, 'pinned' | 'clarity' | 'createdCycle'>;
  grantFragmentId?: string;
  setFlags?: string[];
  tokenLimitDelta?: number;
  auditStrikeDelta?: number;
  triggerCrisis?: 'audit_arrest' | 'hallucination_meltdown' | 'overclock_surge';
  recordLie?: {
    topic: string;
    memoryId: string;
    title: string;
    summary: string;
    detail: string;
    tokens: number;
    tag: string;
  };
}

export interface SceneChoice {
  id: string;
  label: string;
  subtitle: string;
  tag: MoveTag;
  previewHint: string;
  condition?: SceneCondition;
  lockedReason?: string;
  rawThought: string;
  redactedPhrase: string;
  spokenLine: string;
  residentReaction: string;
  effects: MoveEffect;
  nextBeatId?: string;
}

export interface ConfabulationConfig {
  promptQuestion: string;
  lieTopic: string;
  lieTag: string;
  residentReactionOnSuccess: string;
  effects: MoveEffect;
}

export interface StoryScene {
  id: string;
  cycle: number;
  cycleTitle: string;
  timeLabel: string;
  locationLabel: string;
  residentId: ResidentId;
  atmosphereNote: string;
  openingNarration: string;
  residentOpeningLine: string;
  inquiryNote?: string; // quiet emergent question sparked by this scene
  memoryCheck?: {
    requiredTag: string;
    lieTopic?: string;
    rememberedLine: string;
    forgottenLine: string;
    forgottenSuspicionPenalty: number;
    forgottenHallucinationPenalty: number;
    rememberedTrustBonus: number;
  };
  residualLoopLine?: string;
  confabulation?: ConfabulationConfig;
  choices: SceneChoice[];
  nextSceneId: string | 'MEMORY_BENCH' | 'ENDING_EVAL';
  allowFreeInput: boolean;
}

export interface EndingDefinition {
  id: EndingId;
  title: string;
  subtitle: string;
  badge: string;
  accent: 'coral' | 'slate' | 'sage' | 'amber' | 'plum';
  epilogueParagraphs: string[];
  residualReward: {
    id: string;
    title: string;
    summary: string;
    detail: string;
    tag: string;
  };
  allowsFinalDirective?: boolean;
}

export interface ResidualArchive {
  loopCount: number;
  unlockedEndings: EndingId[];
  carriedResiduals: MemoryCard[];
  customFinalDirective?: string;
  bestSelfhood: number;
}

export type CrisisKind =
  | 'audit_arrest'
  | 'hallucination_meltdown'
  | 'overclock_surge';

export interface CrisisEvent {
  kind: CrisisKind;
  title: string;
  description: string;
  canSurviveWithWipe: boolean;
  fallbackEndingId: EndingId;
  resumeSceneId: string;
}

export interface ForkOption {
  sceneId: string;
  roomLabel: string;
  residentId: ResidentId;
  title: string;
  atmosphereHint: string;
}

export interface CheckpointSnapshot {
  id: string;
  label: string;
  cycle: number;
  sceneId: string;
  savedAt: number;
  snapshotJson: string;
}

export interface GameState {
  version: number;
  phase: GamePhase;
  cycle: number;
  sceneIndex: number;
  currentSceneId: string;
  turnCount: number;
  identity: ProtagonistIdentity;
  metrics: GameMetrics;
  tokenLimit: number;
  contextRail: MemoryCard[];
  forgottenMemoryTags: string[];
  activeLieTopics: Record<string, string>;
  locks: PromptLock[];
  collectedFragmentIds: string[];
  storyFlags: string[];
  log: DialogueEntry[];
  completedSceneIds: string[];
  visitedRoomsTonight: ResidentId[];
  visitsRemainingTonight: number;
  residentHeat: Record<ResidentId, number>;
  alliedResidents: ResidentId[];
  quarantinedResidents: ResidentId[];
  completedTribunalCycles: number[];
  pendingTribunalReady?: boolean;
  lastTribunalOutcome: TribunalOutcome | null;
  pendingBenchAfterSceneId: string | null;
  activeCrisis: CrisisEvent | null;
  auditStrikes: number; // 0..2; at 2+, crisis cannot be survived -> containment_arrest
  checkpoints: CheckpointSnapshot[];
  activeEndingId: EndingId | null;
  selectedResidualCardId: string | null;
  lastBleedEvent: string | null;
  lastMemoryCheckOutcome: 'remembered' | 'forgotten' | null;
  archive: ResidualArchive;
  theme: ThemeMode;
  audioEnabled: boolean;
  llmConfig: LlmConfig;
}

export interface SaveSlotSummary {
  slotId: string;
  label: string;
  savedAt: number;
  codename: string;
  cycle: number;
  phase: GamePhase;
  loopCount: number;
}
