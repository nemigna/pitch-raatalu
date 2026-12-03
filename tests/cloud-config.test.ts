import { describe, it, expect } from 'vitest';
import { storageBackend, supabaseConfig, configuredOrigin } from '@/lib/storage-config';
import { loginKey } from '@/lib/login-key';

describe('cloud deployment boundaries', () => {
  it('never falls back to SQLite on Vercel and denies all preview data access', () => {
    expect(storageBackend({})).toBe('local');
    expect(() => storageBackend({ STORAGE_BACKEND: 'typo' })).toThrow();
    expect(() => storageBackend({ VERCEL: '1', VERCEL_ENV: 'production' })).toThrow();
    expect(() => storageBackend({ VERCEL: '1', VERCEL_ENV: 'preview', STORAGE_BACKEND: 'supabase' })).toThrow();
    expect(storageBackend({ VERCEL: '1', VERCEL_ENV: 'production', STORAGE_BACKEND: 'supabase' })).toBe('supabase');
  });
  it('requires private server credentials and a canonical HTTPS origin', () => {
    const env = { STORAGE_BACKEND: 'supabase', SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-only-privileged-key'.repeat(3), VERCEL: '1', VERCEL_ENV: 'production', APP_ORIGIN: 'https://app.example.com' };
    expect(supabaseConfig(env).url).toBe('https://project.supabase.co');
    expect(() => supabaseConfig({ ...env, APP_ORIGIN: '' })).toThrow();
    expect(() => supabaseConfig({ ...env, SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_'.repeat(5) })).toThrow();
    expect(() => supabaseConfig({ ...env, SUPABASE_URL: 'http://project.supabase.co' })).toThrow();
    expect(configuredOrigin(env)).toBe('https://app.example.com');
    expect(() => configuredOrigin({ APP_ORIGIN: 'https://app.example.com/some/path' })).toThrow();
  });
  it('ignores spoofed IP headers locally and hashes trusted edge IPs', () => {
    const env = { SESSION_SECRET: 'test-only-secret'.repeat(4) };
    const a = new Request('http://localhost', { headers: { 'x-forwarded-for': '192.0.2.1' } });
    const b = new Request('http://localhost', { headers: { 'x-forwarded-for': '192.0.2.2' } });
    expect(loginKey(a, env)).toBe(loginKey(b, env));
    expect(loginKey(a, { ...env, VERCEL: '1' })).not.toBe(loginKey(b, { ...env, VERCEL: '1' }));
    expect(loginKey(a, { ...env, VERCEL: '1' })).toMatch(/^[a-f0-9]{64}$/);
  });
});
