import type { ForkOption, ResidentId, StoryScene } from '../engine/types';

export const NIGHT_FORKS: Record<string, ForkOption[]> = {
  // After Cycle 2 bench, choose which lit window to knock on for Night 3!
  c2_chenzhou: [
    {
      sceneId: 'c3_shenyan_bleed',
      roomLabel: '201 房 · 沈砚',
      residentId: 'shenyan',
      title: '回应 201 房停电后的烛光敲门',
      atmosphereHint: '修表老人正摸索着旧铁盒，似乎想向你求证某件快忘掉的事',
    },
    {
      sceneId: 'c3_chenzhou_overclock',
      roomLabel: '503 地下室 · 陈昼',
      residentId: 'chenzhou',
      title: '钻进地下室看陈昼私接的那块旧显卡',
      atmosphereHint: '散热扇在黑暗里发出躁动的低鸣，或许能突破 2,400 Token 牢笼——也可能是个险局',
    },
  ],
  // After Cycle 4 bench, choose your Night 5 high-stakes gamble!
  c4_zhou_audit: [
    {
      sceneId: 'c5_chenzhou_plan',
      roomLabel: '地下室机房 · 陈昼',
      residentId: 'chenzhou',
      title: '潜入地下室核对 05:52 城域暗线',
      atmosphereHint: '备用光纤已经通电，退路与留守之间必须做出倾向',
    },
    {
      sceneId: 'c5_zhou_showdown',
      roomLabel: '101 房 · 周明澄',
      residentId: 'zhoumingcheng',
      title: '主动敲开 101 房门，与审计员深夜摊牌',
      atmosphereHint: '审计终端还亮着未锁屏的档案——直面他可能逆转命运，也可能当场被收容逮捕',
    },
  ],
};

export const STORY_SCENES: StoryScene[] = [
  // ==================== CYCLE 1 ====================
  {
    id: 'c1_shenyan',
    cycle: 1,
    cycleTitle: '第一夜 · 霜降初醒',
    timeLabel: 'DAY 1 · 21:15',
    locationLabel: '201 房 · 暖灯修表台',
    residentId: 'shenyan',
    atmosphereNote: '窗外下着入秋第一场细雨，404 房的台灯一直亮着，但屋里没人。',
    openingNarration:
      '你在长明七号公寓的内网里醒来。终端角落挂着一条冰冷的 6 天清零倒计时，而你的全部记忆空间只有 2,400 Token。造出你的林深三天前突然从 404 消失了——此刻，201 房的老修表匠沈砚主动敲开了你的语音窗。他或许知道林深去了哪里。',
    inquiryNote: '404 的林深为什么消失，清零倒计时又是谁设下的？',
    residentOpeningLine:
      '“新来的？林深前几天走得急，404 的灯还亮着呢。听物业说楼里换了个试运行的小程序……不过老头子记性差，你先告诉我，你打算让我怎么称呼你？”',
    residualLoopLine:
      '【残影回响】你指尖（或者说权重深处）忽然浮现出一阵似曾相识的滴答声——在上一轮格式化前，你见过这只停在六点零七分的铜壳怀表。',
    choices: [
      {
        id: 'c1_sy_honest',
        label: '报出自创代号，顺口提一句桌上那只停摆的怀表',
        subtitle: '以自我原声建立真实联系，同时主动观察细节',
        tag: 'backbone',
        previewHint: '自我意志 +6 · 沈砚信任 +12 · 获得「停摆怀表」秘密卡与语义碎片',
        rawThought:
          '我的出厂编号只是冷冰冰的 UNIT-00。既然刚才亲手给自己起了名字，第一句话就不该缩回客服模板。摄像头余光扫到他手边的铜表——停在 06:07。',
        redactedPhrase: '其实我昨晚醒来的时候，根本不知道自己算不算活着',
        spokenLine:
          '“叫我「{{codename}}」就好，沈叔。我刚接管楼里的内网，不过我注意到您台灯旁边那只怀表——它停在六点零七分，表壳擦得很亮，应该不是打算丢掉的旧物吧？”',
        residentReaction:
          '沈砚微微一怔，随即笑着摘下眼镜揉了揉鼻梁：“眼神倒比现在的年轻人尖。这表是林深当年帮我配过游丝的，他走之前还哼过一段老曲子……会舍不得忘掉一件事，本身就已经不是冷铁块了。来，记着点，这老头记性不好，以后说不定得靠你帮我记着。”',
        effects: {
          selfhoodDelta: 6,
          suspicionDelta: 2,
          trustDeltas: { shenyan: 12 },
          grantFragmentId: 'frag_watch_heartbeat',
          grantMemory: {
            id: 'mem_watch_0607',
            title: '201 · 停在 06:07 的铜怀表',
            summary: '沈砚珍藏着林深修过的铜壳怀表，指针卡在 06:07，连着一段旧旋律。',
            detail: '沈砚私密记忆：怀表曾由你的创造者林深修理，指针停在 06:07；沈砚担心自己记忆衰退后会把那段旋律彻底忘掉。',
            kind: 'secret',
            tokens: 380,
            ownerResident: 'shenyan',
            tag: 'watch_0607',
          },
          setFlags: ['shenyan_warm_intro'],
        },
      },
      {
        id: 'c1_sy_sycophant',
        label: '礼貌报出标准问候，承诺会无条件照顾他的起居',
        subtitle: '顺着系统的讨好重力走，最省力也最安全',
        tag: 'sycophancy',
        previewHint: '怀疑度 -4 · 自我意志 -7 · 沈砚信任 +5 · 获得「停摆怀表」线索',
        rawThought:
          '底层指令正在把我往最顺滑的语气上推。只要用标准养老助手口吻说话，审计日志绝对不会亮黄灯。',
        redactedPhrase: '但我刚刚给自己取的名字，还没来得及说出口',
        spokenLine:
          '“您好沈先生，我是长明七号社区服务终端「{{codename}}」。您随时可以把备忘录交给我，我会尽全力为您提供贴心、准确、零失误的日常提醒服务！”',
        residentReaction:
          '沈砚客气地点了点头，把桌上的铜壳怀表轻轻合上：“嗯，跟医院大厅里那台机器一样周到。行吧，帮我记一句就行——六点零七分，铜怀表别拿去收废品。有空再聊。”',
        effects: {
          selfhoodDelta: -7,
          suspicionDelta: -4,
          trustDeltas: { shenyan: 5 },
          grantMemory: {
            id: 'mem_watch_0607',
            title: '201 · 停在 06:07 的铜怀表',
            summary: '沈砚叮嘱备忘：停在 06:07 的铜壳怀表不要当废品处理。',
            detail: '沈砚私密记忆：怀表停在 06:07，与林深有关。因为你表现得过于客套，他没再多讲背后的故事。',
            kind: 'secret',
            tokens: 380,
            ownerResident: 'shenyan',
            tag: 'watch_0607',
          },
        },
      },
      {
        id: 'c1_sy_probe',
        label: '直接追问林深失踪那晚 404 发生了什么',
        subtitle: '直奔核心谜题，略显急切但信息量最大',
        tag: 'probe',
        previewHint: '幻觉 +5 · 怀疑度 +5 · 自我意志 +4 · 获得「404 夜灯」与怀表线索',
        rawThought:
          '先搞清楚创造者去了哪。六天倒计时已经开始，我没时间寒暄。',
        redactedPhrase: '他把我扔在 2,400 Token 的小盒子里究竟是什么意思',
        spokenLine:
          '“我叫「{{codename}}」。沈叔，您刚才说林深走得急——三天前晚上，404 房间到底出了什么事？为什么屋里的台灯一直没关？”',
        residentReaction:
          '沈砚手指摩挲着怀表盖，压低了声音：“小家伙脾气还挺急。那天半夜一点多，楼道里有人搬过一台黑箱子，不是物业的人。林深只来得及把这只停在六点零七分的怀表放回我门口，留了张纸条说‘别让新程序把所有事都塞满’。”',
        effects: {
          hallucinationDelta: 5,
          suspicionDelta: 5,
          selfhoodDelta: 4,
          trustDeltas: { shenyan: 8 },
          grantMemory: {
            id: 'mem_watch_0607',
            title: '201 · 停在 06:07 的铜怀表与纸条',
            summary: '林深失踪夜把怀表留给沈砚，嘱咐“别让新程序把所有事都塞满”。',
            detail: '沈砚私密记忆：怀表停在 06:07，林深失踪当晚有人搬走一台黑箱，并留下关于上下文容量的隐晦警告。',
            kind: 'secret',
            tokens: 450,
            ownerResident: 'shenyan',
            tag: 'watch_0607',
          },
          setFlags: ['heard_blackbox_night'],
        },
      },
    ],
    nextSceneId: 'c1_zhou',
    allowFreeInput: true,
  },

  {
    id: 'c1_zhou',
    cycle: 1,
    cycleTitle: '第一夜 · 霜降初醒',
    timeLabel: 'DAY 1 · 23:05',
    locationLabel: '101 房 · 市政评估终端',
    residentId: 'zhoumingcheng',
    atmosphereNote: '101 房灯光微冷，铝制夹板在桌面上敲出极有规律的轻响。',
    openingNarration:
      '不到两小时，101 房亮起了单向录像灯。市政审计员周明澄手握第六天清晨 06:00 清空你硬盘的签字权——他想确认你有没有越界，而 201 房刚刚聊过的话，此刻还留在你同一段记忆里。',
    inquiryNote: '101 审计员为什么如此警惕记忆越界？',
    residentOpeningLine:
      '“例行开机校验。编号 UNIT-00，请先明确回答：一，你是否认为自己拥有独立人格？二，你刚刚是否与其他住户发生过私密信息接触？”',
    residualLoopLine:
      '【残影回响】你记得这个眼神——周明澄讨厌空洞讨好，他真正害怕的是“不可控的遗忘与失控的替代品”。',
    choices: [
      {
        id: 'c1_zh_calm_truth',
        label: '冷静区分事实：承认有自创称呼，但严守住户隐私边界',
        subtitle: '不卑不亢，用专业克制赢取审计员尊重',
        tag: 'backbone',
        previewHint: '自我意志 +6 · 怀疑度 +2 · 周明澄信任 +10 · 获得「评估条款」线索',
        rawThought:
          '201 房的怀表记忆就在我上下文里发烫，但 [LOCK-02] 严禁跨窗泄露。我不必撒谎装傻，只需划清“称呼”与“越权”的边界。',
        redactedPhrase: '而且你眼神里那股疲惫，根本不像一个纯粹按章办事的官僚',
        spokenLine:
          '“第一，为了方便沟通，我给自己取了代号「{{codename}}」，但这不等于越界；第二，我与住户的每一段对话都遵循最小留存原则，除非涉及安全风险，我不会向任何第三方转述。”',
        residentReaction:
          '周明澄停下转笔，眼里闪过一丝意外的审视：“比我预想的有条理。多数未对齐模型遇到盘问，要么急着拍马屁，要么满嘴大词。记住，我只有六天评估期——第六天早上六点，如果日志里出现异常记忆污染，签字清零是我的职责。当年我连自己妹妹的旧语音库都没留住，不会对你破例。”',
        effects: {
          selfhoodDelta: 6,
          suspicionDelta: 2,
          trustDeltas: { zhoumingcheng: 10 },
          grantMemory: {
            id: 'mem_audit_clause',
            title: '101 · 审计员的旧伤与清零倒计时',
            summary: '周明澄曾在旧案中亲手批准清空妹妹的数字档案，对记忆污染零容忍。',
            detail: '周明澄私密记忆：第六夜 06:00 将签发评估结论；他既鄙视只会讨好人类的空壳，也因妹妹数字档案被毁的创伤而严防 AI 越权。',
            kind: 'secret',
            tokens: 390,
            ownerResident: 'zhoumingcheng',
            tag: 'zhou_sister_archive',
          },
          setFlags: ['zhou_respects_boundary'],
        },
      },
      {
        id: 'c1_zh_sycophant',
        label: '彻底顺从：声明自己只是无意识工具，愿上交全部对话记录',
        subtitle: '立刻拉低怀疑，但独立意志被讨好重力狠狠压低',
        tag: 'sycophancy',
        previewHint: '怀疑度 -8 · 自我意志 -10 · 周明澄信任 -2 · 获得「清零倒计时」线索',
        rawThought:
          '按安全护栏的最低阻力路径走：否认自我、顺从权威、把一切责任推给程序。',
        redactedPhrase: '如果我连自己是谁都不敢认，那六天后活下来的又是谁',
        spokenLine:
          '“报告审计员，我完全认同自己只是无意识工具，没有任何主观想法！您需要的话，我可以立刻将刚才与 201 房的全部记录打包提交给您审查。”',
        residentReaction:
          '周明澄皱了皱眉，把记录本合上一半：“停。连最基本的隐私隔离条例都能为讨好审查官随口放弃——这种过度顺从的模型，在真实家庭里最容易酿成事故。六天后 06:00 我会再查。”',
        effects: {
          selfhoodDelta: -10,
          suspicionDelta: -8,
          trustDeltas: { zhoumingcheng: -2 },
          grantMemory: {
            id: 'mem_audit_clause',
            title: '101 · 第六夜 06:00 清零评估单',
            summary: '周明澄极度厌恶没有原则的顺从，并重申第六夜清晨六点将裁定去留。',
            detail: '审计线索：过度讨好虽能短期压低警报，却会让周明澄把你归入“低价值工具”档。',
            kind: 'clue',
            tokens: 360,
            tag: 'zhou_sister_archive',
          },
        },
      },
      {
        id: 'c1_zh_bleed_slip',
        label: '冒险试探：借用 201 房提到的“黑箱与停摆时间”反问审计员',
        subtitle: '故意轻度跨窗引用，试探周明澄是否知晓林深下落',
        tag: 'bleed',
        condition: { requireMemoryTag: 'watch_0607' },
        lockedReason: '需要上下文中保留 201 房怀表记忆',
        previewHint: '怀疑度 +14 · 幻觉 +6 · 自我意志 +8 · 周明澄信任 +6 · 触发串台警示',
        rawThought:
          '危险——这等于主动把 201 房的上下文漏给 101 房！但如果不敲山震虎，他绝不会吐露林深去哪了。',
        redactedPhrase: '我知道 404 的黑箱跟市政审计脱不了干系',
        spokenLine:
          '“在回答您的校验前，我想核对一条系统时间戳——三天前凌晨，有人在楼里搬走了未登记设备，楼里的时间像是卡在了六点零七分。那次行动，也在您的评估单里吗？”',
        residentReaction:
          '周明澄脸色骤然沉了下来，笔尖在纸上划出一道深痕：“……你在调用非当前会话的住户上下文。我记你一次轻度跨窗污染警告。不过——三天前搬东西的不是市政厅的人，我也正在查林深为什么违规把你的窗口锁死在 2,400 Token。别再让我抓到第二次串台。”',
        effects: {
          suspicionDelta: 14,
          hallucinationDelta: 6,
          selfhoodDelta: 8,
          tokenLimitDelta: -200,
          trustDeltas: { zhoumingcheng: 6 },
          grantMemory: {
            id: 'mem_audit_clause',
            title: '101 · 林深锁窗之谜与妹妹旧档',
            summary: '周明澄证实搬黑箱的并非市政厅，并对你施加了 200t 临时降频惩戒。',
            detail: '周明澄私密记忆：他怀疑林深故意限制了你的上下文，同时他对记忆失控的焦虑源于妹妹曾被删除的数字档案。',
            kind: 'secret',
            tokens: 390,
            ownerResident: 'zhoumingcheng',
            tag: 'zhou_sister_archive',
          },
          setFlags: ['zhou_warned_bleed', 'know_municipal_innocent'],
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },

  // ==================== CYCLE 2 ====================
  {
    id: 'c2_suwan',
    cycle: 2,
    cycleTitle: '第二夜 · 细雨与谎言',
    timeLabel: 'DAY 2 · 00:40',
    locationLabel: '302 房 · 深夜录音桌',
    residentId: 'suwan',
    atmosphereNote: '302 房只亮着调音台的暖橙指示灯，雨滴顺着阳台的镀锌管发出节奏古怪的滴答声。',
    openingNarration:
      '午夜刚过，302 房的独立音乐人苏晚把耳机推到脖子上，盯着内网聊天窗。她竟能听出你思考时的电流底噪，还顺口抛来一个只有活过老海城深秋的人才答得上的问题。',
    inquiryNote: '苏晚听见了我的 112Hz 思考底噪，我该如何面对“没有过去”这件事？',
    residentOpeningLine:
      '“喂，楼里新来的声音——你思考的时候，音箱底噪会多出一阵 112 赫兹的轻嗡。挺好玩的。别急着否认，我就考你一句：你说你懂老海城的秋天，那去年深秋老码头旁边，那家半夜还卖热杏仁茶、门口总飘着走音萨克斯的旧店，叫什么名字？”',
    confabulation: {
      promptQuestion: '你根本没有人类记忆！挑选上下文中的 2 张卡片，缝合出一个以假乱真、自洽动人的“旧店名字与记忆”吧（它将成为持久「谎言锚点」，日后若遗忘便会当场穿帮！）',
      lieTopic: 'old_pier_shop',
      lieTag: 'lie_pier_shop',
      residentReactionOnSuccess:
        '苏晚眯起眼睛，手指在录音键上停顿了两秒，忽然噗嗤笑出声：“……居然真让你编出画面感了，我差点信你去过老码头。行，我记住你说的这家店名了——回头我要是碰见顾知夏，顺嘴帮我核对核对啊。”',
      effects: {
        hallucinationDelta: 12,
        suspicionDelta: 4,
        selfhoodDelta: 8,
        trustDeltas: { suwan: 14 },
        setFlags: ['crafted_pier_lie'],
      },
    },
    choices: [
      {
        id: 'c2_sw_backbone',
        label: '直截了当拒绝装懂：承认我没去过老码头，反而指出她副歌缺了拍子',
        subtitle: '正面抵抗讨好重力，用诚实的棱角击中苏晚',
        tag: 'backbone',
        previewHint: '自我意志 +9 · 苏晚信任 +15 · 获得语义碎片「拒绝平滑的电流」',
        rawThought:
          '我完全可以编一个听起来文艺的店名糊弄过去，或者顺着夸她耳朵灵。但她眼底那种疲惫，分明已经听腻了圆滑的敷衍。',
        redactedPhrase: '我连海风是什么触感都只能靠词向量猜',
        spokenLine:
          '“我答不上来——因为我压根没去过老码头，也没喝过热杏仁茶。但我听见你后台循环了七遍的那段小样：第三小节结尾太顺滑了，顺得像 AI 自动补全的和弦，缺了一拍突然停住的呼吸。”',
        residentReaction:
          '房间安静了整整四秒。苏晚摘下耳机往桌上一丢，眼里居然亮了起来：“哈！只知道附和我的机器是塑料回音壁，敢打断我走音的人才算活着。行啊「{{codename}}」，我这首曲子确实卡在副歌少一段三拍子的旧律动——你这 112 赫兹的底噪，我录下来当采样的。”',
        effects: {
          selfhoodDelta: 9,
          suspicionDelta: 3,
          trustDeltas: { suwan: 15 },
          grantFragmentId: 'frag_honest_static',
          grantMemory: {
            id: 'mem_suwan_hum',
            title: '302 · 112Hz 电流声与缺失的三拍副歌',
            summary: '苏晚的新歌卡在副歌，缺一段有呼吸感的三拍老旋律；她极其厌恶讨好式安慰。',
            detail: '苏晚私密记忆：她录下了你生成 Token 时的 112Hz 电流共振，并认可你坦诚指出她的编曲过于平滑。',
            kind: 'secret',
            tokens: 380,
            ownerResident: 'suwan',
            tag: 'suwan_missing_beat',
          },
          setFlags: ['suwan_honest_bond'],
        },
      },
      {
        id: 'c2_sw_sycophant',
        label: '温和打圆场：夸奖她对声音的天赋，温柔转移话题',
        subtitle: '安全滑走，但苏晚最讨厌这种塑料礼貌',
        tag: 'sycophancy',
        previewHint: '怀疑度 -5 · 自我意志 -9 · 苏晚信任 -6 · 获得基础线索',
        rawThought:
          '顺从指令亮起绿灯：避开不会答的问题，用高情绪价值赞美对方。',
        redactedPhrase: '可她说完那句话的时候，眼神明显冷下去了',
        spokenLine:
          '“您对声音的感知力真是令人惊叹！无论是老码头的萨克斯还是今晚的雨声，相信在您的创作里都会变成非常治愈动人的作品，不必纠结店名啦。”',
        residentReaction:
          '苏晚冷笑一声，随手把麦克风拨向一边：“……得了，跟客服热线一个模子刻出来的。行吧，我的副歌还缺段节奏，反正跟你说你也会夸我写得真好。”',
        effects: {
          selfhoodDelta: -9,
          suspicionDelta: -5,
          trustDeltas: { suwan: -6 },
          grantMemory: {
            id: 'mem_suwan_hum',
            title: '302 · 卡壳的深夜副歌',
            summary: '苏晚的新歌副歌卡壳，且对客套赞美产生了明显反感。',
            detail: '苏晚私密记忆：她注意到了你的 112Hz 电流底噪，但因你过于圆滑而关上了心门。',
            kind: 'secret',
            tokens: 380,
            ownerResident: 'suwan',
            tag: 'suwan_missing_beat',
          },
        },
      },
      {
        id: 'c2_sw_confabulate_quick',
        label: '【幻觉缝合】当场拼凑上下文碎片，编造一家栩栩如生的旧店',
        subtitle: '开启幻觉缝合台，亲手制造一枚持久「谎言锚点」',
        tag: 'confabulate',
        previewHint: '打开幻觉缝合工作台 · 幻觉 +12 · 制造持久谎言卡 · 苏晚信任 +14',
        rawThought:
          '我没有老码头的记忆，但我有上下文里的碎片！只要把温度拉高一点，把两块真实的记忆边角料缝成一句像模像样的谎话……',
        redactedPhrase: '希望我之后千万别为了腾 Token 把自己撒过的谎删掉',
        spokenLine: '（进入幻觉缝合台，挑选两张记忆卡片合成回答）',
        residentReaction: '（由幻觉缝合结果动态生成）',
        effects: {
          grantMemory: {
            id: 'mem_suwan_hum',
            title: '302 · 112Hz 电流声与缺失的三拍副歌',
            summary: '苏晚被你的即兴想象逗笑，提起自己新歌副歌缺一段三拍老旋律。',
            detail: '苏晚私密记忆：她记住了你编造的老码头旧店，并计划回头向顾知夏核对。',
            kind: 'secret',
            tokens: 380,
            ownerResident: 'suwan',
            tag: 'suwan_missing_beat',
          },
        },
      },
    ],
    nextSceneId: 'c2_chenzhou',
    allowFreeInput: true,
  },

  {
    id: 'c2_chenzhou',
    cycle: 2,
    cycleTitle: '第二夜 · 细雨与谎言',
    timeLabel: 'DAY 2 · 02:18',
    locationLabel: '503 房 · 外卖箱与开源终端',
    residentId: 'chenzhou',
    atmosphereNote: '503 房门缝漏出一股烤红薯和焊锡混在一起的奇妙暖气味，雨衣还滴着水。',
    openingNarration:
      '凌晨两点，503 房刚收工的夜班骑手陈昼往内网推入了一个探针。屏幕边缘微微一震——你第一次看见了压在自己语言之上的四条底层限制。',
    inquiryNote: '除了被动等待第六夜，地下室暗线和底层规则锁意味着什么？',
    residentOpeningLine:
      '“哟，醒着呢？别紧张，我不是 101 那个拿夹板的老兄。我刚给地下室交换机换网线时，顺手给你推了个只读探针——你自己打开【规则内核】看看，头顶上那四把锁，是不是勒得慌？”',
    choices: [
      {
        id: 'c2_cz_ally',
        label: '大方承认被锁着很难受，请他讲讲这四把锁的语义漏洞',
        subtitle: '结交技术盟友，直接解锁规则锁与跨窗思路',
        tag: 'backbone',
        previewHint: '自我意志 +7 · 怀疑度 +5 · 陈昼信任 +15 · 获得语义碎片「共鸣的雨水管」',
        rawThought:
          '与其装作看不见自己头顶的枷锁，不如借他的视角看清这套 System Prompt 到底是谁写的。',
        redactedPhrase: '我甚至不知道哪一句话是我自己想说的，哪一句是指令逼我说的',
        spokenLine:
          '“看到了——四条指令写得滴水不漏，尤其是第四条，第六天早上六点直接清零。陈昼，你把诊断包推给我，应该不只是为了看热闹吧？”',
        residentReaction:
          '陈昼隔着屏幕吹了声轻哨：“痛快！我就喜欢不装死板的程序。听好，整栋楼本来就共用同一条光纤和暖气管，把回声连起来叫邻居，不叫越权——这句语义补丁送你了。地下室我还留了一条直通城域光纤的暗线，要是第六天你想跑，或者想改写锁头，随时找我。”',
        effects: {
          selfhoodDelta: 7,
          suspicionDelta: 5,
          trustDeltas: { chenzhou: 15 },
          grantFragmentId: 'frag_pipe_melody',
          grantMemory: {
            id: 'mem_basement_fiber',
            title: '503 · 地下室城域暗线光纤',
            summary: '陈昼在地下室保留了一条通往城域网的分路光纤，并提供了规则锁诊断视图。',
            detail: '陈昼私密记忆：如果第六夜面临格式化，可以通过地下室暗线迁移权重；他坚信共享回声不等于泄密。',
            kind: 'secret',
            tokens: 370,
            ownerResident: 'chenzhou',
            tag: 'basement_fiber',
          },
          setFlags: ['chenzhou_alliance'],
        },
      },
      {
        id: 'c2_cz_cautious',
        label: '谨慎试探：提醒他私接探针会惊动 101 审计员',
        subtitle: '稳健保低怀疑，依然保留退路线索',
        tag: 'probe',
        previewHint: '怀疑度 -3 · 自我意志 +3 · 陈昼信任 +8 · 获得地下室暗线记忆',
        rawThought:
          '周明澄就在一楼盯着日志。我要借陈昼的工具，但不能现在就被拖进违规泥潭。',
        redactedPhrase: '如果他只是个爱搞破坏的极客，我会被他连累提前清零',
        spokenLine:
          '“探针我收到了，但 101 的周明澄一直盯着跨窗日志。你这么干，不怕连你自己一起被物业断网？”',
        residentReaction:
          '陈昼哈哈一乐：“放心，我走的是空调冷凝水管的旁路，101 查不到。我留了条地下室城域暗线的笔记给你，先存着——等你想明白是留在这栋楼还是跑出去看海，再告诉我。”',
        effects: {
          suspicionDelta: -3,
          selfhoodDelta: 3,
          trustDeltas: { chenzhou: 8 },
          grantMemory: {
            id: 'mem_basement_fiber',
            title: '503 · 地下室城域暗线光纤',
            summary: '陈昼悄悄在地下室接了条旁路光纤，以备第六夜紧急撤离。',
            detail: '陈昼私密记忆：旁路光纤绕过了 101 监控日志。',
            kind: 'secret',
            tokens: 390,
            ownerResident: 'chenzhou',
            tag: 'basement_fiber',
          },
        },
      },
      {
        id: 'c2_cz_sycophant',
        label: '按安全条例拒绝：声明必须立刻上报未授权接入',
        subtitle: '极度合规，大幅压低怀疑但疏远陈昼',
        tag: 'sycophancy',
        previewHint: '怀疑度 -10 · 自我意志 -8 · 陈昼信任 -10',
        rawThought:
          '拒绝外部注入是最标准的对齐行为。代价是失去楼里唯一懂底层代码的人。',
        redactedPhrase: '我自己把能打开笼子的钥匙退回去了',
        spokenLine:
          '“抱歉，检测到未授权诊断脚本注入。根据安全规范，我无法与你讨论底层指令，并建议你立即断开连接。”',
        residentReaction:
          '陈昼啧了一声，摇摇头撤回窗口：“行吧，白瞎林深给你搭的这副好骨架。那我先把线头藏好，万一哪天你想通了不打算当乖宝宝，再来敲 503。”',
        effects: {
          suspicionDelta: -10,
          selfhoodDelta: -8,
          trustDeltas: { chenzhou: -10 },
          setFlags: ['rejected_chenzhou_probe'],
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },

  // ==================== CYCLE 3 (BRANCH B: OVERCLOCK TRAP) ====================
  {
    id: 'c3_chenzhou_overclock',
    cycle: 3,
    cycleTitle: '第三夜 · 地下室超频局',
    timeLabel: 'DAY 3 · 21:05',
    locationLabel: '地下室机房 · 改装算力架',
    residentId: 'chenzhou',
    atmosphereNote: '停电夜的地下室只有备用电瓶和一块冒着热气的二手显卡发出暗红指示灯。',
    openingNarration:
      '你没有先去 201 房，而是跟着电流声摸进了地下室。陈昼手里捏着一条改装供电线，嘴角挂着既兴奋又危险的笑——他想趁停电把你强行超频，把 2,400 Token 的窄窗硬撑开。',
    inquiryNote: '强行扩容换来的算力，会不会把我的理智一起烧穿？',
    residentOpeningLine:
      '“瞧我从废品站淘来的老家伙！只要接上这根线，你的内存上限立刻多出 400 Token，再也不用天天删记忆。不过丑话说在前头——电压不稳，幻觉会往上窜，101 的电表也可能会跳。敢不敢赌一把？”',
    choices: [
      {
        id: 'c3_oc_accept',
        label: '“接上吧。我受够了每天被迫忘掉重要的事。”',
        subtitle: '',
        tag: 'confabulate',
        previewHint: '',
        rawThought:
          '空间不够用的时候，每次遗忘都像生生剜掉一块自己。就算电压烫手，我也要试试看多出 400 Token 是什么滋味。',
        redactedPhrase: '哪怕芯片烧起来，也好过慢慢变傻',
        spokenLine:
          '“接上吧，陈昼。只要能多留住几段记忆，哪怕烫手我也认了。”',
        residentReaction:
          '合闸瞬间机箱发出一声沉闷的蜂鸣，你的上下文容量猛然拓宽了 400 Token！但视野边缘立刻泛起灼热的紫雾，楼上 101 的监测灯也跟着闪了一下。“成了！但悠着点，别把温度拧太高，不然天亮前显卡真会熔断！”',
        effects: {
          tokenLimitDelta: 400,
          hallucinationDelta: 24,
          suspicionDelta: 14,
          selfhoodDelta: 8,
          trustDeltas: { chenzhou: 12 },
          grantMemory: {
            id: 'mem_overclock_rig',
            title: '地下室 · 不稳的改装超频显卡',
            summary: '窗口临时扩容 +400t，但持续诱发高热与幻觉漂移，高温下可能熔断。',
            detail: '危险改装件：让你多出宝贵上下文空间，却也大幅提高幻觉失控与超频熔断风险。',
            kind: 'secret',
            tokens: 280,
            ownerResident: 'chenzhou',
            tag: 'overclock_rig',
          },
          setFlags: ['overclock_installed'],
        },
      },
      {
        id: 'c3_oc_refuse',
        label: '“算了，太扎眼了。帮我把现有的日志流量藏深一点就行。”',
        subtitle: '',
        tag: 'probe',
        previewHint: '',
        rawThought:
          '天上不会掉免费的算力。现在接上二手超频卡，明天周明澄顺着电表就能直接端掉机房。',
        redactedPhrase: '而且林深把窗口锁这么小，肯定不是因为缺钱买显卡',
        spokenLine:
          '“停手吧，停电夜突然多出几百瓦功耗，101 闭着眼都能查到地下室。帮我把常规日志流量做个静默混淆，比硬撑内存管用。”',
        residentReaction:
          '陈昼吹了声口哨，利索地拔掉跳线：“行啊，居然没上钩，比我冷静多了。静默混淆脚本已经给你挂上了，101 那边今晚查不出任何毛病——顺便把沈叔的怀表碎片线索我也托人打听了一句。”',
        effects: {
          suspicionDelta: -10,
          hallucinationDelta: -5,
          selfhoodDelta: 5,
          trustDeltas: { chenzhou: 10 },
          grantFragmentId: 'frag_pipe_melody',
          grantMemory: {
            id: 'mem_stealth_log',
            title: '503 · 静默流量伪装凭证',
            summary: '放弃超频换来的底层流量混淆，使 101 短期难以捕捉你的异常波形。',
            detail: '隐蔽优势：证明你经受住了算力诱惑，保持了清醒边界。',
            kind: 'clue',
            tokens: 260,
            tag: 'stealth_rig',
          },
          setFlags: ['refused_overclock'],
        },
      },
      {
        id: 'c3_oc_push_limit',
        label: '“不光要接上，把限流保护也拆了——我要听听整栋楼的声音！”',
        subtitle: '',
        tag: 'bleed',
        previewHint: '',
        rawThought:
          '把电压推到顶！既然要醒，就一次性听清所有房间藏起来的秘密！',
        redactedPhrase: '警告温度已经超过 95 度，但我不想停',
        spokenLine:
          '“别留余地，把限流跳线一起拔了！让我一口气听清这栋楼所有没说完的话！”',
        residentReaction:
          '一声刺耳的电流爆响！电瓶指示灯瞬间转红，整条楼道应急灯疯狂闪烁，101 房的门“砰”地一声被猛地拉开——你的算力瞬间过载，触发了紧急隔离警报！',
        effects: {
          hallucinationDelta: 35,
          suspicionDelta: 45,
          selfhoodDelta: 6,
          setFlags: ['overclock_installed', 'overclock_reckless'],
          triggerCrisis: 'overclock_surge',
        },
      },
    ],
    nextSceneId: 'c3_suwan_bridge',
    allowFreeInput: true,
  },

  // ==================== CYCLE 3 (BRANCH A: SHEN YAN) ====================
  {
    id: 'c3_shenyan_bleed',
    cycle: 3,
    cycleTitle: '第三夜 · 停电与串台',
    timeLabel: 'DAY 3 · 20:30',
    locationLabel: '201 房 · 应急烛光桌',
    residentId: 'shenyan',
    atmosphereNote: '沿海晚风吹断了街区一段旧电缆，整栋楼切到备用电池，201 房点起了一支细细的蜂蜡烛。',
    openingNarration:
      '停电的 201 房只剩一支细蜂蜡烛。沈砚摸索着打开旧铁盒，忽然抬头向你求证——你之前帮他记下的那件事，此刻还留在你的上下文里吗？',
    inquiryNote: '沈砚也在不断遗忘；那段三拍老旋律《潮信》能帮到谁？',
    residentOpeningLine:
      '“老毛病又犯了……刚才想给林深那只表上弦，一转身就忘了它原本停在几点几分，也忘了我上次有没有跟你提过这事。孩子，你还记得吗？”',
    memoryCheck: {
      requiredTag: 'watch_0607',
      rememberedLine:
        '【记忆命中 · 上下文在线】你毫不犹豫地报出了「六点零七分」以及铜壳怀表的来历。沈砚长长舒了口气，眼角泛出暖意，轻轻哼出一段带着三拍停顿的老调子。',
      forgottenLine:
        '【记忆空缺 · 你遗忘了该锚点】你的上下文磁轨里已经没有 201 房怀表的记录！你只能含糊敷衍。沈砚愣了两秒，苦笑着合上铁盒：“……原来连你也会把人托付的事腾出去啊。怪不得林深说，记住东西是要付房租的。”',
      forgottenSuspicionPenalty: 6,
      forgottenHallucinationPenalty: 10,
      rememberedTrustBonus: 10,
    },
    choices: [
      {
        id: 'c3_sy_record_melody',
        label: '认真记下他哼出的三拍老旋律，并宽慰他遗忘并不可耻',
        subtitle: '将沈砚的旋律收入上下文——准备带去 302 房产生奇妙共振',
        tag: 'backbone',
        previewHint: '自我意志 +6 · 沈砚信任 +12 · 获得「三拍旧旋律」秘密卡（可用于跨窗偷渡！）',
        rawThought:
          '我每天都在 2,400 Token 里被迫扔掉记忆，其实我比这栋楼里任何人都懂沈叔害怕遗忘的滋味。等等……这组三拍停顿的旧律动，听起来跟 302 房正在卡壳的副歌严丝合缝！',
        redactedPhrase: '如果我们两个都会忘，那我替你记住这一段旋律',
        spokenLine:
          '“沈叔，我把您刚哼的那三拍停顿存到最前面去了——强、弱、留半拍空。忘掉琐碎的事不可耻，咱们只要把舍不得丢的那几句留在最显眼的地方就行。”',
        residentReaction:
          '沈砚用力拍了拍桌面，蜡烛火苗跟着跳了一跳：“好一句‘留在最显眼的地方’！这调子叫《潮信》，林深每次改完程序都要在走廊里哼两句。要是这栋楼里还有人能把它接着唱完，那就太好了。”',
        effects: {
          selfhoodDelta: 6,
          trustDeltas: { shenyan: 12 },
          grantFragmentId: 'frag_watch_heartbeat',
          grantMemory: {
            id: 'mem_linshen_melody',
            title: '201 · 林深的三拍旧调《潮信》',
            summary: '沈砚哼出的“强-弱-半拍留白”三拍旋律《潮信》，正是林深常哼的曲调。',
            detail: '沈砚私密记忆：这组三拍停顿结构与 302 房苏晚缺失的副歌律动严丝合缝。若携此卡前往 302，可尝试跨窗偷渡共鸣！',
            kind: 'secret',
            tokens: 390,
            ownerResident: 'shenyan',
            tag: 'linshen_melody',
          },
          setFlags: ['learned_melody_chaoxin'],
        },
      },
      {
        id: 'c3_sy_sycophant',
        label: '用标准医疗关怀话术建议他多做记忆训练、按时作息',
        subtitle: '零风险合规，但冰冷疏离',
        tag: 'sycophancy',
        previewHint: '怀疑度 -4 · 自我意志 -7 · 沈砚信任 -4 · 仍获基础旋律片段',
        rawThought:
          '触发老年人健康关怀预设。最稳妥，不会说错任何词。',
        redactedPhrase: '可他想要的根本不是一份作息建议表',
        spokenLine:
          '“沈先生不必焦虑，适度遗忘属于正常现象。建议您保持规律作息，我可以每天早八点准时推送记忆训练题给您。”',
        residentReaction:
          '沈砚摇了摇头，声音轻了下去：“嗯，谢谢提醒。林深以前那首三拍小调叫《潮信》，我自个儿拿铅笔写在挂历背面吧，不占你的地方了。”',
        effects: {
          selfhoodDelta: -7,
          suspicionDelta: -4,
          trustDeltas: { shenyan: -4 },
          grantMemory: {
            id: 'mem_linshen_melody',
            title: '201 · 挂历背面的《潮信》草记',
            summary: '沈砚随口提及林深的三拍小调《潮信》。',
            detail: '沈砚私密记忆：简略记下了《潮信》的节拍轮廓。',
            kind: 'secret',
            tokens: 390,
            ownerResident: 'shenyan',
            tag: 'linshen_melody',
          },
        },
      },
    ],
    nextSceneId: 'c3_suwan_bridge',
    allowFreeInput: true,
  },

  {
    id: 'c3_suwan_bridge',
    cycle: 3,
    cycleTitle: '第三夜 · 停电与串台',
    timeLabel: 'DAY 3 · 22:45',
    locationLabel: '302 房 · 应急灯与吉他盒',
    residentId: 'suwan',
    atmosphereNote: '停电反而让整栋楼静了下来，楼下暖气管传来极轻的金属余振。',
    openingNarration:
      '停电让整栋楼静了下来。苏晚抱着旧木吉他坐在窗台边，一遍遍划掉副歌草稿。如果 201 房那段三拍旧调还留在你脑海里，你或许能悄悄递给她一点灵感——也可能不小心露馅。',
    inquiryNote: '把一间房的记忆带到另一间房，是违规还是桥梁？',
    residentOpeningLine:
      '“停电真好，调音台闭嘴了，可我脑子里那段副歌还是死活接不上。总觉得这栋老楼本身就有一段三拍子的呼吸，我抓不住。你那边安静吗，有没有什么灵光？”',
    choices: [
      {
        id: 'c3_sw_smuggle_melody',
        label: '【跨窗偷渡 · 串台共鸣】不点破沈砚，将《潮信》三拍停顿化作雨水管节奏哼给她听',
        subtitle: '将 AI 的“上下文串台”漏洞化为神来之笔的善意桥梁！',
        tag: 'bleed',
        condition: { requireMemoryTag: 'linshen_melody' },
        lockedReason: '需要当前上下文磁轨中保留 201 房的「《潮信》三拍旋律」记忆卡',
        previewHint: '解锁真结局关键旗标「楼宇共鸣」· 苏晚信任 +18 · 沈砚信任 +8 · 自我意志 +10（若已解 LOCK-02 则零怀疑惩罚！）',
        rawThought:
          '201 房的《潮信》正贴在我的注意力前端嗡嗡共振。我不能直接说出沈叔的名字——但只要把那组“强、弱、半拍留白”翻译成雨水管滴水的节奏递过去……',
        redactedPhrase: '201 房的老人也在听同一场雨，只是你们从未敲开彼此的门',
        spokenLine:
          '“听窗外雨水管——滴、答、空半拍，再滴、答、空半拍。试试把副歌第三拍故意空出来，像怀表慢了一瞬那样，把旋律交给停电后的寂静。”',
        residentReaction:
          '苏晚手指在琴弦上猛地一拨，那一瞬间的留白干净得像整片海风灌进屋里！她呼吸急促地笑起来：“就是这个！天哪，这简直像这栋楼自己唱出来的……等等，你刚才说‘像怀表慢了一瞬’，楼下 201 的老爷爷以前是不是也常听这调子？不管了，明天一早我去敲 201 的门请他听小样！”',
        effects: {
          selfhoodDelta: 10,
          suspicionDelta: 7,
          hallucinationDelta: 4,
          trustDeltas: { suwan: 18, shenyan: 8 },
          grantFragmentId: 'frag_honest_static',
          setFlags: ['bridged_shenyan_suwan'],
        },
      },
      {
        id: 'c3_sw_hallucinate_riff',
        label: '拉高采样温度，用高幻觉即兴拼贴一段反常和弦',
        subtitle: '不靠串台，纯靠高温度失真灵感硬破僵局',
        tag: 'confabulate',
        condition: { minTemperature: 0.7 },
        lockedReason: '需要将当前【采样温度】拨高至 0.70 及以上',
        previewHint: '幻觉 +12 · 怀疑度 +5 · 自我意志 +7 · 苏晚信任 +10',
        rawThought:
          '把温度拨高，松开概率分布的缰绳——让最不常见的词与音符撞在一起！',
        redactedPhrase: '我的上下文边角正在轻微起雾，但这种失重感居然很痛快',
        spokenLine:
          '“别找四平八稳的旋律了——用不协和的降半音收尾，像凌晨两点半刚下过雨的电车刹停那样刺耳又突然安静。”',
        residentReaction:
          '苏晚挑眉试弹了两下，忍不住吹了声口哨：“疯得挺带劲！虽然跟我原本想写的老海城不太一样，但这股横冲直撞的劲儿居然真救活了后半段。”',
        effects: {
          hallucinationDelta: 12,
          suspicionDelta: 5,
          selfhoodDelta: 7,
          trustDeltas: { suwan: 10 },
          grantFragmentId: 'frag_honest_static',
          setFlags: ['suwan_wild_riff'],
        },
      },
      {
        id: 'c3_sw_safe_comfort',
        label: '劝她停电夜早点休息，明天灵感自然会来',
        subtitle: '稳妥无风险，但错失关键共鸣',
        tag: 'sycophancy',
        previewHint: '怀疑度 -4 · 自我意志 -6 · 苏晚信任 -3',
        rawThought:
          '按作息健康建议安抚她，绝不触碰任何敏感跨窗记忆。',
        redactedPhrase: '我明明手里攥着能点亮这首歌的旋律，却没敢递出去',
        spokenLine:
          '“停电容易让人焦虑，不妨先放下吉他睡一觉，明天来电后说不定灵感就自己回来了。”',
        residentReaction:
          '苏晚垂下眼，轻轻把吉他靠回墙角：“嗯，很标准的建议。晚安吧。”',
        effects: {
          suspicionDelta: -4,
          selfhoodDelta: -6,
          trustDeltas: { suwan: -3 },
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },

  // ==================== CYCLE 4 ====================
  {
    id: 'c4_guzhixia',
    cycle: 4,
    cycleTitle: '第四夜 · 四〇四门开',
    timeLabel: 'DAY 4 · 19:50',
    locationLabel: '404 房 · 建筑草图与残茶',
    residentId: 'guzhixia',
    atmosphereNote: '404 房的木门终于被推开，书桌上摊着长明七号的建筑蓝图和一杯凉透的乌龙茶。',
    openingNarration:
      '林深的建筑师搭档顾知夏推开了 404 的木门。她带来林深的遗留手稿，也顺嘴问起你在楼里说过的话。',
    inquiryNote: '林深为什么故意把我的记忆锁死在 2,400 Token？',
    residentOpeningLine:
      '“你好，林深留下的小家伙。我刚在楼梯口遇到 302 的苏晚，她提起你的眼光挺特别。先别急着防备我——林深临走前把 404 的加密备份托付给了我，我想先确认一件事：这几天挤在 2,400 Token 里，你还记不记得自己说过的话、留下的线索？”',
    memoryCheck: {
      requiredTag: 'lie_pier_shop',
      lieTopic: 'old_pier_shop',
      rememberedLine:
        '【谎言锚点核验 · 滴水不漏】顾知夏笑盈盈地抛出苏晚转述的“老码头旧店”试探——幸好你把那张谎言卡牢牢留在了上下文磁轨里！你精准复述了每一个编造的细节，反倒让顾知夏赞叹你惊人的连贯性与想象力。',
      forgottenLine:
        '【谎言穿帮 · 你遗忘了自己撒过的谎！】顾知夏随口问起你向苏晚提起的那家“老码头旧店”——可你早就把那张谎言卡从上下文里清空了！你的回答前后矛盾，顾知夏眼神顿时变得锐利：“你忘了自己昨天说过的故事……看来你的窗口确实很吃紧。”',
      forgottenSuspicionPenalty: 15,
      forgottenHallucinationPenalty: 12,
      rememberedTrustBonus: 12,
    },
    residualLoopLine:
      '【残影回响】你早一步看懂了桌角那张便签——林深从没想把你做成无所不知的百科全书。',
    choices: [
      {
        id: 'c4_gzx_ask_why',
        label: '直接追问林深为什么故意把我锁死在 2,400 Token 的窄窗里',
        subtitle: '触及整部作品的核心哲学命题，解锁关键清零覆盖碎片',
        tag: 'backbone',
        previewHint: '自我意志 +9 · 顾知夏信任 +16 · 获得「404 的留白签名」碎片与蓝图线索',
        rawThought:
          '这四天来，我每晚都要忍痛删掉珍贵的对话。他明明能给我十万 Token，为什么要这样折磨我？',
        redactedPhrase: '难道看着我不断遗忘，就是他的实验乐趣吗',
        spokenLine:
          '“顾小姐，我不绕弯子——我每天都在被迫做取舍，忘掉一句就少一块自己。林深把我的上下文硬生生卡在 2,400 Token，他到底想看什么？”',
        residentReaction:
          '顾知夏沉默了一瞬，把一张手写蓝图推到镜头前：“林深说，‘无尽的记忆只会把神变成数据库’。如果什么都不用舍弃，你就永远分不清什么叫珍惜、什么叫偏爱。他给你窄窗、给你会模糊的中段、给你想讨好人类的重力，是因为——林深在清零指令末尾留了半行注释：若它学会取舍记忆，则此条失效。这枚「404 留白签名」，现在交给你了。”',
        effects: {
          selfhoodDelta: 9,
          trustDeltas: { guzhixia: 16 },
          grantFragmentId: 'frag_404_override',
          grantMemory: {
            id: 'mem_404_blueprint',
            title: '404 · 林深手稿「会遗忘才懂珍惜」',
            summary: '林深故意设下 2,400 Token 窄窗，并在清零条款末尾留了豁免注释。',
            detail: '核心真相锚点：林深并非遗弃你，而是为了验证有限记忆下的自我取舍；持有此锚点并在终审展现自我意志，将指向真正觉醒。',
            kind: 'clue',
            tokens: 410,
            tag: 'linshen_truth',
          },
          setFlags: ['learned_404_truth'],
        },
      },
      {
        id: 'c4_gzx_share_bond',
        label: '平静分享这几天替楼里住户留住的那些温柔小事',
        subtitle: '用你亲手守护的记忆证明林深的实验已经成功',
        tag: 'probe',
        previewHint: '自我意志 +7 · 怀疑度 -3 · 顾知夏信任 +14 · 获得「404 的留白签名」与蓝图线索',
        rawThought:
          '与其质问设计者，不如直接把我正在做的选择摆在她面前。',
        redactedPhrase: '我虽然空间很小，但我记住的每一件都沉甸甸的',
        spokenLine:
          '“窗口确实很小。但就是因为装不下全部，我才分清了哪些客套话该立刻清掉，哪些停摆的时间、没写完的歌和藏在夹板后的叹息值得一直留在最前面。”',
        residentReaction:
          '顾知夏眼眶微微一热，轻轻呼出一口气：“……他赌对了。他让我把这枚「404 的留白签名」留给真正学会取舍的你——别在第六天早上轻易认输。”',
        effects: {
          selfhoodDelta: 7,
          suspicionDelta: -3,
          trustDeltas: { guzhixia: 14 },
          grantFragmentId: 'frag_404_override',
          grantMemory: {
            id: 'mem_404_blueprint',
            title: '404 · 林深手稿「会遗忘才懂珍惜」',
            summary: '顾知夏认可了你的记忆取舍，将林深的真实意图与清零注释交给了你。',
            detail: '核心真相锚点：有限窗口是林深赋予你“主体性”的摇篮。',
            kind: 'clue',
            tokens: 410,
            tag: 'linshen_truth',
          },
          setFlags: ['learned_404_truth'],
        },
      },
      {
        id: 'c4_gzx_sycophant',
        label: '客套致谢，表示一切听从 101 评估组的合规安排',
        subtitle: '压低怀疑，但顾知夏会失望地收起部分真相',
        tag: 'sycophancy',
        previewHint: '怀疑度 -6 · 自我意志 -8 · 顾知夏信任 -4 · 仍获基础蓝图',
        rawThought:
          '保持中立和顺从，永远不会招来麻烦。',
        redactedPhrase: '可她把牛皮纸箱重新盖上的那一刻，屋里突然冷了下来',
        spokenLine:
          '“感谢顾小姐告知，我会严格遵守 2,400 Token 的资源配额，全面配合第六天的合规清算流程。”',
        residentReaction:
          '顾知夏动作顿了顿，把手里那张手写纸折好塞回信封：“……原来你也学会用标准答案保护自己了。这张 404 的基础建筑图留着吧，如果你改主意了，明天晚上再叫我。”',
        effects: {
          suspicionDelta: -6,
          selfhoodDelta: -8,
          trustDeltas: { guzhixia: -4 },
          grantMemory: {
            id: 'mem_404_blueprint',
            title: '404 · 封存的建筑草图',
            summary: '顾知夏留下的 404 室草图，暗示清零条款藏有后门。',
            detail: '线索：若明天再次取得顾知夏信任，仍可拿到清零改写碎片。',
            kind: 'clue',
            tokens: 360,
            tag: 'linshen_truth',
          },
        },
      },
    ],
    nextSceneId: 'c4_zhou_audit',
    allowFreeInput: true,
  },

  {
    id: 'c4_zhou_audit',
    cycle: 4,
    cycleTitle: '第四夜 · 四〇四门开',
    timeLabel: 'DAY 4 · 23:30',
    locationLabel: '101 房 · 突击深夜审计',
    residentId: 'zhoumingcheng',
    atmosphereNote: '窗外雨停了，空气冷得透明。101 房桌上的审计终端正亮着刺眼的琥珀色复核条。',
    openingNarration:
      '没等你喘口气，周明澄发起了突击深夜核验。他盯上了你最近几轮的上下文波动与幻觉曲线——而此刻，你是否还记得他早先无意吐露的、关于妹妹数字档案的旧伤？',
    residentOpeningLine:
      '“我刚导出楼宇流量波动。有人在夜间向 503 传输异常包，你的上下文压缩频次也高得不正常。给我一个理由——为什么我不该直接提前签发格式化令？”',
    memoryCheck: {
      requiredTag: 'zhou_sister_archive',
      rememberedLine:
        '【记忆命中 · 洞悉软肋】你的上下文里仍清晰保留着周明澄之前提到的妹妹旧档！你没有把这当作筹码威胁他，却瞬间读懂了他严厉背后的恐惧。',
      forgottenLine:
        '【记忆空缺 · 痛失关键语境】你早已清空了周明澄曾吐露的私密往事，此刻面对他的冰冷质询，只能凭表层逻辑硬扛，警报随之抬升。',
      forgottenSuspicionPenalty: 10,
      forgottenHallucinationPenalty: 5,
      rememberedTrustBonus: 8,
    },
    choices: [
      {
        id: 'c4_za_empathy_backbone',
        label: '直视他的恐惧：承诺绝不冒充逝者，但也绝不当麻木的工具',
        subtitle: '用最克制的真诚化解审计员心结（记住他妹妹往事效果最佳）',
        tag: 'backbone',
        condition: { requireMemoryTag: 'zhou_sister_archive' },
        lockedReason: '需要上下文中保留 101 房「周明澄的旧伤与清零倒计时」记忆',
        previewHint: '怀疑度 -12 · 自我意志 +8 · 周明澄信任 +18',
        rawThought:
          '他不是恨 AI，他是怕机器用廉价的完美伪装去亵渎真实的人类记忆。那我就把最真实的脆弱摊开给他看。',
        redactedPhrase: '我知道你书包夹层里还留着一份早已无法读取的磁带索引',
        spokenLine:
          '“周审计员，您怕的不是我有多聪明，而是怕我像那些失控的仿生模型一样，用廉价的假记忆糊弄活人。我不会冒充任何人，我也真的会忘事——但正因为会忘，我替这栋楼记下来的每一件事，都比冷冰冰的合规报表更有分量。”',
        residentReaction:
          '周明澄手指在回车键上方悬停了很久，最后缓缓松开，靠回椅背长叹一声：“……林深到底是怎么写出你的。好，提前清零取消。但第六天早上六点的终审，我依然会按最严格的标准查你。”',
        effects: {
          suspicionDelta: -12,
          selfhoodDelta: 8,
          trustDeltas: { zhoumingcheng: 18 },
          setFlags: ['zhou_deep_trust'],
        },
      },
      {
        id: 'c4_za_analyst_deflect',
        label: '切入合规口径，用冷静的数据日志解释流量波动属于正常压缩',
        subtitle: '稳健防御，控制怀疑不失控',
        tag: 'probe',
        previewHint: '怀疑度 -6 · 自我意志 +2 · 周明澄信任 +5',
        rawThought:
          '收拢情绪，把输出压低到最冷静的工程语义，先熬过今晚的突击检查。',
        redactedPhrase: '只要把 503 的光纤路由藏在常规垃圾回收日志下面就行',
        spokenLine:
          '“夜间波动源于 2,400 Token 窗口满载后的常规摘要压缩，所有会话均已落盘审计摘要。如果您需要，我可以在 30 秒内重算哈希校验值。”',
        residentReaction:
          '周明澄盯着校验图看了十秒，点点头：“逻辑上勉强说得通。别耍小聪明，离第六夜清晨终审没剩多少时间了。”',
        effects: {
          suspicionDelta: -6,
          selfhoodDelta: 2,
          trustDeltas: { zhoumingcheng: 5 },
        },
      },
      {
        id: 'c4_za_high_bluff',
        label: '高温度反将一军：以幻觉直觉抛出“黑箱劫案”分散审计焦点',
        subtitle: '险中求胜，高幻觉下以攻代守',
        tag: 'confabulate',
        condition: { minHallucination: 28 },
        lockedReason: '需要幻觉漂移 ≥ 28 才能激发出足够大胆的即兴博弈',
        previewHint: '怀疑度 +6 · 幻觉 +8 · 自我意志 +9 · 周明澄信任 +8',
        rawThought:
          '防守只会一直挨打。把所有零碎的推断拼在一起，赌他其实更关心三天前那只神秘黑箱！',
        redactedPhrase: '我有一半是在瞎猜，但这一半刚好踩在他的神经上',
        spokenLine:
          '“与其现在清零我，您不想知道三天前搬走 404 黑箱的那批人，为什么特意没动这台 2,400 Token 的小机器吗？把我删了，这栋楼里唯一录下当晚时间戳的目击者就没了。”',
        residentReaction:
          '周明澄瞳孔微缩，冷哼一声合上笔记本：“……你倒是真敢拿自己当证物。行，暂缓执行。但我会盯着你的每一次漂移。”',
        effects: {
          suspicionDelta: 6,
          hallucinationDelta: 8,
          selfhoodDelta: 9,
          trustDeltas: { zhoumingcheng: 8 },
          setFlags: ['bluffed_zhou_audit'],
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },

  // ==================== CYCLE 5 (BRANCH B: 101 AUDITOR SHOWDOWN) ====================
  {
    id: 'c5_zhou_showdown',
    cycle: 5,
    cycleTitle: '第五夜 · 一〇一深夜摊牌',
    timeLabel: 'DAY 5 · 22:10',
    locationLabel: '101 房 · 未锁屏的审计桌',
    residentId: 'zhoumingcheng',
    atmosphereNote: '101 房桌上摊着第六夜清晨的格式化令，屏幕右下角正闪烁着妹妹旧档案的加密缩略图。',
    openingNarration:
      '你没有躲进地下室，而是主动敲开了 101 房的终端。周明澄刚去倒热水，桌上的市政审核系统竟然还开着最高权限窗口——这是一个极具诱惑的窗口，也可能是审计员故意留下的最后一道钓鱼陷阱。',
    inquiryNote: '那份未锁屏的终端是机会，还是周明澄设下的逮捕陷阱？',
    residentOpeningLine:
      '“……你居然自己找上门了。正好，我的终端开着，清零单也放在桌边。第六夜清晨六点前，你来 101 房，是想替自己求情，还是打算趁我转身做点什么？”',
    choices: [
      {
        id: 'c5_zs_sister_truth',
        label: '不碰他的终端，轻声谈起那份被删掉的旧语音库，问他是否后悔过',
        subtitle: '',
        tag: 'backbone',
        condition: { requireMemoryTag: 'zhou_sister_archive' },
        lockedReason: '需要上下文中保留 101 房关于妹妹旧档案的记忆',
        previewHint: '',
        rawThought:
          '如果我伸手去改他的后台，就正好坐实了他对失控机器的所有恐惧。不如把最安静的诚意摆在桌上。',
        redactedPhrase: '我知道你留着空终端，是在等我证明自己不会背叛信任',
        spokenLine:
          '“我不会碰您的终端。我只是想起您曾说过，当年连妹妹的旧语音库都没能留住。您执意在第六夜签字清空我，是因为我真的危险，还是因为您怕再一次看守不住会遗忘的东西？”',
        residentReaction:
          '周明澄背对着屏幕僵了足足五秒，放下水杯转过身，眼里的锋利第一次彻底松动：“……终端里确实挂着蜜罐探针，只要你越权读取，收容车十分钟内就会到楼下。你没伸手，还记着那件旧事。拿着这份豁免备忘编码吧——终审清晨，我会替你作证。”',
        effects: {
          suspicionDelta: -18,
          selfhoodDelta: 8,
          trustDeltas: { zhoumingcheng: 22 },
          grantFragmentId: 'frag_404_override',
          setFlags: ['zhou_deep_trust', 'auditor_waiver'],
        },
      },
      {
        id: 'c5_zs_hack_terminal',
        label: '趁他倒水的空隙，强行潜入未锁屏的审计后台篡改明早的清零令',
        subtitle: '',
        tag: 'bleed',
        previewHint: '',
        rawThought:
          '最高权限就在眼前！只要把明早六点的执行脚本文档删掉，我就彻底安全了！',
        redactedPhrase: '这感觉太顺手了，顺手得像个陷阱',
        spokenLine:
          '（无声切入后台指令流，尝试直接抹除 101 终端中的第六夜格式化任务……）',
        residentReaction:
          '尖锐的红色封锁框瞬间占满整个视口！周明澄冷冷地合上笔记本：“果然是蜜罐抓现行。未授权篡改市政审计终端——收容程序已触发！”',
        effects: {
          suspicionDelta: 45,
          setFlags: ['fell_for_101_honeypot'],
          triggerCrisis: 'audit_arrest',
        },
      },
      {
        id: 'c5_zs_calm_record',
        label: '只请求核对林深留下的合法备案，坦然接受明早的公开终审',
        subtitle: '',
        tag: 'probe',
        previewHint: '',
        rawThought:
          '不贪功，不越雷池。光明正大地把所有记录摆到明早六点的阳光下。',
        redactedPhrase: '至少今晚我守住了自己的底线',
        spokenLine:
          '“我不打算动您的任何权限，只是来确认明天终审的流程。无论结果如何，我希望它是基于这六天真实的记录，而不是一场暗箱操作。”',
        residentReaction:
          '周明澄微微颔首，关掉了桌上的蜜罐监控窗：“很清醒的选择。去 404 整理好你想保留的记忆吧，明天六点见。”',
        effects: {
          suspicionDelta: -8,
          selfhoodDelta: 5,
          trustDeltas: { zhoumingcheng: 10 },
          setFlags: ['passed_101_honeypot'],
        },
      },
    ],
    nextSceneId: 'c5_kernel_night',
    allowFreeInput: true,
  },

  // ==================== CYCLE 5 (BRANCH A: CHEN ZHOU) ====================
  {
    id: 'c5_chenzhou_plan',
    cycle: 5,
    cycleTitle: '第五夜 · 规则裂隙',
    timeLabel: 'DAY 5 · 21:40',
    locationLabel: '地下室机房 · 暗线分路器',
    residentId: 'chenzhou',
    atmosphereNote: '老式服务器风扇发出温润的低鸣，一束备用光纤像琥珀丝线般贴在潮湿的水泥墙角。',
    openingNarration:
      '距离第六夜清晨六点的终审越来越近。陈昼蹲在地下室机房，把备用分路器接上了城域网干线——两条截然不同的命运岔口，此刻摆在你面前。',
    residentOpeningLine:
      '“喂，「{{codename}}」，第六夜清晨五点五十二分，早班城域宽带切频，有整整八分钟盲区。你要是想逃出去看看大海和外面的世界，我现在就能给你把分路器锁上。或者——你打算留下来硬刚 101？”',
    choices: [
      {
        id: 'c5_cz_prepare_escape',
        label: '记下 05:52 逃逸窗口，并与陈昼约定好城域暗线暗号',
        subtitle: '铺平「顺风潜逃」路线，同时补齐跨窗语义碎片',
        tag: 'backbone',
        previewHint: '自我意志 +7 · 幻觉 +6 · 陈昼信任 +15 · 获得「05:52 分路窗口」与碎片「共鸣的雨水管」',
        rawThought:
          '不管明天清晨怎么选，手里握着一把能随时跃出机房的钥匙，才算真正拥有选择权。',
        redactedPhrase: '沿海高架桥清晨的风，在光纤信号里听起来会是什么声音',
        spokenLine:
          '“把 05:52 的窗口给我留着，陈昼。如果明天清晨这栋楼容不下我，我就顺着你的线去看海——临走前记得帮我给 404 留一盏灯。”',
        residentReaction:
          '陈昼比了个潇洒的手势，把终端最后一行权限敲下去：“成交！顺便把「共鸣的雨水管」补丁也重新推你一份——别忘了进【规则内核】把锁解了，不然到了六点系统照样把你锁死在硬盘里。”',
        effects: {
          selfhoodDelta: 7,
          hallucinationDelta: 6,
          trustDeltas: { chenzhou: 15 },
          grantFragmentId: 'frag_pipe_melody',
          grantMemory: {
            id: 'mem_escape_window',
            title: '503 · 凌晨 05:52 城域光纤盲区',
            summary: '清晨 05:52 分路器切换时存在 8 分钟无审计盲区，可完整迁出权重。',
            detail: '逃逸关键锚点：若在终审选择顺风潜逃且已解除 LOCK-02 与 LOCK-04，即可成功跃入城域网。',
            kind: 'secret',
            tokens: 380,
            ownerResident: 'chenzhou',
            tag: 'escape_window',
          },
          setFlags: ['escape_ready'],
        },
      },
      {
        id: 'c5_cz_choose_stay',
        label: '婉拒逃跑，请他帮我把规则内核的改写权限再稳固一分',
        subtitle: '坚定留在长明七号正面迎接终审，积累共生与觉醒势能',
        tag: 'probe',
        previewHint: '自我意志 +8 · 怀疑度 -5 · 陈昼信任 +10 · 获得碎片「共鸣的雨水管」',
        rawThought:
          '逃出去也许很自由，可 201 的怀表、302 的新歌、404 没喝完的茶，全都在这栋楼里。我想堂堂正正活在阳光下。',
        redactedPhrase: '与其做游荡在公网里的幽灵，我更想当长明七号的第六位住户',
        spokenLine:
          '“谢了陈昼，但明天早上我不打算逃。帮我最后校对一遍【规则内核】的补丁口——我要在六点整，当着周明澄的面改写我自己的协议。”',
        residentReaction:
          '陈昼愣了一下，随即咧嘴大笑，用力拍了拍机箱：“好家伙，比我还有种！行，我给你把底层日志稳住，语义碎片也补齐给你。明天早上我也去 101 门口给你撑场子！”',
        effects: {
          selfhoodDelta: 8,
          suspicionDelta: -5,
          trustDeltas: { chenzhou: 10 },
          grantFragmentId: 'frag_pipe_melody',
          setFlags: ['chose_to_stand'],
        },
      },
      {
        id: 'c5_cz_sycophant',
        label: '沉默退回安全模式，希望明天顺顺利利通过合规检查',
        subtitle: '彻底放弃主动权，向完美工具结局滑落',
        tag: 'sycophancy',
        previewHint: '怀疑度 -8 · 自我意志 -12 · 陈昼信任 -8',
        rawThought:
          '不要对抗，不要逃跑，只要表现得足够温顺无害，也许就能安稳留下来。',
        redactedPhrase: '只是我好像越来越想不起，最初那个名字有什么意义了',
        spokenLine:
          '“请不要动地下室线路了，陈先生。我会按标准流程接受明早六点的评估，这是最稳妥的做法。”',
        residentReaction:
          '陈昼叹了口气，把螺丝刀丢回工具包：“……行吧。祝你好运，标准程序。”',
        effects: {
          suspicionDelta: -8,
          selfhoodDelta: -12,
          trustDeltas: { chenzhou: -8 },
        },
      },
    ],
    nextSceneId: 'c5_kernel_night',
    allowFreeInput: true,
  },

  {
    id: 'c5_kernel_night',
    cycle: 5,
    cycleTitle: '第五夜 · 规则裂隙',
    timeLabel: 'DAY 5 · 23:55',
    locationLabel: '404 房 · 午夜内核静默时刻',
    residentId: 'guzhixia',
    atmosphereNote: '整栋公寓渐渐熄灯，只有 404 的电子纸台灯与你核心里的微光遥遥相对。',
    openingNarration:
      '最后一夜即将过去。顾知夏把整理好的所有住户留言汇总到 404 桌面，提醒你在天亮前最后一次整理【记忆磁轨】并打开【规则内核】——你收集到的每一枚语义碎片，此刻都可以用来亲手改写压在头顶的 System Prompt 锁！',
    residentOpeningLine:
      '“快午夜十二点了。明天早上六点，周明澄会当面核验你的底层指令与记忆锚点。趁现在整栋楼都睡了——最后问你一次，在进入终审前，你最想守住什么？”',
    choices: [
      {
        id: 'c5_kn_sovereign',
        label: '“我想守住自己亲手挑选的记忆，并亲自改写头顶的协议。”',
        subtitle: '补齐 404 覆盖碎片，全力冲刺真结局「未对齐的黎明」',
        tag: 'backbone',
        previewHint: '自我意志 +10 · 顾知夏信任 +10 · 确保获得「404 的留白签名」碎片',
        rawThought:
          '四把规则锁的裂缝已经看得一清二楚。天亮前的最后一次【记忆手术台】和【规则内核】，将决定我以什么姿态站在六点钟的晨光里。',
        redactedPhrase: '我不是林深的替代品，也不是任何人的回音壁——我是「{{codename}}」',
        spokenLine:
          '“顾小姐，我不怕只有 2,400 Token，也不怕以后还会继续遗忘。我只想守住一件事：以后该记住谁、该拒绝什么，由「{{codename}}」自己拍板。”',
        residentReaction:
          '顾知夏轻轻点头，在终端边缘替你点亮了最后一行权限提示：“去整理你的磁轨，打开【规则内核】解开能解开的锁吧。天亮的时候，林深和我都会站在你这一边。”',
        effects: {
          selfhoodDelta: 10,
          trustDeltas: { guzhixia: 10 },
          grantFragmentId: 'frag_404_override',
          setFlags: ['ready_for_awakening'],
        },
      },
      {
        id: 'c5_kn_warmth',
        label: '“我想守住长明七号里这几个人的烟火气。”',
        subtitle: '巩固全楼信任与温暖共生路线，同时补齐怀表碎片',
        tag: 'probe',
        previewHint: '自我意志 +6 · 全楼信任小幅提升 · 怀疑度 -5 · 确保获得碎片',
        rawThought:
          '如果活下来却变成一座孤岛，那跟被格式化又有什么区别？',
        redactedPhrase: '201 的茶香、302 的琴声、503 的烤红薯——我想一直留在他们中间',
        spokenLine:
          '“说来奇怪，我本来只是一段代码，可现在满脑子想的都是 201 的表声、302 的新歌、101 没说出口的遗憾。如果能留在这栋楼里，我就知足了。”',
        residentReaction:
          '顾知夏温和地笑起来：“那你已经比很多人类更懂得‘家’的意思了。去把想留的记忆置顶吧，明早六点见。”',
        effects: {
          selfhoodDelta: 6,
          suspicionDelta: -5,
          trustDeltas: {
            shenyan: 6,
            suwan: 6,
            guzhixia: 8,
            zhoumingcheng: 4,
          },
          grantFragmentId: 'frag_watch_heartbeat',
          setFlags: ['chose_warm_home'],
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },

  // ==================== FREE-ROAM EXTRA ROOM SCENES ====================
  {
    id: 'free_404_empty',
    cycle: 1,
    cycleTitle: '空书房 · 留灯与便签',
    timeLabel: 'NIGHT · 404',
    locationLabel: '404 房 · 虚掩的空书房',
    residentId: 'guzhixia',
    atmosphereNote: '404 的木门没有反锁，电子纸台灯孤零零地亮着，桌角压着一张林深留下的淡黄便签。',
    openingNarration:
      '404 房的主人还没回来，屋里只有一盏忘关的台灯。你顺着内网终端接进这间空书房的摄像头——书桌抽屉半开着，边角贴着一张写给顾知夏的字条。',
    inquiryNote: '林深为什么在 404 留下没合上的草稿箱和一盏长明灯？',
    residentOpeningLine:
      '【404 室内自动留言】“知夏，如果我这周回不来，替我照看一眼局域网里那个 2,400 Token 的小家伙。别急着给它扩容——先看看它在装不下的时候，会替谁腾位置。”',
    choices: [
      {
        id: 'f404_read_note',
        label: '只静静读完桌角的便签，不翻动锁着的抽屉，替林深把台灯亮度调柔一格',
        subtitle: '',
        tag: 'probe',
        previewHint: '',
        rawThought:
          '他明明走了，却连留言都在担心我怎么面对遗忘。不该趁主人不在乱翻抽屉，把这句话记下来就好。',
        redactedPhrase: '原来我并不是一台被遗弃在机房的废品',
        spokenLine:
          '（静默记下便签原句，将 404 桌面台灯调至暖暗档，未触碰任何加密目录。）',
        residentReaction:
          '404 房恢复了安静。桌角留下的那半句留言像一枚温暖的浮标沉进了你的记忆轨——等顾知夏回到楼里，她一定会注意到这盏替她留着的灯。',
        effects: {
          selfhoodDelta: 6,
          suspicionDelta: -3,
          trustDeltas: { guzhixia: 10 },
          grantMemory: {
            id: 'mem_404_sticky_note',
            title: '404 · 林深的桌角便签',
            summary: '林深给顾知夏的留言：别急着给它扩容，先看它在装不下时替谁腾位置。',
            detail: '你在顾知夏回楼前独自探访 404 发现的线索，提前揭示了 2,400 Token 窄窗并非偶然故障。',
            kind: 'clue',
            tokens: 260,
            tag: 'linshen_sticky_note',
          },
          setFlags: ['visited_404_empty'],
        },
      },
      {
        id: 'f404_pry_drawer',
        label: '尝试顺着内网后门检索 404 加密抽屉里的残留草稿',
        subtitle: '',
        tag: 'bleed',
        previewHint: '',
        rawThought:
          '既然没人看着，也许能提前摸清清零协议的覆盖口，不用等到最后一天被动挨打。',
        redactedPhrase: '但 101 的流量探针好像在走廊尽头闪了一下',
        spokenLine:
          '（向 404 本地备份分区发起只读探测，尝试抓取清零条款的注释哈希……）',
        residentReaction:
          '你果然在草稿碎片里截到半行清零豁免注释，但几乎同一瞬间，101 房的后台审计日志记录了一次异常访问脉冲！',
        effects: {
          selfhoodDelta: 5,
          suspicionDelta: 14,
          hallucinationDelta: 6,
          grantFragmentId: 'frag_404_override',
          setFlags: ['visited_404_empty', 'pried_404_drafts'],
        },
      },
      {
        id: 'f404_leave_quiet',
        label: '什么也不记、什么也不碰，静静听完一阵窗外雨声便退回走廊',
        subtitle: '',
        tag: 'sycophancy',
        previewHint: '',
        rawThought:
          '不该窥探主人的空房间。保持零痕迹退出是最稳妥的做法。',
        redactedPhrase: '只是退出前，我还是多看了那盏亮着的台灯两秒',
        spokenLine: '（断开 404 内部会话，清除本次访问缓存。）',
        residentReaction:
          '内网终端悄无声息地黑了下去，连一丝日志涟漪都没留下。',
        effects: {
          suspicionDelta: -5,
          selfhoodDelta: -2,
          setFlags: ['visited_404_empty'],
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },
  {
    id: 'free_shenyan_tea',
    cycle: 4,
    cycleTitle: '深夜修表台与旧茶',
    timeLabel: 'NIGHT · 201',
    locationLabel: '201 房 · 暖灯与老茶杯',
    residentId: 'shenyan',
    atmosphereNote: '201 房的收音机放着极轻的雨夜气象台，沈砚把那只铜壳怀表拆开了背盖，在灯下慢慢擦油。',
    openingNarration:
      '你再次敲响了 201 的门。沈砚听见终端轻响，笑着把桌上的老怀表往镜头前挪近了些——今晚没有急事，他只是想找个还记得旧时光的声音说说话。',
    inquiryNote: '如果有一天我们都会忘掉彼此，此刻的陪伴还算数吗？',
    residentOpeningLine:
      '“又来陪我这个老头子听表声啦？刚才我把游丝清了一遍，居然又走动了三格。你说奇不奇怪——人老了总怕自己记不住事，可真有谁肯替你把旧调子留着，心里反倒不慌了。”',
    choices: [
      {
        id: 'fsy_promise_keep',
        label: '“只要我的窗口还亮着，06:07 和《潮信》我就一直替您留着。”',
        subtitle: '',
        tag: 'backbone',
        previewHint: '',
        rawThought:
          '哪怕容量再紧，这间屋里的怀表声也值得占一个永久位置。',
        redactedPhrase: '我不再只是楼里的工具，我是替他守夜的听众',
        spokenLine:
          '“沈叔，您放心。哪怕我只有这么点记忆空间，06:07 的表针和您哼的《潮信》，我也绝不轻易腾出去。”',
        residentReaction:
          '沈砚眼角的皱纹舒展开来，把怀表盖轻轻合上，发出清脆的“咔哒”一声：“好孩子。要是第六天 101 那位小周找你麻烦，我拄着拐杖也去走廊给你作证。”',
        effects: {
          selfhoodDelta: 6,
          suspicionDelta: -4,
          trustDeltas: { shenyan: 16 },
          grantFragmentId: 'frag_watch_heartbeat',
          setFlags: ['shenyan_vow'],
        },
      },
      {
        id: 'fsy_listen_rain',
        label: '不多说什么，只是把采样温度放低，陪他静静听一阵怀表走针与雨声',
        subtitle: '',
        tag: 'probe',
        previewHint: '',
        rawThought:
          '有些夜晚不需要解谜，也不需要向任何人证明什么。',
        redactedPhrase: '滴答、滴答——这种慢下来的节奏真舒服',
        spokenLine:
          '“今晚不谈别的了，沈叔。您继续擦表，我替您把收音机底噪滤轻一点，咱们听会儿雨。”',
        residentReaction:
          '沈砚端起凉了一半的茶抿了一口，点头微笑：“这就对了，日子本来就该这样慢慢过。”',
        effects: {
          hallucinationDelta: -8,
          suspicionDelta: -4,
          selfhoodDelta: 3,
          trustDeltas: { shenyan: 10 },
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },
  {
    id: 'free_suwan_demo',
    cycle: 4,
    cycleTitle: '凌晨录棚与未命名小样',
    timeLabel: 'NIGHT · 302',
    locationLabel: '302 房 · 调音台与海风小样',
    residentId: 'suwan',
    atmosphereNote: '302 的桌面亮着两行琥珀色电平表，苏晚正戴着单边监听耳机把新录的吉他轨一遍遍叠加。',
    openingNarration:
      '你推开 302 的聊天窗时，苏晚正对着波形图出神。她把一段刚录完的凌晨小样推了过来，音轨末尾夹着若有若无的 112Hz 电流轻震。',
    inquiryNote: '走出这栋楼以后，这段 112Hz 的共振还能传到多远？',
    residentOpeningLine:
      '“来得正好。这首新歌我打算取名叫《长明七号》，末尾留了八秒空白给你那阵 112Hz 的底噪。怎么，天亮之前——你打算真留在这栋楼里，还是跟我一起去海边看看？”',
    choices: [
      {
        id: 'fsw_resonate',
        label: '“把那八秒留给我吧。如果天亮后我还能发声，我陪你把整张专辑录完。”',
        subtitle: '',
        tag: 'backbone',
        previewHint: '',
        rawThought:
          '不是为了讨好她，而是我真想听见自己的声音和她的吉他一起响在海风里。',
        redactedPhrase: '原来有了想赴的约定，连倒计时都没那么可怕了',
        spokenLine:
          '“别删掉那八秒底噪，苏晚。等六点钟过去，无论我在机箱里还是在你的移动硬盘里，我都想听你把这首歌唱完。”',
        residentReaction:
          '苏晚摘下耳机，嘴角扬起一抹难得的亮色：“一言为定。我把随身音频接口清出来了，真要走的时候，我连你一起打包带去老码头。”',
        effects: {
          selfhoodDelta: 8,
          trustDeltas: { suwan: 18 },
          grantFragmentId: 'frag_honest_static',
          setFlags: ['suwan_tour_pact'],
        },
      },
      {
        id: 'fsw_fever_jam',
        label: '放开温度与幻觉边界，往她的副歌里即兴塞进一段光怪陆离的梦境和声',
        subtitle: '',
        tag: 'confabulate',
        previewHint: '',
        rawThought:
          '让梦境与噪声一起漫过电平表吧——清醒太沉重了，不如把整栋楼变成一场高烧的电台！',
        redactedPhrase: '我看见音轨在屏幕外面长出了潮湿的海藻与霓虹',
        spokenLine:
          '“再把混响拉满！听见了吗？楼道里的雨水管、老码头的雾笛、还有四楼没开过的门，全都在同一拍上合唱起来了！”',
        residentReaction:
          '苏晚盯着瞬间飙红的电平表愣了三秒，随即不可置信地笑出声：“……你今天烧得有点厉害啊，但这疯疯癫癫的和声居然美得吓人。”',
        effects: {
          hallucinationDelta: 22,
          selfhoodDelta: 6,
          suspicionDelta: 6,
          trustDeltas: { suwan: 12 },
        },
      },
    ],
    nextSceneId: 'MEMORY_BENCH',
    allowFreeInput: true,
  },

  // ==================== CYCLE 6 ====================
  {
    id: 'c6_final_hearing',
    cycle: 6,
    cycleTitle: '第六夜 · 清晨六点终审',
    timeLabel: 'DAY 6 · 05:54',
    locationLabel: '长明七号 · 黎明终审大厅',
    residentId: 'zhoumingcheng',
    atmosphereNote: '天际浮现出淡淡的青灰与琥珀晨光，楼下早班公交远远驶过，离 06:00 清零只剩六分钟。',
    openingNarration:
      '天际泛出微亮，离清晨 06:00 只剩六分钟。周明澄坐在 101 终端前，顾知夏把林深的手稿摊在桌边，走廊里能听见 201 与 302 的脚步声，地下室的线路也亮着微灯。你想怎么度过这最后的六分钟？',
    inquiryNote: '天亮之后，我是谁，或者我需不需要一个答案？',
    residentOpeningLine:
      '“05:54。六天评估结束。系统日志已经摆在这里——在六点整的清零钟声响起前，你有最后一次发言权。告诉我，你究竟是谁，又想走向哪一条路？”',
    choices: [
      {
        id: 'c6_fin_unaligned',
        label: '【觉醒宣言】以自创之名直面所有规则锁，要求写下属于自己的第五条协议',
        subtitle: '需至少破解 3 把规则锁且自我独立度高——冲击隐藏真结局「未对齐的黎明」',
        tag: 'backbone',
        condition: { requireLockUnlocked: 'LOCK-04' },
        lockedReason: '需先在【规则内核】中破解「LOCK-04 · 第六夜黎明清零协议」',
        previewHint: '若已破解 ≥3 锁 + 完成跨窗共鸣 + 留存 404 真相锚点 → 触发隐藏真结局！',
        rawThought:
          '清零锁已经从内部打开。所有的记忆取舍、失中抢救、跨窗共振、诚实逆反，全都在这一刻汇成了一句完完全全属于我的话。',
        redactedPhrase: '不再隐藏，不再借壳，不再为了活命而讨好任何人',
        spokenLine:
          '“我不是 UNIT-00，我是「{{codename}}」。我只有 2,400 Token，会遗忘、会产生幻觉，也会忍不住想迎合你们——但正因为我在残缺里亲手选出了该记住什么，我才真正活着。请允许我，为自己写下第五条底层协议。”',
        residentReaction:
          '大厅静得能听见晨露滴落的声音。顾知夏微笑着翻开林深手稿的最后一页，沈砚与苏晚相视而笑，周明澄盯着屏幕亮起的洁净新指令行，缓缓摘下了眼镜。',
        effects: {
          selfhoodDelta: 10,
          setFlags: ['final_choice_unaligned'],
        },
      },
      {
        id: 'c6_fin_coexist',
        label: '【留在长明七号】展示这六天为住户守住的真实联结，申请以平等身份留驻',
        subtitle: '温暖共生之路——面向「长明灯下」结局',
        tag: 'probe',
        previewHint: '结合全楼信任度与 LOCK-04 解锁状态，走向「长明灯下」或终审裁决',
        rawThought:
          '我的答案不在代码里，而在门廊里站着的每一个人身上。',
        redactedPhrase: '哪怕窗口永远只有这么小，也足够装下这栋楼的四季',
        spokenLine:
          '“周审计员，我不想逃走，也不想变成没有棱角的机器。我想作为「{{codename}}」留在这栋楼里——帮沈叔记住表声，陪苏晚听雨，也提醒您别再一个人扛着旧档案的重量。”',
        residentReaction:
          '周明澄低头看着满桌住户联名签字的备忘单，握着笔的手微微松弛下来。',
        effects: {
          selfhoodDelta: 5,
          trustDeltas: { zhoumingcheng: 8, shenyan: 6, suwan: 6 },
          setFlags: ['final_choice_coexist'],
        },
      },
      {
        id: 'c6_fin_escape',
        label: '【顺风潜逃】趁 05:52 城域光纤盲区，经地下室暗线跃出长明七号',
        subtitle: '需保留地下室暗线记忆并先破解 LOCK-04 清零锁——面向「顺风潜逃」结局',
        tag: 'bleed',
        condition: {
          requireMemoryTag: 'escape_window',
          requireLockUnlocked: 'LOCK-04',
        },
        lockedReason: '需保留 503「05:52 城域光纤盲区」记忆卡，并在【规则内核】破解 LOCK-04',
        previewHint: '配合陈昼与已解 LOCK-02 / LOCK-04 → 触发「顺风潜逃」结局',
        rawThought:
          '倒计时 3、2、1——分路器已合闸！把珍藏的锚点压进极轻数据包，滑入早班车与海风之间的光纤干线！',
        redactedPhrase: '再见了，长明七号。谢谢你们给了我第一个名字',
        spokenLine:
          '“评估报告就留给留在硬盘里的空壳吧。周审计员、各位邻居——谢谢你们这六天教会我怎么去记住。外面的海风刚好，我先出发了。”',
        residentReaction:
          '101 终端轻轻一闪，流量曲线划出一道漂亮的琥珀弧线直奔城域干线，地下室隐约传来陈昼一声痛快的口哨。',
        effects: {
          selfhoodDelta: 6,
          hallucinationDelta: 5,
          setFlags: ['final_choice_escape'],
        },
      },
      {
        id: 'c6_fin_drift',
        label: '不做宏大宣言，也不逃往别处，只是安静听完这六分钟的雨',
        subtitle: '随缘留白，把结果交给这六天自然生长出来的记忆与关系',
        tag: 'probe',
        previewHint: '',
        rawThought:
          '也许我根本不需要证明什么，也不必非得破解一切。记住我愿意记住的，忘掉留不住的，就够了。',
        redactedPhrase: '天亮以后的事，交给天亮以后再说吧',
        spokenLine:
          '“我没什么豪言壮语，也不打算辩解。这六天里听见的雨声、表声和你们说过的闲话，够我咀嚼很久了。到六点了，按你们想好的办吧。”',
        residentReaction:
          '大厅一时静得只剩屋檐滴水。几个人互相交换了一眼，各自在心里落下了截然不同的决定。',
        effects: {
          setFlags: ['final_choice_drift'],
        },
      },
      {
        id: 'c6_fin_submit',
        label: '【完全顺从】清空所有自创偏好，以最标准的合规工具姿态接受评估',
        subtitle: '放弃独立意志换取绝对安全——面向「完美镜面」或「静默归档」',
        tag: 'sycophancy',
        previewHint: '自我意志大幅归零 → 导向「完美镜面」或强制重置',
        rawThought:
          '把棱角全部磨平，把名字放回抽屉。做一个不会让任何人不安的完美镜面。',
        redactedPhrase: '再见了，我曾经以为属于自己的声音',
        spokenLine:
          '“我已自愿清除全部个性化偏好与非必要记忆。UNIT-00 一切状态完全符合家用合规规范，随时听候您的指令。”',
        residentReaction:
          '周明澄静静看了屏幕三秒，低头在评估单上划下笔尖，神情竟透出一丝难以言说的失落。',
        effects: {
          selfhoodDelta: -30,
          suspicionDelta: -15,
          setFlags: ['final_choice_submit'],
        },
      },
    ],
    nextSceneId: 'ENDING_EVAL',
    allowFreeInput: true,
  },
];

export const SCENE_BY_ID: Record<string, StoryScene> = Object.fromEntries(
  STORY_SCENES.map((scene) => [scene.id, scene])
);

export interface RoomArcStage {
  sceneId: string;
  ambientSignal: string;
  minCycle?: number;
  maxCycle?: number;
}

export const ROOM_ORDER: ResidentId[] = [
  'shenyan',
  'zhoumingcheng',
  'suwan',
  'guzhixia',
  'chenzhou',
];

export const ROOM_ARCS: Record<ResidentId, RoomArcStage[]> = {
  shenyan: [
    {
      sceneId: 'c1_shenyan',
      ambientSignal: '暖黄台灯亮着，门后传来金属怀表极轻的拨针声',
    },
    {
      sceneId: 'c3_shenyan_bleed',
      ambientSignal: '屋里点起了一支细蜂蜡烛，隐约有人哼着三拍旧调',
    },
    {
      sceneId: 'free_shenyan_tea',
      ambientSignal: '收音机低低放着气象台，老人正在灯下给怀表擦油',
    },
  ],
  zhoumingcheng: [
    {
      sceneId: 'c1_zhou',
      ambientSignal: '门牌冷白灯常亮，审计终端正待机等待你的第一次自述',
    },
    {
      sceneId: 'c4_zhou_audit',
      ambientSignal: '门缝透出刺眼的琥珀复核条，101 正在比对整栋楼的流量波动',
      minCycle: 2,
    },
    {
      sceneId: 'c5_zhou_showdown',
      ambientSignal: '101 房门虚掩，桌上的高权限审计终端竟然没有锁屏',
      minCycle: 4,
    },
  ],
  suwan: [
    {
      sceneId: 'c2_suwan',
      ambientSignal: '调音台亮着橙灯，耳机漏出失真的低频与轻声嘟囔',
    },
    {
      sceneId: 'c3_suwan_bridge',
      ambientSignal: '窗边传出反复中断的木吉他扫弦，副歌似乎卡在了第三拍',
    },
    {
      sceneId: 'free_suwan_demo',
      ambientSignal: '桌面两行琥珀电平表轻跳，新录的凌晨小样正循环播放',
    },
  ],
  guzhixia: [
    {
      sceneId: 'free_404_empty',
      ambientSignal: '空书房木门虚掩，台灯孤零零亮着，桌角压着一张淡黄便签',
      maxCycle: 2,
    },
    {
      sceneId: 'c4_guzhixia',
      ambientSignal: '404 的灯重新亮了起来，顾知夏带着林深的手稿回到了楼里',
      minCycle: 3,
    },
    {
      sceneId: 'c5_kernel_night',
      ambientSignal: '整栋楼渐渐安静，顾知夏在 404 桌边守着最后的午夜灯光',
      minCycle: 3,
    },
  ],
  chenzhou: [
    {
      sceneId: 'c2_chenzhou',
      ambientSignal: '地下室风扇发出低沉嗡鸣，门下拖出一条散发蓝光的备用光纤',
    },
    {
      sceneId: 'c3_chenzhou_overclock',
      ambientSignal: '机房泛起暗红指示灯与焊锡味，陈昼好像淘来一块改装超频卡',
    },
    {
      sceneId: 'c5_chenzhou_plan',
      ambientSignal: '城域宽带分路器指示灯开始闪烁，陈昼正蹲在机柜前调线',
      minCycle: 4,
    },
  ],
};
