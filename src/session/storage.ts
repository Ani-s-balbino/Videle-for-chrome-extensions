/**
 * Persistência local separada por classe de dado (spec §13.1, §19, VID-012, VID-022):
 * - preferências (chrome.storage.local, chave "prefs")
 * - credencial Gemini (chrome.storage.local, chave "cred.gemini") — NÃO é cofre; a UI avisa
 * - sessão (chrome.storage.local, chave "session") somente se o usuário marcar "Manter sessão";
 *   caso contrário chrome.storage.session (apagada ao fechar o navegador)
 */
import { DEFAULT_ANALYSIS_MODEL, DEFAULT_TTS_MODEL } from '../providers/config';
import type { Preferences, VideoSession } from '../shared/types';

export const DEFAULT_PREFS: Preferences = {
  voice: { engine: 'chrome', voiceId: '', lang: 'pt-BR', rate: 1, volume: 1, syncMode: 'pause' },
  analysisModel: DEFAULT_ANALYSIS_MODEL,
  ttsModel: DEFAULT_TTS_MODEL,
  keepSession: false,
  transcriptView: 'clean',
};

const K_PREFS = 'prefs';
const K_CRED = 'cred.gemini';
const K_SESSION = 'session';

export async function loadPrefs(): Promise<Preferences> {
  const got = await chrome.storage.local.get(K_PREFS);
  const p = (got[K_PREFS] ?? {}) as Partial<Preferences>;
  return { ...DEFAULT_PREFS, ...p, voice: { ...DEFAULT_PREFS.voice, ...(p.voice ?? {}) } };
}

export async function savePrefs(prefs: Preferences): Promise<void> {
  await chrome.storage.local.set({ [K_PREFS]: prefs });
}

export async function getApiKey(): Promise<string | null> {
  const got = await chrome.storage.local.get(K_CRED);
  const v = got[K_CRED];
  return typeof v === 'string' && v ? v : null;
}

export async function setApiKey(key: string): Promise<void> {
  await chrome.storage.local.set({ [K_CRED]: key.trim() });
}

export async function removeApiKey(): Promise<void> {
  await chrome.storage.local.remove(K_CRED);
}

/** Formato aproximado de chave do Google AI Studio; só para evitar colagens erradas. */
export function looksLikeApiKey(key: string): boolean {
  return /^[A-Za-z0-9_-]{30,60}$/.test(key.trim());
}

export async function saveSession(session: VideoSession, keep: boolean): Promise<void> {
  if (keep) {
    await chrome.storage.local.set({ [K_SESSION]: session });
    await chrome.storage.session.remove(K_SESSION);
  } else {
    await chrome.storage.session.set({ [K_SESSION]: session });
    await chrome.storage.local.remove(K_SESSION);
  }
}

export async function loadSession(): Promise<VideoSession | null> {
  const s = await chrome.storage.session.get(K_SESSION);
  if (s[K_SESSION]) return s[K_SESSION] as VideoSession;
  const l = await chrome.storage.local.get(K_SESSION);
  return (l[K_SESSION] as VideoSession | undefined) ?? null;
}

export async function clearSession(): Promise<void> {
  await chrome.storage.session.remove(K_SESSION);
  await chrome.storage.local.remove(K_SESSION);
}

/** Apaga tudo o que o Videle controla: sessão, preferências, chave. Handles do Phonon à parte. */
export async function clearEverything(): Promise<void> {
  await chrome.storage.session.clear();
  await chrome.storage.local.clear();
}
