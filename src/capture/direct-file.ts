/**
 * Arquivo do player (D-016): quando o <video> da página toca um arquivo http(s) direto, o Videle baixa esse arquivo
 * (com a permissão do domínio dele) para enviar ao Gemini. Streaming em partes (HLS/DASH), blob: e MediaSource
 * não têm um arquivo único; nesses casos a alternativa é capturar a aba.
 */

/** Limite da File API do Gemini por arquivo. */
export const MAX_DIRECT_BYTES = 2 * 1024 * 1024 * 1024;

export type DirectSrcKind = 'file' | 'stream' | 'none';

export function classifyDirectSrc(src: string | null | undefined): DirectSrcKind {
  if (!src) return 'none';
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return 'none';
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'none';
  if (/\.(m3u8|mpd)$/i.test(u.pathname)) return 'stream';
  return 'file';
}

export class DirectFileError extends Error {
  constructor(
    message: string,
    readonly code: 'http' | 'type' | 'size' | 'network' | 'aborted',
  ) {
    super(message);
    this.name = 'DirectFileError';
  }
}

const OK_TYPE = /^(video|audio)\/|^application\/octet-stream|^binary\/octet-stream/i;

export interface FetchVideoOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  maxBytes?: number;
  onProgress?: (receivedBytes: number, totalBytes: number) => void;
}

/** Baixa o arquivo do player. Envia os cookies do próprio site do vídeo, como o player faria; nada vai para terceiros. */
export async function fetchVideoFile(src: string, opts: FetchVideoOptions = {}): Promise<Blob> {
  const f = opts.fetchImpl ?? fetch;
  const max = opts.maxBytes ?? MAX_DIRECT_BYTES;
  let res: Response;
  try {
    res = await f(src, { credentials: 'include', signal: opts.signal, cache: 'no-store' });
  } catch (e) {
    if (opts.signal?.aborted) throw new DirectFileError('Download cancelado.', 'aborted');
    throw new DirectFileError('Não consegui baixar o arquivo do player (erro de rede ou bloqueio do site).', 'network');
  }
  if (!res.ok) throw new DirectFileError(`O site recusou o download do arquivo do player (HTTP ${res.status}).`, 'http');
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
  if (type && !OK_TYPE.test(type)) throw new DirectFileError(`O endereço do player não é um arquivo de vídeo (${type}).`, 'type');
  const total = Number(res.headers.get('content-length') ?? 0);
  if (total > max) throw new DirectFileError('O arquivo do player passa de 2 GB, o limite do Gemini.', 'size');
  if (!res.body) {
    const b = await res.blob();
    if (b.size > max) throw new DirectFileError('O arquivo do player passa de 2 GB, o limite do Gemini.', 'size');
    return b;
  }
  const reader = res.body.getReader();
  const parts: BlobPart[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > max) {
        await reader.cancel();
        throw new DirectFileError('O arquivo do player passa de 2 GB, o limite do Gemini.', 'size');
      }
      parts.push(value);
      opts.onProgress?.(received, total);
    }
  } catch (e) {
    if (e instanceof DirectFileError) throw e;
    if (opts.signal?.aborted) throw new DirectFileError('Download cancelado.', 'aborted');
    throw new DirectFileError('O download do arquivo do player foi interrompido.', 'network');
  }
  return new Blob(parts, { type: type && type !== 'application/octet-stream' ? type : 'video/mp4' });
}
