import type { ClientSupabaseSocle, ErreurRpc } from '../../src/core/storage/supabaseAdapter';

/**
 * Faux client Supabase en mémoire pour les tests unitaires : reproduit le rangement des fonctions de
 * `supabase/migrations/0001_socle.sql` (collections éclatées en objets, autres fichiers, nature, dates qui avancent),
 * sans les droits (testés sur PostgreSQL par `npm run supabase:tester`). Comptes Supabase Auth : `comptes`.
 */
export interface FauxSupabase extends ClientSupabaseSocle {
  /** Adresse → mot de passe des comptes Supabase Auth. */
  comptes: Map<string, string>;
  /** Session ouverte (adresse), `null` sinon. */
  connecte: string | null;
  /** Objets d'une collection, dans l'ordre. */
  objets(chemin: string): unknown[];
  /** Erreur à renvoyer au prochain appel de la fonction indiquée. */
  echouer(fonction: string, erreur: ErreurRpc | 'reseau'): void;
  appels: string[];
  /** Journal tenu par la base (table `journal`), simplifié : horodatage ISO, auteur, objet. */
  journalBase: { le: string; par: string | null; id: string }[];
}

export function fauxSupabase(): FauxSupabase {
  const collections = new Map<string, { meta: Record<string, unknown>; modifie: number; records: Record<string, unknown>[] }>();
  const fichiers = new Map<string, { base64: string; modifie: number }>();
  const echecs = new Map<string, ErreurRpc | 'reseau'>();
  let horloge = 1_000;
  const maintenant = () => ++horloge;

  const nature = (chemin: string): 'file' | 'dir' | null => {
    if (chemin === '') return 'dir';
    if (collections.has(chemin) || fichiers.has(chemin)) return 'file';
    const prefixe = `${chemin}/`;
    return [...collections.keys(), ...fichiers.keys()].some((c) => c.startsWith(prefixe)) ? 'dir' : null;
  };
  const conflit = (chemin: string): ErreurRpc | null => {
    if (nature(chemin) === 'dir') return { code: 'SC409', message: 'nature', details: JSON.stringify({ chemin, attendu: 'file' }) };
    const s = chemin.split('/');
    for (let i = 1; i < s.length; i++) {
      const parent = s.slice(0, i).join('/');
      if (nature(parent) === 'file')
        return { code: 'SC409', message: 'nature', details: JSON.stringify({ chemin: parent, attendu: 'dir' }) };
    }
    return null;
  };
  const invalide = (chemin: string): ErreurRpc | null =>
    !chemin || /(^|\/)\.\.(\/|$)/.test(chemin) || /[\\:*?"<>|]/.test(chemin) ? { code: '22023', message: 'chemin_invalide' } : null;

  const fonctions: Record<string, (a: Record<string, unknown>) => unknown> = {
    lire: ({ p_chemin }) => {
      const c = String(p_chemin);
      const n = nature(c);
      if (n !== 'file') return { nature: n };
      const col = collections.get(c);
      if (col) return { nature: 'file', modifie: col.modifie, texte: JSON.stringify({ ...col.meta, records: col.records }) };
      const f = fichiers.get(c)!;
      return { nature: 'file', modifie: f.modifie, base64: f.base64 };
    },
    nature: ({ p_chemin }) => nature(String(p_chemin)),
    lister: ({ p_dossier }) => {
      const d = String(p_dossier);
      if (nature(d) === 'file') throw { code: 'SC409', message: 'nature', details: JSON.stringify({ chemin: d, attendu: 'dir' }) };
      const prefixe = d ? `${d}/` : '';
      const entrees = new Map<string, { name: string; kind: 'file' | 'dir'; lastModified: number | null }>();
      const tous: [string, number][] = [
        ...[...collections].map(([c, v]) => [c, v.modifie] as [string, number]),
        ...[...fichiers].map(([c, v]) => [c, v.modifie] as [string, number]),
      ];
      for (const [c, modifie] of tous) {
        if (!c.startsWith(prefixe)) continue;
        const [nom, ...reste] = c.slice(prefixe.length).split('/');
        if (!nom) continue;
        entrees.set(
          nom,
          reste.length ? { name: nom, kind: 'dir', lastModified: null } : { name: nom, kind: 'file', lastModified: modifie },
        );
      }
      return [...entrees.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
    },
    ecrire_collection: ({ p_chemin, p_contenu, p_cle }) => {
      const c = String(p_chemin);
      const e = invalide(c) ?? conflit(c);
      if (e) throw e;
      const { records, ...meta } = p_contenu as { records: Record<string, unknown>[] };
      fichiers.delete(c);
      const masques = c === '_admin/users.json' ? records.map((r) => ({ ...r, hash: 'masque', sel: 'masque', iterations: 1 })) : records;
      void p_cle;
      collections.set(c, { meta, modifie: maintenant(), records: structuredClone(masques) });
      return horloge;
    },
    ecrire_fichier: ({ p_chemin, p_base64 }) => {
      const c = String(p_chemin);
      const e = invalide(c) ?? conflit(c);
      if (e) throw e;
      collections.delete(c);
      fichiers.set(c, { base64: String(p_base64), modifie: maintenant() });
      return horloge;
    },
    creer_fichier_si_absent: ({ p_chemin, p_base64 }) => {
      const c = String(p_chemin);
      const e = invalide(c) ?? conflit(c);
      if (e) throw e;
      if (collections.has(c) || fichiers.has(c)) return false;
      fichiers.set(c, { base64: String(p_base64), modifie: maintenant() });
      return true;
    },
    purger_journal: ({ p_avant }) => {
      const avant = faux.journalBase.length;
      faux.journalBase = faux.journalBase.filter((l) => l.le >= String(p_avant));
      return avant - faux.journalBase.length;
    },
    journal_personne: ({ p_login, p_ids }) => {
      const ids = (p_ids as string[] | undefined) ?? [];
      return faux.journalBase.filter((l) => l.par === p_login || ids.includes(l.id));
    },
    supprimer: ({ p_chemin }) => {
      const c = String(p_chemin);
      const e = invalide(c);
      if (e) throw e;
      for (const m of [collections, fichiers] as Map<string, unknown>[]) {
        for (const k of [...m.keys()]) if (k === c || k.startsWith(`${c}/`)) m.delete(k);
      }
      return null;
    },
  };

  const faux: FauxSupabase = {
    comptes: new Map(),
    connecte: null,
    appels: [],
    journalBase: [],
    objets: (chemin) => collections.get(chemin)?.records ?? [],
    echouer: (fonction, erreur) => echecs.set(fonction, erreur),
    rpc(fonction, args) {
      faux.appels.push(fonction);
      const echec = echecs.get(fonction);
      if (echec) {
        echecs.delete(fonction);
        if (echec === 'reseau') return Promise.reject(new TypeError('Failed to fetch'));
        return Promise.resolve({ data: null, error: echec });
      }
      try {
        return Promise.resolve({ data: fonctions[fonction]!(args), error: null });
      } catch (e) {
        return Promise.resolve({ data: null, error: e as ErreurRpc });
      }
    },
    auth: {
      signInWithPassword: async ({ email, password }) => {
        if (faux.comptes.get(email) !== password) return { data: { session: null }, error: { message: 'Invalid login credentials' } };
        faux.connecte = email;
        return { data: { session: { email } }, error: null };
      },
      signOut: async () => {
        faux.connecte = null;
        return { error: null };
      },
      getSession: async () => ({ data: { session: faux.connecte ? { email: faux.connecte } : null } }),
      updateUser: async ({ password }) => {
        if (!faux.connecte) return { error: { message: 'Auth session missing!' } };
        faux.comptes.set(faux.connecte, password);
        return { error: null };
      },
    },
  };
  return faux;
}
