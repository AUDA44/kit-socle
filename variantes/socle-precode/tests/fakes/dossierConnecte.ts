/**
 * Fichiers d'un dossier de l’application déjà initialisé pour les tests E2E : `projets.json` (projet DEMO-2026) et
 * `_admin/users.json` avec des comptes hachés (PBKDF2-SHA256, peu d'itérations pour la rapidité).
 */
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';

export const MOT_DE_PASSE_E2E = 'Socle2026';

type Role = 'admin' | 'gestionnaire' | 'contributeur' | 'lecteur';

export interface CompteE2E {
  login: string;
  nom: string;
  role: Role;
  motDePasse?: string;
  doitChangerMotDePasse?: boolean;
}

const H = '2026-10-19T08:00:00.000Z';

function enveloppe(collection: string, version: number, records: unknown[]): string {
  return JSON.stringify({ collection, schema: 1, version, updatedAt: H, updatedBy: 'installation', records }, null, 2);
}

export function projetsJson(): string {
  return enveloppe('projets', 1, [
    {
      code: 'DEMO-2026',
      nom: 'Projet de démonstration',
      dossier: 'projets/DEMO-2026',
      actif: true,
      options: {
        pentecoteChomee: true,
        alsaceMoselle: false,
        copieSecondaire: null,
      },
    },
  ]);
}

export function usersJson(comptes: readonly CompteE2E[]): string {
  const iterations = 1000;
  return enveloppe(
    'users',
    1,
    comptes.map((c) => {
      const sel = randomBytes(16);
      return {
        login: c.login,
        personneId: null,
        nom: c.nom,
        actif: true,
        hash: pbkdf2Sync(c.motDePasse ?? MOT_DE_PASSE_E2E, sel, iterations, 32, 'sha256').toString('base64'),
        sel: sel.toString('base64'),
        iterations,
        doitChangerMotDePasse: c.doitChangerMotDePasse ?? false,
        roles: { '*': c.role },
        derniereConnexion: null,
      };
    }),
  );
}

/** Fichiers minimaux d'un dossier initialisé avec un administrateur `claire.dubois`. */
export function dossierInitialise(comptes: readonly CompteE2E[] = [{ login: 'claire.dubois', nom: 'Claire Dubois', role: 'admin' }]) {
  return { 'projets.json': projetsJson(), '_admin/users.json': usersJson(comptes) };
}

export async function seConnecter(page: Page, login: string, motDePasse = MOT_DE_PASSE_E2E): Promise<void> {
  await page.getByTestId('champ-identifiant').fill(login);
  await page.getByTestId('champ-mot-de-passe').fill(motDePasse);
  await page.getByTestId('bouton-connexion').click();
}
