/**
 * Fila temporal da audiodescrição (spec §7.2, §24.2; Plano Mestre §8.2; RN-010, RN-011).
 * - "pause": ao alcançar uma descrição, pausa o vídeo, fala e retoma.
 * - "on-demand": só fala quando o usuário pede.
 * Seek, troca de vídeo e "parar" incrementam a geração e cancelam tudo que estiver pendente.
 * Nunca há duas falas simultâneas.
 */
import type { PlayerState } from '../shared/messages';
import type { Segment, SyncMode } from '../shared/types';
import { isAbort } from './engine';

export interface SchedulerDeps {
  speak(text: string, signal: AbortSignal): Promise<void>;
  pauseVideo(): void;
  playVideo(): void;
  now(): number;
  onSpeaking?(segment: Segment | null): void;
  onSkipped?(segment: Segment, reason: 'expired'): void;
  onError?(error: unknown): void;
  /** Pré-gera a voz de uma descrição que vem logo adiante (opcional). */
  warm?(text: string, signal: AbortSignal): void;
}

/** Quantas descrições adiante têm a voz pré-gerada, e até que distância do ponto atual. */
export const WARM_AHEAD = 2;
export const WARM_WINDOW_MS = 45_000;

/** Tolerância para considerar que o player "saltou". */
export const SEEK_THRESHOLD_MS = 1500;
/** Depois do fim da janela da descrição, ela está vencida. */
export const LATE_GRACE_MS = 2500;
/** Na sincronização manual, descrições que começaram até este tanto antes do ponto atual ainda contam como próximas. */
export const RESYNC_TOLERANCE_MS = 300;

export interface ResyncResult {
  /** Próxima descrição que será falada (ou null se não há mais depois deste ponto). */
  next: Segment | null;
  /** Quantas descrições anteriores ao ponto ficaram marcadas como vencidas. */
  skipped: number;
}

export class DescriptionScheduler {
  private descriptions: Segment[] = [];
  private spoken = new Set<string>();
  private generation = 0;
  private current: { controller: AbortController; segment: Segment; generation: number; pausedByUs: boolean } | null = null;
  private last: { state: PlayerState; at: number } | null = null;
  private lastSpoken: Segment | null = null;
  active = false;
  mode: SyncMode = 'pause';

  constructor(private deps: SchedulerDeps) {}

  get generationId(): number {
    return this.generation;
  }

  get speaking(): Segment | null {
    return this.current?.segment ?? null;
  }

  private warmedIds = new Set<string>();
  private warmController = new AbortController();

  /** Pede a voz das próximas descrições antes da hora, para não haver espera com o vídeo pausado. */
  private warmAhead(currentMs: number): void {
    if (!this.deps.warm) return;
    let n = 0;
    for (const d of this.descriptions) {
      if (n >= WARM_AHEAD) break;
      // Sob demanda, a descrição já alcançada também conta (é a que Descrever agora fala).
      const relevant = this.spoken.has(d.id) ? false : d.startMs >= currentMs - (this.mode === 'pause' ? 500 : 15_000);
      if (!relevant) continue;
      if (d.startMs > currentMs + WARM_WINDOW_MS) break;
      n++;
      if (this.warmedIds.has(d.id)) continue;
      this.warmedIds.add(d.id);
      this.deps.warm(d.text, this.warmController.signal);
    }
  }

  setDescriptions(segments: Segment[]): void {
    this.warmController.abort();
    this.warmController = new AbortController();
    this.warmedIds.clear();
    this.descriptions = segments.filter((s) => s.type === 'description').sort((a, b) => a.startMs - b.startMs);
    this.invalidate();
    this.spoken.clear();
  }

  /** Começa a reprodução automática (ação explícita do usuário — VID-023). */
  start(mode: SyncMode): void {
    this.mode = mode;
    this.active = true;
    if (this.last) this.markPastAsSpoken(this.last.state.currentMs);
  }

  /** Parar: interrompe a fala e esvazia a fila imediatamente (VID-009). */
  stop(): void {
    this.active = false;
    this.invalidate();
  }

  /** Chamado a cada atualização do player. */
  onState(state: PlayerState): void {
    const at = this.deps.now();
    const prev = this.last;
    this.last = { state, at };

    if (prev && this.isSeek(prev, state, at)) {
      this.invalidate();
      this.markPastAsSpoken(state.currentMs);
      return;
    }

    // O usuário retomou o vídeo enquanto falávamos com o vídeo pausado: ele quer seguir.
    if (this.current?.pausedByUs && prev?.state.paused && !state.paused) {
      this.current.pausedByUs = false;
      this.cancelCurrent();
      return;
    }

    if (this.active) this.warmAhead(state.currentMs);
    if (!this.active || this.mode !== 'pause' || state.paused || state.ended || this.current) return;

    for (const d of this.descriptions) {
      if (this.spoken.has(d.id)) continue;
      if (d.startMs > state.currentMs) break;
      const deadline = Math.max(d.endMs, d.startMs) + LATE_GRACE_MS;
      this.spoken.add(d.id);
      if (state.currentMs > deadline) {
        this.deps.onSkipped?.(d, 'expired');
        continue;
      }
      void this.say(d, true);
      return;
    }
  }

  /** Sob demanda: descreve o momento atual (a descrição mais recente já alcançada). */
  describeNow(): Segment | null {
    const t = this.last?.state.currentMs ?? 0;
    let pick: Segment | null = null;
    for (const d of this.descriptions) {
      if (d.startMs <= t + 500) pick = d;
      else break;
    }
    if (pick) void this.say(pick, false);
    return pick;
  }

  /**
   * Sincronizar audiodescrição com o vídeo (VID-025): usa o tempo real do player como nova referência,
   * cancela a fala em andamento e a fila antiga (nova geração), marca como vencidas as descrições
   * anteriores ao ponto e prepara as próximas. Não liga a reprodução automática se ela estiver desligada.
   */
  resync(state: PlayerState, toleranceMs = RESYNC_TOLERANCE_MS): ResyncResult {
    this.last = { state, at: this.deps.now() };
    this.invalidate();
    let skipped = 0;
    let next: Segment | null = null;
    for (const d of this.descriptions) {
      if (d.startMs < state.currentMs - toleranceMs) {
        this.spoken.add(d.id);
        skipped++;
      } else {
        this.spoken.delete(d.id);
        next ??= d;
      }
    }
    return { next, skipped };
  }

  /** Cancela só a fala atual e a fila (nova geração), sem desligar a audiodescrição automática. */
  cancelSpeech(): void {
    this.invalidate();
  }

  speakSegment(segment: Segment): void {
    void this.say(segment, false);
  }

  repeat(): Segment | null {
    if (this.lastSpoken) void this.say(this.lastSpoken, false);
    return this.lastSpoken;
  }

  private isSeek(prev: { state: PlayerState; at: number }, state: PlayerState, at: number): boolean {
    const elapsed = prev.state.paused || prev.state.ended ? 0 : (at - prev.at) * prev.state.rate;
    const expected = prev.state.currentMs + elapsed;
    return Math.abs(state.currentMs - expected) > SEEK_THRESHOLD_MS;
  }

  private markPastAsSpoken(currentMs: number): void {
    for (const d of this.descriptions) {
      if (d.startMs < currentMs - 300) this.spoken.add(d.id);
      else this.spoken.delete(d.id);
    }
  }

  private invalidate(): void {
    this.generation++;
    this.cancelCurrent();
  }

  private cancelCurrent(): void {
    const c = this.current;
    if (!c) return;
    this.current = null;
    c.controller.abort();
    this.deps.onSpeaking?.(null);
  }

  private async say(segment: Segment, pauseVideo: boolean): Promise<void> {
    this.cancelCurrent();
    const generation = this.generation;
    const controller = new AbortController();
    const wasPlaying = this.last ? !this.last.state.paused : false;
    const entry = { controller, segment, generation, pausedByUs: false };
    this.current = entry;
    if (pauseVideo && wasPlaying) {
      entry.pausedByUs = true;
      this.deps.pauseVideo();
    }
    this.deps.onSpeaking?.(segment);
    try {
      await this.deps.speak(segment.text, controller.signal);
      this.lastSpoken = segment;
    } catch (e) {
      if (!isAbort(e)) this.deps.onError?.(e);
    } finally {
      if (this.current === entry) {
        this.current = null;
        this.deps.onSpeaking?.(null);
        // Só retoma se nada mudou: mesma geração, ainda ativo, e fomos nós que pausamos.
        if (entry.pausedByUs && generation === this.generation && this.active && !controller.signal.aborted) {
          this.deps.playVideo();
        }
      }
    }
  }
}
