/** Gemini TTS: o texto da descrição é enviado ao Google (consentimento próprio, purpose 'tts'). */
import { GEMINI_VOICES, TTS_TIMEOUT_MS } from '../providers/config';
import { synthesize, type ConsentToken } from '../providers/gemini';
import { PcmPlayer } from './audio-player';
import { abortError, type SpeakOptions, type SpeechEngine, type VoiceOption } from './engine';
import { base64ToBytes, decodePcm16, type DecodedPcm } from './pcm';

const STYLE = 'Narre de forma clara, natural e informativa, sem teatralização, em ritmo confortável';

export class GeminiTtsEngine implements SpeechEngine {
  readonly id = 'gemini' as const;
  readonly label = 'Gemini TTS (remoto)';
  readonly remote = true;
  private player = new PcmPlayer();
  /** Cache por sessão: chave inclui modelo e voz (spec §7.3). */
  private cache = new Map<string, DecodedPcm>();
  /** Pedidos em andamento, para a fala reaproveitar o que a pré-geração já pediu. */
  private inflight = new Map<string, Promise<DecodedPcm>>();

  constructor(
    private getKey: () => Promise<string | null>,
    private getModel: () => string,
    private getConsent: () => (ConsentToken & { purpose: 'tts' }) | null,
  ) {}

  async listVoices(): Promise<VoiceOption[]> {
    return GEMINI_VOICES.map((v) => ({ id: v, label: v, lang: 'multilíngue' }));
  }

  clearCache() {
    this.cache.clear();
  }

  async prepare(text: string, voice: string, signal: AbortSignal): Promise<DecodedPcm> {
    const model = this.getModel();
    const key = `${model}|${voice}|${text}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const p = this.fetchPcm(key, model, text, voice, signal).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private async fetchPcm(key: string, model: string, text: string, voice: string, signal: AbortSignal): Promise<DecodedPcm> {
    const consent = this.getConsent();
    if (!consent) throw new Error('Gemini TTS não autorizado nesta sessão.');
    const apiKey = await this.getKey();
    if (!apiKey) throw new Error('Cadastre a chave do Gemini nas Configurações.');
    const audio = await synthesize(consent, model, text, voice, STYLE, { apiKey, signal, timeoutMs: TTS_TIMEOUT_MS });
    const pcm = decodePcm16(base64ToBytes(audio.base64), audio.mimeType);
    this.cache.set(key, pcm);
    return pcm;
  }

  async warm(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void> {
    await this.prepare(text, opts.voiceId || 'Kore', signal);
  }

  async speak(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void> {
    const pcm = await this.prepare(text, opts.voiceId || 'Kore', signal);
    if (signal.aborted) throw abortError();
    this.player.enqueue(pcm.samples, pcm.sampleRate, opts.volume, 1);
    // A velocidade do Gemini é controlada pelo estilo; não alteramos o pitch com playbackRate.
    await this.player.waitUntilDone(signal);
  }
}
