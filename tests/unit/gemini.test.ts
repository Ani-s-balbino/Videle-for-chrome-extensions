import { describe, expect, it, vi } from 'vitest';
import {
  analyzeVideo,
  checkKey,
  parseGoogleError,
  buildAnalysisRequest,
  classifyHttpError,
  deleteUploadedFile,
  extractAudio,
  extractText,
  GeminiError,
  postJson,
} from '../../src/providers/gemini';

const consent = { purpose: 'analysis' as const, grantedAt: 1 };

const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('adaptador Gemini', () => {
  it('monta a requisição com URL do YouTube e schema', () => {
    const r = buildAnalysisRequest({ kind: 'youtube', url: 'https://www.youtube.com/watch?v=abc' }, 'sys', 'user', true) as any;
    expect(r.contents[0].parts[0]).toEqual({ fileData: { fileUri: 'https://www.youtube.com/watch?v=abc' } });
    expect(r.generationConfig.responseMimeType).toBe('application/json');
    expect(r.generationConfig.responseSchema).toBeDefined();
    expect(r.systemInstruction.parts[0].text).toBe('sys');
  });

  it('lê texto nos dois formatos de resposta', () => {
    expect(extractText({ candidates: [{ content: { parts: [{ text: '{"a"' }, { text: ':1}' }] } }] })).toBe('{"a":1}');
    expect(extractText({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'oi' }] }] })).toBe('oi');
    expect(() => extractText({ candidates: [{ finishReason: 'SAFETY' }] })).toThrow(GeminiError);
    expect(() => extractText({})).toThrow(/sem conteúdo/);
  });

  it('lê áudio nos dois formatos', () => {
    expect(extractAudio({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: 'AAA=' } }] } }] })).toEqual({ mimeType: 'audio/L16;rate=24000', base64: 'AAA=' });
    expect(extractAudio({ steps: [{ content: [{ type: 'audio', data: 'BBB=', mime_type: 'audio/wav' }] }] })).toEqual({ mimeType: 'audio/wav', base64: 'BBB=' });
  });

  it('traduz erros HTTP', () => {
    expect(classifyHttpError(400, '{"error":{"message":"API key not valid"}}').code).toBe('invalid-key');
    expect(classifyHttpError(429, '').code).toBe('quota');
    expect(classifyHttpError(503, '').code).toBe('unavailable');
    expect(classifyHttpError(404, 'model not found').code).toBe('model-not-found');
    expect(classifyHttpError(400, 'bad').code).toBe('bad-request');
  });

  it('envia a chave em cabeçalho, nunca na URL', async () => {
    const f = vi.fn(async () => okResponse({ ok: true }));
    await postJson('https://example.test/x', {}, { apiKey: 'SEGREDO', timeoutMs: 1000, fetchImpl: f as any });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain('SEGREDO');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('SEGREDO');
  });

  it('cancela e expira', async () => {
    const hang = vi.fn((_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('a', 'AbortError')))));
    const c = new AbortController();
    const p = postJson('https://x.test', {}, { apiKey: 'k', timeoutMs: 10_000, signal: c.signal, fetchImpl: hang as any });
    c.abort();
    await expect(p).rejects.toMatchObject({ code: 'cancelled' });
    await expect(postJson('https://x.test', {}, { apiKey: 'k', timeoutMs: 20, fetchImpl: hang as any })).rejects.toMatchObject({ code: 'timeout' });
    await expect(postJson('https://x.test', {}, { apiKey: 'k', timeoutMs: 20, fetchImpl: (async () => { throw new TypeError('fail'); }) as any })).rejects.toMatchObject({ code: 'network' });
  });

  it('repete sem schema se o modelo recusar o schema', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response('Invalid JSON payload: unknown field responseSchema', { status: 400 }))
      .mockResolvedValueOnce(okResponse({ candidates: [{ content: { parts: [{ text: '{}' }] } }] }));
    const text = await analyzeVideo(consent, 'm', { kind: 'youtube', url: 'u' }, 's', 'u', { apiKey: 'k', timeoutMs: 1000, fetchImpl: f as any });
    expect(text).toBe('{}');
    const second = JSON.parse((f.mock.calls[1][1] as RequestInit).body as string);
    expect(second.generationConfig.responseSchema).toBeUndefined();
  });
});

describe('deleteUploadedFile', () => {
  it('chama DELETE com a chave no cabeçalho e recusa nomes estranhos', async () => {
    const calls: [string, RequestInit][] = [];
    const fetchImpl = (async (u: string, i: RequestInit) => {
      calls.push([u, i]);
      return new Response('{}');
    }) as unknown as typeof fetch;
    expect(await deleteUploadedFile('files/abc123', { apiKey: 'K', fetchImpl })).toBe(true);
    expect(calls[0][0]).toMatch(/\/v1beta\/files\/abc123$/);
    expect(calls[0][1].method).toBe('DELETE');
    expect((calls[0][1].headers as Record<string, string>)['x-goog-api-key']).toBe('K');
    expect(calls[0][0]).not.toContain('K');
    expect(await deleteUploadedFile('../outra/coisa', { apiKey: 'K', fetchImpl })).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('falha de rede devolve false sem lançar', async () => {
    const fetchImpl = (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch;
    expect(await deleteUploadedFile('files/x', { apiKey: 'K', fetchImpl })).toBe(false);
  });

  describe('diagnóstico de erros do Google (0.4.5)', () => {
    const aqBody = JSON.stringify({ error: { code: 401, message: 'API key not valid. Please pass a valid API key.', status: 'UNAUTHENTICATED', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'ACCESS_TOKEN_TYPE_UNSUPPORTED' }] } });

    it('reconhece a recusa de chave AQ. (ACCESS_TOKEN_TYPE_UNSUPPORTED) e mostra o motivo', () => {
      const e = classifyHttpError(401, aqBody);
      expect(e.code).toBe('key-type');
      expect(e.httpStatus).toBe(401);
      expect(e.explain()).toMatch(/HTTP 401, ACCESS_TOKEN_TYPE_UNSUPPORTED/);
    });

    it('lê o erro mesmo quando vem dentro de uma lista', () => {
      expect(parseGoogleError('[{"error":{"code":403,"status":"PERMISSION_DENIED","message":"Permission denied","details":[{"reason":"ACCESS_DENIED"}]}}]')).toEqual({ status: 'PERMISSION_DENIED', reason: 'ACCESS_DENIED', message: 'Permission denied' });
    });

    it('erro 5xx guarda status e mensagem do Google', () => {
      const e = classifyHttpError(503, '{"error":{"code":503,"message":"The model is overloaded.","status":"UNAVAILABLE"}}');
      expect(e.code).toBe('unavailable');
      expect(e.explain()).toContain('HTTP 503, UNAVAILABLE, The model is overloaded.');
    });

    it('tenta de novo após 503 e funciona na segunda vez', async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"code":503,"status":"UNAVAILABLE"}}', { status: 503 }))
        .mockResolvedValueOnce(okResponse({ ok: 1 }));
      await expect(postJson('https://x', {}, { apiKey: 'k', timeoutMs: 1000, fetchImpl, retryDelaysMs: [1] })).resolves.toEqual({ ok: 1 });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('desiste depois das novas tentativas', async () => {
      const fetchImpl = vi.fn().mockImplementation(async () => new Response('{}', { status: 500 }));
      await expect(postJson('https://x', {}, { apiKey: 'k', timeoutMs: 1000, fetchImpl, retryDelaysMs: [1, 1] })).rejects.toMatchObject({ code: 'unavailable', httpStatus: 500 });
      expect(fetchImpl).toHaveBeenCalledTimes(3);
    });

    it('não repete erros de chave', async () => {
      const fetchImpl = vi.fn().mockImplementation(async () => new Response(aqBody, { status: 401 }));
      await expect(postJson('https://x', {}, { apiKey: 'k', timeoutMs: 1000, fetchImpl, retryDelaysMs: [1] })).rejects.toMatchObject({ code: 'key-type' });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('testa a chave com GET da ficha do modelo, chave no cabeçalho', async () => {
      const fetchImpl = vi.fn().mockResolvedValue(okResponse({ name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash' }));
      await expect(checkKey('gemini-3.8-flash', { apiKey: 'AQ.abc', fetchImpl })).resolves.toBe('Gemini 3.8 Flash');
      const [url, init] = fetchImpl.mock.calls[0];
      expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash');
      expect(url).not.toContain('AQ.abc');
      expect(init.headers['x-goog-api-key']).toBe('AQ.abc');
      expect(init.method).toBeUndefined();
    });

    it('teste da chave devolve o motivo do Google', async () => {
      const fetchImpl = vi.fn().mockResolvedValue(new Response(aqBody, { status: 401 }));
      await expect(checkKey('m', { apiKey: 'AQ.x', fetchImpl })).rejects.toMatchObject({ code: 'key-type', reason: 'ACCESS_TOKEN_TYPE_UNSUPPORTED' });
    });
  });
});

describe('buildFrameRequest (audiodescrição ao vivo)', () => {
  it('envia a imagem JPEG e o pedido, sem esquema JSON', async () => {
    const { buildFrameRequest } = await import('../../src/providers/gemini');
    const req = buildFrameRequest('QUJD', 'instr', 'Momento 01:00') as any;
    expect(req.systemInstruction.parts[0].text).toBe('instr');
    expect(req.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
    expect(req.contents[0].parts[1].text).toBe('Momento 01:00');
    expect(req.generationConfig.responseMimeType).toBeUndefined();
  });
});
