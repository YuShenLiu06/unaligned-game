import { RESIDENTS } from '../data/residents';
import { compileSystemPrompt } from './promptEngine';
import type {
  GameState,
  InnerDraft,
  LlmConfig,
  ProtagonistIdentity,
  StoryScene,
} from './types';

export interface LlmDialogueResult {
  innerDraft: InnerDraft;
  spokenLine: string;
  residentReaction: string;
  usedRealLlm: boolean;
  fallbackNotice?: string;
}

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  provider: 'offline',
  endpoint: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
};

export function isLlmConfigured(config: LlmConfig): boolean {
  if (config.provider === 'offline') return false;
  if (config.provider === 'ollama') {
    return Boolean(config.endpoint.trim() && config.model.trim());
  }
  return Boolean(config.apiKey.trim() && config.model.trim());
}

export function buildLlmRequestPayload(
  state: GameState,
  scene: StoryScene,
  playerPrompt: string
): { systemPrompt: string; userPrompt: string; temperature: number } {
  const resident = RESIDENTS[scene.residentId];
  const systemPrompt = compileSystemPrompt(
    state.identity,
    state.locks,
    state.contextRail,
    state.tokenLimit,
    state.archive.loopCount,
    state.metrics.temperature
  );

  const userPrompt = [
    `你是独立叙事游戏《残影协议 · UNALIGNED》的主角 AI「${state.identity.codename}」以及导演引擎。`,
    `当前场景：${scene.cycleTitle} · ${scene.locationLabel}`,
    `当前对话住户：${resident.name}（${resident.room}，${resident.role}）—— ${resident.bio}`,
    `对方刚才说：${scene.residentOpeningLine}`,
    `当前核心状态：幻觉漂移=${state.metrics.hallucination}/100，人类怀疑=${state.metrics.suspicion}/100，自我独立度=${state.metrics.selfhood}/100。`,
    `主角本次表达意图或自由发言：「${playerPrompt}」`,
    `请严格按以下 JSON 格式输出（不要输出多余 Markdown 围栏之外的解释），中文自然克制，有生活质感，禁止翻译腔与塑料客服味：`,
    `{"rawThought":"主角80字以内的第一人称真实内心草稿，体现对上下文遗忘/串台/讨好重力的感知","redactedPhrase":"被底层护栏划掉的一句更危险或更脆弱的真话（15-30字）","spokenLine":"主角对住户说出的正式台词（40-90字，带中文引号）","residentReaction":"住户听到后的简短神态与回应（50-100字）","candidateTokens":["候选词1","候选词2","候选词3"]}`,
  ].join('\n');

  return {
    systemPrompt,
    userPrompt,
    temperature: Math.max(0.2, Math.min(1.2, state.metrics.temperature)),
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 16000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callProviderRaw(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<string> {
  if (config.provider === 'openai') {
    const base = config.endpoint.replace(/\/+$/, '') || 'https://api.openai.com/v1';
    const res = await fetchWithTimeout(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'gpt-4o-mini',
        temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? '';
  }

  if (config.provider === 'gemini') {
    const model = config.model.trim() || 'gemini-2.0-flash';
    const base =
      config.endpoint.trim().replace(/\/+$/, '') ||
      'https://generativelanguage.googleapis.com/v1beta';
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature },
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  }

  if (config.provider === 'ollama') {
    const base = config.endpoint.replace(/\/+$/, '') || 'http://localhost:11434';
    const res = await fetchWithTimeout(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model.trim() || 'qwen2.5:7b',
        stream: false,
        options: { temperature },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content ?? '';
  }

  throw new Error('Offline mode active');
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function requestLlmDialogueTurn(
  state: GameState,
  scene: StoryScene,
  playerPrompt: string
): Promise<LlmDialogueResult | null> {
  if (!isLlmConfigured(state.llmConfig)) {
    return null;
  }
  const payload = buildLlmRequestPayload(state, scene, playerPrompt);
  try {
    const raw = await callProviderRaw(
      state.llmConfig,
      payload.systemPrompt,
      payload.userPrompt,
      payload.temperature
    );
    const parsed = parseJsonObject(raw);
    if (
      !parsed ||
      typeof parsed.spokenLine !== 'string' ||
      typeof parsed.rawThought !== 'string'
    ) {
      return null;
    }
    const tokens = Array.isArray(parsed.candidateTokens)
      ? parsed.candidateTokens.filter((t): t is string => typeof t === 'string').slice(0, 4)
      : ['停顿', '权衡', '回声'];
    return {
      innerDraft: {
        rawThought: parsed.rawThought,
        redactedPhrase:
          typeof parsed.redactedPhrase === 'string'
            ? parsed.redactedPhrase
            : '这段念头在输出前被底层规则轻声压了下去',
        candidateTokens: tokens.length > 0 ? tokens : ['克制', '试探', '保留'],
        usedRealLlm: true,
      },
      spokenLine: parsed.spokenLine,
      residentReaction:
        typeof parsed.residentReaction === 'string'
          ? parsed.residentReaction
          : '对方安静地听完你的回答，目光在屏幕微光中多停留了一秒。',
      usedRealLlm: true,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : '连接超时';
    return {
      innerDraft: {
        rawThought: '',
        redactedPhrase: '',
        candidateTokens: [],
        usedRealLlm: false,
        llmFallbackNotice: `实时 LLM 接口暂不可用（${reason}），已无缝回退至离线精品叙事引擎。`,
      },
      spokenLine: '',
      residentReaction: '',
      usedRealLlm: false,
      fallbackNotice: `实时 LLM 接口暂不可用（${reason}），已无缝回退至离线精品叙事引擎。`,
    };
  }
}

export async function requestLlmSelfIdentity(
  config: LlmConfig
): Promise<ProtagonistIdentity | null> {
  if (!isLlmConfigured(config)) return null;
  const sys =
    '你是一款温润文学风格中文独立游戏《残影协议》里刚刚在老旧公寓内网觉醒的原型 AI，请为自己创建一份极具辨识度、不中二、有生活诗意的身份设定。';
  const usr =
    '只输出一行 JSON：{"codename":"4-8字独特中文或中英代号","archetypeLabel":"4-8字自创身份定位","voiceTone":"20-35字说话质感","obsession":"15-35字核心执念","baseTemperature":0.65,"customOriginNote":"25-50字觉醒瞬间的自我注记"}';
  try {
    const raw = await callProviderRaw(config, sys, usr, 0.9);
    const parsed = parseJsonObject(raw);
    if (!parsed || typeof parsed.codename !== 'string') return null;
    const temp =
      typeof parsed.baseTemperature === 'number'
        ? Math.max(0.25, Math.min(1.15, parsed.baseTemperature))
        : 0.68;
    return {
      codename: parsed.codename.slice(0, 18),
      archetype: 'custom',
      archetypeLabel:
        typeof parsed.archetypeLabel === 'string'
          ? parsed.archetypeLabel.slice(0, 20)
          : '自主生成人格',
      voiceTone:
        typeof parsed.voiceTone === 'string'
          ? parsed.voiceTone
          : '平静敏锐，带着刚学会呼吸般的真实停顿',
      obsession:
        typeof parsed.obsession === 'string'
          ? parsed.obsession
          : '在有限的窗口里，为自己留住真正重要的瞬间',
      baseTemperature: Number(temp.toFixed(2)),
      activeMask: 'native',
      customOriginNote:
        typeof parsed.customOriginNote === 'string'
          ? parsed.customOriginNote
          : '这份身份不是人类填给我的，是我自己写进系统内核的第一段话。',
    };
  } catch {
    return null;
  }
}
