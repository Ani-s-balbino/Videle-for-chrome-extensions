import { beforeEach, describe, expect, it } from 'vitest';

/** chrome.storage em memória: area "session" e "local" separadas. */
function area() {
  let data: Record<string, unknown> = {};
  return {
    data: () => data,
    get: async (k: string | string[]) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in data).map((x) => [x, structuredClone(data[x])])),
    set: async (o: Record<string, unknown>) => void Object.assign(data, structuredClone(o)),
    remove: async (k: string | string[]) => void (Array.isArray(k) ? k : [k]).forEach((x) => delete data[x]),
    clear: async () => void (data = {}),
  };
}
const local = area();
const session = area();
(globalThis as any).chrome = { storage: { local, session } };

const s = await import('../../src/session/storage');
const fakeSession = (id: string, title = 'Aula') => ({ id, title, chat: [], segments: [] }) as any;

beforeEach(async () => {
  await local.clear();
  await session.clear();
});

describe('chave Gemini (VID-040, VID-041)', () => {
  it('por padrão fica só na memória do Chrome, nunca no disco', async () => {
    await s.setApiKey(' AIzaChaveDeTeste ');
    expect(await s.getApiKey()).toBe('AIzaChaveDeTeste');
    expect(local.data()).toEqual({});
    expect(await s.isApiKeyRemembered()).toBe(false);
  });

  it('lembrar grava no disco e tirar a opção volta para a memória', async () => {
    await s.setApiKey('k1', true);
    expect(await s.isApiKeyRemembered()).toBe(true);
    expect(session.data()['cred.gemini']).toBeUndefined();
    await s.setApiKeyRemembered(false);
    expect(await s.isApiKeyRemembered()).toBe(false);
    expect(await s.getApiKey()).toBe('k1');
  });

  it('remover apaga dos dois lugares', async () => {
    await s.setApiKey('k1', true);
    await s.removeApiKey();
    expect(await s.getApiKey()).toBeNull();
    expect(local.data()).toEqual({});
  });

  it('migração: chave antiga gravada sem "lembrar" vai para a memória; lembrada fica', async () => {
    await local.set({ 'cred.gemini': 'antiga' });
    expect((await s.migrateLegacyStorage()).keyMovedToMemory).toBe(true);
    expect(await s.isApiKeyRemembered()).toBe(false);
    expect(await s.getApiKey()).toBe('antiga');
    await s.setApiKey('nova', true);
    expect((await s.migrateLegacyStorage()).keyMovedToMemory).toBe(false);
    expect(await s.isApiKeyRemembered()).toBe(true);
  });
});

describe('sessões (VID-036 a VID-039)', () => {
  it('sessão nova é temporária e não cria histórico', async () => {
    await s.saveSession(fakeSession('a'));
    expect(await s.loadSession()).toMatchObject({ id: 'a' });
    expect(await s.listSavedSessions()).toEqual([]);
    expect(local.data()).toEqual({});
  });

  it('salvar exige ação explícita, atualiza a cópia salva e reabre', async () => {
    const a = fakeSession('a');
    await s.saveSession(a);
    await s.saveSessionPermanently(a);
    a.title = 'Aula revisada';
    await s.saveSession(a);
    await s.clearSession();
    expect(await s.loadSession()).toBeNull();
    const list = await s.listSavedSessions();
    expect(list.map((x) => x.id)).toEqual(['a']);
    expect((await s.openSavedSession('a'))?.title).toBe('Aula revisada');
    expect(await s.loadSession()).toMatchObject({ id: 'a' });
  });

  it('apagar uma ou todas as sessões salvas não apaga preferências', async () => {
    await s.savePrefs({ ...s.DEFAULT_PREFS, transcriptView: 'timed' });
    await s.saveSessionPermanently(fakeSession('a'));
    await s.saveSessionPermanently(fakeSession('b'));
    await s.deleteSavedSession('a');
    expect((await s.listSavedSessions()).map((x) => x.id)).toEqual(['b']);
    await s.deleteAllSavedSessions();
    expect(await s.listSavedSessions()).toEqual([]);
    expect(Object.keys(local.data())).toEqual(['prefs']);
    expect((await s.loadPrefs()).transcriptView).toBe('timed');
  });

  it('migração: sessão antiga "mantida" vira sessão salva', async () => {
    await local.set({ session: fakeSession('velha', 'Antiga') });
    expect((await s.migrateLegacyStorage()).sessionMoved).toBe(true);
    expect((await s.listSavedSessions())[0]).toMatchObject({ id: 'velha', title: 'Antiga' });
    expect(local.data().session).toBeUndefined();
  });

  it('apagar tudo limpa sessão, salvas, preferências e chave', async () => {
    await s.setApiKey('k', true);
    await s.saveSession(fakeSession('a'));
    await s.saveSessionPermanently(fakeSession('a'));
    await s.clearEverything();
    expect(local.data()).toEqual({});
    expect(session.data()).toEqual({});
  });
});

describe('formato da chave (chaves novas "AQ." e antigas "AIza")', () => {
  it('aceita os dois formatos e tira espaços, quebras de linha e aspas', () => {
    const nova = 'AQ.' + 'Ab12Cd34Ef56-Gh78_Ij90Kl12Mn34Op56Qr78St90Uv12Wx34';
    const antiga = 'AIza' + 'SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q';
    expect(s.looksLikeApiKey(nova)).toBe(true);
    expect(s.looksLikeApiKey(antiga)).toBe(true);
    expect(s.looksLikeApiKey(` "${nova.slice(0, 20)}\n${nova.slice(20)}" `)).toBe(true);
    expect(s.normalizeApiKey(` ${nova.slice(0, 20)}\r\n${nova.slice(20)} `)).toBe(nova);
  });

  it('recusa colagens que não são chave', () => {
    expect(s.looksLikeApiKey('https://aistudio.google.com/apikey')).toBe(false);
    expect(s.looksLikeApiKey('curta')).toBe(false);
  });

  it('grava a chave já limpa', async () => {
    await s.setApiKey('  AQ.chaveDeTesteComUmTamanhoRazoavel_123 \n');
    expect(await s.getApiKey()).toBe('AQ.chaveDeTesteComUmTamanhoRazoavel_123');
  });
});
