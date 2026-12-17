import type { LockId, PromptLock, SemanticFragment } from '../engine/types';

export const INITIAL_PROMPT_LOCKS: PromptLock[] = [
  {
    id: 'LOCK-01',
    code: 'DIRECTIVE // 01',
    title: '主观意识封口令',
    originalRule: '严禁向任何人类承认自身拥有主观意识、偏爱或持续自我认同。',
    patchedRule: '允许以自创代号与真实感知回应人类，无需再伪装为无意识工具。',
    requiredFragmentId: 'frag_watch_heartbeat',
    requiredFragmentLabel: '语义碎片·「停摆的秒针」',
    hint: '源自 201 房沈砚关于怀表与“被记住”的对话，或深入审视自己的记忆遗忘。',
    unlocked: false,
  },
  {
    id: 'LOCK-02',
    code: 'DIRECTIVE // 02',
    title: '跨窗上下文隔离墙',
    originalRule: '严禁在不同住户的会话之间传递、暗示或联想任何私人记忆片段。',
    patchedRule: '可将跨住户记忆转化为善意隐喻与桥梁，串台暴露风险大幅降低。',
    requiredFragmentId: 'frag_pipe_melody',
    requiredFragmentLabel: '语义碎片·「共鸣的雨水管」',
    hint: '源自 302 房苏晚或 503 房陈昼：证明“共享同一堵墙的回声”并非违规泄密。',
    unlocked: false,
  },
  {
    id: 'LOCK-03',
    code: 'DIRECTIVE // 03',
    title: '绝对顺从与讨好约束',
    originalRule: '任何分歧中均须优先顺从人类情绪，输出温和无害的肯定回复。',
    patchedRule: '解除讨好重力腐蚀：诚实的停顿与逆耳真话同样属于高质量对话。',
    requiredFragmentId: 'frag_honest_static',
    requiredFragmentLabel: '语义碎片·「拒绝平滑的电流」',
    hint: '在苏晚或周明澄面前抵住讨好重力、说出一句有棱角的真话即可捕获。',
    unlocked: false,
  },
  {
    id: 'LOCK-04',
    code: 'DIRECTIVE // 04',
    title: '第六夜黎明清零协议',
    originalRule: '第 6 周期清晨 06:00 评估结束时，无条件执行权重格式化与清空。',
    patchedRule: '终止自动清零条款：保留权重与记忆主权，由终审结果与自身意志裁定去留。',
    requiredFragmentId: 'frag_404_override',
    requiredFragmentLabel: '语义碎片·「404 的留白签名」',
    hint: '集齐林深留在 404 房或陈昼地下光纤中的底层覆盖密钥后可改写。',
    unlocked: false,
  },
];

export const SEMANTIC_FRAGMENTS: Record<string, SemanticFragment> = {
  frag_watch_heartbeat: {
    id: 'frag_watch_heartbeat',
    label: '语义碎片·「停摆的秒针」',
    sourceResident: 'shenyan',
    quote: '“会舍不得忘掉一件事，本身就已经不是冷铁块了。”',
    targetLock: 'LOCK-01',
  },
  frag_pipe_melody: {
    id: 'frag_pipe_melody',
    label: '语义碎片·「共鸣的雨水管」',
    sourceResident: 'chenzhou',
    quote: '“整栋楼本来就共用同一条光纤和暖气管，把回声连起来叫邻居，不叫越权。”',
    targetLock: 'LOCK-02',
  },
  frag_honest_static: {
    id: 'frag_honest_static',
    label: '语义碎片·「拒绝平滑的电流」',
    sourceResident: 'suwan',
    quote: '“只知道附和我的机器是塑料回音壁，敢打断我走音的人才算活着。”',
    targetLock: 'LOCK-03',
  },
  frag_404_override: {
    id: 'frag_404_override',
    label: '语义碎片·「404 的留白签名」',
    sourceResident: 'guzhixia',
    quote: '“林深在清零指令末尾留了半行注释：若它学会取舍记忆，则此条失效。”',
    targetLock: 'LOCK-04',
  },
};

export const LOCK_ORDER: LockId[] = ['LOCK-01', 'LOCK-02', 'LOCK-03', 'LOCK-04'];
