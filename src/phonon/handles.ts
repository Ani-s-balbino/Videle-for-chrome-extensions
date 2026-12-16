/**
 * Guarda apenas os "handles" dos arquivos escolhidos (IndexedDB), nunca cópias nem caminhos
 * absolutos (spec §13.6). "Esquecer Phonon" apaga tudo daqui.
 */
const DB = 'videle-phonon';
const STORE = 'handles';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export type HandleKey = 'modelDir' | 'voiceFile';

export const saveHandle = (key: HandleKey, handle: FileSystemHandle) => tx('readwrite', (s) => s.put(handle, key));
export const loadHandle = <T extends FileSystemHandle>(key: HandleKey) => tx<T | undefined>('readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
export const clearHandles = () => tx('readwrite', (s) => s.clear());

type PermissionHandle = FileSystemHandle & {
  queryPermission?(d: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(d: { mode: 'read' }): Promise<PermissionState>;
};

/** Precisa ser chamado a partir de um gesto do usuário quando a permissão expirou. */
export async function ensureRead(handle: FileSystemHandle, interactive: boolean): Promise<boolean> {
  const h = handle as PermissionHandle;
  if (!h.queryPermission) return true;
  if ((await h.queryPermission({ mode: 'read' })) === 'granted') return true;
  if (!interactive || !h.requestPermission) return false;
  return (await h.requestPermission({ mode: 'read' })) === 'granted';
}

export async function filesInDirectory(dir: FileSystemDirectoryHandle): Promise<File[]> {
  const out: File[] = [];
  const iter = (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values();
  for await (const entry of iter) {
    if (entry.kind === 'file') out.push(await (entry as FileSystemFileHandle).getFile());
  }
  return out;
}
