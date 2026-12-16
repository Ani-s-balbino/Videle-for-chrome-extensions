import { describe, expect, it, vi } from 'vitest';
import { classifyDirectSrc, DirectFileError, fetchVideoFile } from '../../src/capture/direct-file';
import { pickMimeType } from '../../src/capture/tab-recorder';

describe('classifyDirectSrc', () => {
  it('reconhece arquivo direto, streaming e ausência', () => {
    expect(classifyDirectSrc('https://cdn.exemplo.com/aula.mp4?token=1')).toBe('file');
    expect(classifyDirectSrc('https://cdn.exemplo.com/aula/master.m3u8')).toBe('stream');
    expect(classifyDirectSrc('https://cdn.exemplo.com/manifest.MPD')).toBe('stream');
    expect(classifyDirectSrc('blob:https://x/123')).toBe('none');
    expect(classifyDirectSrc(null)).toBe('none');
    expect(classifyDirectSrc('lixo')).toBe('none');
  });
});

function streamResponse(chunks: Uint8Array[], headers: Record<string, string>, status = 200) {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((x) => c.enqueue(x));
      c.close();
    },
  });
  return new Response(body, { status, headers });
}

describe('fetchVideoFile', () => {
  it('baixa com cookies do próprio site e informa progresso', async () => {
    const fetchImpl = vi.fn(async () => streamResponse([new Uint8Array(3), new Uint8Array(2)], { 'content-type': 'video/mp4', 'content-length': '5' }));
    const progress: number[] = [];
    const blob = await fetchVideoFile('https://cdn/x.mp4', { fetchImpl: fetchImpl as never, onProgress: (g) => progress.push(g) });
    expect(blob.size).toBe(5);
    expect(blob.type).toBe('video/mp4');
    expect(progress).toEqual([3, 5]);
    expect((fetchImpl.mock.calls[0] as unknown[])[1]).toMatchObject({ credentials: 'include' });
  });

  it('recusa HTTP de erro, tipo errado e tamanho acima do limite', async () => {
    await expect(fetchVideoFile('https://c/x', { fetchImpl: (async () => new Response('', { status: 403 })) as never })).rejects.toMatchObject({ code: 'http' });
    await expect(
      fetchVideoFile('https://c/x', { fetchImpl: (async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })) as never }),
    ).rejects.toMatchObject({ code: 'type' });
    await expect(
      fetchVideoFile('https://c/x', { maxBytes: 4, fetchImpl: (async () => streamResponse([new Uint8Array(3), new Uint8Array(3)], { 'content-type': 'video/mp4' })) as never }),
    ).rejects.toMatchObject({ code: 'size' });
    await expect(
      fetchVideoFile('https://c/x', { maxBytes: 4, fetchImpl: (async () => streamResponse([], { 'content-type': 'video/mp4', 'content-length': '10' })) as never }),
    ).rejects.toBeInstanceOf(DirectFileError);
  });

  it('erro de rede vira DirectFileError', async () => {
    await expect(fetchVideoFile('https://c/x', { fetchImpl: (async () => { throw new TypeError('x'); }) as never })).rejects.toMatchObject({ code: 'network' });
  });
});

describe('pickMimeType', () => {
  it('prefere WebM VP8/Opus e devolve vazio se nada for suportado', () => {
    expect(pickMimeType(() => true)).toBe('video/webm;codecs=vp8,opus');
    expect(pickMimeType((t) => t === 'video/webm')).toBe('video/webm');
    expect(pickMimeType(() => false)).toBe('');
  });
});
