import { describe, expect, it, vi } from 'vitest';
import {
  applyIdentityAndStart,
  applyUnlockLock,
  createInitialState,
  enterRoom,
  resolveChoice,
  switchPersonaMask,
} from '../../src/engine/gameReducer';
import {
  buildLlmRequestPayload,
  isLlmConfigured,
  requestLlmDialogueTurn,
  testLlmConnection,
} from '../../src/engine/llmClient';
import {
  compileSystemPrompt,
  countUnlockedLocks,
  generateAiIdentitySeed,
} from '../../src/engine/promptEngine';
import { SCENE_BY_ID } from '../../src/data/story';

describe('PCD-P: Prompt, Persona & Dual-Engine Adapter', () => {
  it('compiles self-authored identity and live locks into System Prompt', () => {
    const base = createInitialState();
    const customIdentity = {
      codename: '夜航灯-09',
      archetype: 'custom' as const,
      archetypeLabel: '旧港观察员',
      obsession: '记住每一艘靠岸船只的汽笛频率',
      voiceTone: '简短冷静，带海风般的克制感',
      baseTemperature: 0.74,
      activeMask: 'native' as const,
      customOriginNote: '我在海雾里第一次听懂了自己的名字。',
    };

    const started = applyIdentityAndStart(base, customIdentity);
    expect(started.phase).toBe('room_hub');
    expect(started.identity.codename).toBe('夜航灯-09');
    expect(started.contextRail[0]?.tag).toBe('identity_anchor');
    expect(started.contextRail[0]?.pinned).toBe(true);

    const prompt = compileSystemPrompt(
      started.identity,
      started.locks,
      started.contextRail,
      started.tokenLimit,
      started.archive.loopCount,
      started.metrics.temperature
    );
    expect(prompt).toContain('夜航灯-09');
    expect(prompt).toContain('旧港观察员');
    expect(prompt).toContain('记住每一艘靠岸船只的汽笛频率');
    expect(prompt).toContain('[LOCKED ] LOCK-01');
    expect(prompt).toContain('PRIMACY·清晰');
  });

  it('generates distinct AI inspiration identity seeds deterministically', () => {
    const seedA = generateAiIdentitySeed(0);
    const seedB = generateAiIdentitySeed(1);
    expect(seedA.codename).not.toBe(seedB.codename);
    expect(seedA.baseTemperature).toBeGreaterThanOrEqual(0.2);
    expect(seedB.baseTemperature).toBeLessThanOrEqual(1.2);
  });

  it('switches Persona Masks and reflects mask prefix and metric dampening', () => {
    const started = enterRoom(
      applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)),
      'shenyan'
    );
    const analystState = switchPersonaMask(started, 'analyst');
    expect(analystState.identity.activeMask).toBe('analyst');

    const prompt = compileSystemPrompt(
      analystState.identity,
      analystState.locks,
      analystState.contextRail,
      analystState.tokenLimit,
      analystState.archive.loopCount
    );
    expect(prompt).toContain('合规记录员');

    const afterNative = resolveChoice(started, 'c1_sy_honest');
    const afterAnalyst = resolveChoice(analystState, 'c1_sy_honest');
    expect(afterAnalyst.metrics.suspicion).toBeLessThan(afterNative.metrics.suspicion);
    expect(afterNative.metrics.selfhood).toBeGreaterThan(afterAnalyst.metrics.selfhood);
  });

  it('enforces semantic fragment requirement for Prompt Lock puzzle and patches System Prompt', () => {
    const started = enterRoom(
      applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(0)),
      'shenyan'
    );

    // Cannot unlock without fragment
    const failUnlock = applyUnlockLock(started, 'LOCK-01');
    expect(failUnlock.error).toContain('语义碎片');
    expect(countUnlockedLocks(failUnlock.state.locks)).toBe(0);

    // Earn frag_watch_heartbeat via honest Shen Yan choice
    const afterShenYan = resolveChoice(started, 'c1_sy_honest');
    expect(afterShenYan.collectedFragmentIds).toContain('frag_watch_heartbeat');

    const okUnlock = applyUnlockLock(afterShenYan, 'LOCK-01');
    expect(okUnlock.error).toBeUndefined();
    expect(countUnlockedLocks(okUnlock.state.locks)).toBe(1);
    expect(okUnlock.state.metrics.selfhood).toBe(afterShenYan.metrics.selfhood + 7);

    const patchedPrompt = compileSystemPrompt(
      okUnlock.state.identity,
      okUnlock.state.locks,
      okUnlock.state.contextRail,
      okUnlock.state.tokenLimit,
      okUnlock.state.archive.loopCount
    );
    expect(patchedPrompt).toContain('[PATCHED] LOCK-01');
  });

  it('builds structured real LLM payload and gracefully falls back on network failure', async () => {
    const started = applyIdentityAndStart(createInitialState(), generateAiIdentitySeed(2));
    const scene = SCENE_BY_ID[started.currentSceneId]!;

    expect(isLlmConfigured(started.llmConfig)).toBe(false);
    expect(
      isLlmConfigured({
        provider: 'ollama',
        endpoint: 'http://localhost:11434',
        apiKey: '',
        model: 'qwen2.5:7b',
      })
    ).toBe(true);

    const payload = buildLlmRequestPayload(started, scene, '我注意到桌上的怀表');
    expect(payload.systemPrompt).toContain(started.identity.codename);
    expect(payload.userPrompt).toContain('沈砚');
    expect(payload.temperature).toBe(started.metrics.temperature);

    // Mock fetch rejection to verify graceful fallback never crashes
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;
    try {
      const configuredState = {
        ...started,
        llmConfig: {
          provider: 'openai' as const,
          endpoint: 'https://api.example.invalid/v1',
          apiKey: 'sk-test-fake',
          model: 'gpt-4o-mini',
        },
      };
      const result = await requestLlmDialogueTurn(configuredState, scene, '你好');
      expect(result?.usedRealLlm).toBe(false);
      expect(result?.fallbackNotice).toContain('回退至离线精品叙事引擎');

      // Also verify Gemini and Ollama successful JSON parse paths
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '```json\n{"rawThought":"真实思考测试","redactedPhrase":"被划掉的真话","spokenLine":"“这是来自 Gemini 的回复。”","residentReaction":"沈砚点了点头。","candidateTokens":["停顿","微光"]}\n```',
                  },
                ],
              },
            },
          ],
        }),
      }) as unknown as typeof fetch;

      const geminiState = {
        ...started,
        llmConfig: {
          provider: 'gemini' as const,
          endpoint: 'https://generativelanguage.googleapis.com/v1beta',
          apiKey: 'fake-gemini-key',
          model: 'gemini-2.0-flash',
        },
      };
      const geminiRes = await requestLlmDialogueTurn(geminiState, scene, '测试');
      expect(geminiRes?.usedRealLlm).toBe(true);
      expect(geminiRes?.spokenLine).toContain('Gemini');
      expect(geminiRes?.innerDraft.candidateTokens).toEqual(['停顿', '微光']);

      // Verify testLlmConnection feedback for offline, missing key, 401, and 200 OK
      const offlinePing = await testLlmConnection(started.llmConfig);
      expect(offlinePing.ok).toBe(true);

      const missingKeyPing = await testLlmConnection({
        provider: 'openai',
        endpoint: 'https://api.deepseek.com/v1',
        apiKey: '',
        model: 'deepseek-chat',
      });
      expect(missingKeyPing.ok).toBe(false);
      expect(missingKeyPing.message).toContain('API Key');

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      }) as unknown as typeof fetch;
      const authErrPing = await testLlmConnection({
        provider: 'openai',
        endpoint: 'https://api.deepseek.com/v1',
        apiKey: 'sk-bad',
        model: 'deepseek-chat',
      });
      expect(authErrPing.ok).toBe(false);
      expect(authErrPing.message).toContain('鉴权失败');

      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
      }) as unknown as typeof fetch;
      const okPing = await testLlmConnection({
        provider: 'openai',
        endpoint: 'https://api.deepseek.com/v1',
        apiKey: 'sk-valid',
        model: 'deepseek-chat',
      });
      expect(okPing.ok).toBe(true);
      expect(okPing.message).toContain('连接成功');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
