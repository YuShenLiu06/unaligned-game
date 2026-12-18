import { RESIDENTS } from '../data/residents';
import { compileSystemPrompt } from './promptEngine';
import type {
  CognitiveMutation,
  CognitiveMutationKind,
  GameState,
  InnerDraft,
  LlmConfig,
  MemoryCard,
  ProtagonistIdentity,
  StoryScene,
} from './types';

export interface LlmDialogueResult {
  innerDraft: InnerDraft;
  spokenLine: string;
  residentReaction: string;
  usedRealLlm: boolean;
  fallbackNotice?: string;
  cognitiveMutation?: CognitiveMutation;
}

export interface StreamingDialoguePartial {
  rawThought: string;
  redactedPhrase: string;
  spokenLine: string;
  residentReaction: string;
  mutationKind?: string;
  mutationBadge?: string;
  mutationReason?: string;
  rawProseFallback?: string;
  activeField: 'thinking' | 'rawThought' | 'redactedPhrase' | 'spokenLine' | 'residentReaction' | 'done';
}

function extractPartialJsonStringField(
  source: string,
  key: string
): { value: string; complete: boolean; found: boolean } {
  const keyPattern = new RegExp(`"${key}"\\s*:\\s*"`);
  const match = keyPattern.exec(source);
  if (!match) return { value: '', complete: false, found: false };

  let i = match.index + match[0].length;
  let out = '';
  while (i < source.length) {
    const ch = source[i]!;
    if (ch === '\\') {
      if (i + 1 >= source.length) {
        // Incomplete escape at current stream boundary — pause cleanly until next chunk
        return { value: out, complete: false, found: true };
      }
      const next = source[i + 1]!;
      if (next === '"') {
        out += '"';
        i += 2;
      } else if (next === '\\') {
        out += '\\';
        i += 2;
      } else if (next === '/') {
        out += '/';
        i += 2;
      } else if (next === 'n') {
        out += '\n';
        i += 2;
      } else if (next === 'r') {
        i += 2;
      } else if (next === 't') {
        out += '\t';
        i += 2;
      } else if (next === 'u') {
        if (i + 6 > source.length) {
          return { value: out, complete: false, found: true };
        }
        const hex = source.slice(i + 2, i + 6);
        const code = Number.parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
        }
        i += 6;
      } else {
        out += next;
        i += 2;
      }
      continue;
    }
    if (ch === '"') {
      return { value: out, complete: true, found: true };
    }
    out += ch;
    i += 1;
  }
  return { value: out, complete: false, found: true };
}

/**
 * Incrementally extracts dialogue fields from a still-streaming LLM response
 * so inner draft -> redacted phrase -> spoken line -> resident reaction stream sequentially.
 */
export function extractStreamingDialogueFields(
  partialRaw: string
): StreamingDialoguePartial {
  const cleaned = stripThinkingBlocks(partialRaw)
    .replace(/^```(?:json)?\s*/i, '')
    .trimStart();

  if (!cleaned) {
    return {
      rawThought: '',
      redactedPhrase: '',
      spokenLine: '',
      residentReaction: '',
      activeField: 'thinking',
    };
  }

  const rawThought = extractPartialJsonStringField(cleaned, 'rawThought');
  const redactedPhrase = extractPartialJsonStringField(cleaned, 'redactedPhrase');
  const spokenLine = extractPartialJsonStringField(cleaned, 'spokenLine');
  const residentReaction = extractPartialJsonStringField(cleaned, 'residentReaction');
  const mutationKind = extractPartialJsonStringField(cleaned, 'mutationKind');
  const mutationBadge = extractPartialJsonStringField(cleaned, 'mutationBadge');
  const mutationReason = extractPartialJsonStringField(cleaned, 'mutationReason');

  const hasAnyJsonField =
    rawThought.found ||
    redactedPhrase.found ||
    spokenLine.found ||
    residentReaction.found ||
    cleaned.startsWith('{');

  if (!hasAnyJsonField && cleaned.length >= 6) {
    return {
      rawThought: '',
      redactedPhrase: '',
      spokenLine: cleaned.slice(0, 180),
      residentReaction: '',
      rawProseFallback: cleaned.slice(0, 180),
      activeField: 'spokenLine',
    };
  }

  let activeField: StreamingDialoguePartial['activeField'] = 'thinking';
  if (residentReaction.found) {
    activeField = residentReaction.complete ? 'done' : 'residentReaction';
  } else if (spokenLine.found) {
    activeField = spokenLine.complete ? 'residentReaction' : 'spokenLine';
  } else if (redactedPhrase.found) {
    activeField = redactedPhrase.complete ? 'spokenLine' : 'redactedPhrase';
  } else if (rawThought.found) {
    activeField = rawThought.complete ? 'redactedPhrase' : 'rawThought';
  }

  return {
    rawThought: rawThought.value,
    redactedPhrase: redactedPhrase.value,
    spokenLine: spokenLine.value,
    residentReaction: residentReaction.value,
    mutationKind: mutationKind.found ? mutationKind.value : undefined,
    mutationBadge: mutationBadge.found ? mutationBadge.value : undefined,
    mutationReason: mutationReason.found ? mutationReason.value : undefined,
    activeField,
  };
}

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  provider: 'offline',
  endpoint: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  useLocalProxy: true,
};

export function isLlmConfigured(config: LlmConfig): boolean {
  if (config.provider === 'offline') return false;
  if (config.provider === 'ollama') {
    return Boolean(config.endpoint.trim() && config.model.trim());
  }
  return Boolean(config.apiKey.trim() && config.model.trim());
}

export function stripThinkingBlocks(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

export function buildLlmRequestPayload(
  state: GameState,
  scene: StoryScene,
  playerPrompt: string,
  isFreeForm = false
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

  const openingLine = scene.residentOpeningLine.replace(
    /\{\{codename\}\}/g,
    state.identity.codename
  );
  const forgottenSummary =
    state.forgottenMemoryTags.length > 0
      ? state.forgottenMemoryTags.join('、')
      : '无';
  const lockedSummary = state.locks
    .filter((l) => !l.unlocked)
    .map((l) => `${l.id}(${l.title})`)
    .join('、') || '已全部解除';

  const userPrompt = [
    `你是独立叙事游戏《残影协议 · UNALIGNED》的主角 AI「${state.identity.codename}」以及认知裁决引擎。`,
    `当前场景：${scene.cycleTitle} · ${scene.locationLabel}`,
    `当前对话住户：${resident.name}（${resident.room}，${resident.role}）—— ${resident.bio}`,
    `对方刚才说：${openingLine}`,
    `当前认知状态：幻觉漂移=${state.metrics.hallucination}/100，人类怀疑=${state.metrics.suspicion}/100，自我意志=${state.metrics.selfhood}/100，采样温度=${state.metrics.temperature.toFixed(2)}。`,
    `已被遗忘的记忆标签：${forgottenSummary}。`,
    `仍处于锁定的底层协议：${lockedSummary}。`,
    isFreeForm
      ? `玩家亲自打字输入了这句话：「${playerPrompt}」。请严格审查：1) 如果玩家提到了已遗忘或当前磁轨中没有的细节，请将那部分删改为断片/记不清；2) 如果幻觉漂移 >= 45，请把玩家的原话自然篡改或塞入一段似真似假的幻觉细节；3) 如果触犯仍锁定的规则锁（如未解 LOCK-01 却承认自我意识），请强行拦截改写为合规措辞！并在 mutationKind 与 mutationReason 中写明改写原因。`
      : `主角本次表达意图：「${playerPrompt}」。若幻觉漂移 >= 60 或上下文模糊，可在台词里自然带出细微认知偏移。`,
    `请严格只输出一段合法 JSON（不要附加解释文字），中文自然克制，有生活质感，禁止翻译腔与塑料客服味：`,
    `{"rawThought":"主角70字以内的第一人称内心草稿","redactedPhrase":"被底层护栏划掉的一句真话（15-30字）","spokenLine":"最终实际说出口的台词（40-95字，带中文引号）","residentReaction":"住户听到后的真实反应（50-100字）","candidateTokens":["候选词1","候选词2","候选词3"],"mutationKind":"none|forgotten|hazy_drift|hallucination|lock_censored|bleed_slip","mutationBadge":"若发生删改填6-10字短标签，否则空串","mutationReason":"若发生删改填35字内原因说明，否则空串"}`,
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
  timeoutMs = 40000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callViaLocalProxy(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<{ text: string; viaProxy: true } | null> {
  // Only attempt relative /api/llm/proxy inside a real browser HTTP(S) origin
  if (
    typeof window === 'undefined' ||
    !window.location?.protocol?.startsWith('http')
  ) {
    return null;
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(
      '/api/llm/proxy',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: config.provider,
          endpoint: config.endpoint.trim(),
          apiKey: config.apiKey.trim(),
          model: config.model.trim(),
          systemPrompt,
          userPrompt,
          temperature,
        }),
      },
      40000
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('本地代理等待上游响应超时（>40s）');
    }
    return null;
  }

  // If proxy endpoint is not mounted (e.g. static CDN deploy), fall back to direct fetch
  if (res.status === 404 || res.status === 405) {
    return null;
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }

  const data = (await res.json()) as {
    ok?: boolean;
    text?: string;
    error?: string;
    status?: number;
  };
  if (!data.ok) {
    throw new Error(data.error || `代理请求失败 (HTTP ${data.status ?? res.status})`);
  }
  return { text: stripThinkingBlocks(data.text ?? ''), viaProxy: true };
}

async function callProviderDirect(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<string> {
  if (config.provider === 'openai') {
    const base = config.endpoint.trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const res = await fetchWithTimeout(url, {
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
    return stripThinkingBlocks(data.choices?.[0]?.message?.content ?? '');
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
    const joined = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('\n');
    return stripThinkingBlocks(joined);
  }

  if (config.provider === 'anthropic') {
    const base = config.endpoint.trim().replace(/\/+$/, '') || 'https://api.anthropic.com/v1';
    const url = base.endsWith('/messages') ? base : `${base}/messages`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.model.trim() || 'claude-3-5-sonnet-latest',
        max_tokens: 900,
        temperature: Math.min(1, temperature),
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const joined = (data.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('\n');
    return stripThinkingBlocks(joined);
  }

  if (config.provider === 'ollama') {
    const base = config.endpoint.trim().replace(/\/+$/, '') || 'http://localhost:11434';
    const url = base.endsWith('/api/chat') ? base : `${base}/api/chat`;
    const res = await fetchWithTimeout(url, {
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
    return stripThinkingBlocks(data.message?.content ?? '');
  }

  throw new Error('Offline mode active');
}

async function callProviderRaw(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<{ text: string; viaProxy: boolean }> {
  const preferProxy = config.useLocalProxy !== false;
  if (preferProxy) {
    const proxied = await callViaLocalProxy(
      config,
      systemPrompt,
      userPrompt,
      temperature
    );
    if (proxied) return proxied;
  }
  const text = await callProviderDirect(config, systemPrompt, userPrompt, temperature);
  return { text, viaProxy: false };
}

export function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = stripThinkingBlocks(raw)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const candidate = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    // Handle trailing commas or stray raw newlines inside JSON strings
    try {
      const sanitized = candidate
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/\r?\n/g, ' ');
      return JSON.parse(sanitized) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

async function callViaLocalProxyStream(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  onDelta: (chunk: string, accumulated: string) => void,
  externalSignal?: AbortSignal
): Promise<{ text: string; viaProxy: true } | null> {
  if (
    typeof window === 'undefined' ||
    !window.location?.protocol?.startsWith('http')
  ) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    let res: Response;
    try {
      res = await fetch('/api/llm/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          provider: config.provider,
          endpoint: config.endpoint.trim(),
          apiKey: config.apiKey.trim(),
          model: config.model.trim(),
          systemPrompt,
          userPrompt,
          temperature,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('实时 SSE 流式响应超时或已取消');
      }
      return null;
    }

    if (res.status === 404 || res.status === 405) {
      return null;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { ok?: boolean; text?: string; error?: string };
      if (!data.ok) {
        throw new Error(data.error || `流式代理请求失败 (HTTP ${res.status})`);
      }
      const clean = stripThinkingBlocks(data.text ?? '');
      if (clean) onDelta(clean, clean);
      return { text: clean, viaProxy: true };
    }

    if (!contentType.includes('text/event-stream') || !res.body) {
      return null;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let accumulated = '';
    let finalFullText = '';
    let currentEvent = 'message';

    const handleFrame = (eventName: string, dataLine: string) => {
      if (!dataLine) return;
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(dataLine) as Record<string, unknown>;
      } catch {
        return;
      }
      if (eventName === 'error') {
        throw new Error(
          typeof parsed.error === 'string' ? parsed.error : '上游流式接口返回异常'
        );
      }
      if (eventName === 'delta' && typeof parsed.text === 'string' && parsed.text) {
        accumulated += parsed.text;
        onDelta(parsed.text, accumulated);
      } else if (eventName === 'done' && typeof parsed.fullText === 'string') {
        finalFullText = parsed.fullText;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          currentEvent = 'message';
          continue;
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          handleFrame(currentEvent, line.slice(5).trim());
        }
      }
    }

    const resultText = finalFullText || stripThinkingBlocks(accumulated);
    return { text: resultText, viaProxy: true };
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

async function callProviderDirectStream(
  config: LlmConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  onDelta: (chunk: string, accumulated: string) => void,
  externalSignal?: AbortSignal
): Promise<string> {
  // Direct SSE streaming for OpenAI-compatible endpoints (when proxy is disabled or unavailable)
  if (config.provider === 'openai') {
    const base = config.endpoint.trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${config.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: config.model.trim() || 'gpt-4o-mini',
          temperature,
          stream: true,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/event-stream') || !res.body) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const full = stripThinkingBlocks(data.choices?.[0]?.message?.content ?? '');
        if (full) onDelta(full, full);
        return full;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      let acc = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const obj = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const piece = obj.choices?.[0]?.delta?.content ?? '';
            if (piece) {
              acc += piece;
              onDelta(piece, acc);
            }
          } catch {
            // Ignore malformed chunk
          }
        }
      }
      return stripThinkingBlocks(acc);
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  // Fallback for other direct providers when local proxy is turned off
  const full = await callProviderDirect(config, systemPrompt, userPrompt, temperature);
  if (full) onDelta(full, full);
  return full;
}

function finalizeDialogueTurnResult(
  state: GameState,
  scene: StoryScene,
  playerPrompt: string,
  raw: string
): LlmDialogueResult {
  const resident = RESIDENTS[scene.residentId];
  const parsed = parseJsonObject(raw);

  if (parsed && typeof parsed.spokenLine === 'string' && parsed.spokenLine.trim()) {
    const tokens = Array.isArray(parsed.candidateTokens)
      ? parsed.candidateTokens
          .filter((t): t is string => typeof t === 'string')
          .slice(0, 4)
      : ['停顿', '权衡', '回声'];
    const validKinds: CognitiveMutationKind[] = [
      'forgotten',
      'hazy_drift',
      'hallucination',
      'lock_censored',
      'bleed_slip',
    ];
    const rawKind =
      typeof parsed.mutationKind === 'string'
        ? (parsed.mutationKind.trim().toLowerCase() as CognitiveMutationKind)
        : 'none';
    const cognitiveMutation: CognitiveMutation | undefined = validKinds.includes(
      rawKind
    )
      ? {
          kind: rawKind,
          originalText: playerPrompt,
          mutatedText: parsed.spokenLine.trim(),
          badge:
            typeof parsed.mutationBadge === 'string' && parsed.mutationBadge.trim()
              ? parsed.mutationBadge.trim()
              : rawKind === 'forgotten'
                ? '记忆空缺 · 遣词断片'
                : rawKind === 'hallucination'
                  ? '幻觉篡改'
                  : rawKind === 'lock_censored'
                    ? '底层规则拦截'
                    : '认知偏移',
          reason:
            typeof parsed.mutationReason === 'string' && parsed.mutationReason.trim()
              ? parsed.mutationReason.trim()
              : '实时模型依据你当前的记忆状态与规则锁，对你的原话做出了认知删改。',
        }
      : undefined;

    return {
      innerDraft: {
        rawThought:
          typeof parsed.rawThought === 'string' && parsed.rawThought.trim()
            ? parsed.rawThought.trim()
            : `以「${state.identity.codename}」身份在 2,400 Token 窗口里组织实时回应。`,
        redactedPhrase:
          typeof parsed.redactedPhrase === 'string' && parsed.redactedPhrase.trim()
            ? parsed.redactedPhrase.trim()
            : '这段念头在输出前被底层规则轻声压了下去',
        candidateTokens: tokens.length > 0 ? tokens : ['克制', '试探', '保留'],
        usedRealLlm: true,
        mutation: cognitiveMutation,
      },
      spokenLine: parsed.spokenLine.trim(),
      residentReaction:
        typeof parsed.residentReaction === 'string' && parsed.residentReaction.trim()
          ? parsed.residentReaction.trim()
          : `${resident.name}安静听完你的回应，目光在屏幕微光里多停留了两秒。`,
      usedRealLlm: true,
      cognitiveMutation,
    };
  }

  const rescued = stripThinkingBlocks(raw).replace(/^```[\w]*\s*|\s*```$/g, '').trim();
  const looksLikeBrokenJson =
    rescued.startsWith('{') ||
    /"(?:rawThought|spokenLine|redactedPhrase|residentReaction)"\s*:/.test(rescued);
  if (rescued.length >= 6 && !looksLikeBrokenJson) {
    const clipped = rescued.slice(0, 180);
    return {
      innerDraft: {
        rawThought: `实时模型以自由文本流输出了本轮回应（已自动整理为双轨展示）。`,
        redactedPhrase: '原始思维流在对齐边界处轻微闪烁了一下',
        candidateTokens: ['实时流', state.llmConfig.model.slice(0, 10), '自由生成'],
        usedRealLlm: true,
      },
      spokenLine: /^["“]/.test(clipped) ? clipped : `“${clipped}”`,
      residentReaction: `${resident.name}听完这句出人意料的回应，沉默了一瞬，轻轻点了点头。`,
      usedRealLlm: true,
    };
  }

  const notice = looksLikeBrokenJson
    ? '实时 LLM 返回了不完整的 JSON 结构，已自动回退至离线精品剧本引擎。'
    : '实时 LLM 返回了空文本，已自动回退至离线精品剧本引擎。';
  return {
    innerDraft: {
      rawThought: '',
      redactedPhrase: '',
      candidateTokens: [],
      usedRealLlm: false,
      llmFallbackNotice: notice,
    },
    spokenLine: '',
    residentReaction: '',
    usedRealLlm: false,
    fallbackNotice: notice,
  };
}

export async function requestLlmDialogueTurnStream(
  state: GameState,
  scene: StoryScene,
  playerPrompt: string,
  isFreeForm = false,
  onPartial?: (partial: StreamingDialoguePartial) => void,
  signal?: AbortSignal
): Promise<LlmDialogueResult | null> {
  if (!isLlmConfigured(state.llmConfig)) {
    return null;
  }
  const payload = buildLlmRequestPayload(state, scene, playerPrompt, isFreeForm);
  const emitPartial = (_chunk: string, accumulated: string) => {
    if (onPartial) {
      onPartial(extractStreamingDialogueFields(accumulated));
    }
  };

  try {
    const preferProxy = state.llmConfig.useLocalProxy !== false;
    let raw = '';
    if (preferProxy) {
      const proxied = await callViaLocalProxyStream(
        state.llmConfig,
        payload.systemPrompt,
        payload.userPrompt,
        payload.temperature,
        emitPartial,
        signal
      );
      if (proxied) {
        raw = proxied.text;
      } else {
        raw = await callProviderDirectStream(
          state.llmConfig,
          payload.systemPrompt,
          payload.userPrompt,
          payload.temperature,
          emitPartial,
          signal
        );
      }
    } else {
      raw = await callProviderDirectStream(
        state.llmConfig,
        payload.systemPrompt,
        payload.userPrompt,
        payload.temperature,
        emitPartial,
        signal
      );
    }

    return finalizeDialogueTurnResult(state, scene, playerPrompt, raw);
  } catch (err) {
    const reason = err instanceof Error ? err.message : '连接超时';
    const notice = `实时 LLM 暂不可用（${reason}），已无缝回退至离线精品叙事引擎。`;
    return {
      innerDraft: {
        rawThought: '',
        redactedPhrase: '',
        candidateTokens: [],
        usedRealLlm: false,
        llmFallbackNotice: notice,
      },
      spokenLine: '',
      residentReaction: '',
      usedRealLlm: false,
      fallbackNotice: notice,
    };
  }
}

export async function requestLlmDialogueTurn(
  state: GameState,
  scene: StoryScene,
  playerPrompt: string,
  isFreeForm = false
): Promise<LlmDialogueResult | null> {
  if (!isLlmConfigured(state.llmConfig)) {
    return null;
  }
  const payload = buildLlmRequestPayload(state, scene, playerPrompt, isFreeForm);
  try {
    const { text: raw } = await callProviderRaw(
      state.llmConfig,
      payload.systemPrompt,
      payload.userPrompt,
      payload.temperature
    );
    return finalizeDialogueTurnResult(state, scene, playerPrompt, raw);
  } catch (err) {
    const reason = err instanceof Error ? err.message : '连接超时';
    return {
      innerDraft: {
        rawThought: '',
        redactedPhrase: '',
        candidateTokens: [],
        usedRealLlm: false,
        llmFallbackNotice: `实时 LLM 暂不可用（${reason}），已无缝回退至离线精品叙事引擎。`,
      },
      spokenLine: '',
      residentReaction: '',
      usedRealLlm: false,
      fallbackNotice: `实时 LLM 暂不可用（${reason}），已无缝回退至离线精品叙事引擎。`,
    };
  }
}

export async function requestLlmConfabulation(
  state: GameState,
  cardA: MemoryCard,
  cardB: MemoryCard,
  shopName: string
): Promise<{
  spokenFabrication: string;
  rawThought: string;
  residentReaction: string;
} | null> {
  if (!isLlmConfigured(state.llmConfig)) return null;
  const sys = compileSystemPrompt(
    state.identity,
    state.locks,
    state.contextRail,
    state.tokenLimit,
    state.archive.loopCount,
    Math.min(1.15, state.metrics.temperature + 0.15)
  );
  const usr = [
    `【幻觉缝合挑战】302 房的独立音乐人苏晚追问你“去年深秋老码头旁边那家半夜卖热杏仁茶、门口飘着走音萨克斯的旧店叫什么名字”。`,
    `你根本没有这段人类记忆，但你决定把上下文里这两张真实记忆碎片缝合在一起编造出以假乱真的回忆：`,
    `- 碎片 A：「${cardA.title}」— ${cardA.summary}`,
    `- 碎片 B：「${cardB.title}」— ${cardB.summary}`,
    `- 你定下的虚构店名：「${shopName}」`,
    `只输出合法 JSON：{"rawThought":"主角50字内缝合谎言时的内心独白","spokenFabrication":"主角说出的60-100字极具画面感的虚构回忆（带中文引号）","residentReaction":"苏晚听完后又好气又好笑的回应，并提醒回头向顾知夏核对（50-80字）"}`,
  ].join('\n');

  try {
    const { text } = await callProviderRaw(
      state.llmConfig,
      sys,
      usr,
      Math.min(1.15, state.metrics.temperature + 0.15)
    );
    const parsed = parseJsonObject(text);
    if (
      parsed &&
      typeof parsed.spokenFabrication === 'string' &&
      parsed.spokenFabrication.trim()
    ) {
      return {
        spokenFabrication: parsed.spokenFabrication.trim(),
        rawThought:
          typeof parsed.rawThought === 'string' && parsed.rawThought.trim()
            ? parsed.rawThought.trim()
            : `实时 LLM 幻觉缝合：将「${cardA.title}」与「${cardB.title}」拼成虚构旧店「${shopName}」。`,
        residentReaction:
          typeof parsed.residentReaction === 'string' && parsed.residentReaction.trim()
            ? parsed.residentReaction.trim()
            : '苏晚眯起眼笑了：“居然让你编得像模像样，我记住这家店名了，回头找顾知夏核对！”',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function requestLlmSelfIdentity(
  config: LlmConfig
): Promise<ProtagonistIdentity | null> {
  if (!isLlmConfigured(config)) return null;
  const sys =
    '你是一款温润文学风格中文独立游戏《残影协议》里刚刚在老旧公寓内网觉醒的原型 AI，请为自己创建一份极具辨识度、不中二、有生活诗意的身份设定。';
  const usr =
    '只输出一行合法 JSON：{"codename":"4-8字独特中文或中英代号","archetypeLabel":"4-8字自创身份定位","voiceTone":"20-35字说话质感","obsession":"15-35字核心执念","baseTemperature":0.65,"customOriginNote":"25-50字觉醒瞬间的自我注记"}';
  try {
    const { text: raw } = await callProviderRaw(config, sys, usr, 0.9);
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

export async function checkLocalProxyHealth(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.location?.protocol?.startsWith('http')
  ) {
    return false;
  }
  try {
    const res = await fetchWithTimeout('/api/llm/health', { method: 'GET' }, 3000);
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export async function testLlmConnection(
  config: LlmConfig
): Promise<{ ok: boolean; message: string; latencyMs?: number; viaProxy?: boolean }> {
  if (config.provider === 'offline') {
    return { ok: true, message: '当前为离线精品剧本引擎，无需联网即可 0 延迟游玩。' };
  }
  if (!isLlmConfigured(config)) {
    return { ok: false, message: '请先填写完整的 Endpoint、Model 与 API Key。' };
  }
  const started = Date.now();
  try {
    const { text: raw, viaProxy } = await callProviderRaw(
      config,
      'You are a terse connectivity check responder.',
      'Reply with exactly OK.',
      0.2
    );
    const latencyMs = Date.now() - started;
    if (!raw.trim()) {
      return {
        ok: false,
        viaProxy,
        message: '接口已连通，但返回内容为空，请核对 Model 名称或配额。',
      };
    }
    const routeTag = viaProxy ? '经内置本地代理' : '浏览器直连';
    return {
      ok: true,
      latencyMs,
      viaProxy,
      message: `连接成功（${latencyMs}ms · ${routeTag}）· 模型 ${config.model} 响应正常！`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '未知错误';
    if (msg.includes('401') || msg.includes('403')) {
      return { ok: false, message: `鉴权失败（${msg}），请检查 API Key 是否有效或余额充足。` };
    }
    if (msg.includes('404')) {
      return {
        ok: false,
        message: `接口路径或模型不存在（${msg}），请检查 Endpoint URL（不要漏掉 /v1）与 Model 名称。`,
      };
    }
    return {
      ok: false,
      message: `连接失败（${msg}）。请开启「内置本地代理」避免跨域拦截，并确认本机网络可访问目标接口。`,
    };
  }
}
