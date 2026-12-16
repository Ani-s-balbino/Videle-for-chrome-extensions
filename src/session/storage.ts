/**
 * Persistência local separada por classe de dado (DECISIONS D-010 e D-011; VID-036 a VID-042):
 * - preferências: chrome.storage.local ("prefs"), persistem;
 * - chave Gemini: por padrão só em chrome.storage.session ("cred.gemini"), que fica na memória do
 *   Chrome e some ao fechar o navegador; em chrome.storage.local apenas se a pessoa marcar
 *   "Lembrar a chave neste navegador" (não é cofre; a UI avisa);
 * - sessão atual: chrome.storage.session ("session"), temporária, nunca vai para o disco;
 * - sessões salvas: chrome.storage.local ("saved.<id>" + índice "saved.index"), só por ação explícita.
 * chrome.storage.session só é acessível às páginas da própria extensão (não a content scripts).
 */
import { DEFAULT_ANALYSIS_MODEL, DEFAULT_TTS_MODEL } from '../providers/config';
import type { Preferences, VideoSession } from '../shared/types';

export const DEFAULT_PREFS: Preferences = {
  voice: { engine: 'chrome', voiceId: '', lang: 'pt-BR', rate: 1, volume: 1, syncMode: 'pause' },
  analysisModel: DEFAULT_ANALYSIS_MODEL,
  ttsModel: DEFAULT_TTS_MODEL,
  transcriptView: 'clean',
};

const K_PREFS = 'prefs';
const K_CRED = 'cred.gemini';
/** Marca que a chave no disco foi gravada pela opção explícita "lembrar" (a 0.1/0.2 gravava sem ela). */
const K_CRED_REMEMBER = 'cred.remember';
const K_SESSION = 'session';
const K_SAVED_INDEX = 'saved.index';
const savedKey = (id: string) => `saved.${id}`;

export interface SavedSessionInfo {
  id: string;
  title: string;
  savedAt: number;
}

export async function loadPrefs(): Promise<Preferences> {
  const got = await chrome.storage.local.get(K_PREFS);
  const p = (got[K_PREFS] ?? {}) as Partial<Preferences> & { keepSession?: unknown };
  delete p.keepSession; // opção antiga (0.1/0.2), substituída por "Salvar sessão"
  return { ...DEFAULT_PREFS, ...p, voice: { ...DEFAULT_PREFS.voice, ...(p.voice ?? {}) } };
}

export async function savePrefs(prefs: Preferences): Promise<void> {
  await chrome.storage.local.set({ [K_PREFS]: prefs });
}

/** Volta as preferências ao padrão, sem tocar em sessões nem na chave. */
export async function resetPrefs(): Promise<void> {
  await chrome.storage.local.remove(K_PREFS);
}

// ---------- Chave Gemini ----------

export async function getApiKey(): Promise<string | null> {
  const s = await chrome.storage.session.get(K_CRED);
  if (typeof s[K_CRED] === 'string' && s[K_CRED]) return s[K_CRED] as string;
  const l = await chrome.storage.local.get(K_CRED);
  return typeof l[K_CRED] === 'string' && l[K_CRED] ? (l[K_CRED] as string) : null;
}

/** A chave está lembrada no disco (opção explícita)? */
export async function isApiKeyRemembered(): Promise<boolean> {
  const l = await chrome.storage.local.get(K_CRED);
  return typeof l[K_CRED] === 'string' && !!l[K_CRED];
}

/** Guarda a chave. Sem `remember`, fica só na memória do Chrome até fechar o navegador. */
export async function setApiKey(key: string, remember = false): Promise<void> {
  const v = normalizeApiKey(key);
  if (remember) {
    await chrome.storage.local.set({ [K_CRED]: v, [K_CRED_REMEMBER]: true });
    await chrome.storage.session.remove(K_CRED);
  } else {
    await chrome.storage.session.set({ [K_CRED]: v });
    await chrome.storage.local.remove([K_CRED, K_CRED_REMEMBER]);
  }
}

/** Liga ou desliga "lembrar" para a chave já informada, movendo-a de lugar. */
export async function setApiKeyRemembered(remember: boolean): Promise<boolean> {
  const key = await getApiKey();
  if (!key) return false;
  await setApiKey(key, remember);
  return true;
}

export async function removeApiKey(): Promise<void> {
  await chrome.storage.session.remove(K_CRED);
  await chrome.storage.local.remove([K_CRED, K_CRED_REMEMBER]);
}

/** Tira espaços, quebras de linha e aspas que vêm junto ao copiar a chave. */
export function normalizeApiKey(key: string): string {
  return key.replace(/\s+/g, '').replace(/^["'`]+|["'`]+$/g, '');
}

/**
 * Formato aproximado de chave do Google AI Studio, só para evitar colagens erradas (um texto qualquer, um endereço).
 * O Google tem dois formatos: as chaves antigas começam com "AIza"; as novas "chaves de autorização" (desde maio de
 * 2026) começam com "AQ." e têm ponto. Aceita letras, números, ponto, hífen e sublinhado; quem decide é o Google.
 */
export function looksLikeApiKey(key: string): boolean {
  return /^[A-Za-z0-9._-]{20,256}$/.test(normalizeApiKey(key));
}

// ---------- Sessão atual (temporária) e sessões salvas ----------

async function savedIndex(): Promise<SavedSessionInfo[]> {
  const got = await chrome.storage.local.get(K_SAVED_INDEX);
  return Array.isArray(got[K_SAVED_INDEX]) ? (got[K_SAVED_INDEX] as SavedSessionInfo[]) : [];
}

export async function listSavedSessions(): Promise<SavedSessionInfo[]> {
  return (await savedIndex()).sort((a, b) => b.savedAt - a.savedAt);
}

export async function isSessionSaved(id: string): Promise<boolean> {
  return (await savedIndex()).some((s) => s.id === id);
}

/**
 * Grava a sessão atual. Sempre na área temporária; e, se a pessoa já salvou esta sessão,
 * atualiza também a cópia salva (o que ela escolheu guardar continua em dia).
 */
export async function saveSession(session: VideoSession): Promise<void> {
  await chrome.storage.session.set({ [K_SESSION]: session });
  if (await isSessionSaved(session.id)) await chrome.storage.local.set({ [savedKey(session.id)]: session });
}

/** Ação explícita "Salvar esta sessão". */
export async function saveSessionPermanently(session: VideoSession): Promise<void> {
  const index = (await savedIndex()).filter((s) => s.id !== session.id);
  index.push({ id: session.id, title: session.title, savedAt: Date.now() });
  await chrome.storage.local.set({ [savedKey(session.id)]: session, [K_SAVED_INDEX]: index });
}

export async function openSavedSession(id: string): Promise<VideoSession | null> {
  const got = await chrome.storage.local.get(savedKey(id));
  const s = (got[savedKey(id)] as VideoSession | undefined) ?? null;
  if (s) await chrome.storage.session.set({ [K_SESSION]: s });
  return s;
}

export async function deleteSavedSession(id: string): Promise<void> {
  const index = (await savedIndex()).filter((s) => s.id !== id);
  await chrome.storage.local.remove(savedKey(id));
  await chrome.storage.local.set({ [K_SAVED_INDEX]: index });
}

export async function deleteAllSavedSessions(): Promise<void> {
  const index = await savedIndex();
  await chrome.storage.local.remove([K_SAVED_INDEX, ...index.map((s) => savedKey(s.id))]);
}

/** Sessão atual, se houver (só existe até fechar o navegador ou encerrar a sessão). */
export async function loadSession(): Promise<VideoSession | null> {
  const s = await chrome.storage.session.get(K_SESSION);
  return (s[K_SESSION] as VideoSession | undefined) ?? null;
}

/** Encerra a sessão atual (dados temporários). Uma cópia salva explicitamente não é apagada. */
export async function clearSession(): Promise<void> {
  await chrome.storage.session.remove(K_SESSION);
}

/**
 * Migração da 0.1/0.2: a sessão antiga gravada com "Manter sessão" vira uma sessão salva
 * (a pessoa tinha escolhido guardá-la); a chave antiga, gravada no disco sem a escolha explícita
 * de "lembrar", passa para a memória do Chrome. Devolve o que mudou, para anunciar.
 */
export async function migrateLegacyStorage(): Promise<{ sessionMoved: boolean; keyMovedToMemory: boolean }> {
  const got = await chrome.storage.local.get([K_SESSION, K_CRED, K_CRED_REMEMBER]);
  let sessionMoved = false;
  let keyMovedToMemory = false;
  if (got[K_SESSION]) {
    await saveSessionPermanently(got[K_SESSION] as VideoSession);
    await chrome.storage.local.remove(K_SESSION);
    sessionMoved = true;
  }
  if (typeof got[K_CRED] === 'string' && got[K_CRED_REMEMBER] !== true) {
    await setApiKey(got[K_CRED] as string, false);
    keyMovedToMemory = true;
  }
  return { sessionMoved, keyMovedToMemory };
}

/** Apaga tudo o que o Videle controla: sessão, sessões salvas, preferências, chave. */
export async function clearEverything(): Promise<void> {
  await chrome.storage.session.clear();
  await chrome.storage.local.clear();
}
