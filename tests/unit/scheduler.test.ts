import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DescriptionScheduler } from '../../src/speech/scheduler';
import type { PlayerState } from '../../src/shared/messages';
import type { Segment } from '../../src/shared/types';

const desc = (id: string, startMs: number, endMs = startMs + 1000): Segment => ({ id, type: 'description', startMs, endMs, text: `d${id}` });
const st = (currentMs: number, paused = false): PlayerState => ({ currentMs, durationMs: 60_000, paused, rate: 1, ended: false });

function setup() {
  let clock = 0;
  const speaks: { text: string; signal: AbortSignal; resolve: () => void }[] = [];
  const deps = {
    speak: vi.fn((text: string, signal: AbortSignal) =>
      new Promise<void>((resolve, reject) => {
        speaks.push({ text, signal, resolve });
        signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
      }),
    ),
    pauseVideo: vi.fn(),
    playVideo: vi.fn(),
    now: () => clock,
    onSkipped: vi.fn(),
    onError: vi.fn(),
  };
  const s = new DescriptionScheduler(deps);
  let lastVideo = 0;
  /**
   * Envia um estado do player. Por padrão o relógio avança o mesmo que o vídeo (reprodução normal);
   * `dt` explícito simula salto (dt pequeno com grande mudança de posição).
   */
  const tick = (ms: number, paused = false, dt?: number) => {
    clock += dt ?? Math.max(0, ms - lastVideo);
    lastVideo = ms;
    s.onState(st(ms, paused));
  };
  return { s, deps, speaks, tick, setClock: (v: number) => (clock = v), setVideo: (v: number) => (lastVideo = v) };
}

describe('fila de audiodescrição', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
    t.s.setDescriptions([desc('a', 5000), desc('b', 10_000), { ...desc('c', 0), type: 'speech' }]);
  });

  it('não fala nada sem ativação explícita (VID-023)', () => {
    t.tick(0);
    t.tick(6000);
    expect(t.deps.speak).not.toHaveBeenCalled();
  });

  it('pausa, descreve e retoma no modo pausar-e-descrever', async () => {
    t.tick(0);
    t.s.start('pause');
    t.tick(4000);
    expect(t.deps.speak).not.toHaveBeenCalled();
    t.tick(5100);
    expect(t.deps.speak).toHaveBeenCalledTimes(1);
    expect(t.deps.pauseVideo).toHaveBeenCalledTimes(1);
    t.tick(5150, true);
    t.speaks[0].resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(t.deps.playVideo).toHaveBeenCalledTimes(1);
    expect(t.s.speaking).toBeNull();
  });

  it('salto no player cancela a fala e não retoma (VID-008, VID-019)', async () => {
    t.tick(0);
    t.s.start('pause');
    t.tick(1000);
    t.tick(5100);
    const gen = t.s.generationId;
    t.tick(30_000, true, 100); // seek
    expect(t.speaks[0].signal.aborted).toBe(true);
    expect(t.s.generationId).toBeGreaterThan(gen);
    await Promise.resolve();
    expect(t.deps.playVideo).not.toHaveBeenCalled();
    // A descrição "b" (10 s) ficou para trás do ponto de salto e não deve ser falada depois.
    t.tick(31_000);
    expect(t.deps.speak).toHaveBeenCalledTimes(1);
  });

  it('voltar no vídeo permite ouvir de novo descrições à frente do novo ponto', () => {
    t.tick(0);
    t.s.start('pause');
    t.tick(20_000, false, 100); // salto para frente
    t.tick(3000, false, 100); // salto para trás
    t.tick(5100);
    expect(t.speaks.map((x) => x.text)).toEqual(['da']);
  });

  it('parar interrompe a fala e esvazia a fila (VID-009)', () => {
    t.tick(0);
    t.s.start('pause');
    t.tick(1000);
    t.tick(5100);
    t.s.stop();
    expect(t.speaks[0].signal.aborted).toBe(true);
    t.tick(11_000 - 1000 + 1000); // continua tocando
    expect(t.deps.speak).toHaveBeenCalledTimes(1);
    expect(t.s.active).toBe(false);
  });

  it('descrições vencidas não são faladas', () => {
    t.s.setDescriptions([desc('a', 5000, 5500)]);
    t.tick(0);
    t.s.start('pause');
    // atualizações chegaram tarde (aba em segundo plano), mas sem salto
    t.setClock(9000);
    t.s.onState(st(9000));
    expect(t.deps.speak).not.toHaveBeenCalled();
    expect(t.deps.onSkipped).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), 'expired');
  });

  it('se o usuário retoma o vídeo durante a fala, a fala é interrompida (sem vozes sobrepostas)', () => {
    t.tick(0);
    t.s.start('pause');
    t.tick(1000);
    t.tick(5100);
    t.tick(5100, true); // nós pausamos
    t.tick(5100, false); // usuário deu play
    expect(t.speaks[0].signal.aborted).toBe(true);
  });

  it('modo sob demanda só fala quando pedido', () => {
    t.tick(0);
    t.s.start('on-demand');
    t.tick(1000);
    t.tick(6000);
    expect(t.deps.speak).not.toHaveBeenCalled();
    expect(t.s.describeNow()?.id).toBe('a');
    expect(t.deps.speak).toHaveBeenCalledTimes(1);
    expect(t.deps.pauseVideo).not.toHaveBeenCalled();
  });

  it('nunca fala duas descrições ao mesmo tempo', () => {
    t.tick(0);
    t.s.start('on-demand');
    t.tick(12_000 - 0);
    t.s.speakSegment(desc('x', 1));
    t.s.speakSegment(desc('y', 2));
    expect(t.speaks[0].signal.aborted).toBe(true);
    expect(t.speaks[1].signal.aborted).toBe(false);
  });
});

describe('sincronizar audiodescrição (VID-025)', () => {
  it('cancela a fala obsoleta, marca as anteriores como vencidas e prepara a próxima', async () => {
    const t = setup();
    t.s.setDescriptions([desc('a', 5000), desc('b', 10_000), desc('c', 20_000)]);
    t.tick(0);
    t.s.start('pause');
    t.tick(5100);
    expect(t.speaks).toHaveLength(1);
    const old = t.speaks[0].signal;
    const gen = t.s.generationId;
    const r = t.s.resync(st(12_000, true));
    expect(old.aborted).toBe(true);
    expect(t.s.generationId).toBeGreaterThan(gen);
    expect(r.next?.id).toBe('c');
    expect(r.skipped).toBe(2);
    expect(t.s.active).toBe(true);
    // ao seguir dali, b (vencida) não é falada; c sim
    t.setClock(100_000);
    t.setVideo(12_000);
    t.tick(15_000);
    expect(t.speaks).toHaveLength(1);
    t.tick(20_100);
    expect(t.speaks.at(-1)?.text).toBe('dc');
  });

  it('voltar no vídeo e sincronizar libera descrições que estavam marcadas como faladas', () => {
    const t = setup();
    t.s.setDescriptions([desc('a', 5000), desc('b', 10_000)]);
    t.tick(0);
    t.s.start('pause');
    t.tick(11_000);
    const r = t.s.resync(st(4000, false));
    expect(r.next?.id).toBe('a');
    expect(r.skipped).toBe(0);
  });

  it('não liga a audiodescrição automática quando ela está desligada', () => {
    const t = setup();
    t.s.setDescriptions([desc('a', 5000)]);
    t.s.resync(st(0));
    expect(t.s.active).toBe(false);
    t.tick(5100);
    expect(t.deps.speak).not.toHaveBeenCalled();
  });

  it('cancelSpeech para a fala mas mantém a audiodescrição ativa', () => {
    const t = setup();
    t.s.setDescriptions([desc('a', 5000)]);
    t.tick(0);
    t.s.start('pause');
    t.tick(5100);
    t.s.cancelSpeech();
    expect(t.speaks[0].signal.aborted).toBe(true);
    expect(t.s.active).toBe(true);
  });
});

describe('pré-geração da voz', () => {
  it('pede a voz das próximas descrições antes de o vídeo chegar nelas, uma vez cada', () => {
    const warm = vi.fn();
    const s = new DescriptionScheduler({ speak: vi.fn(() => Promise.resolve()), pauseVideo: vi.fn(), playVideo: vi.fn(), now: () => 0, warm });
    s.setDescriptions([desc('a', 10_000), desc('b', 20_000), desc('c', 30_000), desc('far', 200_000)]);
    s.onState(st(0, true));
    expect(warm).not.toHaveBeenCalled(); // desligada: nada é pedido
    s.start('pause');
    s.onState(st(1000, true));
    expect(warm.mock.calls.map((c) => c[0])).toEqual(['da', 'db']);
    s.onState(st(1200, true));
    expect(warm).toHaveBeenCalledTimes(2);
  });
});
