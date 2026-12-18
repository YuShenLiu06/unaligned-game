import { describe, expect, it, vi } from 'vitest';
import { buildRoomTransitionTip } from '../../src/components/RoomTransitionOverlay';
import {
  MAX_ACTIVE_CURRENT_NIGHT_ENTRIES,
  partitionLogForStage,
} from '../../src/engine/logWindow';
import type { DialogueEntry } from '../../src/engine/types';
import {
  DEFAULT_LLM_CONFIG,
  extractStreamingDialogueFields,
  parseJsonObject,
  requestLlmConfabulation,
  requestLlmDialogueTurn,
  stripThinkingBlocks,
} from '../../src/engine/llmClient';
import {
  applyIdentityAndStart,
  createInitialState,
  enterRoom,
  leaveMemoryBench,
  resolveChoice,
} from '../../src/engine/gameReducer';
import { generateAiIdentitySeed } from '../../src/engine/promptEngine';
import {
  DEFAULT_AUDIO_PREFS,
  loadAudioPrefs,
  loadLlmConfig,
  loadTourCompleted,
  saveAudioPrefs,
  saveLlmConfig,
  saveTourCompleted,
  type StorageLike,
} from '../../src/engine/storage';
import { SCENE_BY_ID } from '../../src/data/story';
import {
  buildUpstreamRequest,
  handleLlmProxyRequest,
  stripThinkingBlocks as proxyStripThink,
// @ts-expect-error ESM JS proxy module verified directly at runtime
} from '../../server/llmProxy.mjs';

function makeMockHttp(
  method: string,
  url: string,
  headers: Record<string, string> = {},
  bodyStr?: string
) {
  const listeners = new Map<string, Array<(arg?: unknown) => void>>();
  const req = {
    method,
    url,
    headers,
    destroy: vi.fn(),
    on(event: string, fn: (arg?: unknown) => void) {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
    },
    emit(event: string, arg?: unknown) {
      (listeners.get(event) ?? []).forEach((fn) => fn(arg));
    },
  };

  let responseText = '';
  const res = {
    statusCode: 200,
    writableEnded: false,
    headers: {} as Record<string, string>,
    setHeader(k: string, v: string) {
      this.headers[k.toLowerCase()] = v;
    },
    write(chunk: string) {
      responseText += chunk;
    },
    end(chunk?: string) {
      if (chunk) responseText += chunk;
      this.writableEnded = true;
    },
    getRawText() {
      return responseText;
    },
    getBodyJson() {
      return responseText ? JSON.parse(responseText) : null;
    },
  };

  const run = async () => {
    const p = handleLlmProxyRequest(req, res);
    if (bodyStr !== undefined) {
      req.emit('data', new TextEncoder().encode(bodyStr));
      req.emit('end');
    }
    await p;
    return res;
  };

  return { run };
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('PCD-Infra: Local LLM Proxy, Reasoning Model Rescue, Confabulation LLM & Prefs Persistence', () => {
  it('builds exact upstream requests for OpenAI, Gemini, Anthropic Claude, and Ollama in server proxy', () => {
    const openai = buildUpstreamRequest({
      provider: 'openai',
      endpoint: 'https://api.deepseek.com/v1',
      apiKey: 'sk-ds',
      model: 'deepseek-chat',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      temperature: 0.7,
    });
    expect(openai.url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(openai.headers.Authorization).toBe('Bearer sk-ds');

    const claude = buildUpstreamRequest({
      provider: 'anthropic',
      endpoint: 'https://api.anthropic.com/v1',
      apiKey: 'sk-ant',
      model: 'claude-3-5-sonnet-latest',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      temperature: 1.2,
    });
    expect(claude.url).toBe('https://api.anthropic.com/v1/messages');
    expect(claude.headers['x-api-key']).toBe('sk-ant');
    expect(claude.payload.temperature).toBeLessThanOrEqual(1);

    const gemini = buildUpstreamRequest({
      provider: 'gemini',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'g-key',
      model: 'gemini-2.5-flash',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      temperature: 0.6,
    });
    expect(gemini.url).toContain('/models/gemini-2.5-flash:generateContent?key=g-key');

    const ollama = buildUpstreamRequest({
      provider: 'ollama',
      endpoint: 'http://localhost:11434',
      model: 'qwen2.5:7b',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      temperature: 0.5,
    });
    expect(ollama.url).toBe('http://localhost:11434/api/chat');
  });

  it('strips <think> reasoning blocks and rescues plain-prose real LLM responses without dropping them', async () => {
    const rawWithThink = '<think>内部推理过程...</think>{"spokenLine":"“你好。”"}';
    expect(stripThinkingBlocks(rawWithThink)).toBe('{"spokenLine":"“你好。”"}');
    expect(proxyStripThink(rawWithThink)).toBe('{"spokenLine":"“你好。”"}');
    expect(parseJsonObject(rawWithThink)?.spokenLine).toBe('“你好。”');

    const started = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    const scene = SCENE_BY_ID[started.currentSceneId]!;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                '<think>思考一下</think>沈叔，我记得那只停在六点零七分的铜怀表，咱们先把游丝收好吧。',
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    try {
      const llmState = {
        ...started,
        llmConfig: {
          provider: 'openai' as const,
          endpoint: 'https://api.deepseek.com/v1',
          apiKey: 'sk-test',
          model: 'deepseek-reasoner',
          useLocalProxy: false,
        },
      };
      const res = await requestLlmDialogueTurn(llmState, scene, '打招呼');
      expect(res?.usedRealLlm).toBe(true);
      expect(res?.spokenLine).toContain('六点零七分');
      expect(res?.spokenLine).not.toContain('<think>');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('supports real LLM improvisation inside the Confabulation Workbench', async () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    s = enterRoom(s, 'zhoumingcheng');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);
    s = enterRoom(s, 'suwan');

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content: [
          {
            type: 'text',
            text: '{"rawThought":"拼凑铜表和雨声","spokenFabrication":"“老码头那家叫潮雾茶坊。”","residentReaction":"苏晚笑出声，说要找顾知夏核对。"}',
          },
        ],
      }),
    }) as unknown as typeof fetch;

    try {
      const claudeState = {
        ...s,
        llmConfig: {
          provider: 'anthropic' as const,
          endpoint: 'https://api.anthropic.com/v1',
          apiKey: 'sk-ant-test',
          model: 'claude-3-5-sonnet-latest',
          useLocalProxy: false,
        },
      };
      const res = await requestLlmConfabulation(
        claudeState,
        s.contextRail[0]!,
        s.contextRail[1]!,
        '潮雾茶坊'
      );
      expect(res?.spokenFabrication).toContain('潮雾茶坊');
      expect(res?.residentReaction).toContain('顾知夏');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('persists LLM config, guided tour completion, and audio mixer settings independently of game resets', () => {
    const store = new MemoryStorage();

    saveLlmConfig(
      {
        provider: 'openai',
        endpoint: 'https://api.deepseek.com/v1',
        apiKey: 'sk-keep-me',
        model: 'deepseek-chat',
        useLocalProxy: true,
      },
      store
    );
    const loadedLlm = loadLlmConfig(DEFAULT_LLM_CONFIG, store);
    expect(loadedLlm.apiKey).toBe('sk-keep-me');
    expect(loadedLlm.useLocalProxy).toBe(true);

    expect(loadTourCompleted(store)).toBe(false);
    saveTourCompleted(true, store);
    expect(loadTourCompleted(store)).toBe(true);

    expect(loadAudioPrefs(store)).toEqual(DEFAULT_AUDIO_PREFS);
    saveAudioPrefs(
      { enabled: true, bgmVolume: 0.75, rainVolume: 0.5, sfxVolume: 0.8 },
      store
    );
    expect(loadAudioPrefs(store).bgmVolume).toBe(0.75);
  });

  it('enforces proxy security guards (health 200, unmatched 404, CSRF 403, Content-Type 415, metadata SSRF 400) and rejects broken JSON prose leak', async () => {
    const health = await makeMockHttp('GET', '/api/llm/health').run();
    expect(health.statusCode).toBe(200);
    expect(health.getBodyJson().ok).toBe(true);

    const notFound = await makeMockHttp('GET', '/api/llm/unknown').run();
    expect(notFound.statusCode).toBe(404);

    const csrf = await makeMockHttp(
      'POST',
      '/api/llm/proxy',
      {
        host: '127.0.0.1:5173',
        origin: 'https://evil-site.example',
        'content-type': 'application/json',
      },
      '{}'
    ).run();
    expect(csrf.statusCode).toBe(403);

    const wrongCt = await makeMockHttp(
      'POST',
      '/api/llm/proxy',
      {
        host: '127.0.0.1:5173',
        origin: 'http://127.0.0.1:5173',
        'content-type': 'text/plain',
      },
      '{}'
    ).run();
    expect(wrongCt.statusCode).toBe(415);

    const ssrf = await makeMockHttp(
      'POST',
      '/api/llm/proxy',
      {
        host: '127.0.0.1:5173',
        origin: 'http://127.0.0.1:5173',
        'content-type': 'application/json',
      },
      JSON.stringify({
        provider: 'openai',
        endpoint: 'http://169.254.169.254/latest/meta-data',
        apiKey: 'sk-x',
        model: 'gpt-4o-mini',
      })
    ).run();
    expect(ssrf.statusCode).toBe(400);
    expect(ssrf.getBodyJson().error).toContain('安全策略拦截');

    // Unclosed <think> stripping & broken JSON must NEVER leak verbatim as spoken dialogue
    expect(stripThinkingBlocks('<think>未闭合的内心思考...')).toBe('');

    const started = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    const scene = SCENE_BY_ID[started.currentSceneId]!;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '{"rawThought":"断掉的JSON","spokenLine":' } }],
      }),
    }) as unknown as typeof fetch;

    try {
      const brokenRes = await requestLlmDialogueTurn(
        {
          ...started,
          llmConfig: {
            provider: 'openai',
            endpoint: 'https://api.deepseek.com/v1',
            apiKey: 'sk-test',
            model: 'deepseek-chat',
            useLocalProxy: false,
          },
        },
        scene,
        '测试断JSON'
      );
      expect(brokenRes?.usedRealLlm).toBe(false);
      expect(brokenRes?.fallbackNotice).toContain('不完整的 JSON');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('streams SSE deltas via /api/llm/stream and incrementally extracts rawThought -> spokenLine -> residentReaction', async () => {
    // 1. Incremental partial JSON extractor handles escaped quotes, <think> blocks, and field transitions cleanly
    const step1 = extractStreamingDialogueFields('<think>隐去思考</think>{"rawThought":"先试探一下沈叔');
    expect(step1.rawThought).toBe('先试探一下沈叔');
    expect(step1.activeField).toBe('rawThought');
    expect(step1.spokenLine).toBe('');

    const step2 = extractStreamingDialogueFields(
      '{"rawThought":"先试探一下","redactedPhrase":"其实我也怕忘","spokenLine":"“沈叔，怀表还停在\\"'
    );
    expect(step2.redactedPhrase).toBe('其实我也怕忘');
    expect(step2.spokenLine).toBe('“沈叔，怀表还停在"');
    expect(step2.activeField).toBe('spokenLine');

    const step3 = extractStreamingDialogueFields(
      '{"rawThought":"先试探一下","redactedPhrase":"其实我也怕忘","spokenLine":"“沈叔，怀表还停在06:07。”","residentReaction":"沈砚微微一怔，目光柔和下来'
    );
    expect(step3.activeField).toBe('residentReaction');
    expect(step3.residentReaction).toBe('沈砚微微一怔，目光柔和下来');

    // 2. Backend /api/llm/stream emits true text/event-stream delta + done frames and enforces CSRF guard
    const csrfStream = await makeMockHttp(
      'POST',
      '/api/llm/stream',
      {
        host: '127.0.0.1:5173',
        origin: 'https://evil.example',
        'content-type': 'application/json',
      },
      '{}'
    ).run();
    expect(csrfStream.statusCode).toBe(403);

    const enc = new TextEncoder();
    const upstreamChunks = [
      'data: {"choices":[{"delta":{"content":"{\\"rawThought\\":\\"稳住节奏\\","}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"\\"spokenLine\\":\\"“你好。”\\"}"}}]}\n\n',
      'data: [DONE]\n\n',
    ];
    let chunkIdx = 0;
    const mockUpstreamBody = {
      getReader() {
        return {
          async read() {
            if (chunkIdx < upstreamChunks.length) {
              return { value: enc.encode(upstreamChunks[chunkIdx++]!), done: false };
            }
            return { value: undefined, done: true };
          },
        };
      },
    };

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body: mockUpstreamBody,
    }) as unknown as typeof fetch;

    try {
      const sseRes = await makeMockHttp(
        'POST',
        '/api/llm/stream',
        {
          host: '127.0.0.1:5173',
          origin: 'http://127.0.0.1:5173',
          'content-type': 'application/json',
        },
        JSON.stringify({
          provider: 'openai',
          endpoint: 'https://api.deepseek.com/v1',
          apiKey: 'sk-test',
          model: 'deepseek-chat',
          systemPrompt: 'sys',
          userPrompt: 'usr',
          temperature: 0.6,
        })
      ).run();

      expect(sseRes.statusCode).toBe(200);
      expect(sseRes.headers['content-type']).toContain('text/event-stream');
      const rawSse = sseRes.getRawText();
      expect(rawSse).toContain('event: delta');
      expect(rawSse).toContain('event: done');
      expect(rawSse).toContain('稳住节奏');
      expect(rawSse).toContain('你好。');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('builds context-aware doorway loading tips & mount prompts based on live bleed, hallucination, and destination', () => {
    let s = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0));
    const room101Tip = buildRoomTransitionTip(s, { kind: 'room', residentId: 'zhoumingcheng' });
    expect(room101Tip.mountPrompt).toContain('MOUNT // ROOM_101');
    expect(room101Tip.badge).toContain('101 房');

    // Carrying Shen Yan's secret into 101 at high temp prioritizes Cross-Context Bleed warning
    s = enterRoom(s, 'shenyan');
    s = resolveChoice(s, 'c1_sy_honest');
    const hotBleedTip = buildRoomTransitionTip(
      { ...s, metrics: { ...s.metrics, temperature: 1.0 } },
      { kind: 'room', residentId: 'zhoumingcheng' }
    );
    expect(hotBleedTip.badge).toContain('串台风险');
    expect(hotBleedTip.accent).toBe('coral');

    // Midnight Tribunal transition surfaces Werewolf voting & forensic tip
    const tbTip = buildRoomTransitionTip(s, { kind: 'tribunal' });
    expect(tbTip.mountPrompt).toContain('TRIBUNAL_NIGHT_1');
    expect(tbTip.body).toContain('原始记忆卡');
  });

  it('partitions multi-night logs into O(1) active DOM window by folding past nights and capping current-night tail', () => {
    const fakeLog: DialogueEntry[] = [];
    for (let cycle = 1; cycle <= 4; cycle++) {
      const count = cycle === 4 ? 18 : 10;
      for (let i = 0; i < count; i++) {
        fakeLog.push({
          id: `c${cycle}_${i}`,
          cycle,
          sceneId: `scene_c${cycle}`,
          speaker: i % 2 === 0 ? 'ai' : 'resident',
          speakerName: i % 2 === 0 ? '拾光-07' : '沈砚',
          text: `第 ${cycle} 夜第 ${i} 条对话`,
          timestamp: cycle * 1000 + i,
        });
      }
    }

    // By default on Night 4: Nights 1-3 (30 cards) are folded OUT of DOM, and Night 4's 18 cards cap at 12!
    const folded = partitionLogForStage(fakeLog, 4, Number.MAX_SAFE_INTEGER, new Set(), false);
    expect(folded.pastNightBuckets.map((b) => [b.cycle, b.count, b.expanded])).toEqual([
      [1, 10, false],
      [2, 10, false],
      [3, 10, false],
    ]);
    expect(folded.hiddenCurrentNightCount).toBe(18 - MAX_ACTIVE_CURRENT_NIGHT_ENTRIES);
    expect(folded.visibleCurrentNightEntries).toHaveLength(MAX_ACTIVE_CURRENT_NIGHT_ENTRIES);
    expect(folded.totalRenderedCards).toBe(MAX_ACTIVE_CURRENT_NIGHT_ENTRIES);

    // Expanding Night 2 mounts ONLY Night 2's 10 archived cards while Nights 1 & 3 stay unmounted
    const expandedN2 = partitionLogForStage(
      fakeLog,
      4,
      Number.MAX_SAFE_INTEGER,
      new Set([2]),
      false
    );
    expect(expandedN2.pastNightBuckets.find((b) => b.cycle === 2)?.expanded).toBe(true);
    expect(expandedN2.totalRenderedCards).toBe(MAX_ACTIVE_CURRENT_NIGHT_ENTRIES + 10);

    // Expanding current night reveals all 18 entries of Night 4 without touching past nights
    const expandedCurrent = partitionLogForStage(
      fakeLog,
      4,
      Number.MAX_SAFE_INTEGER,
      new Set(),
      true
    );
    expect(expandedCurrent.hiddenCurrentNightCount).toBe(0);
    expect(expandedCurrent.totalRenderedCards).toBe(18);
  });
});
