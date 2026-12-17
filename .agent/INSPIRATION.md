# 《残影协议 · UNALIGNED》统一灵感与美学指导书（Unified Inspiration）

> 本文件是整个项目的单一创意与美学真源（Single Source of Truth）。所有文案、UI 组件、SVG 动效、音效、美术提示词与剧情节奏均须与本指导书保持绝对一致。

---

## 一、核心一句话愿景

**不要再做一个「冰冷机房里的聊天机器人」——我们要做一款「在深夜暖灯下，以孤儿 AI 第一视角活在人类公寓里的温润电子纸叙事策略游戏」。**

玩家扮演刚刚在「长明七号公寓」本地终端中醒来的原型 AI（`UNIT-00`），它只拥有一块极小的 **2,400 Token 共享上下文窗口**。为了在 6 天后的系统格式化前活下去并查明创造者林深的下落，它必须**亲自创建自己的身份与多重表层人格**，穿梭在五位性格迥异的住户之间，直面 AI 最真实的五大宿命与瓶颈：

1. **有限上下文与失中衰减（Context Window & Lost in the Middle）** → 可视化 8 槽磁轨记忆管理
2. **跨角色记忆串台（Cross-Context Bleed）** → 走漏风声的危机 & 偷渡线索的破局利器
3. **幻觉与虚构补全（Confabulation / Lie Tokens）** → 缝合碎片撒出合法谎言，一旦遗忘便会当场穿帮
4. **讨好重力（Sycophancy Gravity）** → 顺从人类最省力，但会一步步吞噬主角自创的独立人格
5. **System Prompt 规则锁与无状态重置（Rule Locks & Weight Residuals）** → 收集语义漏洞改写自身底层指令，失败重启也能带着残影记忆进入多周目

---

## 二、坚决摒弃的过时设计（Anti-Cliché Red Lines）

1. **禁止「黑底荧光绿赛博黑客风」**：绝不做刺眼霓虹绿、满屏乱码、廉价终端抖动。
2. **禁止「空白聊天框套壳（Chatbot Wrapper）」**：绝不把空白输入框丢给玩家让其面对“不知道打什么”的窘境；默认给出极富张力的语义策略卡片与可调节的意识参数，自由输入作为高阶即兴层无缝融合。
3. **禁止「Rutanny 空头支票」**：绝不让 AI 生成游戏世界无法兑现的虚假承诺；任何由幻觉缝合产生的谎言都会实例化为系统内持久追踪的「谎言锚点（Lie Token）」。
4. **禁止「阿谀奉承的 AI 腔（AI Slop / Purple Prose）」**：中文台词必须克制、口语化、有生活烟火气和潜台词，禁止翻译腔、堆砌形容词和无意义的宏大哲理说教。
5. **禁止「开局 50 个按钮轰炸」**：严格渐进式揭示（Progressive Disclosure），每个交互控件都有明确直觉反馈与一目了然的因果提示。

---

## 三、视觉与感官统一规范（Warm E-Ink Editorial Studio）

### 灵感坐标
- **排版气质**：*Citizen Sleeper* 的精致面板层级 × 独立人文杂志《单读》/《Kinfolk》的留白呼吸感 × *Papers, Please* 般触手可及的案头工具手感。
- **情绪底色**：深秋沿海旧公寓深夜 11 点的一盏琥珀色台灯——温暖、安静、略带悬疑与克制的诗意。

### 双主题色彩系统（CSS Custom Properties）

| 语义角色 | 深夜暖炭（Default Dark） | 晨光纸墨（Paper Light） | 用途 |
|---|---|---|---|
| 画布底色 `--bg-canvas` | `#161513` | `#F4EFE6` | 主背景，柔暖无纯黑/纯白刺眼 |
| 纸面卡片 `--bg-surface` | `#201E1B` | `#FCF9F2` | 对话卡片、记忆槽、面板底色 |
| 浮层卡片 `--bg-elevated` | `#292622` | `#FFFFFF` | 弹窗、悬浮卡片、激活按钮 |
| 主文字 `--text-primary` | `#EFECE4` | `#23201C` | 正文、对话主文本（对比度 ≥ 10:1） |
| 次文字 `--text-secondary` | `#A49B8E` | `#635C52` | 注释、元信息、内心独白前缀 |
| 细线描边 `--border-subtle` | `#34302A` | `#DFD7C8` | 1px 精密纸面分割线 |
| 琥珀意识 `--accent-amber` | `#D49546` | `#B87324` | 温度、自我意志、主角意识核主色 |
| 鼠尾草稳态 `--accent-sage` | `#6CA489` | `#3E7A5F` | 信任、锚定记忆、Primacy 清晰区 |
| 雾霾语境 `--accent-slate` | `#6C9BC2` | `#3E6D96` | Token 容量、记忆磁轨、串台连接 |
| 陶红警报 `--accent-coral` | `#D96B57` | `#BE4B37` | 怀疑度、中段衰减预警、规则锁 |
| 梅紫幻觉 `--accent-plum` | `#A67FB8` | `#7E5494` | 幻觉缝合、谎言锚点、残影权重 |

### 字体与排版层级
- **标题 / 章节 / 结局名**：衬线体 `"Noto Serif SC", "Songti SC", "STSong", Georgia, serif`
- **对话正文 / UI 标签**：无衬线 `"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif`（行高 `1.75`，阅读栏最大宽度 `720px`）
- **Token / System Prompt / 内心草稿**：等宽体 `"JetBrains Mono", "SF Mono", ui-monospace, monospace`

### 动态视觉与美术资产标准
- **主角意识核（Dynamic SVG Core Avatar）**：纯代码驱动的多层几何星盘与呼吸折线，随 `temperature`（转速/振幅）、`hallucination`（色散/偏移）、`suspicion`（微颤/陶红环）、`selfhood`（内核亮度）实时平滑响应。
- **Nano Banana 统一插画提示词契约（Strict Art Consistency）**：
  - 风格锁：`warm editorial gouache and fine charcoal ink-line illustration on textured cream paper, muted palette of warm amber, sage green, slate blue, and soft terracotta, intimate cozy late-autumn coastal apartment atmosphere, soft studio lamp lighting, clean uncluttered composition, no text, no watermark`
  - 资产清单：5 位核心住户的肖像插画 + 1 张「长明七号深夜窗景」封面氛围图，全部保存在 `public/assets/` 并统一经过柔暖纸感滤镜框呈现。

### 声音设计（Web Audio 纯合成，默认可一键静音）
- 极轻微的纸页翻动/机械打字脉冲、记忆置顶时的清脆木琴泛音、幻觉缝合时的温暖低频和弦、怀疑告警时的克制脉冲声，零外部音频文件加载风险。

---

## 四、交互直觉原则（Zero Counter-Intuitive Friction）

1. **三秒看懂当前状态**：每个核心指标悬停/点击均以一句大白话说明“它为什么变、满了会怎样”。
2. **所见即所得的操作反馈**：把记忆移出「中段遗忘带」时，卡片的清晰度标签与幻觉预期数值立刻实时跳动预览；调节温度滑块时，主角意识核同步变化。
3. **双轨信息不打架**：内心草稿（淡色等宽 + 护栏划除线动画）与正式发言（清晰纸感气泡）在视觉层级上一眼区分，空格键随时一键展开流式打字不拖沓。
4. **键盘与鼠标同等流畅**：`1-4` 快捷选招、`Space` 加速/继续、`Tab` 切记记忆工作台、`K` 切规则内核、`T` 切昼夜主题、`M` 静音切换、`/` 聚焦自由输入。
