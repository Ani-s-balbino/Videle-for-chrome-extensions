/**
 * Seções recolhíveis no padrão "disclosure" do WAI-ARIA: o título (h2/h3) contém um botão com aria-expanded
 * e aria-controls. Enter e Espaço abrem e fecham (comportamento nativo do botão); com NVDA a navegação por
 * títulos (H, 2, 3) continua funcionando e o leitor anuncia "recolhido" ou "expandido".
 * O estado de cada seção fica guardado neste navegador.
 */
const STORE_KEY = 'videle.sections';

export interface SectionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Collapsibles {
  /** Abre a seção (e as seções que a contêm). Devolve o botão do título. */
  expand(bodyId: string): HTMLButtonElement | null;
  collapse(bodyId: string): void;
  isExpanded(bodyId: string): boolean;
}

function readState(store: SectionStore): Record<string, boolean> {
  try {
    const v = JSON.parse(store.getItem(STORE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function initCollapsibles(root: ParentNode, store: SectionStore, onToggle?: (bodyId: string, open: boolean) => void): Collapsibles {
  const state = readState(store);
  const buttons = new Map<string, HTMLButtonElement>();

  const apply = (btn: HTMLButtonElement, open: boolean) => {
    const body = (btn.ownerDocument ?? document).getElementById(btn.getAttribute('aria-controls')!);
    btn.setAttribute('aria-expanded', String(open));
    if (body) body.hidden = !open;
  };
  const save = () => {
    try {
      store.setItem(STORE_KEY, JSON.stringify(state));
    } catch {
      /* sem armazenamento: o estado vale só até fechar o painel */
    }
  };

  for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('button.disclosure[aria-controls]'))) {
    const id = btn.getAttribute('aria-controls')!;
    buttons.set(id, btn);
    const initial = id in state ? state[id] : btn.dataset.default !== 'closed';
    apply(btn, initial);
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      apply(btn, open);
      state[id] = open;
      save();
      onToggle?.(id, open);
    });
  }

  const set = (bodyId: string, open: boolean) => {
    const btn = buttons.get(bodyId);
    if (!btn) return null;
    apply(btn, open);
    state[bodyId] = open;
    save();
    return btn;
  };

  return {
    expand(bodyId) {
      const btn = buttons.get(bodyId);
      if (!btn) return null;
      // Abre de fora para dentro: uma subseção só aparece se a seção que a contém estiver aberta.
      for (let el = btn.parentElement; el; el = el.parentElement) {
        if (el.classList.contains('collapsible-body') && el.id && el.id !== bodyId) set(el.id, true);
      }
      return set(bodyId, true);
    },
    collapse(bodyId) {
      set(bodyId, false);
    },
    isExpanded(bodyId) {
      return buttons.get(bodyId)?.getAttribute('aria-expanded') === 'true';
    },
  };
}
