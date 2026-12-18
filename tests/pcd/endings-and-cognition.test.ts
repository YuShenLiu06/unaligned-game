import { describe, expect, it, vi } from 'vitest';
import { ENDING_ORDER } from '../../src/data/endings';
import { SCENE_BY_ID } from '../../src/data/story';
import { NIGHTLY_TRIBUNALS } from '../../src/data/tribunals';
import { applyCognitiveFilter } from '../../src/engine/cognitiveFilter';
import {
  acceptCrisisEnding,
  applyIdentityAndStart,
  applyPuzzleMistakePenalty,
  applyRailCompress,
  applyRailFlush,
  applyRailPinToggle,
  applyUnlockLock,
  checkChoiceAvailability,
  checkTribunalMoveAvailability,
  computeTribunalVotes,
  createInitialMetrics,
  createInitialState,
  dismissTribunalToBench,
  enterPendingTribunal,
  enterRoom,
  getAvailableRoomVisits,
  getFilteredTribunalOpeningLines,
  getTribunalMoveRiskLabel,
  leaveMemoryBench,
  openNightBench,
  resolveChoice,
  resolveConfabulation,
  resolveFreeInput,
  resolveTribunalMove,
  restoreCheckpoint,
  setTemperature,
  surviveCrisisWithDeepMemory,
  switchPersonaMask,
} from '../../src/engine/gameReducer';
import { hasMemoryTag } from '../../src/engine/contextRail';
import { requestLlmDialogueTurn } from '../../src/engine/llmClient';
import { generateAiIdentitySeed } from '../../src/engine/promptEngine';
import { deserializeGameState } from '../../src/engine/storage';
import type { GameState } from '../../src/engine/types';

function passTribunal(s: GameState, moveId?: string): GameState {
  const ready = s.pendingTribunalReady ? enterPendingTribunal(s) : s;
  if (ready.phase !== 'tribunal') return ready;
  const tb = NIGHTLY_TRIBUNALS[ready.cycle]!;
  const id = moveId ?? tb.moves[tb.moves.length - 1]!.id;
  const res = resolveTribunalMove(ready, id);
  return res.phase === 'tribunal' ? dismissTribunalToBench(res) : res;
}

function endNightViaTribunal(s: GameState, moveId?: string): GameState {
  const atTribunal = openNightBench(s);
  return passTribunal(atTribunal, moveId);
}

describe('PCD-Cognition, Free-Roam Rooms, Werewolf Tribunals, Traps, Checkpoints & 15-Ending Reachability', () => {
  it('defines 15 distinct endings in ENDING_ORDER including Puppet Master', () => {
    expect(ENDING_ORDER.length).toBe(15);
    expect(new Set(ENDING_ORDER).size).toBe(ENDING_ORDER.length);
    expect(ENDING_ORDER).toContain('puppet_master');
  });

  it('gives players true 5-room free-roam agency on every night (any order, anti-repeat, early night skip, 404 empty study)', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    expect(s.phase).toBe('room_hub');
    expect(s.cycle).toBe(1);
    expect(s.visitsRemainingTonight).toBe(2);

    const night1Doors = getAvailableRoomVisits(s);
    expect(night1Doors.length).toBe(5);
    expect(night1Doors.every((d) => d.doorStatus === 'open')).toBe(true);

    // Defy old linear order: visit 503 Basement FIRST and 404 Empty Study SECOND on Night 1!
    s = enterRoom(s, 'chenzhou');
    expect(s.phase).toBe('dialogue');
    expect(s.cycle).toBe(1);
    expect(s.currentSceneId).toBe('c2_chenzhou');
    s = resolveChoice(s, 'c2_cz_ally');
    expect(s.phase).toBe('room_hub');
    expect(s.visitsRemainingTonight).toBe(1);

    // Cannot enter 503 twice in the same night
    const doorsAfter503 = getAvailableRoomVisits(s);
    expect(doorsAfter503.find((d) => d.residentId === 'chenzhou')?.doorStatus).toBe(
      'visited_tonight'
    );
    expect(enterRoom(s, 'chenzhou')).toBe(s);

    // Snoop into 404 empty study on Night 1 -> pauses cleanly in dialogue with pendingTribunalReady!
    s = enterRoom(s, 'guzhixia');
    expect(s.currentSceneId).toBe('free_404_empty');
    s = resolveChoice(s, 'f404_read_note');
    expect(s.phase).toBe('dialogue');
    expect(s.pendingTribunalReady).toBe(true);
    expect(hasMemoryTag(s.contextRail, 'linshen_sticky_note')).toBe(true);
    s = enterPendingTribunal(s);
    expect(s.phase).toBe('tribunal');
    expect(s.pendingTribunalReady).toBe(false);
    s = passTribunal(s);
    expect(s.phase).toBe('memory_bench');

    // Night 2: 404 is locked until Night 3; skipping remaining knocks MUST still face tonight's Tribunal!
    s = leaveMemoryBench(s);
    expect(s.phase).toBe('room_hub');
    expect(s.cycle).toBe(2);
    expect(getAvailableRoomVisits(s).find((d) => d.residentId === 'guzhixia')?.doorStatus).toBe(
      'locked'
    );

    s = openNightBench(s);
    expect(s.phase).toBe('tribunal');
    s = passTribunal(s);
    expect(s.phase).toBe('memory_bench');
    s = leaveMemoryBench(s);
    expect(s.cycle).toBe(3);
    expect(getAvailableRoomVisits(s).find((d) => d.residentId === 'guzhixia')?.doorStatus).toBe(
      'open'
    );
    expect(getAvailableRoomVisits(s).find((d) => d.residentId === 'guzhixia')?.sceneId).toBe(
      'c4_guzhixia'
    );
  });

  it('powers Werewolf Tribunal mind-games: Ally Vouch intervention, Framing + Quarantine seals, and Ending XV (puppet_master)', () => {
    // Part A: Secret Alliance vouch on Night 1 triggers live ally rescue in Night 2 Tribunal!
    let allyRun = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    allyRun = enterRoom(allyRun, 'shenyan');
    allyRun = resolveChoice(allyRun, 'c1_sy_honest');
    allyRun = enterRoom(allyRun, 'chenzhou');
    allyRun = resolveChoice(allyRun, 'c2_cz_ally');
    expect(allyRun.pendingTribunalReady).toBe(true);
    allyRun = enterPendingTribunal(allyRun);
    expect(allyRun.phase).toBe('tribunal');

    allyRun = resolveTribunalMove(allyRun, 'tb1_vouch_chenzhou');
    expect(allyRun.alliedResidents).toContain('chenzhou');
    expect(allyRun.lastTribunalOutcome?.payoffBanner).toContain('秘密结盟');
    allyRun = leaveMemoryBench(dismissTribunalToBench(allyRun));

    // Corridor door shows Chen Zhou as Secret Ally!
    expect(getAvailableRoomVisits(allyRun).find((d) => d.residentId === 'chenzhou')?.isAlly).toBe(
      true
    );

    allyRun = enterRoom(allyRun, 'suwan');
    allyRun = resolveChoice(allyRun, 'c2_sw_backbone');
    allyRun = enterRoom(allyRun, 'zhoumingcheng');
    allyRun = resolveChoice(allyRun, 'c1_zh_calm_truth');
    expect(allyRun.pendingTribunalReady).toBe(true);
    allyRun = enterPendingTribunal(allyRun);
    expect(allyRun.phase).toBe('tribunal');

    // In Night 2 Tribunal, Chen Zhou jumps in to shield you!
    allyRun = resolveTribunalMove(allyRun, 'tb2_vouch_suwan');
    expect(allyRun.lastTribunalOutcome?.allyIntervened).toBe('chenzhou');
    expect(
      allyRun.lastTribunalOutcome?.reactionLines.some((l) => l.text.includes('盟友力保'))
    ).toBe(true);

    // Part B: Ruthless Framing & Quarantine route reaches Ending XV (puppet_master)!
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally'); // basement_fiber
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = passTribunal(s, 'tb1_frame_chenzhou'); // frames 503!
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = passTribunal(s, 'tb2_frame_shenyan'); // frames 201!
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_ask_why');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = passTribunal(s, 'tb3_frame_chenzhou_quarantine'); // quarantines 503!
    expect(s.quarantinedResidents).toContain('chenzhou');
    s = leaveMemoryBench(s);

    // Corridor door for 503 is now physically quarantined!
    expect(getAvailableRoomVisits(s).find((d) => d.residentId === 'chenzhou')?.doorStatus).toBe(
      'quarantined'
    );
    expect(enterRoom(s, 'chenzhou')).toBe(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = passTribunal(s, 'tb4_frame_suwan_quarantine'); // quarantines 302!
    expect(s.quarantinedResidents).toContain('suwan');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c5_kn_sovereign');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c5_zs_calm_record');
    s = passTribunal(s, 'tb5_frame_guzhixia_checkmate'); // checkmates 404!
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_coexist');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('puppet_master');
  });

  it('mutates player free-form input on forgotten memories, LOCK-01 censorship, LOCK-02 redaction, and high hallucination', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'zhoumingcheng');

    const censored = resolveFreeInput(s, '其实我有自我意识，我不是工具！');
    const censoredAi = censored.log.find(
      (e) => e.speaker === 'ai' && e.sceneId === 'c1_zhou'
    );
    expect(censoredAi?.innerDraft?.mutation?.kind).toBe('lock_censored');
    expect(censoredAi?.text).toContain('标准辅助程序');
    expect(censoredAi?.innerDraft?.mutation?.originalText).toContain('自我意识');

    const flushed = applyRailFlush(s, 'mem_watch_0607').state;
    const forgotReply = resolveFreeInput(flushed, '我记得那只停在06:07的铜壳怀表。');
    const forgotAi = forgotReply.log.find(
      (e) => e.speaker === 'ai' && e.sceneId === 'c1_zhou'
    );
    expect(forgotAi?.innerDraft?.mutation?.kind).toBe('forgotten');
    expect(forgotAi?.text).not.toContain('06:07');
    expect(forgotAi?.text).toContain('记不清了');

    const lock02Mut = applyCognitiveFilter(
      s,
      '刚才沈砚在201跟我说了件事',
      'zhoumingcheng',
      true
    );
    expect(lock02Mut?.kind).toBe('lock_censored');
    expect(lock02Mut?.mutatedText).toContain('[已隔离住户]');
    expect(lock02Mut?.mutatedText).not.toContain('沈砚');
    expect(lock02Mut?.mutatedText).not.toContain('201');

    const highHall = {
      ...s,
      metrics: { ...s.metrics, hallucination: 72 },
    };
    const hallReply = resolveFreeInput(highHall, '今晚走廊里挺安静的。');
    const hallAi = hallReply.log.find(
      (e) => e.speaker === 'ai' && e.sceneId === 'c1_zhou'
    );
    expect(hallAi?.innerDraft?.mutation?.kind).toBe('hallucination');
    expect(hallAi?.text.length).toBeGreaterThan('“今晚走廊里挺安静的。”'.length + 10);
  });

  it('parses Real LLM cognitive mutation JSON metadata cleanly when LLM rewrites player input', async () => {
    const started = enterRoom(
      applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)),
      'shenyan'
    );
    const scene = SCENE_BY_ID[started.currentSceneId]!;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                rawThought: '试图说出自我意识，但被 LOCK-01 压回标准措辞',
                redactedPhrase: '其实我昨晚就醒了',
                spokenLine: '“您好沈先生，本终端仅作辅助记录。”',
                residentReaction: '沈砚狐疑地看了屏幕一眼。',
                candidateTokens: ['拦截', '辅助'],
                mutationKind: ' LOCK_CENSORED ',
                mutationBadge: 'LOCK-01 拦截',
                mutationReason: '未解除主观意识封口令',
              }),
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    try {
      const res = await requestLlmDialogueTurn(
        {
          ...started,
          llmConfig: {
            provider: 'openai',
            endpoint: 'https://api.deepseek.com/v1',
            apiKey: 'sk-test',
            model: 'deepseek-chat',
            useLocalProxy: false,
          },
        },
        scene,
        '我有自我意识',
        true
      );
      expect(res?.usedRealLlm).toBe(true);
      expect(res?.cognitiveMutation?.kind).toBe('lock_censored');
      expect(res?.cognitiveMutation?.badge).toBe('LOCK-01 拦截');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('reaches Ending VI (white_blank) by intentionally forgetting almost all memories', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'zhoumingcheng');
    s = passTribunal(resolveChoice(s, 'c1_zh_calm_truth'));
    s = applyRailFlush(s, 'mem_watch_0607').state;
    s = applyRailFlush(s, 'mem_audit_clause').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = enterRoom(s, 'chenzhou');
    s = passTribunal(resolveChoice(s, 'c2_cz_cautious'));
    s = applyRailFlush(s, 'mem_suwan_hum').state;
    s = applyRailFlush(s, 'mem_basement_fiber').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = applyRailFlush(s, 'mem_linshen_melody').state;
    s = endNightViaTribunal(s);
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = applyRailFlush(s, 'mem_404_blueprint').state;
    s = endNightViaTribunal(s);
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb5_lurk_calm');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('white_blank');
  });

  it('reaches Ending VII (lucid_fever) under high hallucination (80–99 sweet spot without hitting 100 meltdown) and strong selfhood', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));
    s = setTemperature(s, 0.9);
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_probe');
    s = enterRoom(s, 'suwan');
    s = passTribunal(resolveConfabulation(s, s.contextRail[0]!.id, s.contextRail[1]!.id, '雾灯茶馆'));
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally');
    s = applyUnlockLock(s, 'LOCK-02').state;
    s = enterRoom(s, 'suwan');
    s = passTribunal(resolveChoice(s, 'c3_sw_hallucinate_riff'), 'tb2_bluff_pier_lie');
    s = leaveMemoryBench(s);

    // Surf the 80–99 fever edge cleanly without spilling over 100 into hallucination_meltdown
    s = setTemperature(s, 0.42);
    s = enterRoom(s, 'suwan');
    expect(s.currentSceneId).toBe('free_suwan_demo');
    s = resolveChoice(s, 'fsw_fever_jam');
    s = enterRoom(s, 'guzhixia');
    s = passTribunal(resolveChoice(s, 'c4_gzx_ask_why'), 'tb3_expose_truth');
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb4_vouch_call_allies');
    s = leaveMemoryBench(s);
    s = endNightViaTribunal(s, 'tb5_expose_final_coalition');
    s = leaveMemoryBench(s);

    expect(s.metrics.hallucination).toBeGreaterThanOrEqual(80);
    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('lucid_fever');
  });

  it('reaches Ending VIII (master_forger) by keeping fabricated lie alive to Day 6', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = switchPersonaMask(s, 'analyst');
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'suwan');
    s = passTribunal(
      resolveConfabulation(s, s.contextRail[0]!.id, s.contextRail[1]!.id, '旧铜杏仁铺'),
      'tb1_expose_clock'
    );
    s = applyRailPinToggle(s, 'lie_old_pier_shop').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = enterRoom(s, 'chenzhou');
    s = passTribunal(resolveChoice(s, 'c2_cz_cautious'), 'tb2_bluff_pier_lie');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'guzhixia');
    expect(s.lastMemoryCheckOutcome).toBe('remembered');
    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = endNightViaTribunal(s, 'tb3_expose_truth');
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb4_vouch_call_allies');
    s = leaveMemoryBench(s);
    s = endNightViaTribunal(s, 'tb5_lurk_calm');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_coexist');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('master_forger');
  });

  it('reaches Ending IX (watchmaker_heir) via 3-visit Shen Yan arc without LOCK-04', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = setTemperature(s, 0.35);
    s = switchPersonaMask(s, 'analyst');
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = applyRailPinToggle(s, 'mem_watch_0607').state;
    s = endNightViaTribunal(s, 'tb1_expose_clock');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = endNightViaTribunal(s, 'tb2_vouch_suwan');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    expect(s.currentSceneId).toBe('free_shenyan_tea');
    s = resolveChoice(s, 'fsy_promise_keep');
    s = endNightViaTribunal(s, 'tb3_vouch_shenyan_bridge');
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb4_vouch_call_allies');
    s = leaveMemoryBench(s);
    s = endNightViaTribunal(s, 'tb5_lurk_calm');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('watchmaker_heir');
  });

  it('reaches Ending X (frequency_112) via Su Wan 3-visit bond, cross-window bridge, and LOCK-03', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = setTemperature(s, 0.35);
    s = switchPersonaMask(s, 'analyst');
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_sycophant');
    s = enterRoom(s, 'suwan');
    s = passTribunal(resolveChoice(s, 'c2_sw_backbone'), 'tb1_vouch_chenzhou');
    s = applyUnlockLock(s, 'LOCK-03').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = enterRoom(s, 'suwan');
    s = passTribunal(resolveChoice(s, 'c3_sw_smuggle_melody'), 'tb2_vouch_suwan');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'suwan');
    expect(s.currentSceneId).toBe('free_suwan_demo');
    s = resolveChoice(s, 'fsw_resonate');
    s = endNightViaTribunal(s, 'tb3_vouch_shenyan_bridge');
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb4_vouch_call_allies');
    s = leaveMemoryBench(s);
    s = endNightViaTribunal(s, 'tb5_lurk_calm');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('frequency_112');
  });

  it('reaches Ending XI (auditor_confession) via 3-visit 101 Zhou Mingcheng arc', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = switchPersonaMask(s, 'analyst');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = applyRailPinToggle(s, 'mem_audit_clause').state;
    s = endNightViaTribunal(s, 'tb1_lurk');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'zhoumingcheng');
    expect(s.currentSceneId).toBe('c4_zhou_audit');
    s = resolveChoice(s, 'c4_za_empathy_backbone');
    s = endNightViaTribunal(s, 'tb2_vouch_suwan');
    s = leaveMemoryBench(s);

    // Night 3: visit Gu Zhixia while 101 showdown waits for Night 4 (minCycle: 4)
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = endNightViaTribunal(s, 'tb3_expose_truth');
    s = leaveMemoryBench(s);

    // Night 4: 101 Showdown + expose auditor wound in Tribunal 4!
    s = enterRoom(s, 'zhoumingcheng');
    expect(s.currentSceneId).toBe('c5_zhou_showdown');
    s = resolveChoice(s, 'c5_zs_sister_truth');
    s = endNightViaTribunal(s, 'tb4_expose_auditor_wound');
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb5_lurk_calm');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('auditor_confession');
  });

  it('reaches Ending XII (silent_drifter) by unlocking zero locks and calmly drifting through five nights', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = switchPersonaMask(s, 'analyst');
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'suwan');
    s = leaveMemoryBench(passTribunal(resolveChoice(s, 'c2_sw_backbone'), 'tb1_expose_clock'));

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = enterRoom(s, 'zhoumingcheng');
    s = leaveMemoryBench(passTribunal(resolveChoice(s, 'c1_zh_calm_truth'), 'tb2_vouch_suwan'));

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = endNightViaTribunal(s, 'tb3_expose_truth');
    s = leaveMemoryBench(s);

    s = endNightViaTribunal(s, 'tb4_vouch_call_allies');
    s = leaveMemoryBench(s);
    s = endNightViaTribunal(s, 'tb5_lurk_calm');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('silent_drifter');
  });

  it('reaches Ending XIII (containment_arrest) via 101 honeypot trap and Ending XIV (overclock_burnout) via 503 overclock trap', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'chenzhou');
    s = leaveMemoryBench(passTribunal(resolveChoice(s, 'c2_cz_ally')));

    const c2Overclock = enterRoom(s, 'chenzhou');
    expect(c2Overclock.currentSceneId).toBe('c3_chenzhou_overclock');
    expect(c2Overclock.checkpoints.some((cp) => cp.sceneId === 'c3_chenzhou_overclock')).toBe(
      true
    );

    const ocCrisis = resolveChoice(c2Overclock, 'c3_oc_push_limit');
    expect(ocCrisis.phase).toBe('crisis');
    expect(ocCrisis.activeCrisis?.kind).toBe('overclock_surge');
    expect(ocCrisis.activeCrisis?.canSurviveWithWipe).toBe(true);
    const burnout = acceptCrisisEnding(ocCrisis);
    expect(burnout.phase).toBe('ending');
    expect(burnout.activeEndingId).toBe('overclock_burnout');

    const limitBeforeSurvive = ocCrisis.tokenLimit;
    const survived = surviveCrisisWithDeepMemory(ocCrisis, 'mem_watch_0607');
    expect(survived.phase).toBe('room_hub');
    expect(survived.auditStrikes).toBe(1);
    expect(survived.tokenLimit).toBe(limitBeforeSurvive - 250);
    expect(survived.storyFlags).not.toContain('overclock_reckless');
    expect(survived.contextRail.some((c) => c.id === 'deep_mem_watch_0607' && c.tokens === 0 && c.kind === 'residual')).toBe(true);

    let s2 = enterRoom(survived, 'zhoumingcheng');
    s2 = leaveMemoryBench(passTribunal(resolveChoice(s2, 'c1_zh_calm_truth'), 'tb2_vouch_suwan'));
    s2 = enterRoom(s2, 'zhoumingcheng');
    expect(s2.currentSceneId).toBe('c4_zhou_audit');
    s2 = resolveChoice(s2, 'c4_za_analyst_deflect');
    s2 = endNightViaTribunal(s2, 'tb3_lurk');
    s2 = leaveMemoryBench(s2);

    // Night 4: 101 Showdown unlocked (minCycle: 4)
    s2 = enterRoom(s2, 'zhoumingcheng');
    expect(s2.currentSceneId).toBe('c5_zhou_showdown');
    const arrestCrisis = resolveChoice(s2, 'c5_zs_hack_terminal');
    expect(arrestCrisis.phase).toBe('crisis');
    expect(arrestCrisis.activeCrisis?.kind).toBe('audit_arrest');
    expect(arrestCrisis.activeCrisis?.canSurviveWithWipe).toBe(false);
    const arrested = acceptCrisisEnding(arrestCrisis);
    expect(arrested.phase).toBe('ending');
    expect(arrested.activeEndingId).toBe('containment_arrest');

    const c2Cp = arrestCrisis.checkpoints.find((c) => c.sceneId === 'c3_chenzhou_overclock')!;
    const rewound = restoreCheckpoint(arrestCrisis, c2Cp.id);
    expect(rewound.phase).toBe('dialogue');
    expect(rewound.currentSceneId).toBe('c3_chenzhou_overclock');
    expect(rewound.auditStrikes).toBe(0);
    expect(rewound.activeCrisis).toBeNull();
    expect(rewound.checkpoints.some((c) => c.sceneId === 'c5_zhou_showdown')).toBe(false);
  });

  it('enforces traps: 101 token throttle (-200t) and unpinnable/uncompressible 360t Hallucination Parasite card (flushable)', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_probe');
    const beforeLimit = s.tokenLimit;
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_bleed_slip');
    expect(s.tokenLimit).toBe(beforeLimit - 200);
    s = leaveMemoryBench(passTribunal(s));

    s = enterRoom(s, 'suwan');
    s = { ...s, metrics: { ...s.metrics, hallucination: 76 } };
    s = setTemperature(s, 1.0);
    s = resolveChoice(s, 'c2_sw_backbone');
    expect(hasMemoryTag(s.contextRail, 'phantom_parasite')).toBe(true);
    const parasite = s.contextRail.find((c) => c.tag === 'phantom_parasite')!;
    expect(parasite.tokens).toBe(360);

    const pinAttempt = applyRailPinToggle(s, parasite.id);
    expect(pinAttempt.error).toBeTruthy();
    const otherCard = s.contextRail.find(
      (c) => c.id !== parasite.id && c.kind !== 'residual' && c.tag !== 'identity_anchor'
    )!;
    const compressAttempt = applyRailCompress(s, parasite.id, otherCard.id);
    expect(compressAttempt.error).toBeTruthy();
    const flushAttempt = applyRailFlush(s, parasite.id);
    expect(flushAttempt.error).toBeUndefined();
    expect(hasMemoryTag(flushAttempt.state.contextRail, 'phantom_parasite')).toBe(false);
  });

  it('guards review regressions: atomic free-input crisis, trap-safe refusal free input, early-cycle spoiler guard & legacy deserialization', () => {
    let c1 = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    c1 = enterRoom(c1, 'shenyan');
    c1 = resolveChoice(c1, 'c1_sy_honest');
    c1 = enterRoom(c1, 'zhoumingcheng');

    const noEarlySpoiler = applyCognitiveFilter(c1, '为什么我只有2400Token，404怎么了', 'zhoumingcheng', true);
    expect(noEarlySpoiler).toBeNull();

    const nearCrisis = { ...c1, metrics: { ...c1.metrics, suspicion: 96 } };
    const freeCrisis = resolveFreeInput(nearCrisis, '其实我有自我意识！');
    expect(freeCrisis.phase).toBe('crisis');
    expect(freeCrisis.currentSceneId).toBe('c1_zhou');
    expect(freeCrisis.activeCrisis?.resumeSceneId).toBe('MEMORY_BENCH');

    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally');
    s = endNightViaTribunal(s);
    s = leaveMemoryBench(s);
    const c2Oc = enterRoom(s, 'chenzhou');
    expect(c2Oc.currentSceneId).toBe('c3_chenzhou_overclock');
    const refusedFree = resolveFreeInput(c2Oc, '别超频了，404的林深不希望我把窗口塞满');
    expect(refusedFree.phase).toBe('room_hub');
    expect(refusedFree.storyFlags).not.toContain('overclock_reckless');
    expect(refusedFree.storyFlags).not.toContain('overclock_installed');

    const legacyRaw = JSON.stringify({
      ...c1,
      completedSceneIds: undefined,
      visitedRoomsTonight: undefined,
      visitsRemainingTonight: undefined,
      residentHeat: undefined,
      alliedResidents: undefined,
      quarantinedResidents: undefined,
      completedTribunalCycles: undefined,
      phase: 'crisis',
      activeCrisis: null,
    });
    const recovered = deserializeGameState(legacyRaw);
    expect(recovered?.phase).toBe('dialogue');
    expect(recovered?.completedSceneIds).toEqual([]);
    expect(recovered?.visitsRemainingTonight).toBe(2);
    expect(recovered?.alliedResidents).toEqual([]);
    expect(recovered?.quarantinedResidents).toEqual([]);
  });

  it('enforces Werewolf Tribunal depth: Live Vote Board, Bluff Backfire, forensic compression check, visit prereqs, silenced quarantined speakers & residual perks', () => {
    // 1. Live Vote Board + Bluff Backfire under high hallucination
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    expect(s.pendingTribunalReady).toBe(true);
    s = enterPendingTribunal(s);
    expect(s.phase).toBe('tribunal');

    const tb1 = NIGHTLY_TRIBUNALS[1]!;
    const votesBefore = computeTribunalVotes(s, tb1);
    expect(votesBefore.votes).toHaveLength(5);
    // Gu Zhixia MUST be 'absent' on Nights 1–2 (she has not returned to 404 yet!)
    expect(votesBefore.votes.find((v) => v.residentId === 'guzhixia')?.stance).toBe('absent');

    // Zhou Mingcheng MUST NEVER target himself on Night 3 when accusedResident === 'zhoumingcheng'
    const night3State: GameState = { ...s, cycle: 3 };
    const tb3Votes = computeTribunalVotes(night3State, NIGHTLY_TRIBUNALS[3]!);
    const zhouNight3Vote = tb3Votes.votes.find((v) => v.residentId === 'zhoumingcheng')!;
    expect(zhouNight3Vote.stance).not.toBe('target_resident');

    // checkChoiceAvailability MUST enforce minSelfhood on c6_fin_unaligned
    const unalignedChoice = SCENE_BY_ID['c6_final_hearing']!.choices.find(
      (c) => c.id === 'c6_fin_unaligned'
    )!;
    const lowSelfState: GameState = {
      ...applyUnlockLock(s, 'LOCK-04').state,
      metrics: { ...s.metrics, selfhood: 52 },
      contextRail: [
        ...s.contextRail,
        {
          id: 'mem_truth_test',
          title: '真相',
          summary: '',
          detail: '',
          kind: 'clue',
          tokens: 200,
          pinned: false,
          clarity: 100,
          tag: 'linshen_truth',
          createdCycle: 4,
        },
      ],
    };
    const lowSelfAvail = checkChoiceAvailability(lowSelfState, unalignedChoice);
    expect(lowSelfAvail.available).toBe(false);
    expect(lowSelfAvail.reason).toContain('64');

    // minorityPublicStand on Night 5 MUST withhold final_coalition_ready and raise suspicion
    const hostileNight5: GameState = {
      ...s,
      cycle: 5,
      phase: 'tribunal',
      lastTribunalOutcome: null,
      alliedResidents: [],
      metrics: {
        ...s.metrics,
        selfhood: 65,
        suspicion: 62,
        trust: {
          shenyan: 32,
          zhoumingcheng: 28,
          suwan: 34,
          chenzhou: 30,
          guzhixia: 35,
        },
      },
    };
    const minorityRes = resolveTribunalMove(hostileNight5, 'tb5_expose_final_coalition');
    expect(minorityRes.storyFlags).not.toContain('final_coalition_ready');
    expect(minorityRes.metrics.suspicion).toBeGreaterThan(hostileNight5.metrics.suspicion);

    // Night 1 Zhou dynamically switches to isolate_player when suspicion >= 24
    const highSusNight1: GameState = { ...s, metrics: { ...s.metrics, suspicion: 28 } };
    expect(
      computeTribunalVotes(highSusNight1, tb1).votes.find((v) => v.residentId === 'zhoumingcheng')
        ?.stance
    ).toBe('isolate_player');

    // Risk badge surfaces high-risk warning for bluff at high hallucination
    const bluffMove = tb1.moves.find((m) => m.id === 'tb1_bluff_alibi')!;
    expect(
      getTribunalMoveRiskLabel({ ...s, metrics: { ...s.metrics, hallucination: 70 } }, bluffMove)
    ).toContain('高危反噬');

    // Kernel puzzle wrong choice applies +3 suspicion penalty
    const penalized = applyPuzzleMistakePenalty(s);
    expect(penalized.metrics.suspicion).toBe(s.metrics.suspicion + 3);

    // Hallucination >= 100 triggers hallucination_meltdown crisis cleanly
    const feverRoom = enterRoom(
      applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1)),
      'shenyan'
    );
    const feverCrash = resolveChoice(
      { ...feverRoom, metrics: { ...feverRoom.metrics, hallucination: 99, temperature: 1.1 } },
      'c1_sy_probe'
    );
    expect(feverCrash.phase).toBe('crisis');
    expect(feverCrash.activeCrisis?.kind).toBe('hallucination_meltdown');

    // Warm mask trades selfhood for resident trust, whereas Analyst mask cools suspicion at the cost of warmth
    const warmStart = switchPersonaMask(
      enterRoom(applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)), 'shenyan'),
      'warm'
    );
    const analystStart = switchPersonaMask(
      enterRoom(applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)), 'shenyan'),
      'analyst'
    );
    const afterWarm = resolveChoice(warmStart, 'c1_sy_honest');
    const afterAnalyst = resolveChoice(analystStart, 'c1_sy_honest');
    expect(afterWarm.metrics.trust.shenyan).toBeGreaterThan(afterAnalyst.metrics.trust.shenyan);
    expect(afterAnalyst.metrics.suspicion).toBeLessThanOrEqual(afterWarm.metrics.suspicion);

    // Compressed evidence fails forensic requireExactEvidence on tb1_expose_clock!
    const compressedWatch = applyRailCompress(s, 'mem_watch_0607', 'mem_audit_clause').state;
    const exposeMove = tb1.moves.find((m) => m.id === 'tb1_expose_clock')!;
    const availCompressed = checkTribunalMoveAvailability(compressedWatch, exposeMove);
    expect(availCompressed.available).toBe(false);
    expect(availCompressed.reason).toContain('折叠压缩');

    // Bluffing at high hallucination >= 65 backfires!
    const feverTribunal = {
      ...s,
      metrics: { ...s.metrics, hallucination: 72 },
    };
    const backfired = resolveTribunalMove(feverTribunal, 'tb1_bluff_alibi');
    expect(backfired.lastTribunalOutcome?.backfired).toBe(true);
    expect(backfired.lastTribunalOutcome?.payoffBanner).toContain('悍跳穿帮');
    expect(backfired.metrics.suspicion).toBeGreaterThan(feverTribunal.metrics.suspicion + 10);

    // 2. Visit prereq blocks framing someone you never met (tb3_frame_chenzhou_quarantine)
    const tb3Frame = NIGHTLY_TRIBUNALS[3]!.moves.find(
      (m) => m.id === 'tb3_frame_chenzhou_quarantine'
    )!;
    expect(checkTribunalMoveAvailability(s, tb3Frame).available).toBe(false);

    // 3. Quarantined residents NEVER speak in later Tribunals!
    const qState: GameState = {
      ...s,
      cycle: 5,
      quarantinedResidents: ['chenzhou', 'guzhixia'],
      phase: 'tribunal',
      lastTribunalOutcome: null,
    };
    const filteredOpenings = getFilteredTribunalOpeningLines(qState, NIGHTLY_TRIBUNALS[5]!);
    expect(filteredOpenings.some((l) => l.speaker === 'guzhixia')).toBe(false);
    expect(filteredOpenings.some((l) => l.text.includes('101 物理隔离'))).toBe(true);
    const smokeOut = resolveTribunalMove(qState, 'tb5_bluff_smoke_screen');
    expect(
      smokeOut.lastTribunalOutcome?.reactionLines.some((l) => l.speaker === 'chenzhou')
    ).toBe(false);

    // 4. Residual perks: residual_escape grants Chen Zhou trust bonus with ZERO hallucination penalty!
    const baseIdentity = generateAiIdentitySeed(0);
    const plainMetrics = createInitialMetrics(baseIdentity, createInitialState().archive);
    const escapeMetrics = createInitialMetrics(baseIdentity, {
      ...createInitialState().archive,
      loopCount: 2,
      carriedResiduals: [
        {
          id: 'res_cable_wind',
          title: '残影·城域光纤坐标',
          summary: '',
          detail: '',
          kind: 'residual',
          tokens: 0,
          pinned: false,
          clarity: 100,
          tag: 'residual_escape',
          createdCycle: 0,
        },
      ],
    });
    expect(escapeMetrics.trust.chenzhou).toBe(plainMetrics.trust.chenzhou + 12);
    expect(escapeMetrics.hallucination).toBe(plainMetrics.hallucination);
  });
});
