import 'server-only';
import { boardSchema, type Board } from '@/features/production/model';
import { storageBackend } from './storage-config';
import type { createSchema, saveSchema } from '@/features/screenplay/model';
import type { z } from 'zod';

// Load SQLite only for local workspaces. Cloud functions never open local files.
async function adapter() {
  return storageBackend() === 'supabase' ? import('./supabase-storage') : import('./db');
}
export async function listScreenplays(query = '', sort = 'modified', offset = 0, limit = 100) {
  return (await adapter()).listScreenplays(query, sort, offset, limit);
}
export async function getScreenplay(id: string) { return (await adapter()).getScreenplay(id); }
export async function createScreenplay(input: z.infer<typeof createSchema>) { return (await adapter()).createScreenplay(input); }
export async function saveScreenplay(id: string, input: z.infer<typeof saveSchema>) { return (await adapter()).saveScreenplay(id, input); }
export async function deleteScreenplay(id: string, revision: number) { return (await adapter()).deleteScreenplay(id, revision); }
export async function duplicateScreenplay(id: string) { return (await adapter()).duplicateScreenplay(id); }
export async function reserveLogin(key: string) { return (await adapter()).reserveLogin(key); }
export async function releaseLogin(key: string, windowStart: string) { return (await adapter()).releaseLogin(key, windowStart); }

export async function getBoard(id:string) {
  const board=await (await adapter()).getBoard(id);
  return board && boardSchema.parse(board);
}
export async function saveBoard(id:string,board:Board) {
  return (await adapter()).saveBoard(id,board);
}
