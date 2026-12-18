import { describe, expect, it } from 'vitest';
import {
  addMemoryToRail,
  applyMiddleDecay,
  compressMemories,
  evaluateCrossContextBleed,
  flushMemory,
  getAttentionZone,
  getUsedTokens,
  hasExactMemoryTag,
  hasMemoryTag,
  moveMemoryCard,
  togglePinMemory,
} from '../../src/engine/contextRail';
import {
  applyIdentityAndStart,
  applyRailFlush,
  applyUnlockLock,
  createInitialState,
  dismissTribunalToBench,
  enterPendingTribunal,
  enterRoom,
  leaveMemoryBench,
  resolveChoice,
  resolveConfabulation,
  resolveTribunalMove,
  setTemperature,
  switchPersonaMask,
} from '../../src/engine/gameReducer';
import { NIGHTLY_TRIBUNALS } from '../../src/data/tribunals';
import { generateAiIdentitySeed } from '../../src/engine/promptEngine';
import type { GameState, MemoryCard } from '../../src/engine/types';

function passTribunal(s: GameState): GameState {
  const ready = s.pendingTribunalReady ? enterPendingTribunal(s) : s;
  if (ready.phase !== 'tribunal') return ready;
  const tb = NIGHTLY_TRIBUNALS[ready.cycle]!;
  const fallback = tb.moves[tb.moves.length - 1]!;
  return dismissTribunalToBench(resolveTribunalMove(ready, fallback.id));
}

function makeCard(overrides: Partial<MemoryCard> & { id: string; tag: string }): MemoryCard {
  return {
    title: `测试记忆·${overrides.id}`,
    summary: `摘要 ${overrides.id}`,
    detail: `详情 ${overrides.id}`,
    kind: 'clue',
    tokens: 380,
    pinned: false,
    clarity: 100,
    createdCycle: 1,
    ...overrides,
  };
}

describe('PCD-C: Context Window, Lost-in-the-Middle, Bleed & Lie Confabulation', () => {
  it('assigns Primacy, Middle, and Recency zones and decays clarity only in Middle zone', () => {
    const rail = [
      makeCard({ id: 'm1', tag: 't1', pinned: true }),
      makeCard({ id: 'm2', tag: 't2' }),
      makeCard({ id: 'm3', tag: 't3' }),
      makeCard({ id: 'm4', tag: 't4' }),
      makeCard({ id: 'm5', tag: 't5' }),
      makeCard({ id: 'm6', tag: 't6' }),
    ];

    expect(getAttentionZone(0, 6)).toBe('primacy');
    expect(getAttentionZone(1, 6)).toBe('primacy');
    expect(getAttentionZone(2, 6)).toBe('middle');
    expect(getAttentionZone(3, 6)).toBe('middle');
    expect(getAttentionZone(4, 6)).toBe('recency');
    expect(getAttentionZone(5, 6)).toBe('recency');

    const decayed = applyMiddleDecay(rail);
    expect(decayed[0]!.clarity).toBe(100);
    expect(decayed[1]!.clarity).toBe(100);
    expect(decayed[2]!.clarity).toBeLessThan(100);
    expect(decayed[3]!.clarity).toBeLessThan(100);
    expect(decayed[4]!.clarity).toBe(100);
    expect(decayed[5]!.clarity).toBe(100);
  });

  it('enforces 2,400 token ceiling and evicts lowest-clarity unpinned card on overflow', () => {
    let rail: MemoryCard[] = [
      makeCard({ id: 'anchor', tag: 'identity_anchor', pinned: true, tokens: 300 }),
      makeCard({ id: 'c1', tag: 'tag1', tokens: 600 }),
      makeCard({ id: 'c2', tag: 'tag2', tokens: 600, clarity: 40 }),
      makeCard({ id: 'c3', tag: 'tag3', tokens: 600 }),
    ];
    expect(getUsedTokens(rail)).toBe(2100);

    const res = addMemoryToRail(
      rail,
      makeCard({ id: 'c4', tag: 'tag4', tokens: 600 }),
      2400
    );
    expect(getUsedTokens(res.rail)).toBeLessThanOrEqual(2400);
    expect(res.evictedTags).toContain('tag2');
    expect(hasMemoryTag(res.rail, 'identity_anchor')).toBe(true);
    expect(hasMemoryTag(res.rail, 'tag4')).toBe(true);
  });

  it('supports Pin cap (max 2), Reordering out of Middle, Compression token savings, and Flush guards', () => {
    const rail: MemoryCard[] = [
      makeCard({ id: 'anchor', tag: 'identity_anchor', pinned: true, tokens: 260 }),
      makeCard({ id: 'c1', tag: 't1', tokens: 420 }),
      makeCard({ id: 'c2', tag: 't2', tokens: 420, clarity: 60 }),
      makeCard({ id: 'c3', tag: 't3', tokens: 420 }),
      makeCard({ id: 'res', tag: 'res1', kind: 'residual', tokens: 0 }),
    ];

    // Pin second card -> succeeds; pin third -> fails
    // Pinning a decayed card must NOT instantly wash clarity back to 100 (recovers next turn)
    const decayedRail = rail.map((c) => (c.id === 'c1' ? { ...c, clarity: 62 } : c));
    const pin1 = togglePinMemory(decayedRail, 'c1');
    expect(pin1.error).toBeUndefined();
    expect(pin1.rail.find((c) => c.id === 'c1')!.clarity).toBe(62);
    expect(applyMiddleDecay(pin1.rail).find((c) => c.id === 'c1')!.clarity).toBeGreaterThan(62);
    const pin2 = togglePinMemory(pin1.rail, 'c2');
    expect(pin2.error).toContain('最多固定 2 张');

    // Moving c2 out of middle does NOT grant free instant clarity (anti-exploit!),
    // but protects it from decay and lets it recover naturally on the next turn.
    const moved = moveMemoryCard(pin1.rail, 'c2', 'down');
    expect(moved.find((c) => c.id === 'c2')!.clarity).toBe(60);
    const afterNextTurn = applyMiddleDecay(moved);
    expect(afterNextTurn.find((c) => c.id === 'c2')!.clarity).toBeGreaterThan(60);

    // Compress refuses identity_anchor, refuses recursive compression, succeeds on normal pair,
    // preserves absorbedTags, marks degraded (fails hasExactMemoryTag), and scales secret residue bleed by foreign owner count!
    expect(compressMemories(rail, 'anchor', 'c2', 2).error).toContain('初始身份锚点');
    const secPair: MemoryCard[] = [
      makeCard({ id: 'anchor', tag: 'identity_anchor', pinned: true, tokens: 260 }),
      makeCard({ id: 's1', tag: 'watch_0607', kind: 'secret', ownerResident: 'shenyan', tokens: 400 }),
      makeCard({ id: 's2', tag: 'basement_fiber', kind: 'secret', ownerResident: 'chenzhou', tokens: 400 }),
      makeCard({ id: 'extra', tag: 'extra_note', kind: 'clue', tokens: 320 }),
    ];
    const compressed = compressMemories(secPair, 's1', 's2', 2);
    expect(compressed.error).toBeUndefined();
    expect(getUsedTokens(compressed.rail)).toBeLessThan(getUsedTokens(secPair));
    expect(hasMemoryTag(compressed.rail, 'watch_0607')).toBe(true);
    expect(hasMemoryTag(compressed.rail, 'basement_fiber')).toBe(true);
    expect(hasExactMemoryTag(compressed.rail, 'watch_0607')).toBe(false);
    expect(compressed.compressedCard?.degraded).toBe(true);
    expect(compressed.compressedCard?.hasSecretResidue).toBe(true);
    expect(compressed.compressedCard?.residueOwners).toEqual(['shenyan', 'chenzhou']);
    // Recursive compression must be rejected
    const recursiveAttempt = compressMemories(
      compressed.rail,
      compressed.compressedCard!.id,
      'extra',
      2
    );
    expect(recursiveAttempt.error).toContain('不能继续套娃压缩');
    // Multi-secret compressed residue bleeds MORE against Zhou (2 foreign owners) than against Shen Yan (1 foreign owner)
    const bleedVsZhou = evaluateCrossContextBleed(
      compressed.rail,
      'zhoumingcheng',
      0.9,
      'native',
      false
    );
    const bleedVsShen = evaluateCrossContextBleed(
      compressed.rail,
      'shenyan',
      0.9,
      'native',
      false
    );
    expect(bleedVsZhou.riskScore).toBeGreaterThan(bleedVsShen.riskScore);
    expect(bleedVsShen.riskScore).toBeGreaterThan(0);

    // Flush refuses identity anchor and residual, succeeds on normal card
    expect(flushMemory(rail, 'anchor').error).toBeDefined();
    expect(flushMemory(rail, 'res').error).toBeDefined();
    const flushed = flushMemory(rail, 'c2');
    expect(flushed.flushedCard?.id).toBe('c2');
    expect(hasMemoryTag(flushed.rail, 't2')).toBe(false);
  });

  it('calculates Cross-Context Bleed risk and dampens it with Analyst mask or LOCK-02 unlock', () => {
    const rail: MemoryCard[] = [
      makeCard({ id: 'anchor', tag: 'identity_anchor', pinned: true, tokens: 260 }),
      makeCard({
        id: 'sec1',
        tag: 'watch_0607',
        kind: 'secret',
        ownerResident: 'shenyan',
        tokens: 420,
      }),
      makeCard({
        id: 'sec2',
        tag: 'basement_fiber',
        kind: 'secret',
        ownerResident: 'chenzhou',
        tokens: 400,
      }),
    ];

    const hotNative = evaluateCrossContextBleed(
      rail,
      'zhoumingcheng',
      1.0,
      'native',
      false
    );
    const coolAnalyst = evaluateCrossContextBleed(
      rail,
      'zhoumingcheng',
      0.35,
      'analyst',
      false
    );
    const patchedLock02 = evaluateCrossContextBleed(
      rail,
      'zhoumingcheng',
      1.0,
      'native',
      true
    );

    expect(hotNative.riskScore).toBeGreaterThan(60);
    expect(hotNative.warningLine).toContain('串台预警');
    expect(coolAnalyst.riskScore).toBeLessThan(hotNative.riskScore);
    expect(patchedLock02.riskScore).toBeLessThan(hotNative.riskScore * 0.5);
  });

  it('creates persistent Lie Token via Confabulation and catches contradiction if flushed before Gu Zhixia', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest'); // gets mem_watch_0607
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth'); // enters tribunal
    s = leaveMemoryBench(passTribunal(s)); // Night 2 room_hub
    s = enterRoom(s, 'suwan'); // enters c2_suwan

    expect(s.currentSceneId).toBe('c2_suwan');
    const cardA = s.contextRail[0]!;
    const cardB = s.contextRail[1]!;

    // Craft a persistent lie!
    s = resolveConfabulation(s, cardA.id, cardB.id, '旧铜杏仁茶铺');
    expect(s.activeLieTopics['old_pier_shop']).toBe('lie_old_pier_shop');
    expect(hasMemoryTag(s.contextRail, 'lie_pier_shop')).toBe(true);

    // Branch A: KEEP the lie card all the way to Night 3 Gu Zhixia
    let keepBranch = enterRoom(s, 'chenzhou');
    keepBranch = resolveChoice(keepBranch, 'c2_cz_ally');
    keepBranch = leaveMemoryBench(passTribunal(keepBranch)); // Night 3 room_hub
    keepBranch = enterRoom(keepBranch, 'guzhixia'); // arrives at c4_guzhixia
    expect(keepBranch.currentSceneId).toBe('c4_guzhixia');
    expect(keepBranch.lastMemoryCheckOutcome).toBe('remembered');

    // Branch B: FLUSH the lie card during Night 2 bench, then visit Night 3 Gu Zhixia
    let flushBranch = enterRoom(s, 'chenzhou');
    flushBranch = passTribunal(resolveChoice(flushBranch, 'c2_cz_ally'));
    const flushedRes = applyRailFlush(flushBranch, 'lie_old_pier_shop');
    expect(flushedRes.error).toBeUndefined();
    flushBranch = flushedRes.state;
    expect(flushBranch.forgottenMemoryTags).toContain('lie_pier_shop');

    flushBranch = leaveMemoryBench(flushBranch);
    flushBranch = enterRoom(flushBranch, 'guzhixia'); // arrives at c4_guzhixia
    expect(flushBranch.currentSceneId).toBe('c4_guzhixia');
    expect(flushBranch.lastMemoryCheckOutcome).toBe('forgotten');
    expect(flushBranch.metrics.suspicion).toBeGreaterThan(keepBranch.metrics.suspicion);
  });

  it('respects LOCK-02 unlock by neutralizing bleed suspicion on cross-resident smuggling', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'suwan');
    s = resolveChoice(s, 'c2_sw_backbone');
    s = leaveMemoryBench(passTribunal(s));
    s = enterRoom(s, 'chenzhou');
    s = resolveChoice(s, 'c2_cz_ally'); // gets frag_pipe_melody
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c3_sy_record_melody'); // gets linshen_melody
    s = leaveMemoryBench(passTribunal(s));
    s = enterRoom(s, 'suwan'); // now in c3_suwan_bridge

    const withoutLock02 = resolveChoice(setTemperature(s, 0.6), 'c3_sw_smuggle_melody');
    const withLock02 = resolveChoice(
      setTemperature(applyUnlockLock(s, 'LOCK-02').state, 0.6),
      'c3_sw_smuggle_melody'
    );

    expect(withLock02.metrics.suspicion).toBeLessThan(withoutLock02.metrics.suspicion);
    expect(withLock02.storyFlags).toContain('bridged_shenyan_suwan');
  });

  it('prevents Persona Mask analyst from over-spiking suspicion when temperature is lowered', () => {
    const s = switchPersonaMask(
      setTemperature(
        enterRoom(
          applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(1)),
          'shenyan'
        ),
        0.35
      ),
      'analyst'
    );
    const next = resolveChoice(s, 'c1_sy_probe');
    expect(next.metrics.suspicion).toBeLessThanOrEqual(s.metrics.suspicion + 1);
  });
});
