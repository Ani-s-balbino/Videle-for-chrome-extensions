/**
 * Motor Phonon local: adaptador do runtime WebAssembly `phonon-tts` (MIT/Apache-2.0)
 * para o contrato SpeechEngine (DECISIONS D-001, D-008).
 *
 * Duas origens para o modelo, um único carregamento:
 * - "bundled": modelo português empacotado na extensão (catalog.ts), via chrome.runtime.getURL;
 * - "files": pasta e voz escolhidas pelo usuário, entregues ao runtime como blob: URLs.
 * Nenhuma das duas faz requisição de rede; cache do runtime desligado (os arquivos já são locais).
 * A reprodução usa o PcmPlayer compartilhado; a fila e o cancelamento são do DescriptionScheduler.
 */
import { PcmPlayer } from '../speech/audio-player';
import { abortError, type SpeakOptions, type SpeechEngine, type VoiceOption } from '../speech/engine';
import { BUNDLED_MODEL, BUNDLED_VOICES, DEFAULT_VOICE_ID, USER_VOICE_ID, type CatalogVoice } from './catalog';
import {
  checkConfig,
  checkModelFiles,
  checkVoiceFile,
  checkVoiceMatchesModel,
  type ModelFiles,
  type PhononCheck,
} from './validate';

type PhononModule = typeof import('phonon-tts');
type PhononInstance = Awaited<ReturnType<PhononModule['PhononTTS']['load']>>;
type LoadOptions = Parameters<PhononModule['PhononTTS']['load']>[0];

export type PhononSource = { kind: 'bundled' } | { kind: 'files'; model: ModelFiles; voice: File };

export interface PhononDeps {
  /** Carrega o pacote (import dinâmico); substituível em testes. */
  loadRuntime: () => Promise<Pick<PhononModule, 'PhononTTS'>>;
  /** Resolve um caminho do pacote da extensão. */
  resolveUrl: (path: string) => string;
  fetchImpl: typeof fetch;
  player: Pick<PcmPlayer, 'enqueue' | 'waitUntilDone' | 'stop'>;
}

const defaultDeps = (): PhononDeps => ({
  loadRuntime: () => import('phonon-tts'),
  resolveUrl: (p) => chrome.runtime.getURL(p),
  fetchImpl: (...a) => fetch(...a),
  player: new PcmPlayer(),
});

export class PhononEngine implements SpeechEngine {
  readonly id = 'phonon' as const;
  readonly label = 'Phonon local (no seu computador)';
  readonly remote = false;
  private deps: PhononDeps;
  private tts: PhononInstance | null = null;
  private voiceIds: string[] = [];
  private urls: string[] = [];
  private loadedKey = '';
  private loading: { key: string; promise: Promise<PhononCheck> } | null = null;
  info: { device: string; threads: number; languages: string[] } | null = null;

  constructor(deps: Partial<PhononDeps> = {}) {
    this.deps = { ...defaultDeps(), ...deps };
  }

  get ready(): boolean {
    return this.tts !== null;
  }

  get isLoading(): boolean {
    return this.loading !== null;
  }

  /** Vozes do catálogo (mesmo antes de carregar) ou a voz do arquivo do usuário. */
  async listVoices(): Promise<VoiceOption[]> {
    if (this.tts && this.voiceIds.includes(USER_VOICE_ID)) return [{ id: USER_VOICE_ID, label: 'Voz do arquivo escolhido', lang: '' }];
    return BUNDLED_VOICES.map((v) => ({ id: v.id, label: voiceLabel(v), lang: v.locale }));
  }

  /** O modelo empacotado está presente no build? (A pasta public/models não vai para o git.) */
  async bundledAvailable(): Promise<boolean> {
    try {
      const res = await this.deps.fetchImpl(this.deps.resolveUrl(BUNDLED_MODEL.dir + BUNDLED_MODEL.config));
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Valida e carrega uma única vez por origem. Chamadas simultâneas para a mesma origem
   * compartilham o mesmo carregamento; a instância é reutilizada até `dispose()`.
   */
  load(source: PhononSource, lang: string, onProgress?: (text: string) => void): Promise<PhononCheck> {
    const key = sourceKey(source, lang);
    if (this.tts && key === this.loadedKey) return Promise.resolve({ status: 'available', message: 'Phonon pronto.' });
    if (this.loading?.key === key) return this.loading.promise;
    const promise = this.doLoad(source, lang, key, onProgress).finally(() => {
      if (this.loading?.promise === promise) this.loading = null;
    });
    this.loading = { key, promise };
    return promise;
  }

  private async doLoad(source: PhononSource, lang: string, key: string, onProgress?: (t: string) => void): Promise<PhononCheck> {
    const prepared = source.kind === 'bundled' ? await this.prepareBundled(lang) : await this.prepareFiles(source, lang);
    if ('status' in prepared) return prepared;
    this.dispose();
    this.urls = prepared.urls;

    let mod: Pick<PhononModule, 'PhononTTS'>;
    try {
      mod = await this.deps.loadRuntime();
    } catch {
      this.dispose();
      return { status: 'unavailable', message: 'Não foi possível iniciar o runtime Phonon nesta instalação do Chrome.' };
    }
    let tts: PhononInstance;
    try {
      onProgress?.('Carregando o modelo de voz no computador…');
      tts = await mod.PhononTTS.load({
        lang: lang as LoadOptions['lang'],
        quant: prepared.quant,
        cache: false,
        model: prepared.spec,
        voices: [prepared.defaultVoice],
        onProgress: (p) => {
          if (p.total) onProgress?.(`Lendo ${p.file}: ${Math.round((p.loaded / p.total) * 100)}%`);
        },
      });
    } catch (e) {
      this.dispose();
      return runtimeError(e);
    }
    const langs = tts.languages ?? [];
    if (langs.length && !langs.includes(lang)) {
      tts.dispose();
      this.dispose();
      return { status: 'incompatible', message: `O modelo fala ${langs.join(', ')}, não "${lang}". Escolha um modelo para esse idioma.` };
    }
    this.tts = tts;
    this.voiceIds = Object.keys(prepared.spec.voices ?? {});
    this.loadedKey = key;
    this.info = { device: tts.device, threads: tts.threads, languages: langs };
    const where = tts.device === 'webgpu' ? 'GPU' : `CPU, ${tts.threads} thread${tts.threads === 1 ? '' : 's'}`;
    return { status: 'available', message: `Phonon pronto (${where}).` };
  }

  private async prepareBundled(lang: string): Promise<Prepared | PhononCheck> {
    if (lang !== BUNDLED_MODEL.lang) {
      return { status: 'incompatible', message: `O modelo incluído fala apenas português; o idioma escolhido é "${lang}".` };
    }
    const url = (p: string) => this.deps.resolveUrl(BUNDLED_MODEL.dir + p);
    let configText: string;
    try {
      const res = await this.deps.fetchImpl(url(BUNDLED_MODEL.config));
      if (!res.ok) throw new Error(String(res.status));
      configText = await res.text();
    } catch {
      return {
        status: 'unavailable',
        message: 'O modelo Phonon em português não está incluído nesta instalação. Coloque os arquivos em public/models/phonon/pt e gere o build de novo, ou use "Outro modelo ou voz do computador".',
      };
    }
    const cfg = checkConfig(configText, lang);
    if (cfg.status !== 'available') return cfg;
    for (const v of BUNDLED_VOICES) {
      const res = await this.deps.fetchImpl(url(v.file)).catch(() => null);
      if (!res?.ok) return { status: 'unavailable', message: `O arquivo da voz ${v.name} não está no pacote da extensão.` };
      const check = checkVoiceFile(await res.arrayBuffer());
      if (check.status !== 'available') return { ...check, message: `Voz ${v.name}: ${check.message}` };
      const match = checkVoiceMatchesModel(check.header!, configText);
      if (match.status !== 'available') return { ...match, message: `Voz ${v.name}: ${match.message}` };
    }
    return {
      quant: 'q8',
      urls: [],
      defaultVoice: DEFAULT_VOICE_ID,
      spec: {
        weights: { q8: url(BUNDLED_MODEL.weightsQ8) },
        tokenizer: url(BUNDLED_MODEL.tokenizer),
        config: url(BUNDLED_MODEL.config),
        voices: Object.fromEntries(BUNDLED_VOICES.map((v) => [v.id, url(v.file)])),
        defaultVoice: DEFAULT_VOICE_ID,
      },
    };
  }

  private async prepareFiles(source: Extract<PhononSource, { kind: 'files' }>, lang: string): Promise<Prepared | PhononCheck> {
    const files = checkModelFiles(source.model);
    if (files.status !== 'available') return files;
    const configText = await source.model.config!.text();
    const cfg = checkConfig(configText, lang);
    if (cfg.status !== 'available') return cfg;
    const voice = checkVoiceFile(await source.voice.arrayBuffer());
    if (voice.status !== 'available') return voice;
    const match = checkVoiceMatchesModel(voice.header!, configText);
    if (match.status !== 'available') return match;
    const urls: string[] = [];
    const blob = (f: File) => {
      const u = URL.createObjectURL(f);
      urls.push(u);
      return u;
    };
    const q8 = source.model.weightsQ8;
    return {
      quant: q8 ? 'q8' : 'f32',
      urls,
      defaultVoice: USER_VOICE_ID,
      spec: {
        weights: q8 ? { q8: blob(q8) } : { f32: blob(source.model.weightsF32!) },
        tokenizer: blob(source.model.tokenizer!),
        config: blob(source.model.config!),
        voices: { [USER_VOICE_ID]: blob(source.voice) },
        defaultVoice: USER_VOICE_ID,
      },
    };
  }

  /** Voz já gerada (pré-geração), por voz e texto. Poucas entradas: só as próximas descrições. */
  private warmed = new Map<string, Promise<Float32Array | null>>();

  async warm(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void> {
    const tts = this.tts;
    if (!tts || signal.aborted) return;
    const voice = this.voiceIds.includes(opts.voiceId) ? opts.voiceId : this.voiceIds[0];
    const key = `${voice}|${text}`;
    if (this.warmed.has(key)) return;
    if (this.warmed.size >= 8) this.warmed.delete(this.warmed.keys().next().value as string);
    const p = tts.synth(text, { voice }).then(
      (pcm) => (this.tts === tts ? pcm : null),
      () => null,
    );
    this.warmed.set(key, p);
    await p;
  }

  async speak(text: string, opts: SpeakOptions, signal: AbortSignal): Promise<void> {
    const tts = this.tts;
    if (!tts) throw new Error('Phonon não está carregado. Abra Configurações, Phonon local, e use Carregar.');
    if (signal.aborted) throw abortError();
    const voice = this.voiceIds.includes(opts.voiceId) ? opts.voiceId : this.voiceIds[0];
    const { player } = this.deps;
    const ready = this.warmed.get(`${voice}|${text}`);
    if (ready) {
      const pcm = await ready;
      if (signal.aborted) throw abortError();
      if (pcm && this.tts === tts) {
        player.enqueue(pcm, tts.sampleRate, opts.volume, 1);
        await player.waitUntilDone(signal);
        return;
      }
    }
    try {
      for await (const pcm of tts.stream(text, { voice, signal })) {
        if (signal.aborted || this.tts !== tts) break;
        player.enqueue(pcm, tts.sampleRate, opts.volume, 1);
      }
    } catch (e) {
      // Cancelamento ou descarte da instância durante a fala não são falhas para o usuário.
      if (signal.aborted || this.tts !== tts) throw abortError();
      throw e;
    }
    if (signal.aborted || this.tts !== tts) {
      player.stop();
      throw abortError();
    }
    await player.waitUntilDone(signal);
  }

  /** Libera o modelo (memória do worker) e as blob: URLs. Seguro de chamar várias vezes. */
  dispose(): void {
    this.deps.player.stop();
    const tts = this.tts;
    this.tts = null;
    tts?.dispose();
    this.voiceIds = [];
    this.info = null;
    this.loadedKey = '';
    for (const u of this.urls) URL.revokeObjectURL(u);
    this.urls = [];
  }
}

interface Prepared {
  quant: 'q8' | 'f32';
  urls: string[];
  defaultVoice: string;
  spec: Extract<NonNullable<LoadOptions['model']>, object>;
}

export function voiceLabel(v: CatalogVoice): string {
  if (!v.official) return `${v.name} (voz própria, criada no Phonon)`;
  return `${v.name} (${v.locale}, voz ${v.gender})`;
}

function sourceKey(source: PhononSource, lang: string): string {
  if (source.kind === 'bundled') return `bundled|${lang}`;
  const f = [source.model.config, source.model.tokenizer, source.model.weightsQ8 ?? source.model.weightsF32, source.voice];
  return ['files', lang, ...f.map((x) => (x ? `${x.name}:${x.size}:${x.lastModified}` : '-'))].join('|');
}

function runtimeError(e: unknown): PhononCheck {
  const msg = e instanceof Error ? e.message : String(e);
  if (/SIMD/i.test(msg)) return { status: 'unavailable', message: 'Este navegador não tem WebAssembly SIMD, necessário para o Phonon.' };
  if (/memory|alloc/i.test(msg)) return { status: 'unavailable', message: 'Memória insuficiente para carregar o modelo. Feche outras abas e tente de novo.' };
  if (/fetch|download|HTTP|404|network/i.test(msg)) return { status: 'unavailable', message: 'Um arquivo do modelo não pôde ser lido. Gere o build da extensão de novo.' };
  return {
    status: 'incompatible',
    message: `O runtime recusou o modelo ou a voz. Verifique se modelo e voz são da mesma família Phonon. Detalhe técnico: ${msg.slice(0, 160)}`,
  };
}
