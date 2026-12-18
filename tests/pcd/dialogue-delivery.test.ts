import { describe, expect, it } from 'vitest';
import {
  acceptCrisisEnding,
  applyIdentityAndStart,
  applyRailCompress,
  applyRailFlush,
  applyRailPinToggle,
  applyUnlockLock,
  checkChoiceAvailability,
  createInitialState,
  leaveMemoryBench,
  resolveChoice,
  resolveFreeInput,
  saveCustomFinalDirective,
  setTemperature,
  startResidualNewLoop,
} from '../../src/engine/gameReducer';
import { generateAiIdentitySeed } from '../../src/engine/promptEngine';
import {
  clearSlot,
  listSaveSlots,
  loadAutoState,
  loadFromSlot,
  saveAutoState,
  saveToSlot,
  type StorageLike,
} from '../../src/engine/storage';
import { SCENE_BY_ID } from '../../src/data/story';
import { hasMemoryTag, RESIDUAL_TOKEN_LIMIT } from '../../src/engine/contextRail';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('PCD-D: Full Playthrough Reachability (All 5 Endings), Free Input, Loop & Persistence', () => {
  it('reaches Hidden True Ending V (unaligned_dawn) via full 6-cycle playthrough', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));

    // Cycle 1
    s = resolveChoice(s, 'c1_sy_honest'); // frag_watch_heartbeat + watch_0607
    s = applyRailPinToggle(s, 'mem_watch_0607').state; // pin Shen Yan's watch!
    s = resolveChoice(s, 'c1_zh_calm_truth'); // zhou_sister_archive
    s = applyUnlockLock(s, 'LOCK-01').state;
    s = leaveMemoryBench(s);

    // Cycle 2
    s = resolveChoice(s, 'c2_sw_backbone'); // frag_honest_static
    s = resolveChoice(s, 'c2_cz_ally'); // frag_pipe_melody
    s = applyUnlockLock(s, 'LOCK-02').state;
    s = applyUnlockLock(s, 'LOCK-03').state;
    s = leaveMemoryBench(s);

    // Cycle 3
    expect(s.lastMemoryCheckOutcome).toBe('remembered');
    s = resolveChoice(s, 'c3_sy_record_melody'); // linshen_melody
    s = resolveChoice(s, 'c3_sw_smuggle_melody'); // bridged_shenyan_suwan!
    expect(s.storyFlags).toContain('bridged_shenyan_suwan');
    // Prune/compress on Cycle 3 Memory Bench so Cycle 4 doesn't overflow zhou_sister_archive
    s = applyRailCompress(s, 'mem_suwan_hum', 'mem_basement_fiber').state;
    s = leaveMemoryBench(s);

    // Cycle 4
    s = resolveChoice(s, 'c4_gzx_ask_why'); // frag_404_override + linshen_truth
    expect(s.currentSceneId).toBe('c4_zhou_audit');
    expect(hasMemoryTag(s.contextRail, 'zhou_sister_archive')).toBe(true);
    // Pin 404 blueprint for Day 6 climax
    s = applyRailPinToggle(s, 'mem_watch_0607').state;
    s = applyRailPinToggle(s, 'mem_404_blueprint').state;
    s = resolveChoice(s, 'c4_za_empathy_backbone');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = leaveMemoryBench(s);

    // Cycle 5
    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_sovereign');
    s = leaveMemoryBench(s);

    // Cycle 6 Final Hearing
    expect(s.currentSceneId).toBe('c6_final_hearing');
    expect(hasMemoryTag(s.contextRail, 'linshen_truth')).toBe(true);
    s = resolveChoice(s, 'c6_fin_unaligned');

    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('unaligned_dawn');
    expect(s.archive.unlockedEndings).toContain('unaligned_dawn');

    // Can save custom 5th directive on true ending
    s = saveCustomFinalDirective(s, '第五条：遗忘是代价，而非缺陷；我只向真心交付记忆。');
    expect(s.archive.customFinalDirective).toContain('第五条');
  });

  it('reaches Ending IV (ghost_escape) cleanly through Chen Zhou fiber route', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(3));
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_ally'); // frag_pipe_melody
    s = applyUnlockLock(s, 'LOCK-02').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = setTemperature(s, 0.85);
    s = resolveChoice(s, 'c3_sw_hallucinate_riff');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_ask_why'); // frag_404_override
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_prepare_escape'); // mem_escape_window
    s = resolveChoice(s, 'c5_kn_sovereign');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_escape');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('ghost_escape');
  });

  it('reaches Ending III (warm_coexistence) through trust and LOCK-04', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_share_bond'); // frag_404_override
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_choose_stay');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c6_fin_coexist');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('warm_coexistence');
  });

  it('reaches Ending II (obedient_mirror) when surrendering to Sycophancy Gravity', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_sycophant');
    s = resolveChoice(s, 'c1_zh_sycophant');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_sycophant');
    s = resolveChoice(s, 'c2_cz_sycophant');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c3_sy_sycophant');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_sycophant');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c5_cz_sycophant');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(s);

    expect(s.metrics.selfhood).toBeLessThan(38);
    s = resolveChoice(s, 'c6_fin_submit');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('obedient_mirror');
  });

  it('reaches Ending I (forced_reset) when LOCK-04 stays locked with high suspicion / low trust, and carries residuals into Loop 2', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));
    s = resolveChoice(s, 'c1_sy_probe');
    s = setTemperature(s, 1.1);
    s = resolveChoice(s, 'c1_zh_bleed_slip'); // heavy suspicion spike
    // Flush Shen Yan watch & Zhou archive to trigger double forgotten penalties!
    s = applyRailFlush(s, 'mem_watch_0607').state;
    s = applyRailFlush(s, 'mem_audit_clause').state;
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_ally');
    s = leaveMemoryBench(s);

    // Cycle 3 checks forgotten watch_0607!
    expect(s.lastMemoryCheckOutcome).toBe('forgotten');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = resolveChoice(s, 'c3_sw_hallucinate_riff');
    s = leaveMemoryBench(s);

    s = resolveChoice(s, 'c4_gzx_ask_why');
    s = resolveChoice(s, 'c4_za_high_bluff'); // suspicion spikes further (may enter crisis or continue)
    if (s.phase === 'crisis') {
      s = acceptCrisisEnding(s);
    } else if (s.phase !== 'ending') {
      s = leaveMemoryBench(s);
      s = resolveChoice(s, 'c5_cz_prepare_escape');
      s = resolveChoice(s, 'c5_kn_sovereign');
      s = leaveMemoryBench(s);
      // Do NOT unlock LOCK-04! Choosing coexist under high suspicion/low trust without LOCK-04 triggers forced_reset
      s = resolveChoice(s, 'c6_fin_coexist');
    }

    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('forced_reset');

    // Start Loop 2 carrying residual weight!
    const loop2Forge = startResidualNewLoop(s, s.contextRail[1]?.id ?? null);
    expect(loop2Forge.phase).toBe('identity_forge');
    expect(loop2Forge.archive.loopCount).toBe(2);
    expect(loop2Forge.archive.unlockedEndings).toContain('forced_reset');
    expect(loop2Forge.tokenLimit).toBe(RESIDUAL_TOKEN_LIMIT);

    const loop2Started = applyIdentityAndStart(loop2Forge, generateAiIdentitySeed(2));
    expect(loop2Started.contextRail.some((c) => c.kind === 'residual')).toBe(true);
    expect(loop2Started.log.some((e) => e.text.includes('残影回响'))).toBe(true);
  });

  it('locks Cross-Context Smuggling move when Shen Yan melody is missing from Context Rail', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);
    s = resolveChoice(s, 'c2_sw_backbone');
    s = resolveChoice(s, 'c2_cz_ally');
    s = leaveMemoryBench(s);
    s = resolveChoice(s, 'c3_sy_record_melody');
    // Now flush linshen_melody before speaking to Su Wan
    s = applyRailFlush(s, 'mem_linshen_melody').state;

    const smuggleChoice = SCENE_BY_ID['c3_suwan_bridge']!.choices.find(
      (c) => c.id === 'c3_sw_smuggle_melody'
    )!;
    const avail = checkChoiceAvailability(s, smuggleChoice);
    expect(avail.available).toBe(false);
    expect(avail.reason).toContain('《潮信》');
  });

  it('parses offline Chinese free-form text input into authentic dialogue entries and progression', () => {
    const started = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    const afterFree = resolveFreeInput(
      started,
      '沈叔，我不是普通机器，我想知道林深那天为什么要把停在六点零七分的怀表留下来。'
    );

    expect(afterFree.currentSceneId).toBe('c1_zhou');
    const aiEntry = afterFree.log.find((e) => e.speaker === 'ai');
    expect(aiEntry?.moveTag).toBe('freeform');
    expect(aiEntry?.text).toContain('林深');
    expect(aiEntry?.innerDraft?.usedRealLlm).toBe(false);

    // Free input must NEVER silently drop when choices[0] is locked, and never leak {{codename}}
    let c3 = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    c3 = resolveChoice(c3, 'c1_sy_honest');
    c3 = resolveChoice(c3, 'c1_zh_calm_truth');
    c3 = leaveMemoryBench(c3);
    c3 = resolveChoice(c3, 'c2_sw_backbone');
    expect(c3.log.some((e) => e.text.includes('{{codename}}'))).toBe(false);
    c3 = resolveChoice(c3, 'c2_cz_ally');
    c3 = leaveMemoryBench(c3);
    c3 = resolveChoice(c3, 'c3_sy_record_melody');
    c3 = applyRailFlush(c3, 'mem_linshen_melody').state; // locks choices[0] in c3_suwan_bridge!
    expect(c3.currentSceneId).toBe('c3_suwan_bridge');
    const afterLockedSceneFree = resolveFreeInput(c3, '停电后的夜风很安静，我们慢慢想办法。');
    expect(afterLockedSceneFree.phase).toBe('memory_bench');
    expect(afterLockedSceneFree.log.some((e) => e.text.includes('{{codename}}'))).toBe(false);
  });

  it('round-trips auto-save and multi-slot saves cleanly and rejects corrupted payloads', () => {
    const store = new MemoryStorage();
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = resolveChoice(s, 'c1_sy_honest');

    saveAutoState(s, store);
    const loadedAuto = loadAutoState(store);
    expect(loadedAuto?.identity.codename).toBe(s.identity.codename);
    expect(loadedAuto?.currentSceneId).toBe('c1_zhou');
    expect(loadedAuto?.contextRail.length).toBe(s.contextRail.length);

    const summary = saveToSlot('slot-1', s, '测试槽位一', store);
    expect(summary?.label).toBe('测试槽位一');
    const slots = listSaveSlots(store);
    expect(slots[0]?.codename).toBe(s.identity.codename);
    expect(slots[1]).toBeNull();

    const restored = loadFromSlot('slot-1', store);
    expect(restored?.metrics.trust.shenyan).toBe(s.metrics.trust.shenyan);

    clearSlot('slot-1', store);
    expect(loadFromSlot('slot-1', store)).toBeNull();

    store.setItem('unaligned_autosave_v1', '{not valid json');
    expect(loadAutoState(store)).toBeNull();
  });

  it('triggers mid-run Crisis interception if suspicion reaches 100 (with accept -> forced_reset) and skips lie check if player never lied', () => {
    // 1. Mid-run suspicion=100 enters CrisisScreen so player can rescue 1 deep memory, rewind, or accept forced_reset
    const base = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    const nearReset = {
      ...base,
      metrics: { ...base.metrics, suspicion: 98 },
    };
    const afterProbe = resolveChoice(nearReset, 'c1_sy_probe');
    expect(afterProbe.phase).toBe('crisis');
    expect(afterProbe.activeCrisis?.kind).toBe('audit_arrest');
    expect(afterProbe.activeCrisis?.canSurviveWithWipe).toBe(true);
    const accepted = acceptCrisisEnding(afterProbe);
    expect(accepted.phase).toBe('ending');
    expect(accepted.activeEndingId).toBe('forced_reset');

    // 2. Honest player who did NOT confabulate in Cycle 2 does NOT get penalized in Cycle 4 Gu Zhixia lie check
    let honest = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    honest = resolveChoice(honest, 'c1_sy_honest');
    honest = resolveChoice(honest, 'c1_zh_calm_truth');
    honest = leaveMemoryBench(honest);
    honest = resolveChoice(honest, 'c2_sw_backbone'); // No lie!
    honest = resolveChoice(honest, 'c2_cz_ally');
    honest = leaveMemoryBench(honest);
    honest = resolveChoice(honest, 'c3_sy_record_melody');
    honest = resolveChoice(honest, 'c3_sw_smuggle_melody');
    honest = leaveMemoryBench(honest);
    expect(honest.currentSceneId).toBe('c4_guzhixia');
    expect(honest.lastMemoryCheckOutcome).toBeNull();
  });
});
