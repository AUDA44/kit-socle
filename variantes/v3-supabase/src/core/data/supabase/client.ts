import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErreurStockage } from '@core/storage/errors';

/** Crée le client Supabase à partir de la configuration (.env.local). Seule la clé publique `anon` est utilisée. */
export function creerClientSupabase(
  url: string | undefined = import.meta.env.VITE_SUPABASE_URL,
  cle: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY,
): SupabaseClient {
  if (!url || !cle) {
    throw new ErreurStockage('Configuration Supabase absente : renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans .env.local.');
  }
  return createClient(url, cle, { auth: { persistSession: true, autoRefreshToken: true } });
}
