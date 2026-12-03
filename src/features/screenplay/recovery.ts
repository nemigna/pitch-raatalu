import type { Screenplay } from './model';
export type RecoveryRecord = { id: string; generation: number; baseRevision: number; snapshot: Screenplay; timestamp: number };
const openDb = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('pitch-raatalu-recovery', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('snapshots', { keyPath: 'id' });
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
async function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb();
  try { return await new Promise<T>((resolve, reject) => {
    const tx = db.transaction('snapshots', mode); const request = operation(tx.objectStore('snapshots')); let result: T;
    request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  }); } finally { db.close(); }
}
export const readRecovery = (id: string) => transact<RecoveryRecord | undefined>('readonly', s => s.get(id));
export const writeRecovery = (record: RecoveryRecord) => transact('readwrite', s => s.put(record));
export const clearRecovery = (id: string) => transact('readwrite', s => s.delete(id));
export const allRecovery = () => transact<RecoveryRecord[]>('readonly', s => s.getAll());
export async function acknowledgeRecovery(id: string, generation: number, revision: number) {
  const db = await openDb();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('snapshots', 'readwrite'), store = tx.objectStore('snapshots'); const request = store.get(id);
    request.onsuccess = () => {
      const record = request.result as RecoveryRecord | undefined;
      if (!record) return;
      if (record.generation === generation) store.delete(id);
      else if (record.generation > generation) store.put({ ...record, baseRevision: revision, snapshot: { ...record.snapshot, revision } });
    };
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}
