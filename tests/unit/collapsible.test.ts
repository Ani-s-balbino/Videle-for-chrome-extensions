import { beforeEach, describe, expect, it } from 'vitest';
import { initCollapsibles, type SectionStore } from '../../src/sidepanel/collapsible';

const memStore = (): SectionStore & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};

const html = `
  <section><h2><button type="button" class="disclosure" aria-expanded="true" aria-controls="b-video">Vídeo</button></h2>
    <div id="b-video" class="collapsible-body"><p>conteúdo</p></div></section>
  <section><h2><button type="button" class="disclosure" aria-expanded="true" aria-controls="b-settings" data-default="closed">Configurações</button></h2>
    <div id="b-settings" class="collapsible-body">
      <section><h3><button type="button" class="disclosure" aria-expanded="true" aria-controls="b-key" data-default="closed">Chave</button></h3>
        <div id="b-key" class="collapsible-body"><input id="api-key"></div></section>
    </div></section>`;

const btn = (id: string) => document.querySelector<HTMLButtonElement>(`[aria-controls=${id}]`)!;
const body = (id: string) => document.getElementById(id)!;

describe('seções recolhíveis', () => {
  beforeEach(() => {
    document.body.innerHTML = html;
  });

  it('aplica o padrão: aberta, ou fechada com data-default="closed"', () => {
    initCollapsibles(document, memStore());
    expect(btn('b-video').getAttribute('aria-expanded')).toBe('true');
    expect(body('b-video').hidden).toBe(false);
    expect(btn('b-settings').getAttribute('aria-expanded')).toBe('false');
    expect(body('b-settings').hidden).toBe(true);
    expect(body('b-key').hidden).toBe(true);
  });

  it('o botão do título abre e fecha (Enter e Espaço são o clique nativo do botão)', () => {
    initCollapsibles(document, memStore());
    btn('b-video').click();
    expect(btn('b-video').getAttribute('aria-expanded')).toBe('false');
    expect(body('b-video').hidden).toBe(true);
    btn('b-video').click();
    expect(body('b-video').hidden).toBe(false);
  });

  it('lembra o estado entre aberturas do painel', () => {
    const store = memStore();
    initCollapsibles(document, store);
    btn('b-video').click();
    btn('b-settings').click();
    document.body.innerHTML = html;
    initCollapsibles(document, store);
    expect(body('b-video').hidden).toBe(true);
    expect(body('b-settings').hidden).toBe(false);
  });

  it('expand abre também a seção que contém a subseção', () => {
    const s = initCollapsibles(document, memStore());
    const b = s.expand('b-key');
    expect(b).toBe(btn('b-key'));
    expect(body('b-settings').hidden).toBe(false);
    expect(body('b-key').hidden).toBe(false);
    expect(s.isExpanded('b-key')).toBe(true);
  });

  it('armazenamento estragado não impede o painel de abrir', () => {
    const store = memStore();
    store.data['videle.sections'] = '{quebrado';
    expect(() => initCollapsibles(document, store)).not.toThrow();
    expect(body('b-video').hidden).toBe(false);
  });
});
