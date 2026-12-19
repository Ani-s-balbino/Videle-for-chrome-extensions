/** Modelo de dados (ESPECIFICACAO §4). Tempos em milissegundos. */

export type SegmentType = 'speech' | 'sound' | 'description' | 'onscreen-text';

export interface Segment {
  id: string;
  type: SegmentType;
  startMs: number;
  endMs: number;
  text: string;
  speaker?: string;
  /** 0–1, quando o provedor informa. */
  confidence?: number;
  /** O modelo declarou incerteza (RN-009). */
  uncertain?: boolean;
  /** Evidência visual/sonora que sustenta a descrição. */
  evidence?: string;
  /** id do segmento fiel do qual este é a versão revisada (RN-004). */
  revisionOf?: string;
}

export interface Chapter {
  id: string;
  startMs: number;
  endMs?: number;
  title: string;
  summary: string;
}

export interface Coverage {
  analyzedFromMs: number;
  analyzedToMs: number;
  method: string;
  notes: string[];
}

export type SessionSource = 'youtube' | 'file' | 'captions' | 'page';
export type SessionStatus = 'idle' | 'ready' | 'consent' | 'processing' | 'partial' | 'done' | 'error';

export interface VideoSession {
  id: string;
  generation: number;
  pageUrl: string;
  title: string;
  durationMs: number;
  source: SessionSource;
  language: string;
  status: SessionStatus;
  createdAt: number;
  provider: string;
  coverage?: Coverage;
  segments: Segment[];
  chapters: Chapter[];
  summary?: string;
  rejectedItems: number;
  chat: ChatMessage[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestampRefs: number[];
}

export type EngineId = 'chrome' | 'gemini' | 'phonon';
/** 'live': ao vivo automático, descreve sozinho quando a cena muda, sem análise (D-023). */
export type SyncMode = 'pause' | 'on-demand' | 'live';

export interface VoiceSettings {
  engine: EngineId;
  voiceId: string;
  lang: string;
  rate: number;
  volume: number;
  syncMode: SyncMode;
}

export interface Preferences {
  voice: VoiceSettings;
  analysisModel: string;
  ttsModel: string;
  transcriptView: 'clean' | 'timed' | 'revised';
}

export function newId(prefix = 'id'): string {
  const rnd = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}_${rnd[0].toString(36)}${rnd[1].toString(36)}`;
}
