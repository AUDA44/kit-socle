import { idAleatoire } from '@core/domain/ids';
import type { StorageAdapter } from './adapter';
import { FsaAdapter } from './fsaAdapter';
import { estRepertoireFsa, type RepertoireFsa } from './fsaAdapter';
import type { MagasinCleValeur } from './handleStore';

const CLE_IDENTITES_DOSSIERS = 'identites-dossiers';

interface EntreeIdentiteDossier {
  id: string;
  racine: RepertoireFsa;
}

export type ResultatIdentiteDossier = { ok: true; id: string } | { ok: false; erreur: string };

/** Identité locale d'un stockage ouvert, sans exposer son handle aux modules. */
export async function identifierStockage(
  adapter: StorageAdapter,
  magasin: MagasinCleValeur,
  modeDemo: boolean,
): Promise<ResultatIdentiteDossier> {
  if (modeDemo) return { ok: true, id: 'demo' };
  if (adapter instanceof FsaAdapter) return identifierDossier(adapter.racine, magasin);
  return { ok: false, erreur: 'Impossible d’identifier le dossier du projet de manière fiable.' };
}

function estEntreeIdentite(valeur: unknown): valeur is EntreeIdentiteDossier {
  if (typeof valeur !== 'object' || valeur === null) return false;
  const entree = valeur as Record<string, unknown>;
  return typeof entree.id === 'string' && estRepertoireFsa(entree.racine);
}

/** Identifie une racine par comparaison des handles, jamais par son nom qui peut être partagé. */
export async function identifierDossier(racine: RepertoireFsa, magasin: MagasinCleValeur): Promise<ResultatIdentiteDossier> {
  if (typeof racine.isSameEntry !== 'function') {
    return { ok: false, erreur: 'Ce navigateur ne permet pas d’identifier ce dossier de manière fiable.' };
  }

  let entrees: EntreeIdentiteDossier[];
  try {
    const valeur = await magasin.lire(CLE_IDENTITES_DOSSIERS);
    entrees = Array.isArray(valeur) ? valeur.filter(estEntreeIdentite) : [];
  } catch {
    return { ok: false, erreur: 'Le stockage local du navigateur est inaccessible.' };
  }

  for (const entree of entrees) {
    if (typeof entree.racine.isSameEntry !== 'function') continue;
    try {
      if (await racine.isSameEntry(entree.racine)) return { ok: true, id: entree.id };
    } catch {
      return { ok: false, erreur: 'Le navigateur ne peut pas vérifier l’identité du dossier mémorisé.' };
    }
  }

  const id = idAleatoire('dossier');
  try {
    await magasin.ecrire(CLE_IDENTITES_DOSSIERS, [...entrees, { id, racine }]);
    return { ok: true, id };
  } catch {
    return { ok: false, erreur: 'Le navigateur ne peut pas mémoriser l’identité de ce dossier.' };
  }
}
