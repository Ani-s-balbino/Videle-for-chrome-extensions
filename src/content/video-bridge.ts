/**
 * Ponte com o player (content script, injetado sob demanda).
 * Detecta <video>, informa estado e obedece comandos validados do painel.
 * Não lê nada além dos vídeos e do título da página (RN-015).
 */
import { PORT_NAME, parsePanelToTab, type Cue, type TabToPanel, type VideoInfo } from '../shared/messages';

declare global {
  interface Window {
    __videleBridge?: boolean;
  }
}

if (!window.__videleBridge) {
  window.__videleBridge = true;

  let selected: HTMLVideoElement | null = null;
  const ports = new Set<chrome.runtime.Port>();
  let lastStateSent = 0;
  let pendingState: number | undefined;

  /**
   * Vídeos da página, inclusive dentro de shadow DOM (players como <mux-player> e media-chrome, usados por
   * plataformas de curso, escondem o <video> ali). chrome.dom alcança também shadow roots fechados.
   */
  const shadowOf = (el: Element): ShadowRoot | null => {
    if (el.shadowRoot) return el.shadowRoot;
    // chrome.dom só aceita HTMLElement: em SVG lança erro (o que derrubava a procura na 0.4.2).
    if (!(el instanceof HTMLElement)) return null;
    try {
      return chrome.dom?.openOrClosedShadowRoot?.(el) ?? null;
    } catch {
      return null;
    }
  };
  const videos = (): HTMLVideoElement[] => {
    const out: HTMLVideoElement[] = [];
    const walk = (root: Document | ShadowRoot) => {
      for (const el of Array.from(root.querySelectorAll('*'))) {
        if (el instanceof HTMLVideoElement) out.push(el);
        const sr = shadowOf(el);
        if (sr) walk(sr);
      }
    };
    walk(document);
    return out;
  };

  const isVisible = (v: HTMLVideoElement): boolean => {
    const r = v.getBoundingClientRect();
    return r.width > 40 && r.height > 40 && getComputedStyle(v).visibility !== 'hidden';
  };

  const titleFor = (v: HTMLVideoElement, i: number): string =>
    v.getAttribute('aria-label') || v.getAttribute('title') || (i === 0 ? document.title : `${document.title} — vídeo ${i + 1}`);

  const describe = (): VideoInfo[] =>
    videos().map((v, index) => ({
      index,
      title: titleFor(v, index),
      durationMs: Number.isFinite(v.duration) ? Math.round(v.duration * 1000) : 0,
      src: /^https?:/.test(v.currentSrc) ? v.currentSrc : null,
      width: v.videoWidth,
      height: v.videoHeight,
      hasTextTracks: v.textTracks.length > 0,
      visible: isVisible(v),
    }));

  const send = (msg: TabToPanel) => {
    for (const p of ports) {
      try {
        p.postMessage(msg);
      } catch {
        ports.delete(p);
      }
    }
  };

  const sendState = () => {
    if (!selected) return;
    lastStateSent = performance.now();
    send({
      kind: 'state',
      state: {
        currentMs: Math.round(selected.currentTime * 1000),
        durationMs: Number.isFinite(selected.duration) ? Math.round(selected.duration * 1000) : 0,
        paused: selected.paused,
        rate: selected.playbackRate,
        ended: selected.ended,
      },
    });
  };

  /** No máximo ~4 mensagens por segundo durante a reprodução; eventos discretos saem na hora. */
  const throttledState = () => {
    const wait = 250 - (performance.now() - lastStateSent);
    if (wait <= 0) return sendState();
    if (pendingState === undefined) {
      pendingState = window.setTimeout(() => {
        pendingState = undefined;
        sendState();
      }, wait);
    }
  };

  const immediateEvents = ['play', 'pause', 'seeked', 'seeking', 'ratechange', 'ended', 'loadedmetadata', 'emptied'];

  const attach = (v: HTMLVideoElement) => {
    if (selected === v) return;
    detach();
    selected = v;
    for (const e of immediateEvents) v.addEventListener(e, sendState);
    v.addEventListener('timeupdate', throttledState);
    sendState();
  };

  const detach = () => {
    if (!selected) return;
    for (const e of immediateEvents) selected.removeEventListener(e, sendState);
    selected.removeEventListener('timeupdate', throttledState);
    selected = null;
  };

  const scan = () => {
    const list = describe();
    send({ kind: 'videos', pageTitle: document.title, pageUrl: location.href, list });
    if (list.length === 0) {
      detach();
      send({ kind: 'error', code: 'no-video' });
    } else if (list.length === 1) {
      attach(videos()[0]);
    }
  };

  const readTracks = () => {
    if (!selected) return send({ kind: 'error', code: 'not-selected' });
    const tracks = Array.from(selected.textTracks).filter((t) => t.kind === 'subtitles' || t.kind === 'captions');
    const track = tracks.find((t) => t.mode === 'showing') ?? tracks[0];
    if (!track) return send({ kind: 'error', code: 'no-tracks' });
    const previous = track.mode;
    if (track.mode === 'disabled') track.mode = 'hidden';
    const finish = () => {
      const cues: Cue[] = Array.from(track.cues ?? []).map((c) => ({
        startMs: Math.round(c.startTime * 1000),
        endMs: Math.round(c.endTime * 1000),
        text: (c as VTTCue).text ?? '',
      }));
      if (previous === 'disabled') track.mode = 'disabled';
      if (cues.length === 0) send({ kind: 'error', code: 'no-tracks' });
      else send({ kind: 'tracks', language: track.language, cues });
    };
    // Faixas recém-ativadas carregam de forma assíncrona.
    if (track.cues && track.cues.length > 0) finish();
    else window.setTimeout(finish, 800);
  };

  const handle = (raw: unknown) => {
    const msg = parsePanelToTab(raw);
    if (!msg) return;
    switch (msg.kind) {
      case 'scan':
        return scan();
      case 'select': {
        const v = videos()[msg.videoIndex];
        if (v) attach(v);
        else send({ kind: 'error', code: 'not-selected' });
        return;
      }
      case 'seek':
        if (!selected) return send({ kind: 'error', code: 'not-selected' });
        selected.currentTime = msg.ms / 1000;
        return;
      case 'play':
        if (!selected) return send({ kind: 'error', code: 'not-selected' });
        selected.play().catch(() => send({ kind: 'error', code: 'play-blocked' }));
        return;
      case 'pause':
        selected?.pause();
        return;
      case 'setVolume':
        if (selected) selected.volume = msg.value;
        return;
      case 'readTracks':
        return readTracks();
    }
  };

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_NAME || port.sender?.id !== chrome.runtime.id) return;
    ports.add(port);
    port.onMessage.addListener(handle);
    port.onDisconnect.addListener(() => ports.delete(port));
    scan();
  });

  // Páginas que trocam de vídeo sem recarregar (ex.: YouTube).
  new MutationObserver(() => {
    if (selected && !selected.isConnected) {
      detach();
      if (ports.size) scan();
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
}
