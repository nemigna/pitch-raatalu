'use client';
import { createContext, useContext } from 'react';
import type { StorageBackend } from '@/lib/storage-config';
const StorageContext = createContext<StorageBackend>('local');
export const useStorageBackend = () => useContext(StorageContext);
export function StorageProvider({ backend, children }: { backend: StorageBackend; children: React.ReactNode }) {
  return <StorageContext.Provider value={backend}>{children}</StorageContext.Provider>;
}
