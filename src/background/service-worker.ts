/**
 * Service worker: configura o painel e o item do menu de contexto. Nenhum estado crítico em
 * memória (spec §26), nenhuma chamada de rede.
 *
 * Formas de abrir o painel (todas acessíveis com NVDA):
 * - atalho do teclado (manifest `commands._execute_action`, padrão Alt+Shift+V, alterável em
 *   chrome://extensions/shortcuts): equivale a clicar no ícone, que abre o painel;
 * - menu de contexto da página (tecla Aplicação, Shift+F10 ou botão direito): item "Abrir o Videle".
 */
const MENU_ID = 'videle-abrir';

function setup() {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  // removeAll evita erro de id duplicado quando o service worker reinicia.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Abrir o Videle (transcrição e audiodescrição)',
      contexts: ['page', 'frame', 'selection', 'link', 'image', 'video', 'audio'],
    });
  });
}

chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

// Atalho global de sincronização (VID-026): repassa ao painel aberto. Sem painel, não há o que sincronizar.
chrome.commands.onCommand.addListener((command) => {
  if (command === 'sincronizar-audiodescricao') chrome.runtime.sendMessage({ videle: 'sync' }).catch(() => undefined);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  // sidePanel.open precisa ser chamado direto no gesto do usuário, sem await antes.
  if (tab?.id !== undefined && tab.id >= 0) void chrome.sidePanel.open({ tabId: tab.id });
  else if (tab?.windowId !== undefined) void chrome.sidePanel.open({ windowId: tab.windowId });
});
