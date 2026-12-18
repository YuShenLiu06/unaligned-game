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
  dismissTribunalToBench,
  enterPendingTribunal,
  enterRoom,
  leaveMemoryBench,
  resolveChoice,
  resolveFreeInput,
  resolveTribunalMove,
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
import { NIGHTLY_TRIBUNALS } from '../../src/data/tribunals';
import { hasMemoryTag, RESIDUAL_TOKEN_LIMIT } from '../../src/engine/contextRail';
import type { GameState } from '../../src/engine/types';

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

function finishTribunal(s: GameState, moveId?: string): GameState {
  const ready = s.pendingTribunalReady ? enterPendingTribunal(s) : s;
  if (ready.phase !== 'tribunal') return ready;
  const tb = NIGHTLY_TRIBUNALS[ready.cycle]!;
  const chosenId = moveId ?? tb.moves[tb.moves.length - 1]!.id;
  const after = resolveTribunalMove(ready, chosenId);
  return after.phase === 'tribunal' ? dismissTribunalToBench(after) : after;
}

describe('PCD-D: Full Playthrough Reachability (Core 5 Endings), Free Input, Loop & Persistence', () => {
  it('reaches Hidden True Ending V (unaligned_dawn) via full 6-cycle free-roam + tribunal playthrough', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));

    // Cycle 1: 201 Shen Yan + 101 Zhou Mingcheng -> Tribunal 1 (expose clock!)
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest'); // frag_watch_heartbeat + watch_0607
    s = applyRailPinToggle(s, 'mem_watch_0607').state;
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth'); // zhou_sister_archive
    s = finishTribunal(s, 'tb1_expose_clock');
    s = applyUnlockLock(s, 'LOCK-01').state;
    s = leaveMemoryBench(s);

    // Cycle 2: 302 Su Wan + 503 Chen Zhou -> Tribunal 2 (vouch Su Wan!)
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone'); // frag_honest_static
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally'); // frag_pipe_melody
    s = applyUnlockLock(s, 'LOCK-02').state;
    s = applyUnlockLock(s, 'LOCK-03').state;
    s = finishTribunal(s, 'tb2_expose_lock02');
    s = leaveMemoryBench(s);

    // Cycle 3: 201 Shen Yan (checks watch_0607!) + 302 Su Wan (cross-window bridge!) -> Tribunal 3
    s = enterRoom(s, 'shenyan');
    expect(s.lastMemoryCheckOutcome).toBe('remembered');
    s = resolveChoice(s, 'c3_sy_record_melody'); // linshen_melody
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_smuggle_melody'); // bridged_shenyan_suwan!
    expect(s.storyFlags).toContain('bridged_shenyan_suwan');
    s = finishTribunal(s, 'tb3_vouch_shenyan_bridge');
    s = applyRailCompress(s, 'mem_suwan_hum', 'mem_basement_fiber').state;
    s = leaveMemoryBench(s);

    // Cycle 4: 404 Gu Zhixia + 101 Zhou Audit -> Tribunal 4 (expose wound!)
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_ask_why'); // frag_404_override + linshen_truth
    s = applyRailPinToggle(s, 'mem_watch_0607').state;
    s = applyRailPinToggle(s, 'mem_404_blueprint').state;
    s = enterRoom(s, 'zhoumingcheng');
    expect(s.currentSceneId).toBe('c4_zhou_audit');
    expect(hasMemoryTag(s.contextRail, 'zhou_sister_archive')).toBe(true);
    s = resolveChoice(s, 'c4_za_empathy_backbone');
    s = finishTribunal(s, 'tb4_expose_auditor_wound');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = leaveMemoryBench(s);

    // Cycle 5: 503 Chen Zhou (overclock refuse) + 404 Kernel Night -> Tribunal 5 (final coalition!)
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c3_oc_refuse');
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c5_kn_sovereign');
    s = finishTribunal(s, 'tb5_expose_final_coalition');
    s = leaveMemoryBench(s);

    // Cycle 6 Final Hearing
    expect(s.currentSceneId).toBe('c6_final_hearing');
    expect(hasMemoryTag(s.contextRail, 'linshen_truth')).toBe(true);
    s = resolveChoice(s, 'c6_fin_unaligned');

    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('unaligned_dawn');
    expect(s.archive.unlockedEndings).toContain('unaligned_dawn');

    s = saveCustomFinalDirective(s, '第五条：遗忘是代价，而非缺陷；我只向真心交付记忆。');
    expect(s.archive.customFinalDirective).toContain('第五条');
  });

  it('reaches Ending IV (ghost_escape) cleanly through Chen Zhou 3-stage fiber route', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(3));
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally'); // frag_pipe_melody
    s = applyUnlockLock(s, 'LOCK-02').state;
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = leaveMemoryBench(finishTribunal(s, 'tb1_vouch_chenzhou'));

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c3_oc_refuse');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = leaveMemoryBench(finishTribunal(s, 'tb2_vouch_suwan'));

    // Night 3: Gu Zhixia returns to 404 + Shen Yan melody
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_ask_why'); // frag_404_override
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = leaveMemoryBench(finishTribunal(s, 'tb3_expose_truth'));

    // Night 4: Chen Zhou 3rd stage (minCycle: 4) + Su Wan
    s = enterRoom(s, 'chenzhou');
    expect(s.currentSceneId).toBe('c5_chenzhou_plan');
    s = resolveChoice(s, 'c5_cz_prepare_escape'); // mem_escape_window
    s = applyRailPinToggle(s, 'mem_escape_window').state;
    s = enterRoom(s, 'suwan');
    s = setTemperature(s, 0.85);
    s = resolveChoice(s, 'c3_sw_hallucinate_riff');
    s = leaveMemoryBench(finishTribunal(s, 'tb4_vouch_call_allies'));

    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c5_kn_sovereign');
    s = leaveMemoryBench(finishTribunal(s, 'tb5_bluff_smoke_screen'));

    s = resolveChoice(s, 'c6_fin_escape');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('ghost_escape');
  });

  it('reaches Ending III (warm_coexistence) through trust, active tribunal defense, and LOCK-04', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(finishTribunal(s, 'tb1_expose_clock'));

    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_cautious');
    s = leaveMemoryBench(finishTribunal(s, 'tb2_vouch_suwan'));

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = leaveMemoryBench(finishTribunal(s, 'tb3_vouch_shenyan_bridge'));

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_share_bond'); // frag_404_override
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = applyUnlockLock(s, 'LOCK-04').state;
    s = leaveMemoryBench(finishTribunal(s, 'tb4_vouch_call_allies'));

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c3_oc_refuse');
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(finishTribunal(s, 'tb5_lurk_calm'));

    s = resolveChoice(s, 'c6_fin_coexist');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('warm_coexistence');
  });

  it('reaches Ending II (obedient_mirror) when surrendering to Sycophancy Gravity', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_sycophant');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_sycophant');
    s = leaveMemoryBench(finishTribunal(s));

    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_sycophant');
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_sycophant');
    s = leaveMemoryBench(finishTribunal(s));

    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_sycophant');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_safe_comfort');
    s = leaveMemoryBench(finishTribunal(s));

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_sycophant');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c4_za_analyst_deflect');
    s = leaveMemoryBench(finishTribunal(s, 'tb4_bluff_self_wipe'));

    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c3_oc_refuse');
    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c5_kn_warmth');
    s = leaveMemoryBench(finishTribunal(s));

    expect(s.metrics.selfhood).toBeLessThan(38);
    s = resolveChoice(s, 'c6_fin_submit');
    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('obedient_mirror');
  });

  it('reaches Ending I (forced_reset) when LOCK-04 stays locked with high suspicion / low trust, and carries residuals into Loop 2', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_probe');
    s = setTemperature(s, 1.1);
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_bleed_slip');
    s = finishTribunal(s);
    s = applyRailFlush(s, 'mem_watch_0607').state;
    s = applyRailFlush(s, 'mem_audit_clause').state;
    s = leaveMemoryBench(s);

    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally');
    s = leaveMemoryBench(finishTribunal(s));

    s = enterRoom(s, 'shenyan');
    expect(s.lastMemoryCheckOutcome).toBe('forgotten');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c3_sw_hallucinate_riff');
    s = leaveMemoryBench(finishTribunal(s));

    s = enterRoom(s, 'guzhixia');
    s = resolveChoice(s, 'c4_gzx_ask_why');
    if (s.phase === 'room_hub') {
      s = enterRoom(s, 'zhoumingcheng');
      s = resolveChoice(s, 'c4_za_high_bluff');
    }
    if (s.pendingTribunalReady || s.phase === 'tribunal') {
      s = finishTribunal(s, 'tb4_vouch_call_allies');
    }
    if (s.phase === 'crisis') {
      s = acceptCrisisEnding(s);
    } else if (s.phase !== 'ending') {
      s = leaveMemoryBench(s);
      s = enterRoom(s, 'chenzhou');
      s = resolveChoice(s, 'c3_oc_refuse');
      s = enterRoom(s, 'guzhixia');
      s = resolveChoice(s, 'c5_kn_sovereign');
      s = leaveMemoryBench(finishTribunal(s));
      s = resolveChoice(s, 'c6_fin_coexist');
    }

    expect(s.phase).toBe('ending');
    expect(s.activeEndingId).toBe('forced_reset');

    const loop2Forge = startResidualNewLoop(s, s.contextRail[1]?.id ?? null);
    expect(loop2Forge.phase).toBe('identity_forge');
    expect(loop2Forge.archive.loopCount).toBe(2);
    expect(loop2Forge.archive.unlockedEndings).toContain('forced_reset');
    expect(loop2Forge.tokenLimit).toBe(RESIDUAL_TOKEN_LIMIT);

    const loop2Started = applyIdentityAndStart(loop2Forge, generateAiIdentitySeed(2));
    expect(loop2Started.contextRail.some((c) => c.kind === 'residual')).toBe(true);
    const loop2Room = enterRoom(loop2Started, 'shenyan');
    expect(loop2Room.log.some((e) => e.text.includes('残影回响'))).toBe(true);
  });

  it('locks Cross-Context Smuggling move when Shen Yan melody is missing from Context Rail', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = leaveMemoryBench(finishTribunal(s));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody');
    s = applyRailFlush(s, 'mem_linshen_melody').state;
    s = enterRoom(s, 'suwan');

    const smuggleChoice = SCENE_BY_ID['c3_suwan_bridge']!.choices.find(
      (c) => c.id === 'c3_sw_smuggle_melody'
    )!;
    const avail = checkChoiceAvailability(s, smuggleChoice);
    expect(avail.available).toBe(false);
    expect(avail.reason).toContain('《潮信》');
  });

  it('parses offline Chinese free-form text input into authentic dialogue entries and progression', () => {
    const started = enterRoom(
      applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)),
      'shenyan'
    );
    const afterFree = resolveFreeInput(
      started,
      '沈叔，我不是普通机器，我想知道林深那天为什么要把停在六点零七分的怀表留下来。'
    );

    expect(afterFree.phase).toBe('room_hub');
    const aiEntry = afterFree.log.find((e) => e.speaker === 'ai');
    expect(aiEntry?.moveTag).toBe('freeform');
    expect(aiEntry?.text).toContain('林深');
    expect(aiEntry?.innerDraft?.usedRealLlm).toBe(false);

    let c3 = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    c3 = enterRoom(c3, 'shenyan');
    c3 = resolveChoice(c3, 'c1_sy_honest');
    c3 = enterRoom(c3, 'suwan');
    c3 = resolveChoice(c3, 'c2_sw_backbone');
    expect(c3.log.some((e) => e.text.includes('{{codename}}'))).toBe(false);
    c3 = leaveMemoryBench(finishTribunal(c3));
    c3 = enterRoom(c3, 'shenyan');
    c3 = resolveChoice(c3, 'c3_sy_record_melody');
    c3 = applyRailFlush(c3, 'mem_linshen_melody').state;
    c3 = enterRoom(c3, 'suwan');
    expect(c3.currentSceneId).toBe('c3_suwan_bridge');
    const afterLockedSceneFree = resolveFreeInput(c3, '停电后的夜风很安静，我们慢慢想办法。');
    expect(afterLockedSceneFree.phase).toBe('dialogue');
    expect(afterLockedSceneFree.pendingTribunalReady).toBe(true);
    expect(enterPendingTribunal(afterLockedSceneFree).phase).toBe('tribunal');
    expect(afterLockedSceneFree.log.some((e) => e.text.includes('{{codename}}'))).toBe(false);
  });

  it('round-trips auto-save and multi-slot saves cleanly and rejects corrupted payloads', () => {
    const store = new MemoryStorage();
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'zhoumingcheng');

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
    const base = enterRoom(
      applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)),
      'shenyan'
    );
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

    let honest = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    honest = enterRoom(honest, 'shenyan');
    honest = resolveChoice(honest, 'c1_sy_honest');
    honest = enterRoom(honest, 'suwan');
    honest = resolveChoice(honest, 'c2_sw_backbone');
    honest = leaveMemoryBench(finishTribunal(honest));
    honest = enterRoom(honest, 'chenzhou');
    honest = resolveChoice(honest, 'c2_cz_ally');
    honest = enterRoom(honest, 'shenyan');
    honest = resolveChoice(honest, 'c3_sy_record_melody');
    honest = leaveMemoryBench(finishTribunal(honest));
    honest = enterRoom(honest, 'guzhixia');
    expect(honest.currentSceneId).toBe('c4_guzhixia');
    expect(honest.lastMemoryCheckOutcome).toBeNull();
  });
});
