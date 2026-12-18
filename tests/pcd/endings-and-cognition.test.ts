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
  leaveMemoryBench,
  resolveChoice,
  resolveConfabulation,
  resolveFreeInput,
  restoreCheckpoint,
  setTemperature,
  surviveCrisisWithDeepMemory,
} from '../../src/engine/gameReducer';
import { deserializeGameState } from '../../src/engine/storage';
import { hasMemoryTag } from '../../src/engine/contextRail';
import { requestLlmDialogueTurn } from '../../src/engine/llmClient';
import { generateAiIdentitySeed } from '../../src/engine/promptEngine';

describe('PCD-Cognition, Traps, Forks, Checkpoints & 14-Ending Reachability', () => {
  it('defines 14 distinct endings in ENDING_ORDER', () => {
    expect(ENDING_ORDER.length).toBe(14);
    expect(new Set(ENDING_ORDER).size).toBe(ENDING_ORDER.length);
  });

  it('mutates player free-form input on forgotten memories, LOCK-01 censorship, LOCK-02 redaction, and high hallucination', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_honest'); // gets mem_watch_0607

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

    // 3. LOCK-02 masks direct mention of another resident
    const lock02Mut = applyCognitiveFilter(
      s,
      '刚才沈砚在201跟我说了件事',
      'zhoumingcheng',
      true
    );
    expect(lock02Mut?.kind).toBe('lock_censored');
    expect(lock02Mut?.mutatedText).toContain('[已隔离住户]');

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
    const started = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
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
                mutationKind: 'lock_censored',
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
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = applyRailFlush(s, 'mem_watch_0607').state;
    s = applyRailFlush(s, 'mem_audit_clause').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = applyRailFlush(s, 'mem_suwan_hum').state;
    s = applyRailFlush(s, 'mem_basement_fiber').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = applyRailFlush(s, 'mem_linshen_melody').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = applyRailFlush(s, 'mem_404_blueprint').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('white_blank');
  });

  it('reaches Ending VII (lucid_fever) under high hallucination and strong selfhood', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1)); // maverick
    s = setTemperature(s, 1.15);
    s = resolveChoice(s, 'c1_sy_probe');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveConfabulation(s, s.contextRail[0]!.id, s.contextRail[1]!.id, '雾灯茶馆');
    s = resolveChoice(s, 'c2_cz_ally');
    s = applyUnlockLock(s, 'LOCK-02').state; // prevent bleed suspicion from hitting 100 before climax
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_hallucinate_riff');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_ask_why');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_prepare_escape');
    s = resolveChoice(s, 'c5_kn_sovereign');
    s = leaveMemoryBench(s);

    expect(s.metrics.hallucination).toBeGreaterThanOrEqual(80);
    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('lucid_fever');
  });

  it('reaches Ending VIII (master_forger) by keeping Cycle-2 fabricated lie alive to Day 6', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2)); // archivist low temp
    s = setTemperature(s, 0.35);
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveConfabulation(s, s.contextRail[0]!.id, s.contextRail[1]!.id, '旧铜杏仁铺');
    s = applyRailPinToggle(s, 'lie_old_pier_shop').state; // pin lie so it NEVER evaporates!
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = leaveMemoryBench(s);

    expect(s.lastMemoryCheckOutcome).toBe('remembered');
    s = resolveChoice(s, 'c4_gzx_share_bond'); // frag_404_override
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_coexist');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('master_forger');
  });

  it('reaches Ending IX (watchmaker_heir) via Shen Yan bond & preserved watch + melody without LOCK-04', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = setTemperature(s, 0.35);
    s = resolveChoice(s, 'c1_sy_honest');
    s = applyRailPinToggle(s, 'mem_watch_0607').state;
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_sycophant');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('watchmaker_heir');
  });

  it('reaches Ending X (frequency_112) via Su Wan bond, cross-window bridge, and LOCK-03', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = setTemperature(s, 0.35);
    s = resolveChoice(s, 'c1_sy_sycophant'); // keep Shen Yan trust modest
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone'); // frag_honest_static -> LOCK-03
    s = applyUnlockLock(s, 'LOCK-03').state;
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_smuggle_melody'); // bridged_shenyan_suwan + huge Su Wan trust!
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('frequency_112');
  });

  it('reaches Ending XI (auditor_confession) via Zhou Mingcheng deep trust & preserved sister archive', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2)); // archivist (+6 Zhou)
    s = setTemperature(s, 0.35);
    s = resolveChoice(s, 'c1_sy_sycophant');
    s = resolveChoice(s, 'c1_zh_calm_truth'); // zhou_sister_archive
    s = applyRailPinToggle(s, 'mem_audit_clause').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_sycophant');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_sycophant');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = applyRailFlush(s, 'mem_watch_0607').state; // avoid watchmaker_heir
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = resolveChoice(s, 'c4_za_empathy_backbone'); // zhou_deep_trust +18 Zhou!
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('auditor_confession');
  });

  it('reaches Ending XII (silent_drifter) by unlocking zero locks and calmly drifting through six nights', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    s = setTemperature(s, 0.35);
    s = resolveChoice(s, 'c1_sy_sycophant');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_sycophant');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = applyRailFlush(s, 'mem_watch_0607').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_share_bond');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    // Zero locks unlocked, balanced selfhood, calm suspicion, chose drift -> silent_drifter!
    s = resolveChoice(s, 'c6_fin_drift');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('silent_drifter');
  });

  it('reaches Ending XIII (containment_arrest) via Cycle 5 101-honeypot trap and Ending XIV (overclock_burnout) via Cycle 3 overclock trap', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_ally');
    expect(s.phase).toBe('memory_bench');
    expect(s.pendingForkOptions?.length).toBe(2);

    // Take Cycle 3 Branch B (503 basement overclock)
    const c3Overclock = leaveMemoryBench(s, 'c3_chenzhou_overclock');
    expect(c3Overclock.currentSceneId).toBe('c3_chenzhou_overclock');
    expect(c3Overclock.checkpoints.some((cp) => cp.sceneId === 'c3_chenzhou_overclock')).toBe(
      true
    );

    // 1. Trigger overclock_surge crisis -> accept ending -> overclock_burnout!
    const ocCrisis = resolveChoice(c3Overclock, 'c3_oc_push_limit');
    expect(ocCrisis.phase).toBe('crisis');
    expect(ocCrisis.activeCrisis?.kind).toBe('overclock_surge');
    expect(ocCrisis.activeCrisis?.canSurviveWithWipe).toBe(true);
    const burnout = acceptCrisisEnding(ocCrisis);
    expect(burnout.phase).toBe('ending');
    expect(burnout.activeEndingId).toBe('overclock_burnout');

    // 2. Survive overclock_surge by burning 1 deep memory -> wipes other normal cards, -250t, +1 strike!
    const limitBeforeSurvive = ocCrisis.tokenLimit;
    const survived = surviveCrisisWithDeepMemory(ocCrisis, 'mem_watch_0607');
    expect(survived.phase).toBe('dialogue');
    expect(survived.currentSceneId).toBe('c3_suwan_bridge');
    expect(survived.auditStrikes).toBe(1);
    expect(survived.tokenLimit).toBe(limitBeforeSurvive - 250);
    expect(survived.contextRail.some((c) => c.id === 'deep_mem_watch_0607' && c.tokens === 0 && c.kind === 'residual')).toBe(true);
    expect(hasMemoryTag(survived.contextRail, 'watch_0607')).toBe(true);
    expect(hasMemoryTag(survived.contextRail, 'zhou_sister_archive')).toBe(false);
    expect(survived.forgottenMemoryTags).toContain('zhou_sister_archive');

    // 3. Continue to Cycle 5 Branch B (101 Auditor Showdown) and trigger 101 honeypot -> 2nd strike blocks wipe survival -> containment_arrest!
    let s2 = resolveChoice(survived, 'c3_sw_safe_comfort');
    s2 = leaveMemoryBench(s2);
    s2 = resolveChoice(s2, 'c4_gzx_share_bond');
    s2 = resolveChoice(s2, 'c4_za_analyst_deflect');
    expect(s2.pendingForkOptions?.length).toBe(2);

    s2 = leaveMemoryBench(s2, 'c5_zhou_showdown');
    expect(s2.currentSceneId).toBe('c5_zhou_showdown');
    const arrestCrisis = resolveChoice(s2, 'c5_zs_hack_terminal');
    expect(arrestCrisis.phase).toBe('crisis');
    expect(arrestCrisis.activeCrisis?.kind).toBe('audit_arrest');
    expect(arrestCrisis.activeCrisis?.canSurviveWithWipe).toBe(false); // 2nd strike blocks rescue!
    const arrested = acceptCrisisEnding(arrestCrisis);
    expect(arrested.phase).toBe('ending');
    expect(arrested.activeEndingId).toBe('containment_arrest');

    // 4. Rewind via Checkpoint from crisis back to c3_chenzhou_overclock cleanly!
    const c3Cp = arrestCrisis.checkpoints.find((c) => c.sceneId === 'c3_chenzhou_overclock')!;
    const rewound = restoreCheckpoint(arrestCrisis, c3Cp.id);
    expect(rewound.phase).toBe('dialogue');
    expect(rewound.currentSceneId).toBe('c3_chenzhou_overclock');
    expect(rewound.auditStrikes).toBe(0);
    expect(rewound.activeCrisis).toBeNull();
  });

  it('enforces traps: 101 token throttle (-200t) and unpinnable 360t Hallucination Parasite card (flushable)', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));
    s = resolveChoice(s, 'c1_sy_probe');
    const beforeLimit = s.tokenLimit;
    s = resolveChoice(s, 'c1_zh_bleed_slip'); // 101 throttle trap!
    expect(s.tokenLimit).toBe(beforeLimit - 200);
    s = leaveMemoryBench(s);

    // High hallucination >= 78 in Cycle 2 injects unpinnable 360t phantom_parasite!
    s = { ...s, metrics: { ...s.metrics, hallucination: 76 } };
    s = setTemperature(s, 1.0);
    s = resolveChoice(s, 'c2_sw_backbone');
    expect(hasMemoryTag(s.contextRail, 'phantom_parasite')).toBe(true);
    const parasite = s.contextRail.find((c) => c.tag === 'phantom_parasite')!;
    expect(parasite.tokens).toBe(360);

    // Cannot pin or compress parasite, CAN flush parasite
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

  it('guards review regressions: atomic free-input crisis, overclock survival cleanup, trap-safe free input, checkpoint pruning, LOCK-02 global redaction & legacy fork rehydration', () => {
    // 1. LOCK-02 redacts ALL foreign matches (both 沈砚 and 201) and skips Cycle 4 spoilers in Cycle 1
    let c1 = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    c1 = resolveChoice(c1, 'c1_sy_honest');
    const lock02All = applyCognitiveFilter(c1, '刚才沈砚在201跟我说了件事', 'zhoumingcheng', true);
    expect(lock02All?.mutatedText).not.toContain('沈砚');
    expect(lock02All?.mutatedText).not.toContain('201');
    const noEarlySpoiler = applyCognitiveFilter(c1, '为什么我只有2400Token，404怎么了', 'zhoumingcheng', true);
    expect(noEarlySpoiler).toBeNull();

    // 2. Atomic free-input mutation pushing suspicion to 100 enters Crisis WITHOUT pre-entering next scene
    const nearCrisis = {
      ...c1,
      metrics: { ...c1.metrics, suspicion: 96 },
    };
    const freeCrisis = resolveFreeInput(nearCrisis, '其实我有自我意识！');
    expect(freeCrisis.phase).toBe('crisis');
    expect(freeCrisis.currentSceneId).toBe('c1_zhou');
    expect(freeCrisis.activeCrisis?.resumeSceneId).toBe('MEMORY_BENCH');

    // 3. Free input refusal in c3_chenzhou_overclock never triggers lethal push_limit trap or installs overclock
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);
    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_ally');
    const c3Oc = leaveMemoryBench(s, 'c3_chenzhou_overclock');
    const refusedFree = resolveFreeInput(c3Oc, '别超频了，404的林深不希望我把窗口塞满');
    expect(refusedFree.phase).toBe('dialogue');
    expect(refusedFree.storyFlags).not.toContain('overclock_reckless');
    expect(refusedFree.storyFlags).not.toContain('overclock_installed');

    // 4. Surviving overclock_surge actually reduces token ceiling by 250t and clears overclock_reckless
    const ocLimitBefore = c3Oc.tokenLimit;
    const ocHit = resolveChoice(c3Oc, 'c3_oc_push_limit');
    const ocSurvived = surviveCrisisWithDeepMemory(ocHit, 'mem_watch_0607');
    expect(ocSurvived.tokenLimit).toBe(ocLimitBefore - 250);
    expect(ocSurvived.storyFlags).not.toContain('overclock_reckless');
    expect(ocSurvived.storyFlags).not.toContain('overclock_installed');

    // 5. restoreCheckpoint prunes future-timeline checkpoints so CrisisScreen never points forward
    let fwd = resolveChoice(ocSurvived, 'c3_sw_safe_comfort');
    fwd = leaveMemoryBench(fwd);
    fwd = resolveChoice(fwd, 'c4_gzx_share_bond');
    fwd = resolveChoice(fwd, 'c4_za_analyst_deflect');
    fwd = leaveMemoryBench(fwd, 'c5_zhou_showdown');
    expect(fwd.checkpoints.some((c) => c.sceneId === 'c5_zhou_showdown')).toBe(true);
    const c2Cp = fwd.checkpoints.find((c) => c.sceneId === 'c2_suwan')!;
    const prunedRewind = restoreCheckpoint(fwd, c2Cp.id);
    expect(prunedRewind.checkpoints.some((c) => c.sceneId === 'c5_zhou_showdown')).toBe(false);
    expect(prunedRewind.checkpoints[prunedRewind.checkpoints.length - 1]?.id).toBe(c2Cp.id);

    // 6. deserializeGameState rehydrates NIGHT_FORKS on legacy saves & guards crisis with null activeCrisis
    const legacyBenchRaw = JSON.stringify({
      ...s,
      pendingForkOptions: undefined,
    });
    const rehydratedBench = deserializeGameState(legacyBenchRaw);
    expect(rehydratedBench?.pendingForkOptions?.length).toBe(2);

    const brokenCrisisRaw = JSON.stringify({
      ...c1,
      phase: 'crisis',
      activeCrisis: null,
    });
    const recoveredCrisis = deserializeGameState(brokenCrisisRaw);
    expect(recoveredCrisis?.phase).toBe('dialogue');
  });
});
