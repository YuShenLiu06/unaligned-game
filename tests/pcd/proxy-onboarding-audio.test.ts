import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LLM_CONFIG,
  parseJsonObject,
  requestLlmConfabulation,
  requestLlmDialogueTurn,
  stripThinkingBlocks,
} from '../../src/engine/llmClient';
import {
  applyIdentityAndStart,
  createInitialState,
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
// @ts-expect-error ESM JS proxy helper verified directly at runtime
import { buildUpstreamRequest, stripThinkingBlocks as proxyStripThink } from '../../server/llmProxy.mjs';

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
    s = resolveChoice(s, 'c1_sy_honest');
    s = resolveChoice(s, 'c1_zh_calm_truth');
    s = leaveMemoryBench(s);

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
});
