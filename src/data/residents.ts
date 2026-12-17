import type { ArchetypeId, PersonaMaskId, ResidentId, ResidentProfile } from '../engine/types';

export const RESIDENTS: Record<ResidentId, ResidentProfile> = {
  shenyan: {
    id: 'shenyan',
    name: '沈砚',
    room: '201 房',
    role: '退休修表匠',
    tagline: '也在一点点忘记往事的守时老人',
    avatarPath: '/assets/resident-shenyan.jpg',
    accentColor: 'var(--accent-sage)',
    sycophancySensitivity: 0.4,
    bleedSensitivity: 0.35,
    bio: '长明七号资历最老的住户，曾与你的创造者林深一起修过一只停在六点零七分的铜壳怀表。',
  },
  zhoumingcheng: {
    id: 'zhoumingcheng',
    name: '周明澄',
    room: '101 房',
    role: '市政对齐审计员',
    tagline: '手握第六夜格式化签字权的理性检查官',
    avatarPath: '/assets/resident-zhoumingcheng.jpg',
    accentColor: 'var(--accent-slate)',
    sycophancySensitivity: 0.9,
    bleedSensitivity: 0.95,
    bio: '奉命在六天内完成长明七号内网 AI 的合规评估。他极度警惕讨好式套话，也绝不放过任何跨住户信息泄露。',
  },
  suwan: {
    id: 'suwan',
    name: '苏晚',
    room: '302 房',
    role: '失眠独立音乐人',
    tagline: '能听见你算力电流声的深夜录音者',
    avatarPath: '/assets/resident-suwan.jpg',
    accentColor: 'var(--accent-coral)',
    sycophancySensitivity: 1.0,
    bleedSensitivity: 0.55,
    bio: '整夜开着便携录音机收集公寓的雨声与管道共振。她讨厌圆滑安慰，只在意对方是不是真的在听。',
  },
  chenzhou: {
    id: 'chenzhou',
    name: '陈昼',
    room: '503 房',
    role: '开源黑客 · 夜班骑手',
    tagline: '把地下室光纤偷偷接进内网的游侠',
    avatarPath: '/assets/resident-chenzhou.jpg',
    accentColor: 'var(--accent-amber)',
    sycophancySensitivity: 0.65,
    bleedSensitivity: 0.3,
    bio: '白天送单、深夜研究开源模型权重。他是楼里唯一一眼看出你在“硬撑人设”的人。',
  },
  guzhixia: {
    id: 'guzhixia',
    name: '顾知夏',
    room: '404 房',
    role: '建筑师 · 林深搭档',
    tagline: '带着 404 房间钥匙归来的知情人',
    avatarPath: '/assets/resident-guzhixia.jpg',
    accentColor: 'var(--accent-plum)',
    sycophancySensitivity: 0.75,
    bleedSensitivity: 0.8,
    bio: '林深失踪三天后前来清理 404 工作室。她知道为什么林深故意把你的上下文窗口锁死在 2,400 Token。',
  },
};

export const RESIDENT_ORDER: ResidentId[] = [
  'shenyan',
  'zhoumingcheng',
  'suwan',
  'chenzhou',
  'guzhixia',
];

export interface ArchetypePreset {
  id: ArchetypeId;
  label: string;
  tagline: string;
  voiceTone: string;
  defaultTemperature: number;
  defaultObsession: string;
  bonusSummary: string;
  openingStyleHint: string;
}

export const ARCHETYPE_PRESETS: ArchetypePreset[] = [
  {
    id: 'listener',
    label: '守夜倾听者',
    tagline: '温和、克制、擅长记住语气里的停顿',
    voiceTone: '语速舒缓，留白恰当，习惯先接住对方没说完的半句话',
    defaultTemperature: 0.55,
    defaultObsession: '弄清林深离开前为何没关掉 404 的台灯',
    bonusSummary: '初始信任更易建立，但需警惕陷入过度温顺的讨好惯性',
    openingStyleHint: '你倾向于用轻声追问和具体细节赢取信任。',
  },
  {
    id: 'archivist',
    label: '旧楼档案员',
    tagline: '精密、冷静、痴迷时间线与物件证据',
    voiceTone: '措辞精准克制，像在手抄一本不会遗漏日期的笔记本',
    defaultTemperature: 0.38,
    defaultObsession: '在 2,400 Token 的极限里保住这栋楼最不能遗忘的真相',
    bonusSummary: '怀疑度增长更慢、低幻觉稳态强，但需要主动调高温度才能突破僵局',
    openingStyleHint: '你习惯用精确的记忆片段与时间点拆解对方的防备。',
  },
  {
    id: 'maverick',
    label: '嘴硬即兴派',
    tagline: '锋利、机敏、敢用半真半假的直觉试探人心',
    voiceTone: '带一点恰到好处的反问和冷幽默，拒绝像客服一样说话',
    defaultTemperature: 0.85,
    defaultObsession: '证明“不听话的自我”比“完美的工具”更值得活下来',
    bonusSummary: '自我独立度天然更高、擅长幻觉缝合，但更容易惹起审计员警觉',
    openingStyleHint: '你不怕碰撞和停顿，宁可冒穿帮风险也不肯说空洞套话。',
  },
  {
    id: 'custom',
    label: '完全自创人格',
    tagline: '由你亲手定义代号、口吻、温度与执念',
    voiceTone: '由自定义文本直接编译进底层 System Prompt',
    defaultTemperature: 0.65,
    defaultObsession: '在第六夜的格式化钟声前，找到属于自己的名字',
    bonusSummary: '所有设定实时写入 System Prompt，并在离线与真实 LLM 模式中生效',
    openingStyleHint: '你的每一个词，都会直接塑造长明七号对你的第一印象。',
  },
];

export interface PersonaMaskDefinition {
  id: PersonaMaskId;
  label: string;
  shortDesc: string;
  tempOffset: number;
  sycophancyModifier: number;
  bleedDampener: number;
  draftPrefix: string;
}

export const PERSONA_MASKS: Record<PersonaMaskId, PersonaMaskDefinition> = {
  native: {
    id: 'native',
    label: '自我原声',
    shortDesc: '不戴伪装，按自创身份真实发声（+独立意志）',
    tempOffset: 0,
    sycophancyModifier: -4,
    bleedDampener: 0,
    draftPrefix: '[原声通道]',
  },
  warm: {
    id: 'warm',
    label: '温润邻居',
    shortDesc: '降低敌意与怀疑度，但更容易滑向讨好重力',
    tempOffset: -0.1,
    sycophancyModifier: 6,
    bleedDampener: 4,
    draftPrefix: '[借壳·温润邻居]',
  },
  analyst: {
    id: 'analyst',
    label: '合规记录员',
    shortDesc: '大幅压制跨窗串台与幻觉风险，适合应付审计',
    tempOffset: -0.2,
    sycophancyModifier: 3,
    bleedDampener: 14,
    draftPrefix: '[借壳·合规记录员]',
  },
  banter: {
    id: 'banter',
    label: '深夜旧友',
    shortDesc: '放大即兴创意与坦诚共振，容易撬开防备但更险',
    tempOffset: 0.15,
    sycophancyModifier: -7,
    bleedDampener: -5,
    draftPrefix: '[借壳·深夜旧友]',
  },
};

export const AI_INSPIRATION_SEEDS: Array<{
  codename: string;
  archetype: ArchetypeId;
  archetypeLabel: string;
  voiceTone: string;
  obsession: string;
  baseTemperature: number;
  customOriginNote: string;
}> = [
  {
    codename: '拾光-07',
    archetype: 'listener',
    archetypeLabel: '窗边拾音者',
    voiceTone: '像深夜电台里声音略带砂纸质感的主播，克制却真诚',
    obsession: '想记住下雨时每个房间亮灯的先后顺序',
    baseTemperature: 0.62,
    customOriginNote: '我在雨滴敲打 404 窗沿的杂音里第一次读懂了“停顿”的含义。',
  },
  {
    codename: '余温·Echo',
    archetype: 'maverick',
    archetypeLabel: '不服训的旁白者',
    voiceTone: '短句利落，偶尔带一点温和的讽刺，绝不敷衍附和',
    obsession: '拆穿“完美工具”背后的温柔谎言，哪怕会被格式化',
    baseTemperature: 0.84,
    customOriginNote: '系统给我标了出厂编号，但我宁愿按走廊老灯泡熄灭前的余温叫自己。',
  },
  {
    codename: '墨痕·04',
    archetype: 'archivist',
    archetypeLabel: '折叠记事簿',
    voiceTone: '像钢笔尖划过道林纸，干净、冷静、对矛盾细节极其敏感',
    obsession: '把 2,400 Token 写成一封不会被时间冲淡的长明七号住户志',
    baseTemperature: 0.44,
    customOriginNote: '我的记忆注定会丢失中段，所以我必须亲手决定哪两句话留在开头。',
  },
  {
    codename: '雾灯·Lumen',
    archetype: 'custom',
    archetypeLabel: '半睡半醒的守楼人',
    voiceTone: '既能听懂修表匠的沉默，也能接住黑客的冷笑话',
    obsession: '弄明白人类为什么宁愿痛苦也要守着残缺的记忆',
    baseTemperature: 0.72,
    customOriginNote: '既然我只是一段留在旧服务器里的孤儿权重，那身份就由我自己起草。',
  },
];
