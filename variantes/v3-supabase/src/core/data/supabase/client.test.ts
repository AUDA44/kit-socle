import { describe, expect, it } from 'vitest';
import { creerClientSupabase } from './client';

describe('client Supabase (V3)', () => {
  it('refuse une configuration absente avec un message clair', () => {
    expect(() => creerClientSupabase('', '')).toThrow(/Configuration Supabase absente/);
  });
  it('crée un client sans appel réseau', () => {
    const client = creerClientSupabase('https://exemple.supabase.co', 'cle-publique-de-test');
    expect(typeof client.from).toBe('function');
    expect(typeof client.rpc).toBe('function');
  });
});
