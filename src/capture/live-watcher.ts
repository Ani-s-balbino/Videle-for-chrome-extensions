/**
 * Audiodescrição ao vivo automática (D-023): olha a aba a cada poucos segundos e, quando a imagem muda de verdade
 * (novo slide, nova cena) e fica estável, pede uma descrição. Nada é gravado; só a imagem do momento da troca é
 * enviada, depois do consentimento.
 *
 * A comparação usa uma "assinatura" pequena da imagem (32×18 em tons de cinza), barata de calcular a cada amostra.
 */
import { CaptureError, streamIdFor } from './tab-recorder';

export const SIG_W = 32;
export const SIG_H = 18;
/** Diferença média (0–255) a partir da qual a cena mudou em relação à última descrita. */
export const SCENE_CHANGE = 14;
/** Diferença máxima entre duas amostras seguidas para considerar a imagem estável (fim de transição). */
export const STABLE = 6;
export const SAMPLE_MS = 2000;
/** Intervalo mínimo entre duas descrições, para não falar em cima da aula nem estourar o limite do Gemini. */
export const MIN_GAP_MS = 8000;

/** Assinatura em tons de cinza de um RGBA já reduzido para SIG_W×SIG_H. */
export function signatureFromRgba(rgba: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) out[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
  return out;
}

export function signatureDiff(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length || !a.length) return 255;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

/**
 * Decide, a cada amostra, se é hora de descrever. Puro (sem DOM), para testar.
 * Descreve a primeira imagem, e depois só quando ela difere da última descrita e já parou de mudar.
 */
export class SceneDecider {
  private lastDescribed: Uint8Array | null = null;
  private previous: Uint8Array | null = null;
  private lastAt = -Infinity;

  shouldDescribe(sig: Uint8Array, now: number): boolean {
    const prev = this.previous;
    this.previous = sig;
    if (now - this.lastAt < MIN_GAP_MS) return false;
    if (!this.lastDescribed) return true;
    const changed = signatureDiff(sig, this.lastDescribed) >= SCENE_CHANGE;
    const stable = !!prev && signatureDiff(sig, prev) <= STABLE;
    return changed && stable;
  }

  described(sig: Uint8Array, now: number): void {
    this.lastDescribed = sig;
    this.lastAt = now;
  }

  reset(): void {
    this.lastDescribed = null;
    this.previous = null;
    this.lastAt = -Infinity;
  }
}

export interface LiveWatcherDeps {
  /** true enquanto o vídeo toca (sem conexão com o player, considera tocando). */
  isPlaying(): boolean;
  /** true enquanto uma descrição está sendo feita ou falada (a amostra é pulada). */
  isBusy(): boolean;
  /** Pede a descrição da imagem (JPEG) da troca de cena. */
  onScene(jpeg: Blob): Promise<void>;
  onError(message: string): void;
}

export interface LiveWatcher {
  stop(): void;
  /** Esquece a última cena descrita (ex.: depois de pular no vídeo), para descrever a próxima amostra. */
  reset(): void;
}

/** Precisa ser chamada direto do clique: a primeira chamada assíncrona é a da captura da aba. */
export async function startLiveWatcher(tabId: number, deps: LiveWatcherDeps, maxWidth = 960): Promise<LiveWatcher> {
  let id: string;
  try {
    id = await streamIdFor(tabId);
  } catch (e) {
    const msg = String((e as Error).message);
    if (/invoked|activeTab|permission/i.test(msg)) {
      throw new CaptureError('O Chrome só deixa ver a aba depois que o Videle é aberto nela. Com o foco na página do vídeo, pressione Alt+Shift+V (ou use o menu de contexto) e tente de novo.', 'not-invoked');
    }
    throw new CaptureError(`O Chrome não permitiu ver esta aba (${msg}).`, 'denied');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: id, maxWidth, maxHeight: Math.round((maxWidth * 9) / 16), maxFrameRate: 2 } } as unknown as MediaTrackConstraints,
  });
  const video = document.createElement('video');
  video.muted = true;
  video.srcObject = stream;
  await video.play();

  const small = document.createElement('canvas');
  small.width = SIG_W;
  small.height = SIG_H;
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  const full = document.createElement('canvas');
  const decider = new SceneDecider();
  let stopped = false;
  let running = false;

  const tick = async () => {
    if (stopped || running || !video.videoWidth || !deps.isPlaying() || deps.isBusy()) return;
    running = true;
    try {
      sctx.drawImage(video, 0, 0, SIG_W, SIG_H);
      const sig = signatureFromRgba(sctx.getImageData(0, 0, SIG_W, SIG_H).data);
      const now = performance.now();
      if (!decider.shouldDescribe(sig, now)) return;
      full.width = video.videoWidth;
      full.height = video.videoHeight;
      full.getContext('2d')!.drawImage(video, 0, 0);
      const jpeg = await new Promise<Blob | null>((r) => full.toBlob(r, 'image/jpeg', 0.8));
      if (!jpeg || stopped) return;
      decider.described(sig, now);
      await deps.onScene(jpeg);
    } catch (e) {
      deps.onError((e as Error).message || 'falha ao ler a tela');
    } finally {
      running = false;
    }
  };
  const timer = window.setInterval(() => void tick(), SAMPLE_MS);
  // A aba deixou de ser capturada (aba fechada, outra captura): avisa e para.
  stream.getVideoTracks()[0]?.addEventListener('ended', () => {
    if (!stopped) deps.onError('a captura da aba terminou');
  });

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      window.clearInterval(timer);
      video.srcObject = null;
      stream.getTracks().forEach((t) => t.stop());
    },
    reset() {
      decider.reset();
    },
  };
}
