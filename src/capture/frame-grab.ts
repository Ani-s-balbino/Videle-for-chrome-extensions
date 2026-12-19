/**
 * Um quadro da aba (imagem do que está na tela agora) para a audiodescrição sob demanda ao vivo.
 * Usa a mesma captura de aba do Capturar enquanto toca, só com imagem e só por um instante: nada de som,
 * nada gravado. A imagem fica na memória do painel e só é enviada depois do consentimento.
 */
import { CaptureError, streamIdFor } from './tab-recorder';

export const FRAME_MAX_WIDTH = 1280;

/** Precisa ser a primeira chamada assíncrona do clique (mesma regra do Chrome que a captura da aba). */
export async function grabTabFrame(tabId: number): Promise<Blob> {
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
    video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: id, maxWidth: FRAME_MAX_WIDTH, maxHeight: Math.round((FRAME_MAX_WIDTH * 9) / 16) } } as unknown as MediaTrackConstraints,
  });
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    // O primeiro quadro às vezes chega preto: espera um quadro novo.
    await new Promise<void>((resolve) => {
      if ('requestVideoFrameCallback' in video) (video as HTMLVideoElement).requestVideoFrameCallback(() => resolve());
      else setTimeout(resolve, 200);
      setTimeout(resolve, 1000);
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    video.srcObject = null;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new CaptureError('Não consegui ler a imagem da aba.', 'unsupported');
    return blob;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
