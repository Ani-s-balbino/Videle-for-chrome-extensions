/** Protocolo painel ⇄ aba (ESPECIFICACAO §3). Tudo que chega é validado antes de uso. */

export const PORT_NAME = 'videle';
/** Porta entre o painel lateral e o service worker (Alt+Shift+V e menu desativam o Videle, D-017). */
export const PANEL_PORT = 'videle-panel';

export interface VideoInfo {
  index: number;
  title: string;
  durationMs: number;
  /** URL do recurso quando for http(s) direto (não blob:/MediaSource). */
  src: string | null;
  width: number;
  height: number;
  hasTextTracks: boolean;
  visible: boolean;
}

export interface PlayerState {
  currentMs: number;
  durationMs: number;
  paused: boolean;
  rate: number;
  ended: boolean;
}

export interface Cue {
  startMs: number;
  endMs: number;
  text: string;
}

export type PanelToTab =
  | { kind: 'scan' }
  | { kind: 'select'; videoIndex: number }
  | { kind: 'seek'; ms: number }
  | { kind: 'play' }
  | { kind: 'pause' }
  | { kind: 'setVolume'; value: number }
  | { kind: 'readTracks' };

export type TabToPanel =
  | { kind: 'videos'; pageTitle: string; pageUrl: string; list: VideoInfo[] }
  | { kind: 'state'; state: PlayerState }
  | { kind: 'tracks'; language: string; cues: Cue[] }
  | { kind: 'error'; code: 'no-video' | 'not-selected' | 'play-blocked' | 'no-tracks' };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parsePanelToTab(msg: unknown): PanelToTab | null {
  if (!isObj(msg) || typeof msg.kind !== 'string') return null;
  switch (msg.kind) {
    case 'scan':
    case 'play':
    case 'pause':
    case 'readTracks':
      return { kind: msg.kind };
    case 'select':
      return Number.isInteger(msg.videoIndex) && (msg.videoIndex as number) >= 0
        ? { kind: 'select', videoIndex: msg.videoIndex as number }
        : null;
    case 'seek':
      return isNum(msg.ms) && msg.ms >= 0 ? { kind: 'seek', ms: msg.ms } : null;
    case 'setVolume':
      return isNum(msg.value) && msg.value >= 0 && msg.value <= 1 ? { kind: 'setVolume', value: msg.value } : null;
    default:
      return null;
  }
}

export function parseTabToPanel(msg: unknown): TabToPanel | null {
  if (!isObj(msg) || typeof msg.kind !== 'string') return null;
  switch (msg.kind) {
    case 'videos': {
      if (!Array.isArray(msg.list)) return null;
      const list: VideoInfo[] = [];
      for (const v of msg.list) {
        if (!isObj(v) || !Number.isInteger(v.index)) return null;
        list.push({
          index: v.index as number,
          title: String(v.title ?? '').slice(0, 300),
          durationMs: isNum(v.durationMs) ? v.durationMs : 0,
          src: typeof v.src === 'string' && /^https?:/.test(v.src) ? v.src : null,
          width: isNum(v.width) ? v.width : 0,
          height: isNum(v.height) ? v.height : 0,
          hasTextTracks: v.hasTextTracks === true,
          visible: v.visible === true,
        });
      }
      return {
        kind: 'videos',
        pageTitle: String(msg.pageTitle ?? '').slice(0, 300),
        pageUrl: String(msg.pageUrl ?? ''),
        list,
      };
    }
    case 'state': {
      const s = msg.state;
      if (!isObj(s) || !isNum(s.currentMs)) return null;
      return {
        kind: 'state',
        state: {
          currentMs: s.currentMs,
          durationMs: isNum(s.durationMs) ? s.durationMs : 0,
          paused: s.paused === true,
          rate: isNum(s.rate) && s.rate > 0 ? s.rate : 1,
          ended: s.ended === true,
        },
      };
    }
    case 'tracks': {
      if (!Array.isArray(msg.cues)) return null;
      const cues: Cue[] = msg.cues
        .filter((c): c is Record<string, unknown> => isObj(c) && isNum(c.startMs) && isNum(c.endMs) && typeof c.text === 'string')
        .map((c) => ({ startMs: c.startMs as number, endMs: c.endMs as number, text: c.text as string }));
      return { kind: 'tracks', language: String(msg.language ?? ''), cues };
    }
    case 'error':
      return ['no-video', 'not-selected', 'play-blocked', 'no-tracks'].includes(msg.code as string)
        ? { kind: 'error', code: msg.code as 'no-video' }
        : null;
    default:
      return null;
  }
}

/** Identifica um vídeo público do YouTube a partir da URL da página. */
export function youtubeVideoId(pageUrl: string): string | null {
  try {
    const u = new URL(pageUrl);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return /^[\w-]{11}$/.test(u.pathname.slice(1)) ? u.pathname.slice(1) : null;
    if (host !== 'youtube.com' && host !== 'music.youtube.com') return null;
    const v = u.searchParams.get('v');
    if (v && /^[\w-]{11}$/.test(v)) return v;
    const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
