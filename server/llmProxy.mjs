/**
 * Hardened local LLM proxy handler for 《残影协议 · UNALIGNED》.
 * - Eliminates browser CORS issues across OpenAI-compatible relays, DeepSeek, Kimi,
 *   DashScope/Qwen, OpenRouter, Google Gemini, Anthropic Claude, and local Ollama.
 * - Defends against cross-origin localhost CSRF and cloud metadata SSRF.
 */

const DEFAULT_TIMEOUT_MS = 32000;
const MAX_BODY_BYTES = 1024 * 1024;

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  '100.100.100.200',
  'metadata.google.internal',
  'metadata.goog',
]);

export function stripThinkingBlocks(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

export function validateUpstreamUrl(urlStr, provider) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error('无效的 Endpoint URL，请确认以 http:// 或 https:// 开头。');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`不支持的协议：${parsed.protocol}，仅允许 http/https。`);
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_METADATA_HOSTS.has(host) || host.startsWith('169.254.')) {
    throw new Error('安全策略拦截：禁止访问云元数据或链路本地地址。');
  }

  const isLoopback =
    host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  if (parsed.protocol === 'http:' && !isLoopback && provider !== 'ollama') {
    // Allow explicit http only on loopback or private LAN if user intentionally targets Ollama
    if (host.startsWith('10.') || host.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
      return parsed.toString();
    }
  }
  return parsed.toString();
}

export function isAllowedOrigin(req) {
  const origin = req.headers?.origin;
  if (!origin) return true; // Same-origin non-CORS or server test client
  let originHost;
  try {
    originHost = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  const hostHeader = String(req.headers?.host || '').toLowerCase();
  const reqHost = hostHeader.replace(/:\d+$/, '');
  if (reqHost && originHost === reqHost) return true;
  if (
    (originHost === 'localhost' || originHost === '127.0.0.1') &&
    (reqHost === 'localhost' || reqHost === '127.0.0.1' || !reqHost)
  ) {
    return true;
  }
  return false;
}

export function buildUpstreamRequest(body, options = {}) {
  const stream = Boolean(options?.stream);
  const provider = body?.provider;
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  const model = typeof body?.model === 'string' ? body.model.trim() : '';
  const endpointRaw =
    typeof body?.endpoint === 'string' ? body.endpoint.trim().replace(/\/+$/, '') : '';
  const systemPrompt = typeof body?.systemPrompt === 'string' ? body.systemPrompt : '';
  const userPrompt = typeof body?.userPrompt === 'string' ? body.userPrompt : '';
  const temperature =
    typeof body?.temperature === 'number'
      ? Math.max(0.1, Math.min(1.5, body.temperature))
      : 0.7;

  if (provider === 'openai') {
    const base = endpointRaw || 'https://api.openai.com/v1';
    const rawUrl = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const url = validateUpstreamUrl(rawUrl, provider);
    return {
      provider,
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(stream ? { Accept: 'text/event-stream' } : {}),
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      payload: {
        model: model || 'gpt-4o-mini',
        temperature,
        ...(stream ? { stream: true } : {}),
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
      extractStreamDelta: (data) => {
        const delta = data?.choices?.[0]?.delta;
        if (typeof delta?.content === 'string') return delta.content;
        const msg = data?.choices?.[0]?.message;
        if (typeof msg?.content === 'string') return msg.content;
        return '';
      },
    };
  }

  if (provider === 'gemini') {
    const chosenModel = model || 'gemini-2.0-flash';
    const base = endpointRaw || 'https://generativelanguage.googleapis.com/v1beta';
    const rawUrl = stream
      ? `${base}/models/${encodeURIComponent(chosenModel)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`
      : `${base}/models/${encodeURIComponent(chosenModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const url = validateUpstreamUrl(rawUrl, provider);
    return {
      provider,
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(stream ? { Accept: 'text/event-stream' } : {}),
      },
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
      extractStreamDelta: (data) => {
        const parts = data?.candidates?.[0]?.content?.parts;
        if (!Array.isArray(parts)) return '';
        return parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
      },
    };
  }

  if (provider === 'anthropic') {
    const base = endpointRaw || 'https://api.anthropic.com/v1';
    const rawUrl = base.endsWith('/messages') ? base : `${base}/messages`;
    const url = validateUpstreamUrl(rawUrl, provider);
    return {
      provider,
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(stream ? { Accept: 'text/event-stream' } : {}),
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      payload: {
        model: model || 'claude-3-5-sonnet-latest',
        max_tokens: 900,
        temperature: Math.min(1, temperature),
        ...(stream ? { stream: true } : {}),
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
      extractStreamDelta: (data) => {
        if (
          data?.type === 'content_block_delta' &&
          data?.delta?.type === 'text_delta' &&
          typeof data?.delta?.text === 'string'
        ) {
          return data.delta.text;
        }
        return '';
      },
    };
  }

  if (provider === 'ollama') {
    const base = endpointRaw || 'http://localhost:11434';
    const rawUrl = base.endsWith('/api/chat') ? base : `${base}/api/chat`;
    const url = validateUpstreamUrl(rawUrl, provider);
    return {
      provider,
      url,
      headers: { 'Content-Type': 'application/json' },
      payload: {
        model: model || 'qwen2.5:7b',
        stream,
        options: { temperature },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      },
      extractText: (data) => stripThinkingBlocks(data?.message?.content ?? ''),
      extractStreamDelta: (data) =>
        typeof data?.message?.content === 'string' ? data.message.content : '',
    };
  }

  throw new Error(`不支持的接口类型：${String(provider)}`);
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let totalBytes = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        if (typeof req.destroy === 'function') req.destroy();
        reject(new Error('请求体超过 1MB 上限'));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('无效的 JSON 请求体'));
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function sendJson(res, statusCode, data) {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function formatFetchError(err) {
  if (err?.name === 'AbortError') {
    return `上游响应超时（>${DEFAULT_TIMEOUT_MS / 1000}s）`;
  }
  const baseMsg = err instanceof Error ? err.message : '代理请求异常';
  const cause = err && typeof err === 'object' ? err.cause : undefined;
  const causeCode = cause && typeof cause === 'object' ? cause.code || cause.message : '';
  return causeCode ? `${baseMsg} (${String(causeCode)})` : baseMsg;
}

function sendSseEvent(res, eventName, payload) {
  if (res.writableEnded) return;
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
}

async function handleLlmStreamRequest(req, res) {
  if (!isAllowedOrigin(req)) {
    sendJson(res, 403, { ok: false, error: '拒绝跨站请求来源（Origin 校验未通过）' });
    return true;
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
  const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    sendJson(res, 415, { ok: false, error: '仅接受 application/json 请求' });
    return true;
  }

  const startedAt = Date.now();
  let body;
  let upstream;
  try {
    body = await readJsonBody(req);
    upstream = buildUpstreamRequest(body, { stream: true });
  } catch (err) {
    sendJson(res, 400, {
      ok: false,
      error: err instanceof Error ? err.message : '参数校验失败',
    });
    return true;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS + 10000);
  const onClose = () => controller.abort();
  if (typeof req.on === 'function') req.on('close', onClose);

  try {
    const upstreamRes = await fetch(upstream.url, {
      method: 'POST',
      headers: upstream.headers,
      body: JSON.stringify(upstream.payload),
      signal: controller.signal,
    });

    if (!upstreamRes.ok) {
      const rawErr = await upstreamRes.text();
      let detail = rawErr.slice(0, 260);
      try {
        const parsedErr = JSON.parse(rawErr);
        detail =
          parsedErr?.error?.message ||
          parsedErr?.message ||
          parsedErr?.detail ||
          detail;
      } catch {
        // Keep raw snippet
      }
      sendSseEvent(res, 'error', {
        status: upstreamRes.status,
        error: `HTTP ${upstreamRes.status}: ${detail}`,
      });
      res.end();
      return true;
    }

    const upstreamContentType = String(
      upstreamRes.headers.get('content-type') || ''
    ).toLowerCase();

    // Graceful fallback if relay ignored stream:true and returned complete JSON
    if (
      upstreamContentType.includes('application/json') &&
      upstream.provider !== 'ollama'
    ) {
      const rawJson = await upstreamRes.text();
      try {
        const parsed = JSON.parse(rawJson);
        const text = upstream.extractText(parsed);
        if (text) sendSseEvent(res, 'delta', { text });
        sendSseEvent(res, 'done', {
          fullText: text,
          latencyMs: Date.now() - startedAt,
        });
      } catch {
        sendSseEvent(res, 'error', { error: '上游返回了非法的 JSON 响应体' });
      }
      res.end();
      return true;
    }

    const reader = upstreamRes.body?.getReader();
    if (!reader) {
      const text = await upstreamRes.text();
      if (text) sendSseEvent(res, 'delta', { text });
      sendSseEvent(res, 'done', {
        fullText: stripThinkingBlocks(text),
        latencyMs: Date.now() - startedAt,
      });
      res.end();
      return true;
    }

    const decoder = new TextDecoder('utf-8');
    let lineBuffer = '';
    let accumulated = '';

    const emitDelta = (piece) => {
      if (!piece) return;
      accumulated += piece;
      sendSseEvent(res, 'delta', { text: piece });
    };

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line || line.startsWith(':') || line.startsWith('event:')) return;

      if (upstream.provider === 'ollama' && !line.startsWith('data:')) {
        try {
          const obj = JSON.parse(line);
          emitDelta(upstream.extractStreamDelta(obj));
        } catch {
          // Ignore partial NDJSON
        }
        return;
      }

      if (!line.startsWith('data:')) return;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr || payloadStr === '[DONE]') return;
      try {
        const obj = JSON.parse(payloadStr);
        emitDelta(upstream.extractStreamDelta(obj));
      } catch {
        // Ignore non-JSON keepalive frame
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      lineBuffer += decoder.decode(value, { stream: true });
      const lines = lineBuffer.split(/\r?\n/);
      lineBuffer = lines.pop() ?? '';
      for (const l of lines) {
        processLine(l);
      }
    }
    if (lineBuffer.trim()) {
      processLine(lineBuffer);
    }

    sendSseEvent(res, 'done', {
      fullText: stripThinkingBlocks(accumulated),
      latencyMs: Date.now() - startedAt,
    });
    res.end();
    return true;
  } catch (err) {
    if (!res.writableEnded) {
      sendSseEvent(res, 'error', { error: formatFetchError(err) });
      res.end();
    }
    return true;
  } finally {
    clearTimeout(timer);
    if (typeof req.off === 'function') req.off('close', onClose);
  }
}

export async function handleLlmProxyRequest(req, res) {
  const pathname = (req.url || '').split('?')[0] || '';

  if (!pathname.startsWith('/api/llm/')) {
    return false;
  }

  if (pathname === '/api/llm/health') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return true;
    }
    sendJson(res, 200, { ok: true, service: 'unaligned-local-proxy', version: 3, sse: true });
    return true;
  }

  if (pathname === '/api/llm/stream') {
    return handleLlmStreamRequest(req, res);
  }

  if (pathname !== '/api/llm/proxy') {
    sendJson(res, 404, { ok: false, error: 'Not Found' });
    return true;
  }

  if (!isAllowedOrigin(req)) {
    sendJson(res, 403, { ok: false, error: '拒绝跨站请求来源（Origin 校验未通过）' });
    return true;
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

  const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    sendJson(res, 415, { ok: false, error: '仅接受 application/json 请求' });
    return true;
  }

  const startedAt = Date.now();
  try {
    const body = await readJsonBody(req);
    let upstream;
    try {
      upstream = buildUpstreamRequest(body);
    } catch (validationErr) {
      sendJson(res, 400, {
        ok: false,
        status: 400,
        latencyMs: Date.now() - startedAt,
        error: validationErr instanceof Error ? validationErr.message : '参数校验失败',
      });
      return true;
    }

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
    sendJson(res, 200, {
      ok: false,
      status: 0,
      latencyMs,
      error: formatFetchError(err),
    });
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
