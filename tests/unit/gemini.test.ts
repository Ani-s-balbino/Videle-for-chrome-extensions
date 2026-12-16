import { describe, expect, it, vi } from 'vitest';
import {
  analyzeVideo,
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
    expect(classifyHttpError(404, 'model not found').code).toBe('bad-request');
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
});
