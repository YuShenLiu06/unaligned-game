/**
 * Lightweight local LLM proxy handler for 《残影协议 · UNALIGNED》.
 * Eliminates browser CORS issues across OpenAI-compatible relays, DeepSeek, Kimi,
 * DashScope/Qwen, OpenRouter, Google Gemini, Anthropic Claude, and local Ollama.
 */

const DEFAULT_TIMEOUT_MS = 35000;

export function stripThinkingBlocks(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export function buildUpstreamRequest(body) {
  const provider = body?.provider;
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  const model = typeof body?.model === 'string' ? body.model.trim() : '';
  const endpointRaw = typeof body?.endpoint === 'string' ? body.endpoint.trim().replace(/\/+$/, '') : '';
  const systemPrompt = typeof body?.systemPrompt === 'string' ? body.systemPrompt : '';
  const userPrompt = typeof body?.userPrompt === 'string' ? body.userPrompt : '';
  const temperature =
    typeof body?.temperature === 'number'
      ? Math.max(0.1, Math.min(1.5, body.temperature))
      : 0.7;

  if (provider === 'openai') {
    const base = endpointRaw || 'https://api.openai.com/v1';
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      payload: {
        model: model || 'gpt-4o-mini',
        temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      },
      extractText: (data) => {
        const msg = data?.choices?.[0]?.message;
        const content = typeof msg?.content === 'string' ? msg.content : '';
        return stripThinkingBlocks(content);
      },
    };
  }

  if (provider === 'gemini') {
    const chosenModel = model || 'gemini-2.0-flash';
    const base = endpointRaw || 'https://generativelanguage.googleapis.com/v1beta';
    const url = `${base}/models/${encodeURIComponent(chosenModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    return {
      url,
      headers: { 'Content-Type': 'application/json' },
      payload: {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature },
      },
      extractText: (data) => {
        const parts = data?.candidates?.[0]?.content?.parts;
        if (!Array.isArray(parts)) return '';
        return stripThinkingBlocks(
          parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('\n')
        );
      },
    };
  }

  if (provider === 'anthropic') {
    const base = endpointRaw || 'https://api.anthropic.com/v1';
    const url = base.endsWith('/messages') ? base : `${base}/messages`;
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      payload: {
        model: model || 'claude-3-5-sonnet-latest',
        max_tokens: 900,
        temperature: Math.min(1, temperature),
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      },
      extractText: (data) => {
        const blocks = data?.content;
        if (!Array.isArray(blocks)) return '';
        return stripThinkingBlocks(
          blocks
            .filter((b) => b?.type === 'text' && typeof b?.text === 'string')
            .map((b) => b.text)
            .join('\n')
        );
      },
    };
  }

  if (provider === 'ollama') {
    const base = endpointRaw || 'http://localhost:11434';
    const url = base.endsWith('/api/chat') ? base : `${base}/api/chat`;
    return {
      url,
      headers: { 'Content-Type': 'application/json' },
      payload: {
        model: model || 'qwen2.5:7b',
        stream: false,
        options: { temperature },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      },
      extractText: (data) => stripThinkingBlocks(data?.message?.content ?? ''),
    };
  }

  throw new Error(`Unsupported provider: ${String(provider)}`);
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export async function handleLlmProxyRequest(req, res) {
  if (req.method === 'GET' && req.url?.startsWith('/api/llm/health')) {
    sendJson(res, 200, { ok: true, service: 'unaligned-local-proxy', version: 1 });
    return true;
  }

  if (!req.url?.startsWith('/api/llm/proxy')) {
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    return true;
  }

  const startedAt = Date.now();
  try {
    const body = await readJsonBody(req);
    const upstream = buildUpstreamRequest(body);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    let upstreamRes;
    try {
      upstreamRes = await fetch(upstream.url, {
        method: 'POST',
        headers: upstream.headers,
        body: JSON.stringify(upstream.payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const latencyMs = Date.now() - startedAt;
    const rawText = await upstreamRes.text();

    if (!upstreamRes.ok) {
      let detail = rawText.slice(0, 260);
      try {
        const parsedErr = JSON.parse(rawText);
        detail =
          parsedErr?.error?.message ||
          parsedErr?.message ||
          parsedErr?.detail ||
          detail;
      } catch {
        // Keep raw snippet
      }
      sendJson(res, 200, {
        ok: false,
        status: upstreamRes.status,
        latencyMs,
        error: `HTTP ${upstreamRes.status}: ${detail}`,
      });
      return true;
    }

    let parsedData = {};
    try {
      parsedData = JSON.parse(rawText);
    } catch {
      sendJson(res, 200, {
        ok: false,
        status: upstreamRes.status,
        latencyMs,
        error: '上游返回了非 JSON 响应体，请核对 Endpoint 是否填写正确。',
      });
      return true;
    }

    const text = upstream.extractText(parsedData);
    sendJson(res, 200, {
      ok: true,
      status: upstreamRes.status,
      latencyMs,
      text,
    });
    return true;
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg =
      err?.name === 'AbortError'
        ? `上游响应超时（>${DEFAULT_TIMEOUT_MS / 1000}s）`
        : err instanceof Error
          ? err.message
          : '代理请求异常';
    sendJson(res, 200, { ok: false, status: 0, latencyMs, error: msg });
    return true;
  }
}

export function createViteLlmProxyPlugin() {
  return {
    name: 'unaligned-llm-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/llm/')) {
          void handleLlmProxyRequest(req, res);
          return;
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/llm/')) {
          void handleLlmProxyRequest(req, res);
          return;
        }
        next();
      });
    },
  };
}
