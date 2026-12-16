import { describe, expect, it, vi } from 'vitest';

/** Simula o que o service worker usa do Chrome, para testar abrir e desativar o painel (D-017). */
type Fn = (...a: any[]) => void;
const ev = () => {
  const ls: Fn[] = [];
  return { addListener: (f: Fn) => ls.push(f), fire: (...a: any[]) => ls.forEach((f) => f(...a)) };
};
const onClicked = ev();
const onConnect = ev();
const menuClicked = ev();
const onInstalled = ev();
const open = vi.fn(async () => undefined);
const menuUpdates: Array<{ id: string; visible: boolean }> = [];
const menusCreated: any[] = [];
(globalThis as any).chrome = {
  runtime: { id: 'videle-id', onInstalled, onStartup: ev(), onConnect, sendMessage: vi.fn(async () => undefined), lastError: undefined },
  sidePanel: { setPanelBehavior: vi.fn(async () => undefined), open },
  contextMenus: {
    removeAll: (cb: () => void) => cb(),
    create: (o: any) => menusCreated.push(o),
    update: (id: string, o: any, cb?: () => void) => {
      menuUpdates.push({ id, visible: o.visible });
      cb?.();
    },
    onClicked: menuClicked,
  },
  action: { onClicked },
  tabs: { onRemoved: ev() },
  commands: { onCommand: ev() },
  storage: { session: { get: async () => ({}), set: async () => undefined } },
};
await import('../../src/background/service-worker');

function panelPort(windowId: number) {
  const msg = ev();
  const disc = ev();
  const posted: unknown[] = [];
  const port = {
    name: 'videle-panel',
    sender: { id: 'videle-id', url: 'chrome-extension://videle-id/sidepanel/index.html' },
    onMessage: msg,
    onDisconnect: disc,
    postMessage: (m: unknown) => posted.push(m),
  };
  onConnect.fire(port);
  msg.fire({ windowId });
  return { posted, disconnect: () => disc.fire() };
}

describe('Alt+Shift+V e menu desativam o Videle (D-017)', () => {
  it('cria o item Desativar escondido enquanto não há painel aberto', () => {
    onInstalled.fire();
    const item = menusCreated.find((m) => m.id === 'videle-desativar');
    expect(item.title).toContain('Desativar o Videle');
    expect(item.visible).toBe(false);
  });

  it('sem painel na janela, o atalho abre; com painel, fecha em vez de abrir', () => {
    onClicked.fire({ id: 5, windowId: 1, url: 'https://exemplo.com/aula' });
    expect(open).toHaveBeenCalledTimes(1);

    const p = panelPort(1);
    expect(menuUpdates.at(-1)).toEqual({ id: 'videle-desativar', visible: true });
    onClicked.fire({ id: 5, windowId: 1, url: 'https://exemplo.com/aula' });
    expect(open).toHaveBeenCalledTimes(1);
    expect(p.posted).toEqual([{ videle: 'close' }]);

    // Outra janela sem painel continua abrindo normalmente.
    onClicked.fire({ id: 9, windowId: 2, url: 'https://exemplo.com/outra' });
    expect(open).toHaveBeenCalledTimes(2);

    p.disconnect();
    expect(menuUpdates.at(-1)).toEqual({ id: 'videle-desativar', visible: false });
    onClicked.fire({ id: 5, windowId: 1, url: 'https://exemplo.com/aula' });
    expect(open).toHaveBeenCalledTimes(3);
  });

  it('o item Desativar do menu fecha o painel da janela', () => {
    const p = panelPort(3);
    menuClicked.fire({ menuItemId: 'videle-desativar', pageUrl: 'https://exemplo.com' }, { id: 7, windowId: 3 });
    expect(p.posted).toEqual([{ videle: 'close' }]);
    p.disconnect();
  });

  it('ignora portas de content scripts', () => {
    const msg = ev();
    const posted: unknown[] = [];
    onConnect.fire({ name: 'videle-panel', sender: { id: 'videle-id', tab: { id: 1 } }, onMessage: msg, onDisconnect: ev(), postMessage: (m: unknown) => posted.push(m) });
    msg.fire({ windowId: 4 });
    const before = open.mock.calls.length;
    onClicked.fire({ id: 1, windowId: 4, url: 'https://exemplo.com' });
    expect(open.mock.calls.length).toBe(before + 1);
    expect(posted).toEqual([]);
  });
});
