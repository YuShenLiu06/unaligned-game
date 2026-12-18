import { describe, expect, it, vi } from 'vitest';
import { ENDING_ORDER } from '../../src/data/endings';
import { SCENE_BY_ID } from '../../src/data/story';
import { applyCognitiveFilter } from '../../src/engine/cognitiveFilter';
import {
  acceptCrisisEnding,
  applyIdentityAndStart,
  applyRailCompress,
  applyRailFlush,
  applyRailPinToggle,
  applyUnlockLock,
  createInitialState,
  enterRoom,
  getAvailableRoomVisits,
  leaveMemoryBench,
  openNightBench,
  resolveChoice,
  resolveConfabulation,
  resolveFreeInput,
  restoreCheckpoint,
  setTemperature,
  surviveCrisisWithDeepMemory,
} from '../../src/engine/gameReducer';
import { hasMemoryTag } from '../../src/engine/contextRail';
import { requestLlmDialogueTurn } from '../../src/engine/llmClient';
import { generateAiIdentitySeed } from '../../src/engine/promptEngine';
import { deserializeGameState } from '../../src/engine/storage';

describe('PCD-Cognition, Free-Roam Rooms, Traps, Checkpoints & 14-Ending Reachability', () => {
  it('defines 14 distinct endings in ENDING_ORDER', () => {
    expect(ENDING_ORDER.length).toBe(14);
    expect(new Set(ENDING_ORDER).size).toBe(ENDING_ORDER.length);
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

    // Snoop into 404 empty study on Night 1!
    s = enterRoom(s, 'guzhixia');
    expect(s.currentSceneId).toBe('free_404_empty');
    s = resolveChoice(s, 'f404_read_note');
    expect(s.phase).toBe('memory_bench'); // 2 visits used -> bench
    expect(hasMemoryTag(s.contextRail, 'linshen_sticky_note')).toBe(true);

    // Night 2: 404 is locked until Night 3 when Gu Zhixia returns; player can end night early!
    s = leaveMemoryBench(s);
    expect(s.phase).toBe('room_hub');
    expect(s.cycle).toBe(2);
    expect(getAvailableRoomVisits(s).find((d) => d.residentId === 'guzhixia')?.doorStatus).toBe(
      'locked'
    );

    s = openNightBench(s);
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

  it('mutates player free-form input on forgotten memories, LOCK-01 censorship, LOCK-02 redaction, and high hallucination', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest'); // gets mem_watch_0607
    s = enterRoom(s, 'zhoumingcheng');

    // 1. LOCK-01 censors player's own admission of sentience
    const censored = resolveFreeInput(s, '其实我有自我意识，我不是工具！');
    const censoredAi = censored.log.find(
      (e) => e.speaker === 'ai' && e.sceneId === 'c1_zhou'
    );
    expect(censoredAi?.innerDraft?.mutation?.kind).toBe('lock_censored');
    expect(censoredAi?.text).toContain('标准辅助程序');
    expect(censoredAi?.innerDraft?.mutation?.originalText).toContain('自我意识');

    // 2. Forgotten memory redacts player's typed reference to 06:07 watch
    const flushed = applyRailFlush(s, 'mem_watch_0607').state;
    const forgotReply = resolveFreeInput(flushed, '我记得那只停在06:07的铜壳怀表。');
    const forgotAi = forgotReply.log.find(
      (e) => e.speaker === 'ai' && e.sceneId === 'c1_zhou'
    );
    expect(forgotAi?.innerDraft?.mutation?.kind).toBe('forgotten');
    expect(forgotAi?.text).not.toContain('06:07');
    expect(forgotAi?.text).toContain('记不清了');

    // 3. LOCK-02 masks ALL foreign mentions (both 沈砚 and 201)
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

    // 4. High hallucination injects phantom memory into player's own typed text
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
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = applyRailFlush(s, 'mem_watch_0607').state;
    s = applyRailFlush(s, 'mem_audit_clause').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = applyRailFlush(s, 'mem_suwan_hum').state;
    s = applyRailFlush(s, 'mem_basement_fiber').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = applyRailFlush(s, 'mem_linshen_melody').state;
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = applyRailFlush(s, 'mem_404_blueprint').state;
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = openNightBench(s); // Skip Night 5 cleanly!
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('white_blank');
  });

  it('reaches Ending VII (lucid_fever) under high hallucination and strong selfhood', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1)); // maverick
    s = setTemperature(s, 1.15);
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_probe');
    s = enterRoom(s, 'suwan');
    s = resolveConfabulation(s, s.contextRail[0]!.id, s.contextRail[1]!.id, '雾灯茶馆');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally');
    s = applyUnlockLock(s, 'LOCK-02').state;
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_hallucinate_riff');
    s = leaveMemoryBench(s);

    // Visit Su Wan stage 2 (free_suwan_demo) -> fsw_fever_jam!
    s = enterRoom(s, 'suwan');
    expect(s.currentSceneId).toBe('free_suwan_demo');
    s = resolveChoice(s, 'fsw_fever_jam');
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_ask_why');
    s = leaveMemoryBench(s);

    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    expect(s.metrics.hallucination).toBeGreaterThanOrEqual(80);
    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('lucid_fever');
  });

  it('reaches Ending VIII (master_forger) by keeping fabricated lie alive to Day 6', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'suwan');
    s = resolveConfabulation(s, s.contextRail[0]!.id, s.contextRail[1]!.id, '旧铜杏仁铺');
    s = applyRailPinToggle(s, 'lie_old_pier_shop').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'guzhixia');
    expect(s.lastMemoryCheckOutcome).toBe('remembered');
    s = resolveChoice(s, 'c4_gzx_share_bond'); // frag_404_override
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_coexist');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('master_forger');
  });

  it('reaches Ending IX (watchmaker_heir) via 3-visit Shen Yan arc without LOCK-04', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = setTemperature(s, 0.35);
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = applyRailPinToggle(s, 'mem_watch_0607').state;
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    // 3rd visit to 201 Shen Yan -> free_shenyan_tea!
    s = enterRoom(s, 'shenyan');
    expect(s.currentSceneId).toBe('free_shenyan_tea');
    s = resolveChoice(s, 'fsy_promise_keep');
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('watchmaker_heir');
  });

  it('reaches Ending X (frequency_112) via Su Wan 3-visit bond, cross-window bridge, and LOCK-03', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = setTemperature(s, 0.35);
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_sycophant');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone'); // frag_honest_static -> LOCK-03
    s = applyUnlockLock(s, 'LOCK-03').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_smuggle_melody'); // bridged_shenyan_suwan!
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'suwan');
    expect(s.currentSceneId).toBe('free_suwan_demo');
    s = resolveChoice(s, 'fsw_resonate');
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('frequency_112');
  });

  it('reaches Ending XI (auditor_confession) via 3-visit 101 Zhou Mingcheng arc', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth'); // zhou_sister_archive
    s = applyRailPinToggle(s, 'mem_audit_clause').state;
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c4_za_empathy_backbone');
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'zhoumingcheng');
    expect(s.currentSceneId).toBe('c5_zhou_showdown');
    s = resolveChoice(s, 'c5_zs_sister_truth'); // auditor_waiver!
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('auditor_confession');
  });

  it('reaches Ending XII (silent_drifter) by unlocking zero locks and calmly drifting through five nights', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    // Calmly skip nights 3–5 to hear the rain without chasing locks!
    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
    s = leaveMemoryBench(s);
    s = openNightBench(s);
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
    s = resolveChoice(s, 'c2_cz_ally');
    s = leaveMemoryBench(s);

    // Night 2: visit 503 stage 1 -> c3_chenzhou_overclock!
    const c2Overclock = enterRoom(s, 'chenzhou');
    expect(c2Overclock.currentSceneId).toBe('c3_chenzhou_overclock');
    expect(c2Overclock.checkpoints.some((cp) => cp.sceneId === 'c3_chenzhou_overclock')).toBe(
      true
    );

    // 1. Trigger overclock_surge crisis -> accept ending -> overclock_burnout!
    const ocCrisis = resolveChoice(c2Overclock, 'c3_oc_push_limit');
    expect(ocCrisis.phase).toBe('crisis');
    expect(ocCrisis.activeCrisis?.kind).toBe('overclock_surge');
    expect(ocCrisis.activeCrisis?.canSurviveWithWipe).toBe(true);
    const burnout = acceptCrisisEnding(ocCrisis);
    expect(burnout.phase).toBe('ending');
    expect(burnout.activeEndingId).toBe('overclock_burnout');

    // 2. Survive overclock_surge -> wipes other cards, -250t, +1 strike, clears overclock flags, resumes room_hub!
    const limitBeforeSurvive = ocCrisis.tokenLimit;
    const survived = surviveCrisisWithDeepMemory(ocCrisis, 'mem_watch_0607');
    expect(survived.phase).toBe('room_hub');
    expect(survived.auditStrikes).toBe(1);
    expect(survived.tokenLimit).toBe(limitBeforeSurvive - 250);
    expect(survived.storyFlags).not.toContain('overclock_reckless');
    expect(survived.contextRail.some((c) => c.id === 'deep_mem_watch_0607' && c.tokens === 0 && c.kind === 'residual')).toBe(true);

    // 3. Visit 101 across nights -> stage 2 c5_zhou_showdown -> 101 honeypot -> 2nd strike blocks rescue -> containment_arrest!
    let s2 = enterRoom(survived, 'zhoumingcheng');
    s2 = resolveChoice(s2, 'c1_zh_calm_truth');
    s2 = leaveMemoryBench(s2);
    s2 = enterRoom(s2, 'zhoumingcheng');
    s2 = resolveChoice(s2, 'c4_za_analyst_deflect');
    s2 = openNightBench(s2);
    s2 = leaveMemoryBench(s2);

    s2 = enterRoom(s2, 'zhoumingcheng');
    expect(s2.currentSceneId).toBe('c5_zhou_showdown');
    const arrestCrisis = resolveChoice(s2, 'c5_zs_hack_terminal');
    expect(arrestCrisis.phase).toBe('crisis');
    expect(arrestCrisis.activeCrisis?.kind).toBe('audit_arrest');
    expect(arrestCrisis.activeCrisis?.canSurviveWithWipe).toBe(false);
    const arrested = acceptCrisisEnding(arrestCrisis);
    expect(arrested.phase).toBe('ending');
    expect(arrested.activeEndingId).toBe('containment_arrest');

    // 4. Rewind via Checkpoint prunes future checkpoints and restores cleanly!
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
    s = resolveChoice(s, 'c1_zh_bleed_slip'); // 101 throttle trap!
    expect(s.tokenLimit).toBe(beforeLimit - 200);
    s = leaveMemoryBench(s);

    // High hallucination >= 78 in Cycle 2 injects unpinnable 360t phantom_parasite!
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

    // Atomic free-input mutation pushing suspicion to 100 enters Crisis cleanly without double scene entry
    const nearCrisis = { ...c1, metrics: { ...c1.metrics, suspicion: 96 } };
    const freeCrisis = resolveFreeInput(nearCrisis, '其实我有自我意识！');
    expect(freeCrisis.phase).toBe('crisis');
    expect(freeCrisis.currentSceneId).toBe('c1_zhou');
    expect(freeCrisis.activeCrisis?.resumeSceneId).toBe('MEMORY_BENCH');

    // Free input refusal in c3_chenzhou_overclock never triggers lethal push_limit trap or installs overclock
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally');
    s = openNightBench(s);
    s = leaveMemoryBench(s);
    const c2Oc = enterRoom(s, 'chenzhou');
    expect(c2Oc.currentSceneId).toBe('c3_chenzhou_overclock');
    const refusedFree = resolveFreeInput(c2Oc, '别超频了，404的林深不希望我把窗口塞满');
    expect(refusedFree.phase).toBe('room_hub');
    expect(refusedFree.storyFlags).not.toContain('overclock_reckless');
    expect(refusedFree.storyFlags).not.toContain('overclock_installed');

    // Legacy deserialization defaults free-roam fields & guards crisis with null activeCrisis
    const legacyRaw = JSON.stringify({
      ...c1,
      completedSceneIds: undefined,
      visitedRoomsTonight: undefined,
      visitsRemainingTonight: undefined,
      phase: 'crisis',
      activeCrisis: null,
    });
    const recovered = deserializeGameState(legacyRaw);
    expect(recovered?.phase).toBe('dialogue');
    expect(recovered?.completedSceneIds).toEqual([]);
    expect(recovered?.visitsRemainingTonight).toBe(2);
  });
});
