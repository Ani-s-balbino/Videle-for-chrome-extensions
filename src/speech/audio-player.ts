/** Toca blocos Float32 em sequência e para imediatamente quando o sinal aborta. */
import { abortError } from './engine';

export class PcmPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private nextTime = 0;

  private ensure(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.connect(this.ctx.destination);
      this.nextTime = 0;
    }
    return this.ctx;
  }

  /** Agenda um bloco; devolve o instante (no relógio do contexto) em que termina. */
  enqueue(samples: Float32Array, sampleRate: number, volume: number, rate: number): number {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') void ctx.resume();
    this.gain!.gain.value = volume;
    const buffer = ctx.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(this.gain!);
    this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.02);
    src.start(this.nextTime);
    this.nextTime += buffer.duration / rate;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
    return this.nextTime;
  }

  /** Espera o fim do que foi agendado, ou aborta. */
  waitUntilDone(signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(abortError());
      const check = () => {
        if (signal.aborted) return;
        const ctx = this.ctx;
        if (!ctx || this.sources.size === 0 || ctx.currentTime >= this.nextTime) {
          signal.removeEventListener('abort', onAbort);
          resolve();
        } else setTimeout(check, 50);
      };
      const onAbort = () => {
        this.stop();
        reject(abortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      check();
    });
  }

  stop(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* já terminou */
      }
    }
    this.sources.clear();
    this.nextTime = 0;
  }
}
