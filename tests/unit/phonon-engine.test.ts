/// <reference types="node" />
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { PhononEngine, voiceLabel, type PhononDeps } from '../../src/phonon/engine';
import { BUNDLED_MODEL, BUNDLED_VOICES, DEFAULT_VOICE_ID } from '../../src/phonon/catalog';

/** Cabeçalho safetensors mínimo de voz com o embedding indicado. */
function voiceBytes(sig = 'ba7a5a45', epoch = '300'): ArrayBuffer {
  const header = JSON.stringify({ speaker_wavs: { dtype: 'F32', shape: [1, 1, 1], data_offsets: [0, 4] }, __metadata__: { sig, epoch } });
  const h = new TextEncoder().encode(header);
  const buf = new ArrayBuffer(8 + h.length + 4);
  new DataView(buf).setBigUint64(0, BigInt(h.length), true);
  new Uint8Array(buf, 8).set(h);
  return buf;
}

const CONFIG = JSON.stringify({ languages: ['pt'], embeddings_ext: ['ba7a5a45@300'] });

function fakeFetch(overrides: Record<string, Response | null> = {}) {
  return vi.fn(async (url: string) => {
    const path = String(url).replace('ext://', '');
    if (path in overrides) {
      const r = overrides[path];
      if (!r) throw new TypeError('Failed to fetch');
      return r;
    }
    if (path.endsWith('config.json')) return new Response(CONFIG);
    if (path.endsWith('.safetensors')) return new Response(voiceBytes());
    return new Response('', { status: 404 });
  }) as unknown as typeof fetch;
}

function fakeRuntime(chunks = 2) {
  const instance = {
    languages: ['pt'],
    sampleRate: 24000,
    device: 'wasm',
    threads: 4,
    dispose: vi.fn(),
    stream: vi.fn(async function* (_text: string, o: { voice?: string; signal?: AbortSignal }) {
      for (let i = 0; i < chunks; i++) {
        if (o.signal?.aborted) return;
        yield new Float32Array(1920);
      }
    }),
  };
  const load = vi.fn(async () => instance);
  return { instance, load, loadRuntime: async () => ({ PhononTTS: { load } }) as never };
}

function makeEngine(extra: Partial<PhononDeps> = {}) {
  const rt = fakeRuntime();
  const player = { enqueue: vi.fn(), waitUntilDone: vi.fn(async () => undefined), stop: vi.fn() };
  const engine = new PhononEngine({
    loadRuntime: rt.loadRuntime,
    resolveUrl: (p) => `ext://${p}`,
    fetchImpl: fakeFetch(),
    player,
    ...extra,
  });
  return { engine, rt, player };
}

const signal = () => new AbortController().signal;
const opts = (voiceId = '') => ({ voiceId, lang: 'pt-BR', rate: 1, volume: 1 });

describe('PhononEngine com modelo incluído', () => {
  it('carrega em português com caminhos do pacote e todas as vozes do catálogo', async () => {
    const { engine, rt } = makeEngine();
    const r = await engine.load({ kind: 'bundled' }, 'pt');
    expect(r.status).toBe('available');
    const arg = (rt.load.mock.calls[0] as unknown as [Record<string, any>])[0];
    expect(arg.lang).toBe('pt');
    expect(arg.quant).toBe('q8');
    expect(arg.cache).toBe(false);
    expect(arg.model.weights.q8).toBe(`ext://${BUNDLED_MODEL.dir}model.q8.gguf`);
    expect(arg.model.tokenizer).toBe(`ext://${BUNDLED_MODEL.dir}tokenizer.json`);
    expect(Object.keys(arg.model.voices)).toEqual(BUNDLED_VOICES.map((v) => v.id));
    expect(arg.model.defaultVoice).toBe(DEFAULT_VOICE_ID);
    expect(engine.ready).toBe(true);
  });

  it('recusa idioma diferente de pt sem iniciar o runtime', async () => {
    const { engine, rt } = makeEngine();
    const r = await engine.load({ kind: 'bundled' }, 'en');
    expect(r.status).toBe('incompatible');
    expect(rt.load).not.toHaveBeenCalled();
  });

  it('informa indisponível quando o modelo não está no pacote', async () => {
    const { engine, rt } = makeEngine({ fetchImpl: fakeFetch({ [`${BUNDLED_MODEL.dir}config.json`]: new Response('', { status: 404 }) }) });
    const r = await engine.load({ kind: 'bundled' }, 'pt');
    expect(r.status).toBe('unavailable');
    expect(rt.load).not.toHaveBeenCalled();
    expect(await engine.bundledAvailable()).toBe(false);
  });

  it('recusa voz de outra família de modelo', async () => {
    const lira = BUNDLED_VOICES.find((v) => v.id === 'Lira')!;
    const { engine } = makeEngine({ fetchImpl: fakeFetch({ [BUNDLED_MODEL.dir + lira.file]: new Response(voiceBytes('deadbeef')) }) });
    const r = await engine.load({ kind: 'bundled' }, 'pt');
    expect(r.status).toBe('incompatible');
    expect(r.message).toContain('Lira');
  });

  it('reaproveita a instância e une carregamentos simultâneos', async () => {
    const { engine, rt } = makeEngine();
    const [a, b] = await Promise.all([engine.load({ kind: 'bundled' }, 'pt'), engine.load({ kind: 'bundled' }, 'pt')]);
    await engine.load({ kind: 'bundled' }, 'pt');
    expect(a.status).toBe('available');
    expect(b.status).toBe('available');
    expect(rt.load).toHaveBeenCalledTimes(1);
  });

  it('traduz falha do runtime em mensagem e não fica pronto', async () => {
    const { engine } = makeEngine({ loadRuntime: async () => ({ PhononTTS: { load: async () => { throw new Error('out of memory'); } } }) as never });
    const r = await engine.load({ kind: 'bundled' }, 'pt');
    expect(r.status).toBe('unavailable');
    expect(r.message).toMatch(/Memória/);
    expect(engine.ready).toBe(false);
  });

  it('fala com a voz escolhida no player compartilhado e cai para a padrão se o id não existe', async () => {
    const { engine, rt, player } = makeEngine();
    await engine.load({ kind: 'bundled' }, 'pt');
    await engine.speak('Olá', opts('6HftnVU1XqVBJS8t'), signal());
    expect(rt.instance.stream.mock.calls[0][1].voice).toBe('6HftnVU1XqVBJS8t');
    expect(player.enqueue).toHaveBeenCalledTimes(2);
    expect(player.enqueue.mock.calls[0][1]).toBe(24000);
    await engine.speak('Olá', opts('inexistente'), signal());
    expect(rt.instance.stream.mock.calls[1][1].voice).toBe(BUNDLED_VOICES[0].id);
  });

  it('cancelamento lança AbortError e para o player', async () => {
    const { engine, player } = makeEngine();
    await engine.load({ kind: 'bundled' }, 'pt');
    const c = new AbortController();
    player.enqueue.mockImplementationOnce(() => c.abort());
    await expect(engine.speak('Olá', opts(), c.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(player.stop).toHaveBeenCalled();
  });

  it('speak antes de carregar dá erro claro', async () => {
    const { engine } = makeEngine();
    await expect(engine.speak('Olá', opts(), signal())).rejects.toThrow(/não está carregado/);
  });

  it('dispose libera o runtime, é idempotente e permite recarregar', async () => {
    const { engine, rt } = makeEngine();
    await engine.load({ kind: 'bundled' }, 'pt');
    engine.dispose();
    engine.dispose();
    expect(rt.instance.dispose).toHaveBeenCalledTimes(1);
    expect(engine.ready).toBe(false);
    await engine.load({ kind: 'bundled' }, 'pt');
    expect(rt.load).toHaveBeenCalledTimes(2);
  });

  it('lista as vozes do catálogo mesmo antes de carregar', async () => {
    const { engine } = makeEngine();
    const voices = await engine.listVoices();
    expect(voices.map((v) => v.id)).toEqual(BUNDLED_VOICES.map((v) => v.id));
    expect(voices[0].label).toContain('Isadora');
  });
});

describe('catálogo de vozes', () => {
  it('Isadora é a padrão e todos os ids são únicos', () => {
    expect(BUNDLED_VOICES.find((v) => v.id === DEFAULT_VOICE_ID)?.name).toBe('Isadora');
    expect(new Set(BUNDLED_VOICES.map((v) => v.id)).size).toBe(BUNDLED_VOICES.length);
  });

  it('voz sem origem confirmada é identificada como tal', () => {
    expect(voiceLabel(BUNDLED_VOICES.find((v) => v.id === 'Lira')!)).toMatch(/origem não confirmada/);
  });

  // Só roda onde os arquivos do modelo estão presentes (não vão para o git).
  const dir = `public/${BUNDLED_MODEL.dir}`;
  it.skipIf(!existsSync(dir + BUNDLED_MODEL.config))('arquivos locais batem com o catálogo e com o modelo', async () => {
    const { checkConfig, checkVoiceFile, checkVoiceMatchesModel } = await import('../../src/phonon/validate');
    const config = readFileSync(dir + BUNDLED_MODEL.config, 'utf8');
    expect(checkConfig(config, 'pt').status).toBe('available');
    for (const f of [BUNDLED_MODEL.tokenizer, BUNDLED_MODEL.weightsQ8]) expect(existsSync(dir + f)).toBe(true);
    for (const v of BUNDLED_VOICES) {
      const b = readFileSync(dir + v.file);
      const check = checkVoiceFile(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
      expect(check.status).toBe('available');
      expect(checkVoiceMatchesModel(check.header!, config).status).toBe('available');
    }
  });
});
