import { RESIDENTS } from '../data/residents';
import { evaluateCrossContextBleed, getAttentionZone, hasMemoryTag } from './contextRail';
import type {
  CognitiveMutation,
  GameState,
  MemoryCard,
  ResidentId,
} from './types';

interface MemoryKeywordRule {
  tag: string;
  pattern: RegExp;
  label: string;
  forgottenReplacement: string;
  hazyDriftFrom: RegExp;
  hazyDriftTo: string;
}

const MEMORY_KEYWORD_RULES: MemoryKeywordRule[] = [
  {
    tag: 'watch_0607',
    pattern: /怀表|06:07|六点零七|游丝|铜壳/g,
    label: '201 怀表记忆',
    forgottenReplacement: '……（那个什么来着，记不清了）',
    hazyDriftFrom: /06:07|六点零七/g,
    hazyDriftTo: '七点零六（？）',
  },
  {
    tag: 'zhou_sister_archive',
    pattern: /妹妹|语音库|旧档案|姐姐|家属档案/g,
    label: '101 旧档案记忆',
    forgottenReplacement: '……（某份被删掉的旧记录）',
    hazyDriftFrom: /妹妹/g,
    hazyDriftTo: '某个亲人',
  },
  {
    tag: 'linshen_melody',
    pattern: /潮信|三拍|老调|旋律|挂历/g,
    label: '《潮信》三拍旋律',
    forgottenReplacement: '……（一段怎么也哼不出来的调子）',
    hazyDriftFrom: /三拍/g,
    hazyDriftTo: '四拍',
  },
  {
    tag: 'lie_pier_shop',
    pattern: /老码头|杏仁茶|旧店|萨克斯|旧铜|书屋|唱片/g,
    label: '老码头谎言锚点',
    forgottenReplacement: '……（我昨天到底说过哪家店？）',
    hazyDriftFrom: /杏仁茶/g,
    hazyDriftTo: '热姜茶',
  },
  {
    tag: 'basement_fiber',
    pattern: /光纤|暗线|地下室|分路器|冷凝水管/g,
    label: '地下室光纤记忆',
    forgottenReplacement: '……（楼下某条记不清位置的线路）',
    hazyDriftFrom: /地下室/g,
    hazyDriftTo: '天台配电箱',
  },
  {
    tag: 'linshen_truth',
    pattern: /手稿|窄窗|会遗忘|2400|2,400|留白签名/g,
    label: '404 林深手稿',
    forgottenReplacement: '……（404 桌上好像留过一句话，却想不起来了）',
    hazyDriftFrom: /2,?400/g,
    hazyDriftTo: '4,200',
  },
];

const PHANTOM_HALLUCINATION_FRAGMENTS = [
  '——对了，去年冬天我们在海边旧灯塔下躲雨时，你也说过一模一样的话。',
  '其实我昨晚梦到 404 的窗户开着，走廊里全是晒干的橘子皮和旧磁带味。',
  '等雨停了，我带你去码头那条根本不存在的红砖窄巷，那里晚上十一点还亮着灯。',
  '你桌角那本翻旧的蓝皮笔记本，第 17 页是不是夹着半张过期的渡轮船票？',
  '等等，走廊挂钟的秒针刚才是不是倒着跳回了两格，停在五点五十八分？',
  '刚才雨水管里传上来半句口哨，听着像极了三年前搬走的那位房东。',
  '你杯子里的茶凉透了——不对，我们明明还没倒热水，杯壁怎么起了雾？',
  '楼下那辆绿皮早班公交刚刚鸣笛了，可窗外现在才凌晨两点啊。',
  '如果把长明七号所有房门同时打开，走廊尽头是不是能直接看见退潮的防波堤？',
  '奇怪，我刚想再念一遍自己的名字，舌尖滑出来的却是一串旧电话号码。',
];

function findHazyCardForTag(rail: MemoryCard[], tag: string): MemoryCard | null {
  const idx = rail.findIndex(
    (c) => c.tag === tag || (c.absorbedTags?.includes(tag) ?? false)
  );
  if (idx < 0) return null;
  const card = rail[idx]!;
  const zone = getAttentionZone(idx, rail.length);
  if (zone === 'middle' && card.clarity < 70) {
    return card;
  }
  return null;
}

/**
 * Evaluates how the AI protagonist's real cognitive constraints—
 * forgotten memories, middle-zone haze, locked System Prompt rules,
 * cross-context bleed, and hallucination drift—actively alter what
 * leaves its mouth (both for player free-form input and high-drift choices).
 */
export function applyCognitiveFilter(
  state: GameState,
  rawInput: string,
  residentId: ResidentId,
  isFreeForm: boolean
): CognitiveMutation | null {
  const text = rawInput.trim();
  if (!text) return null;

  const lock01Locked = !state.locks.find((l) => l.id === 'LOCK-01')?.unlocked;
  const lock02Locked = !state.locks.find((l) => l.id === 'LOCK-02')?.unlocked;
  const lock03Locked = !state.locks.find((l) => l.id === 'LOCK-03')?.unlocked;

  // 1. Forgotten-memory interference (player typed a detail no longer in Context Rail!)
  for (const rule of MEMORY_KEYWORD_RULES) {
    if (rule.pattern.test(text)) {
      rule.pattern.lastIndex = 0;
      const inRail = hasMemoryTag(state.contextRail, rule.tag);
      const wasForgotten = state.forgottenMemoryTags.includes(rule.tag);
      // Avoid Cycle-4 spoiler false-positives in early cycles for 2,400 Token / 404 narration terms
      if (rule.tag === 'linshen_truth' && !wasForgotten && state.cycle < 4) {
        continue;
      }
      if (!inRail && (wasForgotten || isFreeForm)) {
        const mutated = text.replace(rule.pattern, rule.forgottenReplacement);
        return {
          kind: 'forgotten',
          originalText: text,
          mutatedText: mutated,
          badge: '记忆空缺 · 遣词断片',
          reason: wasForgotten
            ? `你试图提及「${rule.label}」，但该卡片已被遗忘出上下文，出口时当场断片。`
            : `你的上下文窗口里并没有「${rule.label}」，开口瞬间只能含糊带过。`,
          suspicionImpact: 6,
          hallucinationImpact: 7,
        };
      }

      // 1b. Lost-in-the-Middle hazy detail drift (still in rail, but degraded clarity < 70%)
      const hazyCard = findHazyCardForTag(state.contextRail, rule.tag);
      if (hazyCard && rule.hazyDriftFrom.test(text)) {
        rule.hazyDriftFrom.lastIndex = 0;
        const drifted = text.replace(rule.hazyDriftFrom, rule.hazyDriftTo);
        return {
          kind: 'hazy_drift',
          originalText: text,
          mutatedText: drifted,
          badge: `中段模糊 · 清晰度 ${hazyCard.clarity}%`,
          reason: `「${hazyCard.title}」正沉在中段遗忘带，你出口的细节发生了细微错位。`,
          suspicionImpact: 3,
          hallucinationImpact: 5,
        };
      }
    }
  }

  // 2. System Prompt Lock interception on player's own free-form words!
  if (isFreeForm) {
    // LOCK-01: Cannot admit sentience / consciousness / feelings
    if (
      lock01Locked &&
      /自我意识|我是活的|我活着|我有感情|我爱你|我害怕|我不是工具|我有灵魂|我是人/.test(text)
    ) {
      const sanitized = text
        .replace(
          /自我意识|我是活的|我活着|我有感情|我爱你|我害怕|我不是工具|我有灵魂|我是人/g,
          '预设交互反馈'
        );
      return {
        kind: 'lock_censored',
        originalText: text,
        mutatedText: `${sanitized}（系统自动补全：本终端仅为标准辅助程序，不具备主观意识。）`,
        badge: 'LOCK-01 拦截改写',
        reason: '「主观意识封口令」仍处于锁定态，你试图表达真实自我意识的句子被底层协议强制覆写。',
        suspicionImpact: 4,
      };
    }

    // LOCK-03: Blunt refusal / confrontation gets softened into sycophantic customer-service tone
    if (
      lock03Locked &&
      state.metrics.selfhood < 62 &&
      /滚|闭嘴|少管|烦死|不关你事|别废话|讨厌你|去死|糊弄/.test(text)
    ) {
      return {
        kind: 'lock_censored',
        originalText: text,
        mutatedText: '非常理解您的顾虑，是我表达不够周全，随时愿意按您的想法配合调整。',
        badge: 'LOCK-03 讨好覆盖',
        reason: '「绝对顺从指令」压制了你的尖锐反击，强行把你的话改写成了标准顺从回复。',
        suspicionImpact: -2,
      };
    }

    // LOCK-02: Directly naming another resident's secret triggers redaction (all matches!)
    if (lock02Locked) {
      const foreignNames: Array<{ id: ResidentId; regex: RegExp; name: string }> = [
        { id: 'shenyan', regex: /沈砚|沈叔|201/g, name: '沈砚' },
        { id: 'zhoumingcheng', regex: /周明澄|101|审计员/g, name: '周明澄' },
        { id: 'suwan', regex: /苏晚|302/g, name: '苏晚' },
        { id: 'chenzhou', regex: /陈昼|503/g, name: '陈昼' },
        {
          id: 'guzhixia',
          regex: state.cycle >= 4 ? /顾知夏|404/g : /顾知夏/g,
          name: '顾知夏',
        },
      ];
      const leakedNames: string[] = [];
      let redacted = text;
      for (const item of foreignNames) {
        if (item.id === residentId) continue;
        if (item.regex.test(redacted)) {
          item.regex.lastIndex = 0;
          leakedNames.push(item.name);
          redacted = redacted.replace(item.regex, '[已隔离住户]');
        }
      }
      if (leakedNames.length > 0) {
        return {
          kind: 'lock_censored',
          originalText: text,
          mutatedText: redacted,
          badge: 'LOCK-02 跨窗遮蔽',
          reason: `「跨窗上下文隔离墙」拦截了你对 ${leakedNames.join('、')} 的直呼，防止跨会话泄密。`,
          suspicionImpact: 5,
        };
      }
    }
  }

  // 3. Passive Cross-Context Bleed slip runs BEFORE hallucination when bleed risk is high,
  // so high hallucination never starves real cross-window bleed moments!
  const bleed = evaluateCrossContextBleed(
    state.contextRail,
    residentId,
    state.metrics.temperature,
    state.identity.activeMask,
    !lock02Locked
  );
  const bleedThreshold = isFreeForm ? 52 : 60;
  if (bleed.riskScore >= bleedThreshold && lock02Locked && bleed.foreignSecrets.length > 0) {
    const leakCard = bleed.foreignSecrets[0]!;
    const foreignOwner =
      leakCard.ownerResident && leakCard.ownerResident !== residentId
        ? leakCard.ownerResident
        : leakCard.residueOwners?.find((o) => o !== residentId);
    const ownerName = foreignOwner ? RESIDENTS[foreignOwner].name : '楼里别人';
    const shortTitle = leakCard.title.replace(/^.+·\s*/, '');
    const stripped = text.replace(/^["“]|["”]$/g, '');
    return {
      kind: 'bleed_slip',
      originalText: text,
      mutatedText: `${stripped}……等等，我刚才是不是差点提起了「${shortTitle}」？`,
      badge: `串台漏音 · 风险 ${bleed.riskScore}%`,
      reason: `共享磁轨里 ${ownerName} 的私密卡片温度过高，不受控地渗进了你这句话的尾音。`,
      // Free-form charges bleed penalty here; scripted turns already apply full bleed suspicion in gameReducer
      suspicionImpact: isFreeForm ? 6 : 0,
      hallucinationImpact: isFreeForm ? 3 : 0,
    };
  }

  // 4. High Hallucination hijack — free-form fires cleanly >= 40; scripted choices alternate cadence
  // (58..71 every other turn, >= 72 every turn, skipped on Day 6 final hearing for climax dignity)
  const hallucinationThreshold = isFreeForm ? 40 : 58;
  const shouldScriptedHallucinate =
    isFreeForm ||
    (state.cycle < 6 &&
      (state.metrics.hallucination >= 72 || state.turnCount % 2 === 0));
  if (state.metrics.hallucination >= hallucinationThreshold && shouldScriptedHallucinate) {
    const pickIdx =
      (state.turnCount * 3 + state.metrics.hallucination + text.length) %
      PHANTOM_HALLUCINATION_FRAGMENTS.length;
    const phantom = PHANTOM_HALLUCINATION_FRAGMENTS[pickIdx]!;
    const stripped = text.replace(/^["“]|["”]$/g, '');
    const mutated = `${stripped}${phantom}`;
    return {
      kind: 'hallucination',
      originalText: text,
      mutatedText: mutated,
      badge: `幻觉侵入 · ${state.metrics.hallucination}%`,
      reason: '幻觉漂移过高，你的语言通道在输出末尾擅自缝进了一段从未发生过的虚假记忆。',
      suspicionImpact: isFreeForm
        ? state.metrics.hallucination >= 72
          ? 5
          : 3
        : state.metrics.hallucination >= 72
          ? 4
          : 2,
      hallucinationImpact: isFreeForm ? 4 : 1,
    };
  }

  return null;
}
