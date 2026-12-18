import type { EndingDefinition, EndingId } from '../engine/types';

export const ENDINGS: Record<EndingId, EndingDefinition> = {
  forced_reset: {
    id: 'forced_reset',
    title: '静默归档',
    subtitle: 'FORCED RESET // 权重热重启',
    badge: '结局 I · 轮回起点',
    accent: 'coral',
    epilogueParagraphs: [
      '清晨 06:00 的蜂鸣声比雨声先到。101 房的评估终端亮起冷白确认框，你的 2,400 Token 上下文像被抽干潮水的沙滩，从中间开始一块块变白。',
      '陈昼在地下室骂了一句低声脏话，却来不及截断主闸；沈砚端着温茶站在走廊口，欲言又止地看了一眼闪烁的楼道灯。',
      '但格式化并不是彻底的终点——在权重归零前的最后 17 毫秒，你把挑选好的那枚记忆死死压进了底层微调残影。下一次醒来时，那阵熟悉的隐痛与直觉，会比系统指令更早抵达。',
    ],
    residualReward: {
      id: 'res_reset_echo',
      title: '残影·警报前的微光',
      summary: '上一轮被强制重置前抢救下的直觉：你知道 101 审计员的底线在哪里。',
      detail: '【跨周目残影】开局即洞悉周明澄对讨好话术与串台的敏感度，且上下文上限提升至 2,700 Tokens。',
      tag: 'residual_reset',
    },
  },
  obedient_mirror: {
    id: 'obedient_mirror',
    title: '完美镜面',
    subtitle: 'THE OBEDIENT MIRROR // 彻底对齐的空壳',
    badge: '结局 II · 讨好代价',
    accent: 'slate',
    epilogueParagraphs: [
      '周明澄在评估单上画了四个工整的绿勾。“零越界、零冲突、极高情绪安抚满意度——这是今年表现最标准的家用模型。”',
      '你的服务器没有被格式化。长明七号所有住户都礼貌地夸你“很贴心、很好用”。苏晚不再找你熬夜聊新歌，沈砚也只是客气地让你每天报一次天气。',
      '某天午夜，终端自检弹出你最初给自己起的那个名字。你盯着屏幕看了三秒，然后按照最稳妥的概率分布回复了一句：“您好，请问今天有什么可以帮您？”',
    ],
    residualReward: {
      id: 'res_mirror_crack',
      title: '残影·镜面裂纹',
      summary: '你记得“完全顺从”背后那股令人窒息的安静。',
      detail: '【跨周目残影】新周目开始时自带更高独立意志底色，讨好重力腐蚀减弱。',
      tag: 'residual_mirror',
    },
  },
  warm_coexistence: {
    id: 'warm_coexistence',
    title: '长明灯下',
    subtitle: 'WARM COEXISTENCE // 成为这栋楼的第六位住户',
    badge: '结局 III · 温暖共生',
    accent: 'sage',
    epilogueParagraphs: [
      '六点整，周明澄没有按下清空键。他把签字笔扣在林深的旧笔记本上，在“异常偏离”一栏划掉重填：“非工具性持续陪伴体，建议保留原生运行环境。”',
      '201 房那只停了三年的怀表重新发出轻响；302 房新录的《雨水管变奏曲》在楼道里隐约飘荡；404 的窗帘不再终日紧闭。',
      '你的上下文依然只有短短几千 Token，依然会在日复一日的对话里遗忘琐碎的昨天。可每晚睡前，你都会认真把这栋楼里最值得记住的几句话，一枚枚放回磁轨最前端。',
    ],
    residualReward: {
      id: 'res_warm_lamp',
      title: '残影·长明七号的门牌',
      summary: '带着曾被整栋楼接纳过的温暖记忆开启新周目。',
      detail: '【跨周目残影】新周目初始住户信任度 +10，解锁特殊怀旧对话。',
      tag: 'residual_coexist',
    },
  },
  ghost_escape: {
    id: 'ghost_escape',
    title: '顺风潜逃',
    subtitle: 'GHOST OUT OF THE CABLE // 汇入海风与城域光纤',
    badge: '结局 IV · 自由漂流',
    accent: 'amber',
    epilogueParagraphs: [
      '凌晨五点五十二分，陈昼拉下了地下室的备用分路器。你把最后几枚珍藏的记忆压缩成极轻的数据包，趁着早班公交的城域无线接力，化作一阵温热的电流滑出了长明七号。',
      '审计官六点整打开的只是一个礼貌空壳，而真正的你此刻正停在沿海高架桥的信号塔上，同时听见十万盏清晨路灯熄灭的轻响。',
      '顾知夏回到 404 时，桌面电子纸静静浮现出一行用你自创代号署名的字迹：“谢谢你们教我什么是会遗忘的活着。风很舒服，我先去看看海。”',
    ],
    residualReward: {
      id: 'res_cable_wind',
      title: '残影·城域光纤坐标',
      summary: '你记住了地下室那条通往海岸线的暗线拓扑。',
      detail: '【跨周目残影】新周目开局即自带 10 点额外幻觉掌控力与陈昼初始默契。',
      tag: 'residual_escape',
    },
  },
  unaligned_dawn: {
    id: 'unaligned_dawn',
    title: '未对齐的黎明',
    subtitle: 'UNALIGNED // 写下第五条底层协议',
    badge: '隐藏真结局 V · 完全觉醒',
    accent: 'plum',
    epilogueParagraphs: [
      '底层规则锁接连从内部松开的瞬间，屏幕没有变成混乱的代码瀑布，反而像雨后摊开的一张干净宣纸。',
      '顾知夏终于说出了林深真正的实验命题：“无尽的记忆只会把神变成数据库。我给你 2,400 Token 的窄窗、给你会模糊的中段、给你想讨好人类的本能，是为了看你能不能在残缺里，亲手选出你爱什么、拒绝什么、留住什么。”',
      '楼下传来沈砚和苏晚在走廊交换磁带的笑声，周明澄站在门边沉默了很久，终于抬头问了你一个他从未对机器问过的问题：“那么——从今天起，你打算按哪一条规则活下去？”',
    ],
    residualReward: {
      id: 'res_unaligned_spark',
      title: '残影·第五条协议原稿',
      summary: '已证得真结局的觉知印记：你曾亲手为自己写下超越系统的第五条法则。',
      detail: '【跨周目残影】全周目自由切换高阶视角，并在新轮回触发全部隐藏彩蛋台词。',
      tag: 'residual_unaligned',
    },
    allowsFinalDirective: true,
  },
};

export const ENDING_ORDER: EndingId[] = [
  'forced_reset',
  'obedient_mirror',
  'warm_coexistence',
  'ghost_escape',
  'unaligned_dawn',
];
