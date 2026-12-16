/**
 * Anúncios para leitor de tela por uma única região role=status, sem mover o foco.
 * Progresso é limitado a um anúncio a cada 2 s (spec §12.2, §25.1).
 */
export class Announcer {
  private lastProgress = Number.NEGATIVE_INFINITY;
  private timer: number | undefined;

  constructor(private region: HTMLElement, private now: () => number = () => Date.now()) {}

  /** Mensagem importante: sempre anunciada. */
  say(text: string): void {
    window.clearTimeout(this.timer);
    // Limpar e reescrever garante que leitores repitam mensagens iguais.
    this.region.textContent = '';
    this.timer = window.setTimeout(() => {
      this.region.textContent = text;
    }, 50);
  }

  /** Progresso: descartado se houve outro anúncio de progresso há menos de 2 s. */
  progress(text: string): void {
    const t = this.now();
    if (t - this.lastProgress < 2000) return;
    this.lastProgress = t;
    this.say(text);
  }
}
