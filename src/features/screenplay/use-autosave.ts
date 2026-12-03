'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Screenplay } from './model';
import { acknowledgeRecovery, allRecovery, clearRecovery, writeRecovery, type RecoveryRecord } from './recovery';
export type SaveStatus = 'saved' | 'saving' | 'local' | 'offline' | 'conflict' | 'error' | 'expired';
export function useAutosave(initial: Screenplay) {
  const [script, setScript] = useState(initial), [status, setStatus] = useState<SaveStatus>('saved');
  const [ready, setReady] = useState(false), [recovery, setRecovery] = useState<RecoveryRecord | null>(null), [error, setError] = useState(''), [otherTab, setOtherTab] = useState(false);
  const current = useRef(initial), generation = useRef(0), acknowledged = useRef(0), revision = useRef(initial.revision), recoveryKey = useRef('');
  const busy = useRef<Promise<boolean> | null>(null), blocked = useRef(false), mounted = useRef(true), retries = useRef(0);
  const localQueue = useRef<Promise<unknown>>(Promise.resolve()), timer = useRef<ReturnType<typeof setTimeout> | null>(null), maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  const report = (value: SaveStatus, message = '') => { if (mounted.current) { setStatus(value); setError(message); } };
  const persist = useCallback(() => {
    const record = { id: recoveryKey.current, generation: generation.current, baseRevision: revision.current, snapshot: current.current, timestamp: Date.now() };
    const job = localQueue.current.catch(() => {}).then(() => writeRecovery(record)); localQueue.current = job;
    return job;
  }, []);
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current); if (maxTimer.current) clearTimeout(maxTimer.current); maxTimer.current = null;
    if (busy.current) { await busy.current; if (generation.current !== acknowledged.current && !blocked.current) return flushRef.current(); return generation.current === acknowledged.current; }
    if (blocked.current) return false;
    if (generation.current === acknowledged.current) return true;
    if (!navigator.onLine) { report('offline'); return false; }
    const gen = generation.current, snapshot = current.current, baseRevision = revision.current;
    const operation = (async () => {
      report('saving');
      try {
        await localQueue.current.catch(() => {});
        const response = await fetch(`/api/screenplays/${initial.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseRevision, title: snapshot.title, document: snapshot.document, titlePage: snapshot.titlePage, settings: snapshot.settings, pageCount: snapshot.pageCount }), signal: AbortSignal.timeout(15000) });
        const data = await response.json();
        if (!response.ok) {
          if ([409,401,404,400,413].includes(response.status)) { blocked.current = true; report(response.status === 409 ? 'conflict' : response.status === 401 ? 'expired' : 'error', data.error); return false; }
          throw new Error(data.error ?? 'Save failed.');
        }
        revision.current = data.revision; acknowledged.current = gen; retries.current = 0;
        current.current = { ...current.current, revision: data.revision, updatedAt: data.updatedAt };
        // Serialize acknowledgements behind pending local writes; only clear the exact generation.
        const ack = localQueue.current.catch(() => {}).then(() => acknowledgeRecovery(recoveryKey.current, gen, data.revision)); localQueue.current = ack;
        await ack.catch(() => {});
        if (mounted.current) setScript(current.current);
        report(generation.current === gen ? 'saved' : 'local');
        return true;
      } catch (e) {
        report(navigator.onLine ? 'error' : 'offline', e instanceof Error ? e.message : 'Unable to save.');
        if (mounted.current && retries.current < 6) timer.current = setTimeout(() => { void flushRef.current(); }, Math.min(30000, 1000 * 2 ** ++retries.current));
        return false;
      }
    })();
    busy.current = operation;
    const success = await operation; busy.current = null;
    if (success && generation.current !== acknowledged.current && !blocked.current) return flushRef.current();
    return success;
  }, [initial.id]);
  flushRef.current = flush;
  useEffect(() => {
    mounted.current = true;
    let tabId = sessionStorage.getItem('pitch-raatalu-tab'); if (!tabId) { tabId = crypto.randomUUID(); sessionStorage.setItem('pitch-raatalu-tab', tabId); }
    recoveryKey.current = `${initial.id}:${tabId}`;
    const activeKeys = new Set<string>();
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`pitch-raatalu:${initial.id}`) : null;
    if (channel) channel.onmessage = e => {
      const message = e.data as { type: string; key: string };
      if (!message || typeof message.key !== 'string') return;
      if (message.type === 'bye') { activeKeys.delete(message.key); setOtherTab(activeKeys.size > 0); return; }
      activeKeys.add(message.key); setOtherTab(true);
      if (message.type === 'hello') channel.postMessage({ type: 'present', key: recoveryKey.current });
      // Duplicating a browser tab copies sessionStorage. Give the newly opened tab
      // a distinct recovery identity before it can write or clear any snapshots.
      if (message.type === 'present' && message.key === recoveryKey.current) {
        tabId = crypto.randomUUID(); sessionStorage.setItem('pitch-raatalu-tab', tabId);
        recoveryKey.current = `${initial.id}:${tabId}`;
      }
    };
    channel?.postMessage({ type: 'hello', key: recoveryKey.current });
    const recoveryTimer = setTimeout(() => { void allRecovery().then(records => {
      // Prefer this tab's pending work. An abandoned tab's copy can also be recovered.
      const candidates = records.filter(r => r.snapshot.id === initial.id && !activeKeys.has(r.id)).sort((a,b) => b.timestamp - a.timestamp);
      const pending = candidates.find(r => r.id === recoveryKey.current) ?? candidates[0];
      if (pending) {
        const same = JSON.stringify([pending.snapshot.document,pending.snapshot.titlePage,pending.snapshot.settings,pending.snapshot.title]) === JSON.stringify([initial.document,initial.titlePage,initial.settings,initial.title]);
        if (same) void clearRecovery(pending.id); else if (mounted.current) setRecovery(pending);
      }
    }).catch(() => { setError('Browser recovery storage is unavailable. Keep this tab open until the server confirms each save.'); }).finally(() => { if (mounted.current) setReady(true); }); }, channel ? 120 : 0);
    const online = () => { retries.current = 0; void flushRef.current(); };
    const offline = () => { if (generation.current !== acknowledged.current) report('offline'); };
    const unload = (e: BeforeUnloadEvent) => { if (generation.current !== acknowledged.current) { e.preventDefault(); } };
    window.addEventListener('online', online); window.addEventListener('offline', offline); window.addEventListener('beforeunload', unload);
    return () => { mounted.current = false; clearTimeout(recoveryTimer); if (timer.current) clearTimeout(timer.current); if (maxTimer.current) clearTimeout(maxTimer.current); window.removeEventListener('online', online); window.removeEventListener('offline', offline); window.removeEventListener('beforeunload', unload); channel?.postMessage({ type: 'bye', key: recoveryKey.current }); channel?.close(); };
  }, [initial]);
  const update = useCallback((patch: Partial<Screenplay>) => {
    current.current = { ...current.current, ...patch }; generation.current++; setScript(current.current);
    if (!blocked.current) report(navigator.onLine ? 'saving' : 'offline');
    // Small local transactions are queued immediately; network saves are debounced.
    void persist().then(() => { if (!blocked.current && !busy.current && generation.current !== acknowledged.current) report(navigator.onLine ? 'local' : 'offline'); }).catch(() => report('error', 'Local recovery could not be written. Save to the server before closing.'));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flushRef.current(); }, 1000);
    if (!maxTimer.current) maxTimer.current = setTimeout(() => { maxTimer.current = null; void flushRef.current(); }, 5000);
  }, [persist]);
  const recover = useCallback(async () => {
    if (!recovery) return;
    current.current = recovery.snapshot; revision.current = recovery.baseRevision; generation.current = recovery.generation + 1; acknowledged.current = 0;
    setScript(current.current); setRecovery(null); await persist();
    if (recovery.id !== recoveryKey.current) await clearRecovery(recovery.id);
    if (recovery.baseRevision !== initial.revision) { blocked.current = true; report('conflict', 'Recovered work is based on an older server revision. Save it as a copy or reload the server version.'); }
    else void flushRef.current();
  }, [recovery, initial.revision, persist]);
  const discard = async () => { if (recovery) await clearRecovery(recovery.id); setRecovery(null); };
  const resume = async () => { blocked.current = false; retries.current = 0; return flush(); };
  const abandon = async () => { await localQueue.current.catch(() => {}); await clearRecovery(recoveryKey.current); acknowledged.current = generation.current; };
  return { script, update, status, error, ready, recovery, recover, discard, flush, resume, abandon, otherTab };
}
