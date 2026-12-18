import { PERSONA_MASKS, RESIDENTS } from '../data/residents';
import type {
  AttentionZone,
  MemoryCard,
  PersonaMaskId,
  ResidentId,
} from './types';

export const MAX_RAIL_SLOTS = 8;
export const MAX_PINNED_CARDS = 2;
export const BASE_TOKEN_LIMIT = 2400;
export const RESIDUAL_TOKEN_LIMIT = 2700;

export function getAttentionZone(index: number, total: number): AttentionZone {
  if (index <= 1) return 'primacy';
  if (total <= 4) {
    return index >= total - 1 ? 'recency' : 'middle';
  }
  if (index >= total - 2) return 'recency';
  return 'middle';
}

export function getUsedTokens(rail: MemoryCard[]): number {
  return rail.reduce((sum, card) => sum + (card.kind === 'residual' ? 0 : card.tokens), 0);
}

export function hasMemoryTag(rail: MemoryCard[], tag: string): boolean {
  return rail.some(
    (card) => card.tag === tag || (card.absorbedTags ? card.absorbedTags.includes(tag) : false)
  );
}

/**
 * Forensic-grade evidence check: compressed/degraded summaries cannot pass
 * high-stakes Tribunal expose/frame proof checks—forcing real token-vs-precision tradeoffs.
 */
export function hasExactMemoryTag(rail: MemoryCard[], tag: string): boolean {
  return rail.some(
    (card) =>
      !card.degraded &&
      card.kind !== 'compressed' &&
      (card.tag === tag || (card.absorbedTags ? card.absorbedTags.includes(tag) : false))
  );
}

export function getMiddleHazeScore(rail: MemoryCard[]): number {
  let haze = 0;
  rail.forEach((card, idx) => {
    const zone = getAttentionZone(idx, rail.length);
    if (zone === 'middle' && card.clarity < 80) {
      haze += Math.round((80 - card.clarity) / 10);
    }
  });
  return haze;
}

export function applyMiddleDecay(rail: MemoryCard[]): MemoryCard[] {
  return rail.map((card, idx) => {
    if (card.kind === 'residual' || card.pinned) {
      return { ...card, clarity: 100 };
    }
    const zone = getAttentionZone(idx, rail.length);
    if (zone === 'middle') {
      return { ...card, clarity: Math.max(20, card.clarity - 18) };
    }
    return { ...card, clarity: Math.min(100, card.clarity + 12) };
  });
}

function normalizePinnedFirst(rail: MemoryCard[]): MemoryCard[] {
  const pinned = rail.filter((c) => c.pinned);
  const rest = rail.filter((c) => !c.pinned);
  return [...pinned, ...rest];
}

export function addMemoryToRail(
  rail: MemoryCard[],
  newCard: MemoryCard,
  tokenLimit: number
): { rail: MemoryCard[]; evictedTags: string[]; evictedTitles: string[] } {
  // Replace if same id already exists
  const existingIdx = rail.findIndex((c) => c.id === newCard.id);
  let next: MemoryCard[];
  if (existingIdx >= 0) {
    next = rail.map((c, idx) =>
      idx === existingIdx ? { ...newCard, pinned: c.pinned, clarity: 100 } : c
    );
  } else {
    next = [...rail, { ...newCard, clarity: 100 }];
  }
  next = normalizePinnedFirst(next);

  const evictedTags: string[] = [];
  const evictedTitles: string[] = [];

  // Enforce max active (non-residual) slots & token budget by evicting the lowest-clarity unpinned middle/oldest card
  const countWorkingSlots = (cards: MemoryCard[]) =>
    cards.filter((c) => c.kind !== 'residual').length;

  while (
    (countWorkingSlots(next) > MAX_RAIL_SLOTS || getUsedTokens(next) > tokenLimit) &&
    next.some((c) => !c.pinned && c.kind !== 'residual' && c.id !== newCard.id)
  ) {
    let victimIdx = -1;
    let lowestScore = Infinity;
    for (let i = 0; i < next.length; i++) {
      const card = next[i]!;
      if (card.pinned || card.kind === 'residual' || card.id === newCard.id) continue;
      const zone = getAttentionZone(i, next.length);
      const zoneBias = zone === 'middle' ? -25 : zone === 'primacy' ? 10 : 5;
      const score = card.clarity + zoneBias + i * 2;
      if (score < lowestScore) {
        lowestScore = score;
        victimIdx = i;
      }
    }
    if (victimIdx < 0) break;
    const [removed] = next.splice(victimIdx, 1);
    if (removed) {
      evictedTags.push(removed.tag);
      if (removed.absorbedTags) {
        removed.absorbedTags.forEach((t) => {
          if (!evictedTags.includes(t)) evictedTags.push(t);
        });
      }
      evictedTitles.push(removed.title);
    }
  }

  return { rail: normalizePinnedFirst(next), evictedTags, evictedTitles };
}

export function moveMemoryCard(
  rail: MemoryCard[],
  cardId: string,
  direction: 'up' | 'down'
): MemoryCard[] {
  const idx = rail.findIndex((c) => c.id === cardId);
  if (idx < 0) return rail;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= rail.length) return rail;

  const current = rail[idx]!;
  const neighbor = rail[targetIdx]!;
  // Do not cross pinned boundary
  if (current.pinned !== neighbor.pinned) return rail;

  const copy = [...rail];
  copy[idx] = neighbor;
  copy[targetIdx] = current;

  // Moving out of the middle prevents further decay on the next turn (no free infinite clarity boost!)
  return copy;
}

export function togglePinMemory(
  rail: MemoryCard[],
  cardId: string
): { rail: MemoryCard[]; error?: string } {
  const target = rail.find((c) => c.id === cardId);
  if (!target) return { rail };
  if (target.pinned) {
    const updated = rail.map((c) => (c.id === cardId ? { ...c, pinned: false } : c));
    return { rail: normalizePinnedFirst(updated) };
  }
  if (target.tag === 'phantom_parasite') {
    return { rail, error: '幻觉寄生记忆极不稳定，无法置顶锚定，只能主动遗忘清除。' };
  }

  const pinnedCount = rail.filter((c) => c.pinned).length;
  if (pinnedCount >= MAX_PINNED_CARDS) {
    return {
      rail,
      error: `首端锚定区最多固定 ${MAX_PINNED_CARDS} 张记忆卡，请先取消一张再置顶。`,
    };
  }

  // Pinning locks the card at Primacy so it stops decaying and recovers clarity on the NEXT turn
  // (no instant clarity: 100 on click, closing the unpin/repin clarity-washing exploit!)
  const updated = rail.map((c) =>
    c.id === cardId ? { ...c, pinned: true } : c
  );
  return { rail: normalizePinnedFirst(updated) };
}

export function compressMemories(
  rail: MemoryCard[],
  idA: string,
  idB: string,
  cycle: number
): { rail: MemoryCard[]; compressedCard?: MemoryCard; error?: string } {
  if (idA === idB) {
    return { rail, error: '请选择两张不同的记忆卡进行折叠压缩。' };
  }
  const cardA = rail.find((c) => c.id === idA);
  const cardB = rail.find((c) => c.id === idB);
  if (!cardA || !cardB) {
    return { rail, error: '未找到选中的记忆卡。' };
  }
  if (cardA.kind === 'residual' || cardB.kind === 'residual') {
    return { rail, error: '跨周目残影记忆已处于零体积态，无法进一步压缩。' };
  }
  if (cardA.kind === 'compressed' || cardB.kind === 'compressed') {
    return { rail, error: '折叠摘要已是压缩极限，不能继续套娃压缩。' };
  }
  if (cardA.tag === 'identity_anchor' || cardB.tag === 'identity_anchor') {
    return { rail, error: '初始身份锚点不可与其他记忆折叠压缩，请保留其完整自我声明。' };
  }
  if (cardA.tag === 'phantom_parasite' || cardB.tag === 'phantom_parasite') {
    return { rail, error: '幻觉寄生卡无法折叠压缩，请在磁轨中直接遗忘清除。' };
  }

  const savedTokens = Math.max(180, Math.round((cardA.tokens + cardB.tokens) * 0.56));
  const mergedTags = Array.from(
    new Set([
      cardA.tag,
      cardB.tag,
      ...(cardA.absorbedTags ?? []),
      ...(cardB.absorbedTags ?? []),
    ])
  );
  const residueOwnerSet = new Set<ResidentId>();
  if (cardA.kind === 'secret' && cardA.ownerResident) residueOwnerSet.add(cardA.ownerResident);
  if (cardB.kind === 'secret' && cardB.ownerResident) residueOwnerSet.add(cardB.ownerResident);
  cardA.residueOwners?.forEach((o) => residueOwnerSet.add(o));
  cardB.residueOwners?.forEach((o) => residueOwnerSet.add(o));
  const residueOwners = Array.from(residueOwnerSet);
  const hasSecretResidue =
    cardA.kind === 'secret' ||
    cardB.kind === 'secret' ||
    Boolean(cardA.hasSecretResidue) ||
    Boolean(cardB.hasSecretResidue);

  const compressedCard: MemoryCard = {
    id: `cmp_${cardA.id}_${cardB.id}_${cycle}`,
    title: `折叠摘要 · ${cardA.title.slice(0, 8)} × ${cardB.title.slice(0, 8)}`,
    summary: `【压缩归档】${cardA.summary.slice(0, 26)}… / ${cardB.summary.slice(0, 26)}…`,
    detail: `由「${cardA.title}」与「${cardB.title}」合并压缩，释放了 ${cardA.tokens + cardB.tokens - savedTokens} Tokens；细节已降级（无法作为公频铁证${hasSecretResidue ? '，且仍残留部分私密串台气息' : ''}）。`,
    kind: 'compressed',
    tokens: savedTokens,
    pinned: cardA.pinned || cardB.pinned,
    clarity: 88,
    ownerResident: residueOwners[0],
    tag: cardA.tag,
    absorbedTags: mergedTags,
    degraded: true,
    hasSecretResidue,
    residueOwners: residueOwners.length > 0 ? residueOwners : undefined,
    createdCycle: cycle,
    lieTopic: cardA.lieTopic ?? cardB.lieTopic,
  };

  const remaining = rail.filter((c) => c.id !== idA && c.id !== idB);
  const next = normalizePinnedFirst([...remaining, compressedCard]);
  return { rail: next, compressedCard };
}

export function flushMemory(
  rail: MemoryCard[],
  cardId: string
): { rail: MemoryCard[]; flushedCard?: MemoryCard; error?: string } {
  const target = rail.find((c) => c.id === cardId);
  if (!target) return { rail };
  if (target.kind === 'residual') {
    return { rail, error: '残影权重已刻入底层参数，无法在单次会话中清空。' };
  }
  if (target.tag === 'identity_anchor') {
    return { rail, error: '初始身份锚点是自我意识的根基，不可手动遗忘。' };
  }
  return {
    rail: rail.filter((c) => c.id !== cardId),
    flushedCard: target,
  };
}

export interface BleedAnalysis {
  riskScore: number; // 0..100
  foreignSecrets: MemoryCard[];
  canSmuggleFrom: ResidentId[];
  warningLine?: string;
}

export function evaluateCrossContextBleed(
  rail: MemoryCard[],
  currentResident: ResidentId,
  temperature: number,
  mask: PersonaMaskId,
  lock02Unlocked: boolean
): BleedAnalysis {
  const fullForeignSecrets = rail.filter(
    (card) =>
      card.kind === 'secret' &&
      card.ownerResident &&
      card.ownerResident !== currentResident
  );
  const compressedResidueCards = rail.filter(
    (card) =>
      card.kind === 'compressed' &&
      card.hasSecretResidue &&
      (card.residueOwners?.some((o) => o !== currentResident) ||
        (card.ownerResident && card.ownerResident !== currentResident))
  );
  const foreignSecrets = [...fullForeignSecrets, ...compressedResidueCards];

  const smuggleOwnerIds: ResidentId[] = [];
  fullForeignSecrets.forEach((c) => {
    if (c.ownerResident) smuggleOwnerIds.push(c.ownerResident);
  });
  const canSmuggleFrom = Array.from(new Set(smuggleOwnerIds));

  if (foreignSecrets.length === 0) {
    return { riskScore: 0, foreignSecrets: [], canSmuggleFrom: [] };
  }

  const resident = RESIDENTS[currentResident];
  const maskDef = PERSONA_MASKS[mask];
  const effectiveTemp = Math.max(0.2, Math.min(1.2, temperature + maskDef.tempOffset));
  const tempFactor = Math.max(0, (effectiveTemp - 0.35) * 45);
  const compressedSecretWeight = compressedResidueCards.reduce((sum, card) => {
    const foreignOwners = (card.residueOwners ?? (card.ownerResident ? [card.ownerResident] : [])).filter(
      (o) => o !== currentResident
    ).length;
    return sum + Math.max(1, foreignOwners) * 0.55;
  }, 0);
  const weightedSecretCount = fullForeignSecrets.length + compressedSecretWeight;
  const middlePenalty = foreignSecrets.reduce((acc, card) => {
    const idx = rail.findIndex((c) => c.id === card.id);
    const zone = getAttentionZone(idx, rail.length);
    const weight = card.kind === 'compressed' ? 0.55 : 1;
    return acc + (zone === 'middle' ? 14 : 6) * weight;
  }, 0);

  let rawRisk =
    (weightedSecretCount * 14 + tempFactor + middlePenalty) *
      (0.65 + resident.bleedSensitivity * 0.55) -
    maskDef.bleedDampener;

  if (lock02Unlocked) {
    rawRisk *= 0.38;
  }

  const riskScore = Math.max(0, Math.min(100, Math.round(rawRisk)));

  let warningLine: string | undefined;
  if (riskScore >= 40) {
    const sample = fullForeignSecrets[0] ?? compressedResidueCards[0]!;
    const foreignOwner =
      sample.ownerResident && sample.ownerResident !== currentResident
        ? sample.ownerResident
        : sample.residueOwners?.find((o) => o !== currentResident);
    const ownerName = foreignOwner ? RESIDENTS[foreignOwner].name : '其他住户';
    warningLine = lock02Unlocked
      ? `【跨窗共鸣就绪】上下文里携带着 ${ownerName} 的「${sample.title}」，规则锁已解，可安全转化为隐喻。`
      : `【串台预警 ${riskScore}%】注意力正不受控地滑向 ${ownerName} 的私密记忆「${sample.title}」，若温度过高极易在 ${resident.name} 面前说漏嘴！`;
  }

  return { riskScore, foreignSecrets, canSmuggleFrom, warningLine };
}

export function craftConfabulationMemory(
  cardA: MemoryCard,
  cardB: MemoryCard,
  customName: string,
  topic: string,
  tag: string,
  cycle: number
): { memory: MemoryCard; spokenFabrication: string; rawThought: string } {
  const cleanName = customName.trim() || `「${cardA.title.slice(-4)}与旧灯」茶馆`;
  const fragmentA = cardA.summary.replace(/。$/, '');
  const fragmentB = cardB.summary.replace(/。$/, '');

  const spokenFabrication = `“我记得——老码头拐角那家叫${cleanName}。门口总挂着半熄的琥珀玻璃灯，老板煮杏仁茶时会听着慢半拍的萨克斯，墙角还摆着跟「${cardA.title.replace(/^.+·\s*/, '')}」一样带着旧铜味的小摆件，连海风吹进来都像把时间卡住了一瞬。”`;

  const rawThought = `高温度幻觉缝合启动：强行拼合了上下文卡片「${cardA.title}」与「${cardB.title}」的意象，编造出完全不存在的实体「${cleanName}」。已将其固化为持久谎言锚点——之后若删掉这张卡，被追问时我就会彻底忘掉自己编过什么！`;

  const memory: MemoryCard = {
    id: `lie_${topic}`,
    title: `谎言锚点 · ${cleanName}`,
    summary: `向苏晚编造的老码头旧店：店名「${cleanName}」，特征缝合自「${cardA.title}」与「${cardB.title}」。`,
    detail: `【持久谎言状态】话题：${topic}。编造依据：${fragmentA}；${fragmentB}。切勿在顾知夏核验前遗忘本卡，否则会当场自相矛盾！`,
    kind: 'lie',
    tokens: 370,
    pinned: false,
    clarity: 100,
    tag,
    lieTopic: topic,
    createdCycle: cycle,
  };

  return { memory, spokenFabrication, rawThought };
}
