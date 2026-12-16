/**
 * Configurações do Phonon local (spec §8.3, §13.6; ESPECIFICACAO §8).
 * Só mostra estado e repassa cliques: quem carrega e libera o modelo é o PhononEngine.
 */
import { PhononEngine, type PhononSource } from '../phonon/engine';
import { clearHandles, ensureRead, filesInDirectory, loadHandle, saveHandle } from '../phonon/handles';
import { checkModelFiles, checkVoiceFile, pickModelFiles, type ModelFiles, type PhononStatus } from '../phonon/validate';
import type { Announcer } from './announcer';

const STATUS_TEXT: Record<PhononStatus | 'none', string> = {
  available: 'disponível',
  unavailable: 'indisponível',
  incompatible: 'incompatível',
  none: 'não carregado',
};

type Picker = Window & {
  showDirectoryPicker?: (o?: { mode?: 'read'; id?: string }) => Promise<FileSystemDirectoryHandle>;
  showOpenFilePicker?: (o?: unknown) => Promise<FileSystemFileHandle[]>;
};

export class PhononSettings {
  private model: ModelFiles | null = null;
  private voice: File | null = null;
  private testController: AbortController | null = null;
  /** Origem usada no último carregamento bem-sucedido ou pedido; o padrão é o modelo incluído. */
  private source: 'bundled' | 'files' = 'bundled';
  private $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  constructor(
    readonly engine: PhononEngine,
    private announcer: Announcer,
    private getLang: () => string,
    private getVoiceId: () => string,
    private onReadyChange: () => void,
  ) {
    this.$('phonon-pick-model').addEventListener('click', () => void this.pickModel());
    this.$('phonon-pick-voice').addEventListener('click', () => void this.pickVoice());
    this.$('phonon-load').addEventListener('click', () => void this.ensureLoaded('bundled'));
    this.$('phonon-unload').addEventListener('click', () => this.unload());
    this.$('phonon-activate').addEventListener('click', () => void this.ensureLoaded('files'));
    this.$('phonon-test').addEventListener('click', () => void this.test());
    this.$('phonon-cancel').addEventListener('click', () => this.testController?.abort());
    this.$('phonon-forget').addEventListener('click', () => void this.forget());
    this.$<HTMLInputElement>('phonon-model-input').addEventListener('change', (e) => {
      const files = Array.from((e.target as HTMLInputElement).files ?? []);
      this.setModel(pickModelFiles(files), files[0]?.webkitRelativePath.split('/')[0] ?? 'pasta');
    });
    this.$<HTMLInputElement>('phonon-voice-input').addEventListener('change', (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (f) void this.setVoice(f);
    });
    void this.restore();
  }

  private setStatus(status: PhononStatus | 'none', message: string, announce = true) {
    this.$('phonon-status').textContent = STATUS_TEXT[status];
    this.$('phonon-message').textContent = message;
    if (announce) this.announcer.say(`Phonon ${STATUS_TEXT[status]}. ${message}`);
  }

  /** Recupera os handles salvos sem pedir permissão (isso exige um clique). */
  private async restore() {
    const dir = await loadHandle<FileSystemDirectoryHandle>('modelDir').catch(() => undefined);
    const file = await loadHandle<FileSystemFileHandle>('voiceFile').catch(() => undefined);
    if (dir) this.$('phonon-model').textContent = `${dir.name} (permissão será pedida ao carregar)`;
    if (file) this.$('phonon-voice').textContent = `${file.name} (permissão será pedida ao carregar)`;
    if (dir || file) this.$('phonon-message').textContent = 'Há arquivos escolhidos antes. O modelo incluído continua sendo o padrão.';
  }

  private setModel(files: ModelFiles, label: string) {
    this.model = files;
    this.$('phonon-model').textContent = label;
    const check = checkModelFiles(files);
    this.setStatus(check.status === 'available' ? 'unavailable' : check.status, check.status === 'available' ? 'Pasta do modelo lida. Escolha a voz e use "Validar e carregar os arquivos escolhidos".' : check.message);
  }

  private async setVoice(file: File) {
    if (file.size > 64 * 1024 * 1024) {
      this.voice = null;
      this.$('phonon-voice').textContent = file.name;
      return this.setStatus('incompatible', 'O arquivo é grande demais para ser um arquivo de voz Phonon. Escolha o .safetensors da voz, não o do modelo.');
    }
    const check = checkVoiceFile(await file.arrayBuffer());
    this.voice = check.status === 'available' ? file : null;
    this.$('phonon-voice').textContent = file.name;
    this.setStatus(check.status === 'available' ? 'unavailable' : check.status, check.status === 'available' ? 'Arquivo de voz lido. Use "Validar e carregar os arquivos escolhidos".' : check.message);
  }

  private async pickModel() {
    const w = window as Picker;
    if (!w.showDirectoryPicker) return this.$<HTMLInputElement>('phonon-model-input').click();
    try {
      const dir = await w.showDirectoryPicker({ mode: 'read', id: 'videle-phonon-model' });
      await saveHandle('modelDir', dir);
      this.setModel(pickModelFiles(await filesInDirectory(dir)), dir.name);
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') this.setStatus('unavailable', 'Não foi possível ler a pasta escolhida.');
    }
  }

  private async pickVoice() {
    const w = window as Picker;
    if (!w.showOpenFilePicker) return this.$<HTMLInputElement>('phonon-voice-input').click();
    try {
      const [h] = await w.showOpenFilePicker({ id: 'videle-phonon-voice', types: [{ description: 'Voz Phonon', accept: { 'application/octet-stream': ['.safetensors'] } }] });
      await saveHandle('voiceFile', h);
      await this.setVoice(await h.getFile());
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') this.setStatus('unavailable', 'Não foi possível ler o arquivo escolhido.');
    }
  }

  /** Reabre os arquivos a partir dos handles salvos (pede permissão: chamado em clique). */
  private async reopen(): Promise<boolean> {
    if (!this.model) {
      const dir = await loadHandle<FileSystemDirectoryHandle>('modelDir').catch(() => undefined);
      if (dir && (await ensureRead(dir, true))) this.setModel(pickModelFiles(await filesInDirectory(dir)), dir.name);
    }
    if (!this.voice) {
      const fh = await loadHandle<FileSystemFileHandle>('voiceFile').catch(() => undefined);
      if (fh && (await ensureRead(fh, true))) await this.setVoice(await fh.getFile());
    }
    return !!this.model && !!this.voice;
  }

  /**
   * Garante o Phonon carregado. Sem argumento, usa a última origem (padrão: modelo incluído).
   * O motor reaproveita a instância e une pedidos simultâneos; aqui só se mostra o estado.
   */
  async ensureLoaded(source: 'bundled' | 'files' = this.source): Promise<boolean> {
    let spec: PhononSource = { kind: 'bundled' };
    if (source === 'files') {
      if (!(await this.reopen())) {
        this.setStatus('unavailable', 'Escolha a pasta do modelo-base e o arquivo de voz antes de carregar.');
        return false;
      }
      spec = { kind: 'files', model: this.model!, voice: this.voice! };
    }
    this.source = source;
    const lang = this.getLang().split('-')[0];
    const button = this.$<HTMLButtonElement>(source === 'files' ? 'phonon-activate' : 'phonon-load');
    if (!this.engine.ready) this.setStatus('none', 'Carregando o modelo de voz no computador. Na primeira vez pode levar alguns segundos.');
    button.disabled = true;
    this.$('phonon-status').textContent = this.engine.ready ? STATUS_TEXT.available : 'carregando';
    try {
      const result = await this.engine.load(spec, lang, (t) => this.announcer.progress(t));
      this.setStatus(result.status, result.message);
      return result.status === 'available';
    } finally {
      button.disabled = false;
      this.onReadyChange();
    }
  }

  /** Libera a memória do modelo; ele volta a ser carregado quando a voz Phonon for usada. */
  unload() {
    this.testController?.abort();
    this.engine.dispose();
    this.setStatus('none', 'Modelo descarregado da memória. Ele será carregado de novo quando a voz Phonon for usada.');
    this.onReadyChange();
  }

  async test() {
    if (!(await this.ensureLoaded())) return;
    this.testController?.abort();
    const controller = new AbortController();
    this.testController = controller;
    this.$('phonon-cancel').hidden = false;
    this.announcer.say('Gerando amostra da voz Phonon.');
    try {
      await this.engine.speak('Olá. Esta é a voz que o Videle vai usar para descrever os vídeos.', { voiceId: this.getVoiceId(), lang: this.getLang(), rate: 1, volume: 1 }, controller.signal);
      this.announcer.say('Amostra concluída.');
    } catch (e) {
      this.announcer.say(controller.signal.aborted ? 'Teste cancelado.' : `Falha ao gerar a amostra: ${(e as Error).message}`);
    } finally {
      this.$('phonon-cancel').hidden = true;
      this.testController = null;
    }
  }

  async forget() {
    this.testController?.abort();
    this.engine.dispose();
    await clearHandles().catch(() => undefined);
    this.model = null;
    this.voice = null;
    this.$('phonon-model').textContent = 'nenhuma pasta escolhida';
    this.$('phonon-voice').textContent = 'nenhum arquivo escolhido';
    this.source = 'bundled';
    this.setStatus('none', 'Arquivos escolhidos esquecidos; o modelo incluído volta a ser o padrão. Os arquivos no seu computador não foram alterados nem excluídos.');
    this.onReadyChange();
  }
}
