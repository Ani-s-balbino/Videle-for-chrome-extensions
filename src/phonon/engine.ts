/**
 * Motor Phonon local: runtime WebAssembly empacotado (phonon-tts, MIT/Apache-2.0),
 * modelo-base e voz fornecidos pelo usuário (DECISIONS D-001).
 * Os arquivos chegam ao runtime como blob: URLs — nenhuma requisição de rede, nenhum cache
 * em disco (cache: false).
 */
import { PcmPlayer } from '../speech/audio-player';
import { abortError, type SpeakOptions, type SpeechEngine, type VoiceOption } from '../speech/engine';
import { checkConfig, checkModelFiles, checkVoiceFile, type ModelFiles, type PhononCheck } from './validate';

type PhononModule = typeof import('phonon-tts');
type PhononInstance = Awaited<ReturnType<PhononModule['PhononTTS']['load']>>;

export const VOICE_NAME = 'usuario';

export interface PhononLoadInput {
  model: ModelFiles;
  voice: File;
  lang: string;
  onProgress?: (text: string) => void;
}

export class PhononEngine implements SpeechEngine {
  readonly id = 'phonon' as const;
  readonly label = 'Phonon local (no seu computador)';
  readonly remote = false;
  private tts: PhononInstance | null = null;
  private urls: string[] = [];
  private player = new PcmPlayer();
  private loadedKey = '';
  info: { device: string; threads: number; languages: string[] } | null = null;

  get ready(): boolean {
    return this.tts !== null;
  }

  async listVoices(): Promise<VoiceOption[]> {
    return this.tts ? [{ id: VOICE_NAME, label: 'Voz escolhida no arquivo', lang: '' }] : [];
  }

  /** Valida e carrega. Retorna o estado para anunciar na interface. */
  async load(input: PhononLoadInput): Promise<PhononCheck> {
    const files = checkModelFiles(input.model);
    if (files.status !== 'available') return files;
    const cfgCheck = checkConfig(await input.model.config!.text(), input.lang);
    if (cfgCheck.status !== 'available') return cfgCheck;
    const voiceCheck = checkVoiceFile(await input.voice.arrayBuffer());
    if (voiceCheck.status !== 'available') return voiceCheck;

    const key = [input.lang, ...[input.model.config, input.model.tokenizer, input.model.weightsQ8 ?? input.model.weightsF32, input.voice].map((f) => `${f!.name}:${f!.size}:${f!.lastModified}`)].join('|');
    if (this.tts && key === this.loadedKey) return { status: 'available', message: 'Phonon pronto.' };
    this.dispose();

    let mod: PhononModule;
    try {
      mod = await import('phonon-tts');
    } catch {
      return { status: 'unavailable', message: 'Não foi possível iniciar o runtime Phonon nesta instalação do Chrome.' };
    }
    const url = (f: File) => {
      const u = URL.createObjectURL(f);
      this.urls.push(u);
      return u;
    };
    const quant = input.model.weightsQ8 ? 'q8' : 'f32';
    const weights = input.model.weightsQ8 ? { q8: url(input.model.weightsQ8) } : { f32: url(input.model.weightsF32!) };
    try {
      input.onProgress?.('Carregando o modelo no computador…');
      this.tts = await mod.PhononTTS.load({
        lang: input.lang as never,
        quant,
        cache: false,
        model: {
          weights,
          tokenizer: url(input.model.tokenizer!),
          config: url(input.model.config!),
          voices: { [VOICE_NAME]: url(input.voice) },
          defaultVoice: VOICE_NAME,
        },
        voices: [VOICE_NAME],
        onProgress: (p) => {
          if (p.total) input.onProgress?.(`Lendo ${p.file}: ${Math.round((p.loaded / p.total) * 100)}%`);
        },
      });
    } catch (e) {
      this.dispose();
      const msg = e instanceof Error ? e.message : String(e);
      if (/SIMD/i.test(msg)) return { status: 'unavailable', message: 'Este navegador não tem WebAssembly SIMD, necessário para o Phonon.' };
      if (/memory|alloc/i.test(msg)) return { status: 'unavailable', message: 'Memória insuficiente para carregar o modelo. Feche outras abas e tente de novo.' };
      return { status: 'incompatible', message: `O runtime recusou o modelo ou a voz. Verifique se modelo e voz são da mesma família Phonon. Detalhe técnico: ${msg.slice(0, 160)}` };
    }
    const langs = this.tts.languages ?? [];
    if (langs.length && !langs.includes(input.lang)) {
      this.dispose();
      return { status: 'incompatible', message: `O modelo fala ${langs.join(', ')}, não "${input.lang}". Escolha um modelo para esse idioma.` };
    }
    this.loadedKey = key;
    this.info = { device: this.tts.device, threads: this.tts.threads, languages: langs };
    return { status: 'available', message: `Phonon pronto (${this.tts.device === 'webgpu' ? 'GPU' : `CPU, ${this.tts.threads} thread${this.tts.threads === 1 ? '' : 's'}`}).` };
  }

  async speak(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void> {
    if (!this.tts) throw new Error('Phonon não está carregado. Abra Configurações › Voz › Phonon local.');
    if (signal.aborted) throw abortError();
    const stream = this.tts.stream(text, { voice: VOICE_NAME, signal });
    try {
      for await (const pcm of stream) {
        if (signal.aborted) break;
        this.player.enqueue(pcm, this.tts.sampleRate, opts.volume, 1);
      }
    } catch (e) {
      if (signal.aborted) throw abortError();
      throw e;
    }
    if (signal.aborted) {
      this.player.stop();
      throw abortError();
    }
    await this.player.waitUntilDone(signal);
  }

  dispose(): void {
    this.player.stop();
    this.tts?.dispose();
    this.tts = null;
    this.info = null;
    this.loadedKey = '';
    for (const u of this.urls) URL.revokeObjectURL(u);
    this.urls = [];
  }
}
