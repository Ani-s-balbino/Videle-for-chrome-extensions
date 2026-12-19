/**
 * Controlador do painel lateral: conexão com a aba, consentimento, análise, resultados,
 * voz e exportação. Estado da sessão persistido para sobreviver a recargas (VID-020).
 */
import {
  descriptive,
  revised,
  safeFileName,
  toHtml,
  toJson,
  toMarkdown,
  toTxt,
  toVtt,
} from '../export/formats';
import { classifyDirectSrc, DirectFileError, fetchVideoFile } from '../capture/direct-file';
import { framesToRequest, originLabel } from '../capture/frame-origins';
import { CaptureError, startTabRecording, type TabRecording } from '../capture/tab-recorder';
import { PhononEngine } from '../phonon/engine';
import { AnalysisValidationError, extractJson, validateAnalysis } from '../providers/analysis-schema';
import { ANALYSIS_TIMEOUT_MS, CHAT_TIMEOUT_MS, INLINE_LIMIT_BYTES } from '../providers/config';
import {
  analyzeVideo,
  chat as geminiChat,
  describeFrame,
  checkKey,
  deleteUploadedFile,
  GeminiError,
  uploadFile,
  type ConsentToken,
  type VideoInput,
} from '../providers/gemini';
import { analysisInstruction, chatInstruction, frameInstruction, liveSceneInstruction } from '../providers/prompts';
import { startLiveWatcher, type LiveWatcher } from '../capture/live-watcher';
import { grabTabFrame } from '../capture/frame-grab';
import { cuesToSegments } from '../session/captions';
import { extractTimedLines, MIN_TRANSCRIPT_LINES, timedLinesToCues, type TimedLine } from '../capture/page-transcript';
import { buildChatContext, buildFocusedContext, extractTimestampRefs } from '../session/chat-context';
import {
  clearEverything,
  clearSession,
  deleteAllSavedSessions,
  deleteSavedSession,
  getApiKey,
  isApiKeyRemembered,
  isSessionSaved,
  listSavedSessions,
  loadPrefs,
  loadSession,
  looksLikeApiKey,
  migrateLegacyStorage,
  openSavedSession,
  removeApiKey,
  resetPrefs,
  savePrefs,
  saveSession,
  saveSessionPermanently,
  setApiKey,
  setApiKeyRemembered,
} from '../session/storage';
import { PANEL_PORT, PORT_NAME, parseTabToPanel, youtubeVideoId, type PlayerState, type VideoInfo } from '../shared/messages';
import { formatMs, spokenTime } from '../shared/time';
import { newId, type EngineId, type Preferences, type Segment, type VideoSession } from '../shared/types';
import { ChromeTtsEngine } from '../speech/chrome-tts';
import { isAbort, type SpeechEngine } from '../speech/engine';
import { GeminiTtsEngine } from '../speech/gemini-tts';
import { DescriptionScheduler, SEEK_THRESHOLD_MS } from '../speech/scheduler';
import { Announcer } from './announcer';
import { askConsent } from './consent';
import { PhononSettings } from './phonon-ui';
import { renderChapters, renderSegmentList, renderTranscript, seekButton } from './render';
import { initTabs } from './tabs';
import { initCollapsibles, type Collapsibles } from './collapsible';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const announcer = new Announcer($('status'));

/** Último erro do Gemini (status, motivo e hora), para o diagnóstico. Nunca guarda a chave. */
let lastGeminiError = '';
function geminiErrorText(e: GeminiError): string {
  lastGeminiError = `${new Date().toLocaleTimeString('pt-BR')} ${e.code}${e.httpStatus ? `, HTTP ${e.httpStatus}` : ''}${e.reason ? `, ${e.reason}` : ''}`;
  return e.explain();
}
const consentDialog = $<HTMLDialogElement>('consent');

let prefs: Preferences;
let session: VideoSession | null = null;
let port: chrome.runtime.Port | null = null;
let pageUrl = '';
let pageTitle = '';
let videos: VideoInfo[] = [];
let player: PlayerState | null = null;
/** Quando chegou o último estado do player (para estimar o tempo atual se o vídeo estiver tocando). */
let playerAt = 0;
/** Ponto em foco do "pausar e perguntar" (VID-028); null = pergunta sobre a sessão inteira. */
let askFocus: { centerMs: number } | null = null;
let analysisController: AbortController | null = null;
let chatController: AbortController | null = null;
const consents: Partial<Record<ConsentToken['purpose'], ConsentToken>> = {};

// ---------- Voz ----------
const chromeEngine = new ChromeTtsEngine();
const phononEngine = new PhononEngine();
const geminiEngine = new GeminiTtsEngine(getApiKey, () => prefs.ttsModel, () => (consents.tts as ConsentToken & { purpose: 'tts' }) ?? null);
const engines: Record<EngineId, SpeechEngine> = { chrome: chromeEngine, gemini: geminiEngine, phonon: phononEngine };

/** Quanto a última audiodescrição levou do pedido até terminar de falar, para o diagnóstico. */
let lastSpeakTiming = '';
const scheduler = new DescriptionScheduler({
  speak: async (text, signal) => {
    const t0 = performance.now();
    await engines[prefs.voice.engine].speak(text, prefs.voice, signal);
    lastSpeakTiming = `${((performance.now() - t0) / 1000).toFixed(1)} s do pedido ao fim da fala (${text.length} caracteres)`;
  },
  pauseVideo: () => send({ kind: 'pause' }),
  playVideo: () => send({ kind: 'play' }),
  now: () => performance.now(),
  onSpeaking: (seg) => {
    if (seg) lastWasLive = false;
    $('now-speaking').textContent = seg ? `Descrevendo ${formatMs(seg.startMs)}: ${seg.text}` : '';
    document.querySelectorAll('.speaking').forEach((el) => el.classList.remove('speaking'));
    if (seg) document.querySelector(`[data-segment="${seg.id}"]`)?.classList.add('speaking');
  },
  onError: (e) => announcer.say(`A voz falhou: ${(e as Error).message}. A audiodescrição continua disponível em texto.`),
  warm: (text, signal) => {
    const engine = engines[prefs.voice.engine];
    if (!engine.warm || (engine.remote && !consents.tts)) return;
    void engine.warm(text, prefs.voice, signal).catch(() => undefined);
  },
});

/** Antes de falar com motor remoto, garantir consentimento próprio (RN-001). */
async function ensureVoiceReady(): Promise<boolean> {
  const engine = prefs.voice.engine;
  if (engine === 'gemini' && !consents.tts) {
    if (!(await getApiKey())) {
      announcer.say('Cadastre a chave do Gemini nas Configurações para usar a voz do Gemini.');
      return false;
    }
    const ok = await askConsent(consentDialog, {
      title: 'Usar a voz do Gemini?',
      data: 'O texto de cada audiodescrição que for falada.',
      recipient: 'Google — Gemini API (TTS)',
      purpose: 'Gerar a voz da audiodescrição.',
    });
    if (!ok) {
      announcer.say('Voz do Gemini não autorizada. Escolha a voz do sistema ou o Phonon nas Configurações.');
      return false;
    }
    consents.tts = { purpose: 'tts', grantedAt: Date.now() };
  }
  if (engine === 'phonon' && !phononEngine.ready) {
    // Carregamento sob demanda: só quando a voz Phonon é usada pela primeira vez.
    announcer.say('Carregando a voz Phonon no computador.');
    if (!(await phonon.ensureLoaded())) return false;
  }
  return true;
}

// ---------- Conexão com a aba ----------
function send(msg: Parameters<chrome.runtime.Port['postMessage']>[0]) {
  try {
    port?.postMessage(msg);
  } catch {
    onDisconnected();
  }
}

/** Id do YouTube da página conectada, ou de um YouTube embutido nela. */
function currentYoutubeId(): string | null {
  return youtubeVideoId(pageUrl) ?? embeddedYoutubeId;
}

// ---------- Conexão com a aba (aba ativa, permissão do site, quadros) ----------
/** Endereços das abas onde a pessoa chamou o Videle (ícone, atalho, menu), guardados pelo service worker. */
let knownTabs: Record<string, { url: string; frameUrl?: string }> = {};
/** Aba ativa desta janela, mantida em memória para o clique em Conectar não precisar de await antes do pedido de permissão. */
let activeTabId: number | undefined;
/** Aba do vídeo conectado (pode diferir da aba ativa se a pessoa trocar de aba). */
let connectedTabId: number | undefined;
let activeTabUrl: string | undefined;
/** Origens de quadros (iframes) que precisam de permissão para achar o player. */
let pendingFrameOrigins: string[] = [];
/** Vídeo do YouTube embutido na página (iframe), usado como fonte "YouTube". */
let embeddedYoutubeId: string | null = null;

async function refreshActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab?.id;
  activeTabUrl = tab?.url;
}

function tabUrl(tabId: number | undefined): string | undefined {
  if (tabId === undefined) return undefined;
  return (tabId === activeTabId ? activeTabUrl : undefined) ?? knownTabs[String(tabId)]?.url;
}

const originPattern = (url: string) => `${new URL(url).origin}/*`;

const NO_ACCESS_HELP =
  'Ainda não tenho acesso a esta aba. Com o foco na página do vídeo, pressione Alt+Shift+V, ou abra o menu de contexto (tecla Aplicação ou Shift+F10) e escolha "Conectar o Videle ao vídeo desta página".';

interface FrameProbe {
  frameId: number;
  url: string;
  videos: number;
  iframes: string[];
  shadowHosts?: number;
  canvases?: number;
  blankFrames?: number;
  /** Iframes que apontam para o próprio site mas, ao carregar, foram para outro (ex.: Canvas Studio por LTI). */
  movedFrames?: number;
}
/** Versão do código do painel, conferida com o manifesto no diagnóstico. */
const PANEL_VERSION = '0.4.11';
/** Resultado da última procura nos quadros, para o diagnóstico. */
let lastProbe: FrameProbe[] = [];

/**
 * Diagnóstico para quando o Videle não acha o vídeo: só domínios e contagens, sem caminhos, títulos ou conteúdo
 * da página. A pessoa copia e manda para quem está ajudando.
 */
function diagnosticText(): string {
  const host = (u: string) => {
    try {
      return new URL(u).hostname || (u ? u.split(/[?#]/)[0] : '(sem endereço)');
    } catch {
      return '(sem endereço)';
    }
  };
  const manifestVersion = chrome.runtime.getManifest().version;
  // Se o painel não for da mesma versão do manifesto, a pasta da extensão ficou com arquivos antigos.
  const panel = manifestVersion === PANEL_VERSION ? '' : ` (painel ${PANEL_VERSION}: arquivos antigos na pasta da extensão; recarregue ou copie de novo)`;
  const lines = [`Videle ${manifestVersion}${panel}, diagnóstico da página`, `Página: ${host(tabUrl(connectedTabId ?? activeTabId) ?? '')}`];
  if (!lastProbe.length) lines.push('Nenhum quadro lido (sem permissão ou ainda não conectado).');
  for (const f of lastProbe) {
    lines.push(
      `Quadro ${f.frameId} (${host(f.url)}): vídeos ${f.videos}, shadow DOM ${f.shadowHosts ?? 0}, canvas ${f.canvases ?? 0}, quadros sem endereço ${f.blankFrames ?? 0}, quadros que mudaram de site ${f.movedFrames ?? 0}, quadros: ${f.iframes.map(host).join(', ') || 'nenhum'}`,
    );
  }
  lines.push(`Conectado ao player: ${port ? 'sim' : 'não'}; vídeos vistos pelo player: ${videos.length}; legendas no player: ${videos.some((v) => v.hasTextTracks) ? 'sim' : 'não'}`);
  const eng = engines[prefs.voice.engine];
  lines.push(`Voz: ${eng.label}${prefs.voice.voiceId ? ` (${prefs.voice.voiceId})` : ''}; audiodescrição: ${liveWatcher ? `ao vivo automática (${liveCount} descrições faladas)` : scheduler.active ? `ativa, modo ${scheduler.mode === 'pause' ? 'pausar e descrever' : 'sob demanda'}` : 'desligada'}; descrições na sessão: ${session?.segments.filter((s) => s.type === 'description').length ?? 0}; última descrição ao vivo: ${lastLiveTiming || 'nenhuma'}; última fala: ${lastSpeakTiming || 'nenhuma'}`);
  lines.push(`Gemini: ${keyTestSummary || 'chave ainda não testada'}; modelo de análise ${prefs.analysisModel}; último erro: ${lastGeminiError || 'nenhum'}`);
  return lines.join('\n');
}

async function copyDiagnostic() {
  const text = diagnosticText();
  $('diagnostic-text').textContent = text;
  $('diagnostic-text').hidden = false;
  $('hide-diagnostic').hidden = false;
  try {
    await navigator.clipboard.writeText(text);
    announcer.say('Diagnóstico copiado. Cole na conversa com quem está ajudando. Ele tem só domínios e contagens, nada do conteúdo da página.');
  } catch {
    announcer.say('Não consegui copiar. O diagnóstico está logo abaixo do botão, em texto.');
  }
}

/** Lê, em cada quadro acessível, quantos vídeos há e quais quadros de outros sites existem. Não lê conteúdo. */
async function probeFrames(tabId: number): Promise<FrameProbe[]> {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => {
      // Conta também <video> dentro de shadow DOM (players como <mux-player>); chrome.dom alcança os fechados.
      // Quadros (iframe) também podem estar em shadow DOM.
      let count = 0;
      let shadowHosts = 0;
      let canvases = 0;
      let blankFrames = 0;
      let movedFrames = 0;
      const iframes: string[] = [];
      const walk = (root: Document | ShadowRoot) => {
        for (const el of Array.from(root.querySelectorAll('*'))) {
          if (el.tagName === 'VIDEO') count++;
          else if (el.tagName === 'CANVAS') canvases++;
          else if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') {
            const src = (el as HTMLIFrameElement).src;
            if (/^https?:/.test(src)) {
              iframes.push(src);
              // Endereço do próprio site, mas o documento dentro é de outro: o quadro mudou de site ao carregar.
              let sameOrigin = false;
              try {
                sameOrigin = new URL(src).origin === location.origin;
              } catch {
                /* endereço inválido */
              }
              if (sameOrigin) {
                try {
                  void (el as HTMLIFrameElement).contentWindow?.location.href;
                } catch {
                  movedFrames++;
                }
              }
            } else blankFrames++;
          }
          // chrome.dom só aceita HTMLElement (lança erro em SVG, o que derrubava a procura inteira na 0.4.2).
          let sr: ShadowRoot | null = el.shadowRoot;
          if (!sr && el instanceof HTMLElement) {
            try {
              sr = chrome.dom?.openOrClosedShadowRoot?.(el) ?? null;
            } catch {
              sr = null;
            }
          }
          if (sr) {
            shadowHosts++;
            walk(sr);
          }
        }
      };
      walk(document);
      return { url: location.href, videos: count, iframes, shadowHosts, canvases, blankFrames, movedFrames };
    },
  });
  return results.filter((r) => r.result).map((r) => ({ frameId: r.frameId, ...(r.result as Omit<FrameProbe, 'frameId'>) }));
}

/** Players abertos por LTI (Canvas Studio, Kaltura) levam alguns segundos para carregar: procura de novo, até 2 vezes. */
async function probeUntilVideo(tabId: number): Promise<FrameProbe[]> {
  let frames = await probeFrames(tabId);
  for (let i = 0; i < 2 && !frames.some((f) => f.videos > 0) && frames.some((f) => f.iframes.length || f.blankFrames); i++) {
    await new Promise((r) => setTimeout(r, 1500));
    frames = await probeFrames(tabId);
  }
  return frames;
}

/**
 * Conectar: chamado no clique (gesto do usuário). O pedido de permissão é a primeira chamada assíncrona,
 * para o Chrome reconhecer o gesto. Depois procura o vídeo em todos os quadros acessíveis.
 */
async function connect(tabIdArg?: number, fromMenu = false) {
  const tabId = tabIdArg ?? activeTabId;
  const url = tabUrl(tabId);
  if (tabId === undefined) return announcer.say('Não encontrei a aba ativa.');
  if (url && !/^https?:/.test(url)) return announcer.say('Esta aba não é uma página da web. Abra a página do vídeo e tente de novo.');
  // Pelo menu de contexto o Chrome já deu acesso temporário (activeTab) e não há gesto no painel para um pedido.
  if (url && !fromMenu) {
    const granted = await chrome.permissions.request({ origins: [originPattern(url)] }).catch(() => false);
    if (!granted) return announcer.say('Permissão negada para este site. Nada foi lido da página.');
  }
  let frames: FrameProbe[];
  try {
    frames = await probeUntilVideo(tabId);
  } catch {
    return announcer.say(url ? 'O navegador não permitiu acessar esta página.' : NO_ACCESS_HELP);
  }
  await attachToFrames(tabId, frames);
}

async function attachToFrames(tabId: number, frames: FrameProbe[]) {
  sourceChosenByUser = false;
  lastProbe = frames;
  const allIframes = frames.flatMap((f) => f.iframes);
  embeddedYoutubeId = allIframes.map((u) => youtubeVideoId(u)).find(Boolean) ?? null;
  const target = frames.filter((f) => f.videos > 0).sort((a, b) => a.frameId - b.frameId)[0];
  if (!target) {
    // Quadros de outros sites ainda sem acesso: oferecer o pedido (um clique = um gesto).
    const all = await chrome.permissions.getAll().catch(() => ({ origins: [] as string[] }));
    const grantedSet = new Set(all.origins ?? []);
    const { origins, moved } = framesToRequest(frames, (p) => grantedSet.has('<all_urls>') || grantedSet.has(p));
    pendingFrameOrigins = origins;
    $('grant-frames').hidden = !pendingFrameOrigins.length;
    if (pendingFrameOrigins.length) {
      const hosts = [...new Set(pendingFrameOrigins.map(originLabel))].join(', ');
      $('grant-frames').textContent = `Permitir acesso ao player (${hosts})`;
      return announcer.say(
        moved
          ? `O vídeo está num quadro que abre outro serviço, como o Canvas Studio. Use o botão Permitir acesso ao player (${hosts}). O Chrome vai pedir permissão para esses sites; o Videle só lê o vídeo.`
          : `O vídeo parece estar num quadro de outro site: ${hosts}. Use o botão Permitir acesso ao player.`,
      );
    }
    await autoSource();
    if (embeddedYoutubeId) return announcer.say('A página tem um vídeo do YouTube embutido. Escolha a fonte YouTube e use Analisar vídeo.');
    return announcer.say(
      'Não encontrei o player de vídeo nesta página. Para transcrição e audiodescrição com IA, use Capturar enquanto toca, na fonte Vídeo que está tocando nesta página. Se quiser ajuda, use Copiar diagnóstico da página.' + warnIfOtherSession(),
    );
  }
  $('grant-frames').hidden = true;
  pendingFrameOrigins = [];
  try {
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [target.frameId] }, files: ['video-bridge.js'] });
  } catch {
    return announcer.say('O navegador não permitiu acessar o player desta página.');
  }
  port?.disconnect();
  port = chrome.tabs.connect(tabId, { name: PORT_NAME, frameId: target.frameId });
  connectedTabId = tabId;
  port.onMessage.addListener(onTabMessage);
  port.onDisconnect.addListener(onDisconnected);
  announcer.say(target.frameId === 0 ? 'Conectado. Procurando vídeos na página.' : 'Conectado ao player dentro da página.');
}

async function grantFrames() {
  if (!pendingFrameOrigins.length || activeTabId === undefined) return;
  const ok = await chrome.permissions.request({ origins: pendingFrameOrigins }).catch(() => false);
  if (!ok) return announcer.say('Permissão negada para o player. Nada foi lido dele.');
  try {
    announcer.say('Permissão dada. Procurando o vídeo no player.');
    await attachToFrames(activeTabId, await probeUntilVideo(activeTabId));
  } catch {
    announcer.say(NO_ACCESS_HELP);
  }
}

const KNOWN_TABS = 'tabs.known';
const PENDING_CONNECT = 'connect.pending';

/** Liga o painel à aba ativa da janela e aos pedidos do menu de contexto "Conectar o Videle". */
async function initTabTracking() {
  const win = await chrome.windows.getCurrent();
  const got = await chrome.storage.session.get([KNOWN_TABS, PENDING_CONNECT]);
  knownTabs = (got[KNOWN_TABS] ?? {}) as typeof knownTabs;
  await refreshActiveTab();
  if (youtubeVideoId(tabUrl(activeTabId) ?? '')) $<HTMLSelectElement>('source').value = 'youtube';
  updateSourceHelp();
  chrome.tabs.onActivated.addListener((info) => {
    if (info.windowId === win.id) void refreshActiveTab();
  });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (tabId === activeTabId && change.url) activeTabUrl = change.url;
  });
  chrome.storage.session.onChanged.addListener((changes) => {
    if (changes[KNOWN_TABS]) knownTabs = (changes[KNOWN_TABS].newValue ?? {}) as typeof knownTabs;
    const p = changes[PENDING_CONNECT]?.newValue as { tabId: number; at: number } | undefined;
    if (p) void handlePendingConnect(p);
  });
  const pending = got[PENDING_CONNECT] as { tabId: number; at: number } | undefined;
  if (pending) void handlePendingConnect(pending);
}

async function handlePendingConnect(p: { tabId: number; at: number }) {
  await chrome.storage.session.remove(PENDING_CONNECT);
  if (Date.now() - p.at > 15_000) return;
  await refreshActiveTab();
  await connect(p.tabId, true);
}

function onDisconnected() {
  port = null;
  stopLiveAuto();
  if (recording) {
    recording.cancel();
    recording = null;
    setCapturing(false);
    announcer.say('A captura foi descartada porque a conexão com o vídeo caiu.');
  }
  player = null;
  scheduler.stop();
  updateAdButton();
  $('player-time').textContent = '';
  announcer.say('A conexão com o vídeo foi perdida (a página mudou ou foi fechada). Use Conectar ao vídeo desta aba novamente.');
}

function onTabMessage(raw: unknown) {
  const msg = parseTabToPanel(raw);
  if (!msg) return;
  switch (msg.kind) {
    case 'videos': {
      const changedPage = pageUrl && pageUrl !== msg.pageUrl;
      pageUrl = msg.pageUrl;
      pageTitle = msg.pageTitle;
      videos = msg.list;
      if (changedPage) scheduler.stop();
      renderVideos();
      void autoSource();
      const other = warnIfOtherSession();
      if (other) window.setTimeout(() => announcer.say(other.trim()), 3500);
      break;
    }
    case 'state': {
      const first = !player;
      player = msg.state;
      playerAt = performance.now();
      scheduler.onState(msg.state);
      if (recording) onCaptureState(msg.state);
      // Se a pessoa mudar o ponto durante a pergunta, o trecho em foco acompanha (com o vídeo pausado).
      if (askFocus && msg.state.paused && Math.abs(msg.state.currentMs - askFocus.centerMs) > SEEK_THRESHOLD_MS) {
        askFocus = { centerMs: msg.state.currentMs };
        updateFocusLabel();
        announcer.say(`Trecho da pergunta atualizado para ${spokenTime(msg.state.currentMs)}.`);
      }
      $('resume-video').hidden = !(askFocus && msg.state.paused);
      $('player-time').textContent = `${msg.state.paused ? 'Pausado' : 'Reproduzindo'} em ${formatMs(msg.state.currentMs)} de ${formatMs(msg.state.durationMs)}.`;
      if (first) updateVideoInfo();
      break;
    }
    case 'tracks':
      buildCaptionSession(msg.cues, msg.language);
      break;
    case 'error': {
      const text = {
        'no-video': 'Não encontrei nenhum vídeo nesta página. Se o vídeo estiver num quadro de outro site, use Permitir acesso ao player. Se ainda assim não aparecer, escolha a fonte "Vídeo que está tocando nesta página" e use Capturar enquanto toca.',
        'not-selected': 'Escolha um vídeo primeiro.',
        'play-blocked': 'O site não permitiu retomar o vídeo automaticamente. Use o player para continuar.',
        'no-tracks': 'Este vídeo não oferece legendas acessíveis à extensão.',
      }[msg.code];
      // Sem legendas no player, tenta a transcrição que a plataforma mostra na página (ex.: painel Transcrição).
      if (msg.code === 'no-tracks' && source() === 'captions') return void readPageTranscript(false);
      announcer.say(text);
    }
  }
}

/** A sessão aberta é de outra página: aviso para ninguém ler a transcrição de uma aula como se fosse de outra. */
function warnIfOtherSession(): string {
  const here = pageUrl || tabUrl(connectedTabId ?? activeTabId) || '';
  if (!session || !here || session.pageUrl === here) return '';
  return ` Atenção: a sessão aberta no Videle é de outro vídeo (${session.title}); analise este vídeo para trocar, ou use Encerrar e apagar a sessão atual.`;
}

function renderVideos() {
  const choice = $('video-choice');
  const select = $<HTMLSelectElement>('video-select');
  if (videos.length > 1) {
    select.replaceChildren(
      ...videos.map((v) => {
        const o = document.createElement('option');
        o.value = String(v.index);
        o.textContent = `${v.title}${v.durationMs ? ` (${formatMs(v.durationMs)})` : ''}${v.visible ? '' : ' — oculto'}`;
        return o;
      }),
    );
    choice.hidden = false;
    announcer.say(`Encontrei ${videos.length} vídeos. Escolha qual analisar.`);
    send({ kind: 'select', videoIndex: Number(select.value) });
  } else {
    choice.hidden = true;
    if (videos.length === 1) announcer.say(`Vídeo encontrado: ${videos[0].title}.`);
  }
  updateVideoInfo();
}

function selectedVideo(): VideoInfo | undefined {
  if (videos.length <= 1) return videos[0];
  return videos[Number($<HTMLSelectElement>('video-select').value)];
}

function updateVideoInfo() {
  const v = selectedVideo();
  const dur = player?.durationMs || v?.durationMs || 0;
  $('video-info').textContent = v
    ? `${v.title}${dur ? `. Duração ${spokenTime(dur)}` : ''}. ${currentYoutubeId() ? 'Vídeo do YouTube.' : 'Vídeo HTML5.'}${v.hasTextTracks ? ' Tem legendas.' : ''}`
    : 'Nenhum vídeo conectado.';
}

// ---------- Fonte e análise ----------
type SourceKind = 'youtube' | 'file' | 'captions' | 'page';
function source(): SourceKind {
  return ($<HTMLSelectElement>('source').value as SourceKind) || 'page';
}

const SOURCE_NAMES: Record<SourceKind, string> = {
  page: 'Vídeo que está tocando nesta página',
  youtube: 'Vídeo público do YouTube',
  captions: 'Somente legendas ou transcrição da página',
  file: 'Arquivo de vídeo do meu computador',
};
/** A pessoa trocou a fonte à mão depois da última conexão: não mudar sozinho. */
let sourceChosenByUser = false;

/**
 * Escolhe a fonte mais adequada pelo que a página tem: YouTube (pelo endereço ou embutido) vai pelo endereço;
 * com chave do Gemini, o vídeo da página (arquivo ou captura, com audiodescrição); sem chave, legendas ou
 * transcrição da página (local). Anuncia só quando muda.
 */
async function autoSource() {
  if (sourceChosenByUser || analysisController || recording) return;
  const next: SourceKind = currentYoutubeId() ? 'youtube' : (await getApiKey()) ? 'page' : 'captions';
  const sel = $<HTMLSelectElement>('source');
  if (sel.value === next) return updateSourceHelp();
  sel.value = next;
  updateSourceHelp();
  $('source-auto').textContent = `Fonte escolhida pelo Videle: ${SOURCE_NAMES[next]}. Você pode trocar.`;
  // Depois do anúncio da conexão, para um não cortar o outro no leitor de tela.
  window.setTimeout(() => announcer.say(`Fonte escolhida: ${SOURCE_NAMES[next]}. Para trocar, use a lista Fonte do conteúdo.`), 1500);
}

function updateSourceHelp() {
  const yt = currentYoutubeId();
  const s = source();
  $('file-row').hidden = s !== 'file';
  $('capture-row').hidden = s !== 'page';
  const help = $('source-help');
  if (s === 'page') {
    const v = selectedVideo();
    if (!port || !v) help.textContent = 'Sem conexão com o player. Conecte o Videle ao vídeo desta página; se não for possível, Capturar enquanto toca grava a aba e você controla o vídeo (volte ao início, dê o play e pare ao final). Nada é enviado sem seu consentimento.';
    else if (classifyDirectSrc(v.src) === 'file')
      help.textContent = `O player usa um arquivo direto (${new URL(v.src as string).hostname}). Analisar vídeo baixa esse arquivo e o envia ao Gemini, com seu consentimento. Se não der, use Capturar enquanto toca.`;
    else
      help.textContent = 'Este player não oferece um arquivo único (streaming em partes ou protegido). Use Capturar enquanto toca: o vídeo volta ao início, o Videle grava som e imagem da aba enquanto ele toca e, ao final, pede seu consentimento antes de enviar ao Gemini. Leva o tempo do vídeo; vídeos com proteção (DRM) ficam em preto.';
    return;
  }
  if (s === 'youtube') help.textContent = yt ? 'O endereço público do vídeo será enviado ao Gemini, que acessa o vídeo diretamente. Vídeos privados ou não listados podem falhar.' : 'A aba conectada não é um vídeo do YouTube. Escolha outra fonte.';
  else if (s === 'file') help.textContent = `O arquivo será enviado ao Gemini. Arquivos acima de 20 MB são enviados pela File API do Google.`;
  else help.textContent = 'Usa as legendas do player ou, se não houver, a transcrição que a plataforma mostra na página (abra o painel Transcrição dela antes). Nada é enviado; não há audiodescrição nesta opção.';
}

async function requireKey(): Promise<string | null> {
  const key = await getApiKey();
  if (!key) {
    openSection('body-key', 'api-key');
    announcer.say('Cadastre sua chave do Gemini em Configurações antes de analisar. O foco foi para o campo da chave.');
  }
  return key;
}

function setAnalyzing(on: boolean) {
  $('cancel-analysis').hidden = !on;
  $<HTMLButtonElement>('analyze').setAttribute('aria-disabled', String(on));
}

/** Mídia já obtida (captura) ou a obter (arquivo do player) para a fonte "Vídeo que está tocando nesta página". */
interface PageMedia {
  blob?: Blob;
  fetchSrc?: string;
  offsetMs: number;
  notes: string[];
  method: string;
}

async function analyze(preset?: PageMedia) {
  if (analysisController) return announcer.say('Uma análise já está em andamento.');
  const s = preset ? 'page' : source();
  let media = preset;
  if (s === 'page' && !media) {
    const v = selectedVideo();
    if (!port || !v) {
      $('capture-row').hidden = false;
      return announcer.say('Sem acesso ao player desta página. Use o botão Capturar enquanto toca: o Videle grava a aba enquanto você toca o vídeo do início ao fim.');
    }
    if (classifyDirectSrc(v.src) !== 'file' || !v.src) {
      $('capture-row').hidden = false;
      return announcer.say('Este player não oferece um arquivo de vídeo direto. Use o botão Capturar enquanto toca.');
    }
    // Primeira chamada do clique: o Chrome exige o gesto da pessoa para pedir a permissão do domínio do arquivo.
    const granted = await chrome.permissions.request({ origins: [originPattern(v.src)] }).catch(() => false);
    if (!granted) return announcer.say('Sem a permissão do domínio do arquivo não dá para baixá-lo. Você pode usar Capturar enquanto toca.');
    media = { fetchSrc: v.src, offsetMs: 0, notes: [], method: 'Gemini via arquivo do player' };
  }
  if (s === 'captions') {
    if (!port) return readPageTranscript(true);
    announcer.say('Lendo legendas da página.');
    return send({ kind: 'readTracks' });
  }

  let input: VideoInput;
  let describeData: string;
  let file: File | undefined;
  const title =
    s === 'file' ? ($<HTMLInputElement>('file-input').files?.[0]?.name ?? '').replace(/\.[^.]+$/, '') : selectedVideo()?.title || pageTitle;
  if (media) {
    input = { kind: 'inline', mimeType: 'video/mp4', base64: '' };
    describeData = media.fetchSrc
      ? `O arquivo de vídeo que o player desta página usa (servidor ${new URL(media.fetchSrc).hostname}), com imagem e áudio. O Videle baixa o arquivo e o envia.`
      : `A gravação da aba feita agora (${spokenTime(captureDurationMs)}, ${((media.blob?.size ?? 0) / 1024 / 1024).toFixed(1)} MB): imagem e som da aba inteira enquanto o vídeo tocava, incluindo o que mais aparecia na página.`;
  } else if (s === 'youtube') {
    const id = currentYoutubeId();
    if (!id) return announcer.say('A aba conectada não é um vídeo público do YouTube. Conecte o Videle a um vídeo do YouTube ou escolha outra fonte.');
    input = { kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}` };
    describeData = `O endereço do vídeo do YouTube (${input.url}). O Gemini acessa o vídeo completo: imagem e áudio.`;
  } else {
    file = $<HTMLInputElement>('file-input').files?.[0];
    if (!file) return announcer.say('Escolha um arquivo de vídeo primeiro.');
    input = { kind: 'inline', mimeType: file.type || 'video/mp4', base64: '' };
    describeData = `O arquivo "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)} MB), com imagem e áudio.`;
  }

  const apiKey = await requireKey();
  if (!apiKey) return;
  const ok = await askConsent(consentDialog, {
    title: 'Enviar o vídeo para análise?',
    data: describeData,
    recipient: `Google — Gemini API, modelo ${prefs.analysisModel}`,
    purpose: 'Gerar transcrição, descrição de sons, audiodescrição e índice deste vídeo.',
    extra: 'A IA pode errar; trechos incertos serão marcados.',
  });
  if (!ok) return announcer.say('Análise cancelada. Nada foi enviado.');
  const consent = { purpose: 'analysis' as const, grantedAt: Date.now() };

  const controller = new AbortController();
  analysisController = controller;
  setAnalyzing(true);
  const durationMs = player?.durationMs || selectedVideo()?.durationMs || 0;
  const opts = { apiKey, signal: controller.signal, timeoutMs: ANALYSIS_TIMEOUT_MS };
  let uploadedName = '';
  try {
    if (media?.fetchSrc) {
      announcer.say('Baixando o arquivo do player.');
      let lastPct = -1;
      const blob = await fetchVideoFile(media.fetchSrc, {
        signal: controller.signal,
        onProgress: (got, total) => {
          const pct = total ? Math.floor((got / total) * 10) * 10 : -1;
          if (pct > lastPct) {
            lastPct = pct;
            announcer.progress(`Download: ${pct} por cento.`);
          }
        },
      });
      file = new File([blob], 'video-do-player', { type: blob.type || 'video/mp4' });
    } else if (media?.blob) {
      file = new File([media.blob], 'captura-da-aba.webm', { type: media.blob.type || 'video/webm' });
    }
    if (file) {
      if (file.size <= INLINE_LIMIT_BYTES) {
        announcer.say('Preparando o arquivo.');
        input = { kind: 'inline', mimeType: file.type || 'video/mp4', base64: await blobToBase64(file) };
      } else {
        announcer.say('Enviando o arquivo ao Gemini. Isso pode demorar.');
        const up = await uploadFile(consent, file, file.name, { ...opts, onProgress: (t) => announcer.progress(`Arquivo: ${t}.`) });
        uploadedName = up.name;
        input = { kind: 'uploaded', uri: up.uri, mimeType: up.mimeType };
      }
    }
    announcer.say('Analisando o vídeo. Isso pode levar alguns minutos; os resultados aparecem quando prontos.');
    const lang = $<HTMLSelectElement>('lang').value;
    const text = await analyzeVideo(
      consent,
      prefs.analysisModel,
      input,
      analysisInstruction(lang),
      `Analise o vídeo "${title.slice(0, 200)}"${durationMs ? ` (duração ${formatMs(durationMs)})` : ''}.`,
      opts,
    );
    const result = validateAnalysis(
      extractJson(text),
      durationMs,
      media ? media.method : s === 'youtube' ? 'Gemini via URL do YouTube' : 'Gemini via arquivo',
    );
    if (media) {
      if (media.offsetMs) shiftResult(result, media.offsetMs);
      result.coverage.notes.push(...media.notes);
    }
    session = {
      id: newId('ses'),
      generation: scheduler.generationId,
      pageUrl: s === 'youtube' || s === 'page' ? pageUrl : '',
      title: title || 'Vídeo sem título',
      durationMs,
      source: s,
      language: result.language,
      status: result.rejected ? 'partial' : 'done',
      createdAt: Date.now(),
      provider: `Google Gemini (${prefs.analysisModel})`,
      coverage: result.coverage,
      segments: result.segments,
      chapters: result.chapters,
      summary: result.summary,
      rejectedItems: result.rejected,
      chat: [],
    };
    await persist();
    renderAll();
    const counts = countTypes(session.segments);
    announcer.say(
      `Análise concluída: ${plural(counts.speech, 'trecho de fala', 'trechos de fala')}, ${plural(counts.description, 'audiodescrição', 'audiodescrições')}, ${plural(session.chapters.length, 'capítulo', 'capítulos')}.` +
        (result.rejected ? ` ${result.rejected} itens inválidos foram descartados.` : ''),
    );
  } catch (e) {
    if (e instanceof DirectFileError) {
      $('capture-row').hidden = false;
      announcer.say(e.code === 'aborted' ? e.message : `${e.message} Você pode usar Capturar enquanto toca.`);
    } else if (e instanceof GeminiError) announcer.say(geminiErrorText(e));
    else if (e instanceof AnalysisValidationError) announcer.say(e.message);
    else announcer.say('A análise falhou por um erro inesperado. O que já existia foi mantido.');
  } finally {
    analysisController = null;
    setAnalyzing(false);
    // Ciclo de vida do upload: apagar do Google assim que a análise termina, falha ou é cancelada.
    if (uploadedName && !(await deleteUploadedFile(uploadedName, { apiKey }))) {
      announcer.say('Não foi possível apagar do Google o arquivo enviado. Ele expira sozinho em cerca de 48 horas.');
    }
  }
}

function shiftResult(r: { segments: Segment[]; chapters: { startMs: number; endMs?: number }[]; coverage: { analyzedFromMs: number; analyzedToMs: number } }, offsetMs: number) {
  for (const x of [...r.segments, ...r.chapters]) {
    x.startMs += offsetMs;
    if (x.endMs !== undefined) x.endMs += offsetMs;
  }
  r.coverage.analyzedFromMs += offsetMs;
  r.coverage.analyzedToMs += offsetMs;
}

// ---------- Captura da aba (D-016) ----------
let recording: TabRecording | null = null;
let captureDurationMs = 0;
let capture: { notes: Set<string>; started: boolean; lastMs: number; lastAt: number } | null = null;

function setCapturing(on: boolean) {
  $('capture-start').hidden = on;
  $('capture-stop').hidden = !on;
  $('capture-cancel').hidden = !on;
}

async function startCapture() {
  if (recording || analysisController) return announcer.say('Já existe uma captura ou análise em andamento.');
  const tabId = port ? connectedTabId : activeTabId;
  if (tabId == null) return announcer.say('Não encontrei a aba do vídeo.');
  if (port) send({ kind: 'pause' });
  try {
    recording = await startTabRecording(tabId);
  } catch (e) {
    return announcer.say(e instanceof CaptureError ? e.message : 'Não foi possível capturar a aba.');
  }
  setCapturing(true);
  if (!port) {
    // Sem acesso ao player (ex.: quadro protegido): grava direto e a pessoa controla o vídeo.
    capture = { notes: new Set(['Captura sem acesso ao player: os tempos contam do início da gravação']), started: true, lastMs: 0, lastAt: 0 };
    return announcer.say('Capturando a aba agora, sem acesso ao player. Volte o vídeo ao início e dê o play; quando terminar, acione Parar captura e analisar.');
  }
  recording.pause();
  capture = { notes: new Set(), started: false, lastMs: 0, lastAt: 0 };
  send({ kind: 'seek', ms: 0 });
  send({ kind: 'play' });
  announcer.say('Capturando. O vídeo voltou ao início e vai tocar até o fim; a gravação pausa junto com o vídeo. Ao terminar, ou em Parar captura e analisar, peço seu consentimento antes de enviar.');
}

function onCaptureState(st: PlayerState) {
  if (!recording || !capture) return;
  const now = performance.now();
  if (!capture.started) {
    // Só começa a contar quando o vídeo realmente tocar a partir do início.
    if (!st.paused && st.currentMs < 1500) {
      capture.started = true;
      recording.resume();
    }
  } else {
    const expected = capture.lastMs + (st.paused ? 0 : (now - capture.lastAt) * st.rate);
    if (Math.abs(st.currentMs - expected) > SEEK_THRESHOLD_MS * 2) capture.notes.add('O ponto do vídeo mudou durante a captura; os tempos depois disso podem estar deslocados');
    if (st.paused || st.ended) recording.pause();
    else recording.resume();
  }
  if (st.rate !== 1) capture.notes.add('Parte da captura tocou em velocidade diferente de 1x; os tempos podem estar deslocados');
  capture.lastMs = st.currentMs;
  capture.lastAt = now;
  if (st.ended && capture.started) void stopCapture();
}

async function stopCapture() {
  if (!recording || !capture) return;
  const rec = recording;
  const notes = [...capture.notes, 'Análise feita a partir da gravação da aba (imagem em baixa resolução)'];
  recording = null;
  capture = null;
  captureDurationMs = rec.elapsedMs();
  const blob = await rec.stop();
  setCapturing(false);
  send({ kind: 'pause' });
  if (!blob.size || captureDurationMs < 1000) return announcer.say('A captura ficou vazia. Verifique se o vídeo chegou a tocar.');
  announcer.say(`Captura concluída: ${spokenTime(captureDurationMs)} gravados.`);
  await analyze({ blob, offsetMs: 0, notes, method: 'Gemini via captura da aba' });
}

function cancelCapture() {
  if (!recording) return;
  recording.cancel();
  recording = null;
  capture = null;
  setCapturing(false);
  announcer.say('Captura descartada. Nada foi enviado.');
}

/**
 * Lê a transcrição que a plataforma mostra na página (linhas "tempo + texto"), em todos os quadros acessíveis.
 * Nada é enviado. `askPermission`: só quando chamado direto do clique (o pedido precisa do gesto).
 */
async function readPageTranscript(askPermission: boolean) {
  const tabId = connectedTabId ?? activeTabId;
  const url = tabUrl(tabId);
  if (tabId === undefined) return announcer.say('Não encontrei a aba ativa.');
  if (askPermission && url && /^https?:/.test(url)) {
    const granted = await chrome.permissions.request({ origins: [originPattern(url)] }).catch(() => false);
    if (!granted) return announcer.say('Permissão negada para este site. Nada foi lido da página.');
  }
  announcer.say('Procurando a transcrição na página.');
  let lines: TimedLine[] = [];
  try {
    const results = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: extractTimedLines });
    const best = results.map((r) => (r.result ?? []) as TimedLine[]).sort((a, b) => b.length - a.length)[0];
    lines = best ?? [];
  } catch {
    return announcer.say(url ? 'O navegador não permitiu ler esta página.' : NO_ACCESS_HELP);
  }
  const durationMs = player?.durationMs || selectedVideo()?.durationMs || 0;
  const cues = timedLinesToCues(lines, durationMs);
  if (cues.length < MIN_TRANSCRIPT_LINES)
    return announcer.say(
      'Não encontrei legendas nem transcrição nesta página. Se a plataforma tiver um botão Transcrição, abra a transcrição na página e tente de novo.',
    );
  if (!pageTitle) pageTitle = (await chrome.scripting.executeScript({ target: { tabId }, func: () => document.title }).catch(() => []))[0]?.result ?? '';
  if (!pageUrl && url) pageUrl = url;
  buildCaptionSession(cues, 'pt', 'transcrição mostrada pela página');
}

function buildCaptionSession(cues: { startMs: number; endMs: number; text: string }[], language: string, method = 'legendas fornecidas pela página') {
  const segments = cuesToSegments(cues);
  const durationMs = player?.durationMs || selectedVideo()?.durationMs || 0;
  session = {
    id: newId('ses'),
    generation: scheduler.generationId,
    pageUrl,
    title: selectedVideo()?.title || pageTitle || 'Vídeo',
    durationMs,
    source: 'captions',
    language: language || 'und',
    status: 'partial',
    createdAt: Date.now(),
    provider: 'Legendas da página (local)',
    coverage: {
      analyzedFromMs: segments[0]?.startMs ?? 0,
      analyzedToMs: segments[segments.length - 1]?.endMs ?? 0,
      method,
      notes: ['Sem análise visual: não há audiodescrição.', 'Legendas da plataforma podem conter erros.'],
    },
    segments,
    chapters: [],
    rejectedItems: 0,
    chat: [],
  };
  void persist();
  renderAll();
  const end = segments[segments.length - 1]?.endMs ?? 0;
  const partial = durationMs > 0 && end < durationMs * 0.9 ? ` Ela cobre até ${spokenTime(end)} de ${spokenTime(durationMs)}.` : '';
  announcer.say(`Transcrição criada a partir de ${segments.length} ${method.startsWith('transcrição') ? 'falas da transcrição da página' : 'legendas'}.${partial} Leia na aba Transcrição; o texto corrido vem sem tempos. Não há audiodescrição nesta fonte.`);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function countTypes(segs: Segment[]) {
  const c = { speech: 0, sound: 0, description: 0, 'onscreen-text': 0 };
  for (const s of segs) if (!s.revisionOf) c[s.type]++;
  return c;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

// ---------- Resultados ----------
const seek = (ms: number) => {
  if (!port) return announcer.say('Conecte o Videle ao vídeo para navegar.');
  send({ kind: 'seek', ms });
  announcer.say(`Indo para ${spokenTime(ms)}.`);
};

function renderAll() {
  renderTranscriptView();
  renderSegmentList($('descriptions'), session?.segments.filter((s) => s.type === 'description') ?? [], seek, {
    showType: false,
    onSpeak: (seg) => void speakOne(seg),
    empty: session ? 'Nenhuma audiodescrição nesta sessão.' : 'Ainda não há audiodescrição.',
  });
  renderSegmentList($('descriptive'), session ? descriptive(session) : [], seek, { showType: true, empty: 'Ainda não há conteúdo.' });
  renderChapters($('chapters'), session?.chapters ?? [], seek);
  $('summary').textContent = session?.summary ?? '';
  const cov = session?.coverage;
  $('coverage').textContent = cov
    ? `Analisado de ${formatMs(cov.analyzedFromMs)} a ${formatMs(cov.analyzedToMs)} (${cov.method}).${cov.notes.length ? ` Limitações: ${cov.notes.join('; ')}.` : ''}`
    : '';
  $('provider-note').textContent = session ? `Sessão: ${session.provider}.` : 'Nenhum dado é enviado sem a sua autorização.';
  scheduler.setDescriptions(session?.segments ?? []);
  renderChat();
  updateAdButton();
}

function renderTranscriptView() {
  const q = $<HTMLInputElement>('search').value.trim();
  const n = renderTranscript($('transcript'), session, $<HTMLSelectElement>('transcript-view').value as never, q, seek);
  $('search-count').textContent = q ? `${n} ocorrência${n === 1 ? '' : 's'} de "${q}".` : '';
}

async function persist() {
  if (session) await saveSession(session);
  await refreshSavedState();
}

// ---------- Sessões salvas (só por ação explícita, VID-036 a VID-039) ----------
async function refreshSavedState() {
  const saved = session ? await isSessionSaved(session.id) : false;
  $('session-saved-state').textContent = !session
    ? 'Nenhuma sessão aberta.'
    : saved
      ? `A sessão "${session.title}" está salva neste computador; as mudanças nela continuam sendo salvas.`
      : `A sessão "${session.title}" é temporária.`;
  $<HTMLButtonElement>('save-session').disabled = !session || saved;
  const list = $('saved-list');
  const items = await listSavedSessions();
  list.replaceChildren(
    ...items.map((s) => {
      const li = document.createElement('li');
      const label = `${s.title}, salva em ${new Date(s.savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`;
      const text = document.createElement('span');
      text.textContent = `${label} `;
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'Abrir';
      open.setAttribute('aria-label', `Abrir ${label}`);
      open.addEventListener('click', async () => {
        scheduler.stop();
        session = await openSavedSession(s.id);
        renderAll();
        await refreshSavedState();
        announcer.say(session ? `Sessão "${s.title}" aberta. Conecte o vídeo para navegar.` : 'Não foi possível abrir a sessão.');
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'Apagar';
      del.setAttribute('aria-label', `Apagar ${label}`);
      del.addEventListener('click', async () => {
        await deleteSavedSession(s.id);
        await refreshSavedState();
        $('h-saved').focus();
        announcer.say(`Sessão salva "${s.title}" apagada.`);
      });
      li.append(text, open, ' ', del);
      return li;
    }),
  );
  if (!items.length) {
    const li = document.createElement('li');
    li.textContent = 'Nenhuma sessão salva.';
    list.append(li);
  }
  $<HTMLButtonElement>('delete-saved-all').disabled = !items.length;
}

// ---------- Audiodescrição ----------
function updateAdButton() {
  const b = $('ad-toggle');
  const on = scheduler.active || !!liveWatcher;
  b.setAttribute('aria-pressed', String(on));
  b.textContent = liveWatcher ? 'Desativar audiodescrição ao vivo' : scheduler.active ? 'Desativar audiodescrição automática' : 'Iniciar audiodescrição';
}

// ---------- Ao vivo automático (D-023): descreve sozinho quando a cena muda ----------
let liveWatcher: LiveWatcher | null = null;
/** Pronto para descrever (chave, consentimento e voz conferidos). */
let liveReady = false;
let liveBusy = false;
let liveCount = 0;
let liveSceneController: AbortController | null = null;

function stopLiveAuto(message?: string) {
  if (!liveWatcher) return;
  liveWatcher.stop();
  liveWatcher = null;
  liveSceneController?.abort();
  liveReady = false;
  liveBusy = false;
  updateAdButton();
  if (message) announcer.say(message);
}

/** Chamado direto do clique em Iniciar audiodescrição: a primeira chamada assíncrona é a captura da aba. */
async function startLiveAuto() {
  if (recording) return announcer.say('Durante a captura, o modo ao vivo fica indisponível. Pare ou descarte a captura primeiro.');
  const tabId = port ? connectedTabId : activeTabId;
  if (tabId == null) return announcer.say('Não encontrei a aba do vídeo.');
  let watcher: LiveWatcher;
  try {
    watcher = await startLiveWatcher(tabId, {
      isPlaying: () => {
        if (!port) return true;
        const st = currentPlayerState();
        return !!st && !st.paused && !st.ended;
      },
      isBusy: () => !liveReady || liveBusy || !!liveController || !!scheduler.speaking,
      onScene: (jpeg) => describeLiveScene(jpeg),
      onError: (m) => stopLiveAuto(`Audiodescrição ao vivo parada: ${m}.`),
    });
  } catch (e) {
    return announcer.say(e instanceof CaptureError ? e.message : 'Não consegui ver a tela da aba.');
  }
  liveWatcher = watcher;
  updateAdButton();
  const apiKey = await requireKey();
  if (!apiKey) return stopLiveAuto();
  if (!consents.frame) {
    const ok = await askConsent(consentDialog, {
      title: 'Audiodescrição ao vivo com o Gemini?',
      data: 'Enquanto o vídeo toca, a cada troca de cena ou de slide (no máximo uma a cada 8 segundos), uma imagem da aba, o título e o tempo do vídeo. Sem som. Nada é gravado. Vale também para Descrever agora, enquanto o painel estiver aberto.',
      recipient: `Google — Gemini API, modelo ${prefs.analysisModel}`,
      purpose: 'Audiodescrição ao vivo do que aparece na tela.',
    });
    if (!ok) return stopLiveAuto('Nada foi enviado. Audiodescrição ao vivo não iniciada.');
    consents.frame = { purpose: 'frame', grantedAt: Date.now() };
  }
  if (!(await ensureVoiceReady())) return stopLiveAuto();
  if (!liveWatcher) return;
  liveCount = 0;
  lastLive = null;
  liveReady = true;
  announcer.say('Audiodescrição ao vivo ativada. Com o vídeo tocando, o Videle descreve sozinho quando a cena ou o slide mudar, sem pausar. Para parar, use Desativar audiodescrição ao vivo ou Parar voz.');
}

async function describeLiveScene(jpeg: Blob) {
  const apiKey = await getApiKey();
  if (!apiKey || !consents.frame || !liveWatcher) return;
  liveBusy = true;
  const t0 = performance.now();
  const t = currentPlayerState()?.currentMs ?? 0;
  const controller = new AbortController();
  liveSceneController = controller;
  try {
    const title = selectedVideo()?.title || pageTitle;
    const previous = lastLive?.text ? `Descrição anterior: "${lastLive.text.slice(0, 600)}".` : 'Esta é a primeira descrição: descreva a cena.';
    const text = (
      await describeFrame(
        consents.frame as ConsentToken & { purpose: 'frame' },
        prefs.analysisModel,
        liveSceneInstruction($<HTMLSelectElement>('lang').value),
        await blobToBase64(jpeg),
        `Vídeo "${title.slice(0, 200)}", momento ${formatMs(t)}. ${previous}`,
        { apiKey, signal: controller.signal, timeoutMs: CHAT_TIMEOUT_MS },
      )
    ).trim();
    if (!text || /^NADA\b/i.test(text) || !liveWatcher) return;
    lastLive = { id: newId('live'), type: 'description', startMs: t, endMs: t, text };
    lastWasLive = true;
    liveCount++;
    $('now-speaking').textContent = `Ao vivo em ${formatMs(t)}: ${text}`;
    const gotText = performance.now();
    await engines[prefs.voice.engine].speak(text, prefs.voice, controller.signal);
    lastLiveTiming = `ao vivo: Gemini ${((gotText - t0) / 1000).toFixed(1)} s, voz e fala ${((performance.now() - gotText) / 1000).toFixed(1)} s`;
  } catch (err) {
    if (!isAbort(err) && !controller.signal.aborted) announcer.say(err instanceof GeminiError ? `Ao vivo: ${geminiErrorText(err)}` : 'Ao vivo: não consegui descrever esta cena.');
  } finally {
    liveBusy = false;
    if (liveSceneController === controller) liveSceneController = null;
  }
}

async function toggleAd() {
  if (liveWatcher) return stopLiveAuto('Audiodescrição ao vivo desativada.');
  if ($<HTMLSelectElement>('sync-mode').value === 'live') return startLiveAuto();
  if (scheduler.active) {
    scheduler.stop();
    updateAdButton();
    return announcer.say('Audiodescrição automática desativada.');
  }
  const mode0 = $<HTMLSelectElement>('sync-mode').value;
  if (!hasDescriptions()) {
    // Sem análise não há descrições prontas: o modo sob demanda funciona ao vivo; o automático precisa da análise.
    return announcer.say(
      mode0 === 'on-demand'
        ? 'Sem análise do vídeo, a audiodescrição sob demanda é ao vivo: use Descrever agora quando quiser, e o Videle descreve o que está na tela naquele momento.'
        : 'Para pausar e descrever sozinho, o Videle precisa analisar o vídeo antes: use Analisar vídeo, ou Capturar enquanto toca. Enquanto isso, Descrever agora descreve o que está na tela naquele momento.',
    );
  }
  if (!port) return announcer.say('Conecte o Videle ao vídeo para sincronizar a audiodescrição.');
  if (!(await ensureVoiceReady())) return;
  const mode = $<HTMLSelectElement>('sync-mode').value as Preferences['voice']['syncMode'];
  scheduler.start(mode);
  updateAdButton();
  announcer.say(mode === 'pause' ? 'Audiodescrição ativada. O vídeo pausará em cada descrição.' : 'Audiodescrição sob demanda ativada. Use Descrever agora.');
}

function hasDescriptions(): boolean {
  return !!session?.segments.some((s) => s.type === 'description');
}

/** O ponto atual do vídeo está fora do trecho analisado (ex.: captura parcial): as descrições prontas não valem aqui. */
function outsideCoverage(ms: number): boolean {
  const c = session?.coverage;
  return !!c && (ms < c.analyzedFromMs - 2000 || ms > c.analyzedToMs + 2000);
}

// ---------- Audiodescrição ao vivo (Descrever agora sem análise, ou fora do trecho analisado) ----------
let liveController: AbortController | null = null;
let lastLive: Segment | null = null;
let liveStartedAt = 0;
/** Tempo da última descrição ao vivo, para o diagnóstico. */
let lastLiveTiming = '';
/** A última fala foi uma descrição ao vivo (Repetir última repete ela). */
let lastWasLive = false;

/**
 * Descreve o que está na tela agora: um quadro da aba vai ao Gemini (com consentimento próprio) e a resposta é
 * falada. O vídeo pausa durante a descrição e volta a tocar depois, se estava tocando.
 * Precisa ser chamada direto do clique: a primeira chamada assíncrona é a da captura da aba.
 */
async function describeLive() {
  if (liveController) {
    const s = Math.round((performance.now() - liveStartedAt) / 1000);
    return announcer.say(`Ainda descrevendo (${s} segundos). Para cancelar, use Parar voz.`);
  }
  if (recording) return announcer.say('Durante a captura, Descrever agora fica indisponível. Pare ou descarte a captura primeiro.');
  const tabId = port ? connectedTabId : activeTabId;
  if (tabId == null) return announcer.say('Não encontrei a aba do vídeo.');
  const at = currentPlayerState();
  // Sob demanda, a descrição sai com o vídeo tocando (pedido de Ani); no modo pausar e descrever, o vídeo pausa.
  const pauseForIt = $<HTMLSelectElement>('sync-mode').value === 'pause';
  const wasPlaying = pauseForIt && !!port && !!at && !at.paused && !at.ended;
  const resume = () => {
    if (wasPlaying) send({ kind: 'play' });
  };
  let frame: Blob;
  try {
    frame = await grabTabFrame(tabId);
  } catch (e) {
    return announcer.say(e instanceof CaptureError ? e.message : 'Não consegui ver a tela da aba.');
  }
  if (wasPlaying) send({ kind: 'pause' });
  const apiKey = await requireKey();
  if (!apiKey) return resume();
  if (!consents.frame) {
    const ok = await askConsent(consentDialog, {
      title: 'Descrever a tela com o Gemini?',
      data: 'Uma imagem da aba no momento em que você usa Descrever agora (o quadro do vídeo e o que mais estiver visível na página), o título e o tempo do vídeo. Sem som. Vale para as próximas vezes nesta abertura do painel.',
      recipient: `Google — Gemini API, modelo ${prefs.analysisModel}`,
      purpose: 'Audiodescrição sob demanda do que está na tela agora.',
    });
    if (!ok) {
      resume();
      return announcer.say('Nada foi enviado.');
    }
    consents.frame = { purpose: 'frame', grantedAt: Date.now() };
  }
  if (!(await ensureVoiceReady())) return resume();
  const controller = new AbortController();
  liveController = controller;
  liveStartedAt = performance.now();
  const t = at?.currentMs ?? 0;
  announcer.say('Descrevendo o que está na tela.');
  try {
    const title = selectedVideo()?.title || pageTitle;
    const text = (
      await describeFrame(
        consents.frame as ConsentToken & { purpose: 'frame' },
        prefs.analysisModel,
        frameInstruction($<HTMLSelectElement>('lang').value),
        await blobToBase64(frame),
        `Vídeo "${title.slice(0, 200)}", momento ${formatMs(t)}. Descreva o que aparece agora.`,
        { apiKey, signal: controller.signal, timeoutMs: CHAT_TIMEOUT_MS },
      )
    ).trim();
    if (!text) throw new Error('vazio');
    lastLive = { id: newId('live'), type: 'description', startMs: t, endMs: t, text };
    $('now-speaking').textContent = `Descrição ao vivo em ${formatMs(t)}: ${text}`;
    lastWasLive = true;
    const gotText = performance.now();
    await engines[prefs.voice.engine].speak(text, prefs.voice, controller.signal);
    lastLiveTiming = `Gemini ${((gotText - liveStartedAt) / 1000).toFixed(1)} s, voz e fala ${((performance.now() - gotText) / 1000).toFixed(1)} s`;
  } catch (err) {
    if (controller.signal.aborted) return;
    announcer.say(err instanceof GeminiError ? geminiErrorText(err) : 'Não consegui descrever a tela agora.');
  } finally {
    liveController = null;
    // Cancelada (Parar voz) ou concluída: o vídeo volta a tocar se tocava antes.
    resume();
  }
}

async function speakOne(seg: Segment) {
  if (await ensureVoiceReady()) scheduler.speakSegment(seg);
}

/** Tempo atual estimado do player: o último estado mais o tempo decorrido, se estiver tocando. */
function currentPlayerState(): PlayerState | null {
  if (!player) return null;
  if (player.paused || player.ended) return player;
  const elapsed = (performance.now() - playerAt) * player.rate;
  return { ...player, currentMs: Math.min(player.durationMs || Infinity, player.currentMs + elapsed) };
}

/** Sincronizar audiodescrição com o vídeo (VID-025). Mesmo comportamento pelo botão e pelo atalho. */
function syncAd() {
  if (!session?.segments.some((s) => s.type === 'description')) return announcer.say('Não há audiodescrição nesta sessão para sincronizar.');
  if (!port) return announcer.say('O vídeo não está conectado. Use Conectar ao vídeo desta aba e tente de novo.');
  const state = currentPlayerState();
  if (!state) return announcer.say('Não consegui ler o tempo do vídeo. Dê play ou pause no player e tente de novo.');
  const { next, skipped } = scheduler.resync(state);
  const where = `Sincronizado em ${spokenTime(state.currentMs)}.`;
  const nextText = next ? ` Próxima descrição em ${spokenTime(next.startMs)}.` : ' Não há mais descrições depois deste ponto.';
  const off = scheduler.active ? '' : ' A audiodescrição automática está desligada; use Iniciar audiodescrição ou Descrever agora.';
  announcer.say(where + nextText + (skipped ? ` ${plural(skipped, 'descrição anterior ficou', 'descrições anteriores ficaram')} para trás.` : '') + off);
}

// ---------- Pausar e perguntar (VID-028, VID-029) ----------
function updateFocusLabel() {
  const win = Number($<HTMLSelectElement>('chat-window').value);
  $('chat-focus-row').hidden = !askFocus;
  if (!askFocus || !win) {
    $('chat-focus').textContent = askFocus
      ? `Vídeo pausado em ${formatMs(askFocus.centerMs)}. A pergunta usará a sessão inteira.`
      : 'A pergunta usa a sessão inteira. Para perguntar sobre um momento, use "Pausar e perguntar sobre este trecho".';
    return;
  }
  const dur = session?.durationMs || player?.durationMs || 0;
  const from = Math.max(0, askFocus.centerMs - win);
  const to = dur ? Math.min(dur, askFocus.centerMs + win) : askFocus.centerMs + win;
  $('chat-focus').textContent = `Pergunta sobre o trecho de ${formatMs(from)} a ${formatMs(to)} (vídeo pausado em ${formatMs(askFocus.centerMs)}). Só esse trecho da sessão é enviado.`;
}

function pauseAndAsk() {
  if (!session) return announcer.say('Analise um vídeo antes de fazer perguntas.');
  scheduler.cancelSpeech();
  chrome.tts.stop();
  const state = currentPlayerState();
  if (port && state) {
    send({ kind: 'pause' });
    askFocus = { centerMs: state.currentMs };
    $('resume-video').hidden = false;
  } else {
    askFocus = null;
  }
  updateFocusLabel();
  sections?.expand('body-results');
  selectTab('tab-chat');
  $('chat-input').focus();
  announcer.say(
    askFocus
      ? `Vídeo pausado em ${spokenTime(askFocus.centerMs)}. Escreva sua pergunta sobre este trecho ou use uma ação rápida. O vídeo só volta quando você pedir.`
      : 'O vídeo não está conectado; a pergunta usará a sessão inteira.',
  );
}

function resumeVideo() {
  if (!port) return announcer.say('O vídeo não está conectado.');
  send({ kind: 'play' });
  askFocus = null;
  updateFocusLabel();
  $('resume-video').hidden = true;
  announcer.say('Vídeo retomado.');
}

function stopVoice() {
  const wasActive = scheduler.active || !!liveWatcher;
  liveController?.abort();
  stopLiveAuto();
  scheduler.stop();
  chrome.tts.stop();
  updateAdButton();
  announcer.say(wasActive ? 'Voz parada e audiodescrição automática desativada.' : 'Voz parada.');
}

// ---------- Chat ----------
function renderChat() {
  const log = $('chat-log');
  log.replaceChildren();
  for (const m of session?.chat ?? []) {
    const li = document.createElement('li');
    const who = document.createElement('strong');
    who.textContent = m.role === 'user' ? 'Você: ' : 'Videle: ';
    li.append(who, m.text);
    if (m.timestampRefs.length) {
      const refs = document.createElement('span');
      refs.append(' Momentos citados: ');
      m.timestampRefs.forEach((ms, i) => refs.append(i ? ', ' : '', seekButton(ms, seek)));
      li.append(refs);
    }
    log.append(li);
  }
}

async function askChat(e: SubmitEvent) {
  e.preventDefault();
  const input = $<HTMLTextAreaElement>('chat-input');
  const question = input.value.trim();
  if (!question) return;
  if (!session) return announcer.say('Analise um vídeo antes de fazer perguntas.');
  if (chatController) return announcer.say('Aguarde a resposta anterior.');
  const apiKey = await requireKey();
  if (!apiKey) return;
  const win = Number($<HTMLSelectElement>('chat-window').value);
  const focused = askFocus && win ? { centerMs: askFocus.centerMs, win } : null;
  if (!consents.chat) {
    const ok = await askConsent(consentDialog, {
      title: 'Enviar pergunta ao Gemini?',
      data: focused
        ? `Sua pergunta e só o trecho de ${formatMs(Math.max(0, focused.centerMs - focused.win))} a ${formatMs(session.durationMs ? Math.min(session.durationMs, focused.centerMs + focused.win) : focused.centerMs + focused.win)} desta sessão (fala, audiodescrição, sons e textos na tela), mais o título e o capítulo. O vídeo não é enviado de novo.`
        : 'Sua pergunta e os dados desta sessão (transcrição, audiodescrição, sons, textos na tela e índice). O vídeo não é enviado de novo.',
      recipient: `Google — Gemini API, modelo ${prefs.analysisModel}`,
      purpose: 'Responder perguntas sobre este vídeo com referência aos momentos.',
    });
    if (!ok) return announcer.say('Pergunta não enviada.');
    consents.chat = { purpose: 'chat', grantedAt: Date.now() };
  }
  session.chat.push({ id: newId('msg'), role: 'user', text: focused ? `[Sobre ${formatMs(focused.centerMs)}] ${question}` : question, timestampRefs: focused ? [focused.centerMs] : [] });
  input.value = '';
  renderChat();
  announcer.say('Pergunta enviada. Aguardando resposta. Você pode cancelar.');
  const controller = new AbortController();
  chatController = controller;
  $('chat-cancel').hidden = false;
  try {
    const history = session.chat.slice(-12).map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('model' as const), text: m.text }));
    const answer = await geminiChat(
      consents.chat as ConsentToken & { purpose: 'chat' },
      prefs.analysisModel,
      chatInstruction($<HTMLSelectElement>('lang').value),
      focused ? buildFocusedContext(session, focused.centerMs, focused.win) : buildChatContext(session),
      history,
      { apiKey, signal: controller.signal, timeoutMs: CHAT_TIMEOUT_MS },
    );
    const refs = extractTimestampRefs(answer, session.durationMs);
    session.chat.push({ id: newId('msg'), role: 'assistant', text: answer.trim(), timestampRefs: refs });
    renderChat();
    await persist();
    announcer.say(`Resposta: ${answer.trim()}`);
  } catch (err) {
    session.chat.pop();
    input.value = question;
    renderChat();
    if (controller.signal.aborted) announcer.say(askFocus ? 'Pergunta cancelada. O vídeo continua pausado.' : 'Pergunta cancelada.');
    else announcer.say(err instanceof GeminiError ? geminiErrorText(err) : 'Não foi possível obter resposta.');
  } finally {
    chatController = null;
    $('chat-cancel').hidden = true;
  }
}

// ---------- Configurações ----------
let phonon: PhononSettings;

async function refreshVoices() {
  const sel = $<HTMLSelectElement>('voice');
  const engine = engines[prefs.voice.engine];
  const voices = await engine.listVoices().catch(() => []);
  sel.replaceChildren(
    ...[{ id: '', label: 'Padrão do motor', lang: '' }, ...voices].map((v) => {
      const o = document.createElement('option');
      o.value = v.id;
      o.textContent = v.label;
      return o;
    }),
  );
  sel.value = voices.some((v) => v.id === prefs.voice.voiceId) ? prefs.voice.voiceId : '';
  const note = $('voice-note');
  if (prefs.voice.engine === 'chrome') {
    note.textContent = voices.some((v) => v.lang.toLowerCase().startsWith('pt'))
      ? 'Vozes do sistema; nada sai do computador.'
      : 'Não há voz em português instalada no sistema. Instale uma voz pt-BR nas configurações de fala do Windows.';
  } else if (prefs.voice.engine === 'gemini') note.textContent = 'O texto das descrições é enviado ao Google para gerar a voz. Pedirá autorização.';
  else note.textContent = phononEngine.ready ? 'Phonon carregado; a voz é gerada no computador.' : 'O modelo Phonon será carregado no computador quando a voz for usada.';
}

async function savePrefsFromForm() {
  prefs.voice.engine = $<HTMLSelectElement>('engine').value as EngineId;
  prefs.voice.voiceId = $<HTMLSelectElement>('voice').value;
  prefs.voice.rate = Number($<HTMLInputElement>('rate').value);
  prefs.voice.volume = Number($<HTMLInputElement>('volume').value);
  prefs.voice.lang = $<HTMLSelectElement>('lang').value;
  prefs.voice.syncMode = $<HTMLSelectElement>('sync-mode').value as never;
  prefs.analysisModel = $<HTMLInputElement>('analysis-model').value.trim() || prefs.analysisModel;
  prefs.ttsModel = $<HTMLInputElement>('tts-model').value.trim() || prefs.ttsModel;
  prefs.transcriptView = $<HTMLSelectElement>('transcript-view').value as never;
  await savePrefs(prefs);
}

function fillForm() {
  $<HTMLSelectElement>('engine').value = prefs.voice.engine;
  $<HTMLInputElement>('rate').value = String(prefs.voice.rate);
  $<HTMLInputElement>('volume').value = String(prefs.voice.volume);
  $<HTMLSelectElement>('lang').value = prefs.voice.lang;
  $<HTMLSelectElement>('sync-mode').value = prefs.voice.syncMode;
  $<HTMLInputElement>('analysis-model').value = prefs.analysisModel;
  $<HTMLInputElement>('tts-model').value = prefs.ttsModel;
  $<HTMLSelectElement>('transcript-view').value = prefs.transcriptView;
  $('rate').setAttribute('aria-valuetext', `${prefs.voice.rate} vezes`);
  $('volume').setAttribute('aria-valuetext', `${Math.round(prefs.voice.volume * 100)} por cento`);
}

async function refreshKeyState() {
  const key = await getApiKey();
  const remembered = await isApiKeyRemembered();
  $<HTMLInputElement>('remember-key').checked = remembered;
  $('key-state').textContent = !key
    ? 'Nenhuma chave informada.'
    : remembered
      ? `Chave terminando em ${key.slice(-4)}, lembrada neste navegador.`
      : `Chave terminando em ${key.slice(-4)}, só até fechar o Chrome.`;
}

async function testVoice() {
  if (!(await ensureVoiceReady())) return;
  const controller = new AbortController();
  const stop = () => controller.abort();
  $('stop-voice').addEventListener('click', stop, { once: true });
  announcer.say('Testando a voz.');
  try {
    await engines[prefs.voice.engine].speak('Esta é a voz do Videle. No slide, um gráfico de barras mostra o crescimento das vendas.', prefs.voice, controller.signal);
  } catch (e) {
    if (!isAbort(e)) announcer.say(`A voz falhou: ${e instanceof GeminiError ? geminiErrorText(e) : (e as Error).message}`);
  } finally {
    $('stop-voice').removeEventListener('click', stop);
  }
}

function download(content: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  announcer.say(`Arquivo ${name} gerado.`);
}

function exportAs(kind: string) {
  if (!session) return announcer.say('Não há sessão para exportar.');
  const base = safeFileName(session.title);
  switch (kind) {
    case 'txt':
      return download(toTxt(session, false), `${base}-transcricao.txt`, 'text/plain;charset=utf-8');
    case 'txt-times':
      return download(toTxt(session, true), `${base}-transcricao-tempos.txt`, 'text/plain;charset=utf-8');
    case 'md':
      return download(toMarkdown(session), `${base}.md`, 'text/markdown;charset=utf-8');
    case 'html':
      return download(toHtml(session), `${base}.html`, 'text/html;charset=utf-8');
    case 'vtt-speech':
      return download(toVtt(revised(session)), `${base}-legendas.vtt`, 'text/vtt;charset=utf-8');
    case 'vtt-description':
      return download(toVtt(session.segments.filter((s) => s.type === 'description')), `${base}-audiodescricao.vtt`, 'text/vtt;charset=utf-8');
    case 'json':
      return download(toJson(session), `${base}.json`, 'application/json');
  }
}

let selectTab: (id: string) => void = () => undefined;
let sections: Collapsibles | null = null;

/** Abre uma seção recolhida (e as que a contêm) e, se pedido, leva o foco a um campo dentro dela. */
function openSection(bodyId: string, focusId?: string) {
  const btn = sections?.expand(bodyId);
  const target = focusId ? document.getElementById(focusId) : btn;
  target?.scrollIntoView({ block: 'nearest' });
  target?.focus();
}

// ---------- Teste da chave (0.4.5) ----------
let keyTestSummary = '';
/** Pergunta ao Google se a chave e o modelo de análise funcionam. Envia só a chave (GET da ficha do modelo). */
async function testKey(): Promise<boolean> {
  const apiKey = await getApiKey();
  const out = $('key-test');
  if (!apiKey) {
    out.textContent = 'Nenhuma chave para testar.';
    announcer.say('Nenhuma chave para testar. Cole a chave e use Usar esta chave.');
    return false;
  }
  const kind = apiKey.startsWith('AQ.') ? 'formato novo AQ.' : apiKey.startsWith('AIza') ? 'formato AIza' : 'formato desconhecido';
  out.textContent = 'Testando a chave…';
  try {
    const name = await checkKey(prefs.analysisModel, { apiKey });
    keyTestSummary = `chave aceita (${kind}), modelo encontrado`;
    out.textContent = `Funcionou: o Google aceitou a chave (${kind}) e o modelo ${name} está disponível para ela.`;
    announcer.say(out.textContent);
    return true;
  } catch (e) {
    const msg = e instanceof GeminiError ? geminiErrorText(e) : 'O teste falhou por um erro inesperado.';
    keyTestSummary = `teste falhou (${kind})${e instanceof GeminiError ? `: ${e.code}${e.httpStatus ? ` HTTP ${e.httpStatus}` : ''}${e.reason ? ` ${e.reason}` : ''}` : ''}`;
    out.textContent = `Não funcionou. ${msg}`;
    announcer.say(out.textContent);
    return false;
  }
}

// ---------- Desativar (D-017) ----------
/**
 * Mantém uma porta com o service worker para ele saber que esta janela tem o painel aberto: assim Alt+Shift+V,
 * o ícone e o item "Desativar o Videle" do menu fecham o painel. O ping a cada 25 s evita que o Chrome encerre o
 * service worker enquanto o painel está aberto; se ele reiniciar mesmo assim, o painel se reconecta.
 */
async function linkToWorker() {
  const win = await chrome.windows.getCurrent();
  if (win.id === undefined) return;
  const windowId = win.id;
  let ping: number | undefined;
  const open = () => {
    const p = chrome.runtime.connect({ name: PANEL_PORT });
    p.postMessage({ windowId });
    ping = window.setInterval(() => {
      try {
        p.postMessage({ ping: true });
      } catch {
        /* reconexão abaixo */
      }
    }, 25_000);
    p.onMessage.addListener((msg: unknown) => {
      if ((msg as { videle?: string })?.videle === 'close') deactivate();
    });
    p.onDisconnect.addListener(() => {
      clearInterval(ping);
      window.setTimeout(open, 200);
    });
  };
  open();
}

/** Para tudo o que o Videle faz na página e fecha o painel. A sessão atual continua guardada até fechar o Chrome. */
function deactivate() {
  scheduler.stop();
  chrome.tts.stop();
  analysisController?.abort();
  chatController?.abort();
  if (recording) {
    recording.cancel();
    recording = null;
    capture = null;
  }
  port?.disconnect();
  port = null;
  window.close();
}

// ---------- Inicialização ----------
async function init() {
  prefs = await loadPrefs();
  fillForm();
  selectTab = initTabs(document.querySelector('[role=tablist]')!);
  sections = initCollapsibles(document, window.localStorage);
  phonon = new PhononSettings(
    phononEngine,
    announcer,
    () => $<HTMLSelectElement>('lang').value,
    () => prefs.voice.voiceId,
    () => void refreshVoices(),
  );
  const migrated = await migrateLegacyStorage();
  session = await loadSession();
  renderAll();
  await refreshVoices();
  await refreshKeyState();
  await refreshSavedState();
  if (migrated.keyMovedToMemory) announcer.say('Atualização: a chave do Gemini agora fica só até fechar o Chrome. Para guardá-la, marque Lembrar a chave neste navegador.');
  if (migrated.sessionMoved) announcer.say('A sessão que você tinha mantido foi movida para Sessões salvas.');
  updateSourceHelp();

  void linkToWorker();
  $('deactivate').addEventListener('click', deactivate);
  $('connect').addEventListener('click', () => void connect());
  $('grant-frames').addEventListener('click', () => void grantFrames());
  $('copy-diagnostic').addEventListener('click', () => void copyDiagnostic());
  $('hide-diagnostic').addEventListener('click', () => {
    $('diagnostic-text').hidden = true;
    $('hide-diagnostic').hidden = true;
    $('copy-diagnostic').focus();
  });
  $('test-key').addEventListener('click', () => void testKey());
  void initTabTracking();
  $('video-select').addEventListener('change', (e) => {
    scheduler.stop();
    player = null;
    send({ kind: 'select', videoIndex: Number((e.target as HTMLSelectElement).value) });
    updateVideoInfo();
  });
  $('source').addEventListener('change', () => {
    sourceChosenByUser = true;
    $('source-auto').textContent = 'Fonte escolhida por você.';
    updateSourceHelp();
  });
  $('analyze').addEventListener('click', () => void analyze());
  $('capture-start').addEventListener('click', () => void startCapture());
  $('capture-stop').addEventListener('click', () => void stopCapture());
  $('capture-cancel').addEventListener('click', cancelCapture);
  $('cancel-analysis').addEventListener('click', () => {
    analysisController?.abort();
    announcer.say('Cancelando a análise.');
  });

  $('ad-toggle').addEventListener('click', () => void toggleAd());
  $('ad-now').addEventListener('click', async () => {
    // Sem descrições prontas, ou fora do trecho analisado: descreve a tela ao vivo.
    const at = currentPlayerState();
    if (liveController || !hasDescriptions() || (at && outsideCoverage(at.currentMs))) return void describeLive();
    if (!(await ensureVoiceReady())) return;
    if (!scheduler.describeNow()) announcer.say('Não há descrição pronta até este ponto do vídeo. Use Descrever agora de novo em outro momento, ou analise o vídeo.');
  });
  $('ad-repeat').addEventListener('click', async () => {
    if (!(await ensureVoiceReady())) return;
    if (lastLive && lastWasLive) {
      $('now-speaking').textContent = `Descrição ao vivo em ${formatMs(lastLive.startMs)}: ${lastLive.text}`;
      return void engines[prefs.voice.engine].speak(lastLive.text, prefs.voice, new AbortController().signal).catch(() => undefined);
    }
    if (!scheduler.repeat()) announcer.say('Nenhuma descrição foi falada ainda.');
  });
  $('ad-sync').addEventListener('click', syncAd);
  $('pause-ask').addEventListener('click', pauseAndAsk);
  $('resume-video').addEventListener('click', resumeVideo);
  // Atalho global (chrome.commands, alterável em chrome://extensions/shortcuts) repassado pelo service worker.
  chrome.runtime.onMessage.addListener((msg: unknown, sender) => {
    if (sender.id === chrome.runtime.id && (msg as { videle?: string })?.videle === 'sync') syncAd();
  });
  void chrome.commands.getAll().then((cmds) => {
    const c = cmds.find((x) => x.name === 'sincronizar-audiodescricao');
    $('sync-shortcut').textContent = c?.shortcut || 'nenhum definido';
    if (c?.shortcut) $('ad-sync').setAttribute('aria-keyshortcuts', c.shortcut.replace(/\s/g, ''));
    else $('ad-sync').removeAttribute('aria-keyshortcuts');
    const t = cmds.find((x) => x.name === '_execute_action');
    $('toggle-shortcut').textContent = t?.shortcut || 'nenhum definido';
    if (t?.shortcut) $('deactivate').setAttribute('aria-keyshortcuts', t.shortcut.replace(/\s/g, ''));
    else $('deactivate').removeAttribute('aria-keyshortcuts');
  });
  $('stop-voice').addEventListener('click', stopVoice);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !consentDialog.open) stopVoice();
  });
  $('sync-mode').addEventListener('change', () => {
    void savePrefsFromForm();
    if (scheduler.active) scheduler.start($<HTMLSelectElement>('sync-mode').value as never);
  });

  $('transcript-view').addEventListener('change', () => {
    void savePrefsFromForm();
    renderTranscriptView();
  });
  let searchTimer: number | undefined;
  $('search').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(renderTranscriptView, 300);
  });

  $('chat-form').addEventListener('submit', (e) => void askChat(e as SubmitEvent));
  $('chat-cancel').addEventListener('click', () => chatController?.abort());
  $('chat-window').addEventListener('change', updateFocusLabel);
  $('chat-focus-clear').addEventListener('click', () => {
    $<HTMLSelectElement>('chat-window').value = '0';
    updateFocusLabel();
    announcer.say('A próxima pergunta usará a sessão inteira.');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-quick]').forEach((b) =>
    b.addEventListener('click', () => {
      $<HTMLTextAreaElement>('chat-input').value = b.dataset.quick!;
      $<HTMLFormElement>('chat-form').requestSubmit();
    }),
  );
  document.querySelector<HTMLButtonElement>('[data-quick-term]')!.addEventListener('click', () => {
    const input = $<HTMLTextAreaElement>('chat-input');
    input.value = 'Defina o termo: ';
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    announcer.say('Escreva o termo depois de "Defina o termo" e envie.');
  });
  $('chat-clear').addEventListener('click', () => {
    if (session) session.chat = [];
    renderChat();
    void persist();
    announcer.say('Conversa apagada.');
  });

  $('save-key').addEventListener('click', async () => {
    const v = $<HTMLInputElement>('api-key').value;
    if (!looksLikeApiKey(v)) return announcer.say('Isso não parece uma chave do Gemini. Copie a chave do Google AI Studio e tente de novo.');
    const remember = $<HTMLInputElement>('remember-key').checked;
    await setApiKey(v, remember);
    $<HTMLInputElement>('api-key').value = '';
    await refreshKeyState();
    announcer.say(remember ? 'Chave lembrada neste navegador. Testando a chave.' : 'Chave em uso até fechar o Chrome. Ela não foi gravada no disco. Testando a chave.');
    geminiEngine.clearCache();
    await testKey();
  });
  $('remove-key').addEventListener('click', async () => {
    await removeApiKey();
    geminiEngine.clearCache();
    keyTestSummary = '';
    $('key-test').textContent = '';
    await refreshKeyState();
    announcer.say('Chave removida. Os resultados da sessão foram mantidos.');
  });
  for (const id of ['engine', 'voice', 'rate', 'volume', 'lang', 'analysis-model', 'tts-model']) {
    $(id).addEventListener('change', async () => {
      await savePrefsFromForm();
      fillForm();
      if (id === 'engine') {
        scheduler.stop();
        // Ao trocar de motor, libera a memória do modelo Phonon (volta a carregar sob demanda).
        if (prefs.voice.engine !== 'phonon' && phononEngine.ready) phonon.unload();
        updateAdButton();
        await refreshVoices();
      }
    });
  }
  $('remember-key').addEventListener('change', async (e) => {
    const on = (e.target as HTMLInputElement).checked;
    // Sem chave informada, a escolha vale para o próximo "Usar esta chave".
    if (!(await setApiKeyRemembered(on))) {
      announcer.say(on ? 'A próxima chave informada será lembrada neste navegador. ' + $('remember-key-warn').textContent : 'A próxima chave não será gravada no disco.');
      return;
    }
    await refreshKeyState();
    announcer.say(on ? 'Chave lembrada neste navegador.' : 'A chave não está mais gravada no disco; vale até fechar o Chrome.');
  });
  $('save-session').addEventListener('click', async () => {
    if (!session) return announcer.say('Não há sessão para salvar.');
    await saveSessionPermanently(session);
    await refreshSavedState();
    announcer.say(`Sessão "${session.title}" salva neste computador. Ela aparece em Sessões salvas.`);
  });
  $('delete-saved-all').addEventListener('click', async () => {
    await deleteAllSavedSessions();
    await refreshSavedState();
    announcer.say('Todas as sessões salvas foram apagadas. A sessão atual e as preferências foram mantidas.');
  });
  $('reset-prefs').addEventListener('click', async () => {
    await resetPrefs();
    prefs = await loadPrefs();
    fillForm();
    await refreshVoices();
    announcer.say('Preferências redefinidas para o padrão. Sessões e chave não foram alteradas.');
  });
  $('test-voice').addEventListener('click', () => void testVoice());
  document.querySelectorAll<HTMLButtonElement>('[data-export]').forEach((b) => b.addEventListener('click', () => exportAs(b.dataset.export!)));
  $('clear-session').addEventListener('click', async () => {
    scheduler.stop();
    session = null;
    geminiEngine.clearCache();
    await clearSession();
    renderAll();
    await refreshSavedState();
    announcer.say('Sessão atual encerrada e apagada: transcrição, descrições, índice e conversa. Sessões salvas não foram alteradas.');
  });
  $('clear-all').addEventListener('click', async () => {
    scheduler.stop();
    session = null;
    geminiEngine.clearCache();
    await clearEverything();
    await phonon.forget();
    prefs = await loadPrefs();
    fillForm();
    renderAll();
    await refreshKeyState();
    await refreshSavedState();
    announcer.say('Todos os dados do Videle foram apagados: sessão atual, sessões salvas, preferências, chave e arquivos Phonon escolhidos.');
  });

  // Sessão salva de um vídeo anterior não deve tocar automaticamente.
  if (session) announcer.say(`Sessão atual recuperada: ${session.title}. Conecte o vídeo para navegar.`);
}

void init();
