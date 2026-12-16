/**
 * Service worker: abre o painel, guarda o endereço da aba em que a pessoa abriu o Videle e cria os itens
 * do menu de contexto. Nenhum estado crítico em memória (spec §26), nenhuma chamada de rede.
 *
 * Por que o service worker trata o clique (e não `openPanelOnActionClick`): sem a permissão "tabs", o painel
 * só vê o endereço da aba se o activeTab estiver ativo, e com o painel aberto por janela isso não é confiável.
 * O clique no ícone, o atalho Alt+Shift+V e o menu de contexto entregam aqui a aba com o endereço; ele fica em
 * `chrome.storage.session` (memória do Chrome) para o painel pedir a permissão do site certo.
 *
 * Formas de abrir o painel (todas acessíveis com NVDA): atalho (`commands._execute_action`, padrão Alt+Shift+V),
 * ícone, e menu de contexto da página (tecla Aplicação, Shift+F10 ou botão direito).
 */
const MENU_OPEN = 'videle-abrir';
const MENU_CONNECT = 'videle-conectar';
const KNOWN_TABS = 'tabs.known';
const PENDING_CONNECT = 'connect.pending';

function setup() {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  // removeAll evita erro de id duplicado quando o service worker reinicia.
  chrome.contextMenus.removeAll(() => {
    const contexts = ['page', 'frame', 'selection', 'link', 'image', 'video', 'audio'] as [`${chrome.contextMenus.ContextType}`, ...`${chrome.contextMenus.ContextType}`[]];
    chrome.contextMenus.create({ id: MENU_CONNECT, title: 'Conectar o Videle ao vídeo desta página', contexts });
    chrome.contextMenus.create({ id: MENU_OPEN, title: 'Abrir o Videle (transcrição e audiodescrição)', contexts });
  });
}

chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

/** Guarda o endereço (e o do quadro, se houver) da aba onde a pessoa chamou o Videle. */
async function remember(tabId: number, url?: string, frameUrl?: string) {
  if (!url || !/^https?:/.test(url)) return;
  const got = await chrome.storage.session.get(KNOWN_TABS);
  const known = (got[KNOWN_TABS] ?? {}) as Record<string, { url: string; frameUrl?: string }>;
  known[String(tabId)] = { url, ...(frameUrl && /^https?:/.test(frameUrl) ? { frameUrl } : {}) };
  await chrome.storage.session.set({ [KNOWN_TABS]: known });
}

function openPanel(tab?: chrome.tabs.Tab) {
  // sidePanel.open precisa ser chamado direto no gesto do usuário, sem await antes.
  if (tab?.id !== undefined && tab.id >= 0) void chrome.sidePanel.open({ tabId: tab.id });
  else if (tab?.windowId !== undefined) void chrome.sidePanel.open({ windowId: tab.windowId });
}

chrome.action.onClicked.addListener((tab) => {
  openPanel(tab);
  if (tab.id !== undefined) void remember(tab.id, tab.url);
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const got = await chrome.storage.session.get(KNOWN_TABS);
  const known = (got[KNOWN_TABS] ?? {}) as Record<string, unknown>;
  if (String(tabId) in known) {
    delete known[String(tabId)];
    await chrome.storage.session.set({ [KNOWN_TABS]: known });
  }
});

// Atalho global de sincronização (VID-026): repassa ao painel aberto. Sem painel, não há o que sincronizar.
chrome.commands.onCommand.addListener((command) => {
  if (command === 'sincronizar-audiodescricao') chrome.runtime.sendMessage({ videle: 'sync' }).catch(() => undefined);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_OPEN && info.menuItemId !== MENU_CONNECT) return;
  openPanel(tab);
  if (tab?.id === undefined) return;
  const tabId = tab.id;
  void remember(tabId, info.pageUrl ?? tab.url, info.frameUrl).then(() => {
    if (info.menuItemId === MENU_CONNECT) void chrome.storage.session.set({ [PENDING_CONNECT]: { tabId, at: Date.now() } });
  });
});
