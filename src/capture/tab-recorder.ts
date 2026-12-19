/**
 * Captura da aba (D-016): grava som e imagem da aba enquanto o vídeo toca, em baixa resolução, só na memória do
 * painel. Nada é enviado aqui; o envio ao Gemini depende do consentimento pedido depois. O som da aba continua
 * tocando para a pessoa (o Chrome silencia a aba capturada, então o áudio é devolvido pelo AudioContext).
 */

export const CAPTURE_MAX_WIDTH = 640;
export const CAPTURE_MAX_FPS = 2;
export const CAPTURE_VIDEO_BPS = 300_000;
export const CAPTURE_AUDIO_BPS = 64_000;

export interface TabRecording {
  readonly mimeType: string;
  /** Tempo efetivamente gravado (sem as pausas). */
  elapsedMs(): number;
  pause(): void;
  resume(): void;
  /** Termina e devolve a gravação. */
  stop(): Promise<Blob>;
  /** Descarta tudo sem devolver. */
  cancel(): void;
}

export class CaptureError extends Error {
  constructor(
    message: string,
    readonly code: 'not-invoked' | 'unsupported' | 'denied',
  ) {
    super(message);
    this.name = 'CaptureError';
  }
}

export function pickMimeType(isSupported: (t: string) => boolean): string {
  for (const t of ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']) if (isSupported(t)) return t;
  return '';
}

export function streamIdFor(tabId: number): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
      const err = chrome.runtime.lastError;
      if (err || !id) reject(new Error(err?.message ?? 'sem id'));
      else resolve(id);
    });
  });
}

/** Precisa ser a primeira chamada assíncrona do clique (o Chrome exige que a pessoa tenha invocado a extensão na aba). */
export async function startTabRecording(tabId: number): Promise<TabRecording> {
  let id: string;
  try {
    id = await streamIdFor(tabId);
  } catch (e) {
    const msg = String((e as Error).message);
    if (/invoked|activeTab|permission/i.test(msg)) {
      throw new CaptureError('O Chrome só deixa capturar a aba depois que o Videle é aberto nela. Com o foco na página do vídeo, pressione Alt+Shift+V (ou use o menu de contexto) e tente de novo.', 'not-invoked');
    }
    throw new CaptureError(`O Chrome não permitiu capturar esta aba (${msg}).`, 'denied');
  }
  const mandatory = { chromeMediaSource: 'tab', chromeMediaSourceId: id };
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory } as unknown as MediaTrackConstraints,
    video: { mandatory: { ...mandatory, maxWidth: CAPTURE_MAX_WIDTH, maxHeight: Math.round((CAPTURE_MAX_WIDTH * 9) / 16), maxFrameRate: CAPTURE_MAX_FPS } } as unknown as MediaTrackConstraints,
  });
  const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
  if (!mimeType) {
    stream.getTracks().forEach((t) => t.stop());
    throw new CaptureError('Este Chrome não grava vídeo WebM.', 'unsupported');
  }
  const audio = new AudioContext();
  audio.createMediaStreamSource(stream).connect(audio.destination);

  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: CAPTURE_VIDEO_BPS, audioBitsPerSecond: CAPTURE_AUDIO_BPS });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  let accumulated = 0;
  let runningSince: number | null = performance.now();
  rec.start(5000);

  const release = () => {
    stream.getTracks().forEach((t) => t.stop());
    void audio.close();
  };
  const halt = () => {
    if (runningSince !== null) accumulated += performance.now() - runningSince;
    runningSince = null;
  };
  return {
    mimeType: mimeType.split(';')[0],
    elapsedMs: () => accumulated + (runningSince !== null ? performance.now() - runningSince : 0),
    pause() {
      if (rec.state !== 'recording') return;
      rec.pause();
      halt();
    },
    resume() {
      if (rec.state !== 'paused') return;
      rec.resume();
      runningSince = performance.now();
    },
    stop() {
      return new Promise<Blob>((resolve) => {
        halt();
        if (rec.state === 'inactive') {
          release();
          return resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        }
        rec.onstop = () => {
          release();
          resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        };
        rec.stop();
      });
    },
    cancel() {
      halt();
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
      chunks.length = 0;
      release();
    },
  };
}
