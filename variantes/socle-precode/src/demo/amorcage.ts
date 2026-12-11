import type { z } from 'zod';
import { collectionsEnregistrees, SCHEMAS_COLLECTIONS } from '@core/domain/collections';
import { dossierProjet } from '@core/domain/projets';
import { ligneJournalSchema, valider } from '@core/domain/schemas';
import type { LigneJournal } from '@core/domain/types';
import { fichierProjetSchema } from '@core/projet/data/schema';
import { collectionVide, fichierProjetInitial } from '@core/projet/domain/projet';
import { joindreChemin, serialiserJson } from '@core/storage/adapter';
import { AUTEUR_INITIALISATION, FICHIER_UTILISATEURS, initialiserDossier } from '@core/storage/initialisation';
import { dossierJournal, fichierJournalDe } from '@core/storage/journal';
import { MemoryAdapter } from '@core/storage/memoryAdapter';
import { utilisateursDemo } from './comptes';
import journalDemo from './journal.json';

/** Drapeau de session : l'onglet reste en démonstration après un rechargement, jusqu'à « Quitter ». */
export const CLE_MODE_DEMO = 'socle.demo';

export const PROJET_DEMO = { code: 'DEMO-2026', nom: 'Projet de démonstration' } as const;

type StockageSession = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function sessionNavigateur(): StockageSession | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function modeDemoActif(stockage: StockageSession | null = sessionNavigateur()): boolean {
  try {
    return stockage?.getItem(CLE_MODE_DEMO) === '1';
  } catch {
    return false;
  }
}

export function definirModeDemo(actif: boolean, stockage: StockageSession | null = sessionNavigateur()): void {
  try {
    if (actif) stockage?.setItem(CLE_MODE_DEMO, '1');
    else stockage?.removeItem(CLE_MODE_DEMO);
  } catch {
    // Stockage de session indisponible : la démonstration durera le temps de la page.
  }
}

/** Auteur des fichiers du jeu de démonstration. */
export const AUTEUR_DEMO = 'd.arnaud';

/** Fichier du jeu de démonstration prêt à écrire (chemin relatif à la racine du dossier). */
export interface FichierDemo {
  chemin: string;
  contenu: unknown;
}

export interface OptionsDemo {
  /** Jeu de charge réservé aux tests E2E : annuaire porté à 2 000 personnes. */
  chargePerformance?: boolean;
}

function estObjetJson(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

function recordsDemo(fichier: FichierDemo, nom: string): Record<string, unknown>[] {
  if (!estObjetJson(fichier.contenu) || !Array.isArray(fichier.contenu.records)) {
    throw new Error(`Jeu de démonstration invalide (${nom}) : collection absente.`);
  }
  if (!fichier.contenu.records.every(estObjetJson)) {
    throw new Error(`Jeu de démonstration invalide (${nom}) : un enregistrement n’est pas un objet.`);
  }
  return fichier.contenu.records;
}

/** Jeu de charge (`?charge=performance`) : annuaire porté à 2 000 personnes pour mesurer listes et recherche. */
function ajouterJeuDeCharge(fichiers: FichierDemo[]): void {
  const personnes = fichiers.find((fichier) => fichier.chemin.endsWith('/personnes.json'));
  if (!personnes) throw new Error('Jeu de charge impossible : personnes.json est absent.');
  const records = recordsDemo(personnes, 'personnes.json');
  const modele = records[0];
  if (!modele) throw new Error('Jeu de charge impossible : aucune personne de référence.');
  personnes.contenu = {
    ...(personnes.contenu as Record<string, unknown>),
    records: [
      ...records,
      ...Array.from({ length: Math.max(0, 2_000 - records.length) }, (_, index) => {
        const numero = String(records.length + index + 1).padStart(4, '0');
        return {
          ...modele,
          id: `p_charge${numero}`,
          nom: `Charge ${numero}`,
          prenom: 'Personne',
          initiales: 'PC',
          email: `charge${numero}@exemple.test`,
          alias: [],
        };
      }),
    ],
  };
}

function exiger<T>(r: { ok: true; donnees: T } | { ok: false; erreurs: string[] }, fichier: string): T {
  if (!r.ok) throw new Error(`Jeu de démonstration invalide (${fichier}) : ${r.erreurs.slice(0, 3).join(' ; ')}`);
  return r.donnees;
}

/**
 * Jeu de démonstration du projet DEMO-2026, validé par les schémas : `projet.json` (listes du projet), chaque collection
 * de projet déclarée avec un `demo` par un module actif (src/demo/<fichier>), et le journal récent.
 */
export function fichiersDemo(horodatage: string, options: OptionsDemo = {}): FichierDemo[] {
  const dossier = dossierProjet(PROJET_DEMO.code);
  const projet = { ...fichierProjetInitial(horodatage, AUTEUR_DEMO), version: 1 };
  const fichiers: FichierDemo[] = [
    { chemin: joindreChemin(dossier, 'projet.json'), contenu: exiger(valider(fichierProjetSchema, projet), 'projet.json') },
  ];
  for (const c of collectionsEnregistrees()) {
    if (c.niveau !== 'projet' || !c.demo) continue;
    const brut = { ...collectionVide(c.nom, horodatage, AUTEUR_DEMO), version: 1, records: c.demo() };
    const schema: z.ZodType<unknown, unknown> = SCHEMAS_COLLECTIONS[c.nom];
    fichiers.push({ chemin: joindreChemin(dossier, c.fichier), contenu: exiger(valider(schema, brut, c.fichier), c.fichier) });
  }
  const parMois = new Map<string, LigneJournal[]>();
  for (const brute of journalDemo as readonly unknown[]) {
    const ligne = exiger(valider(ligneJournalSchema, brute), 'journal');
    const chemin = joindreChemin(dossierJournal(dossier), fichierJournalDe(ligne.ts));
    parMois.set(chemin, [...(parMois.get(chemin) ?? []), ligne]);
  }
  for (const [chemin, lignes] of parMois) fichiers.push({ chemin, contenu: lignes });
  if (options.chargePerformance) ajouterJeuDeCharge(fichiers);
  return fichiers;
}

/**
 * Dossier l’application fictif en mémoire, initialisé comme un vrai dossier puis rempli du jeu de démonstration, avec
 * un compte par rôle (comptes.ts) ; rien n'est écrit sur le disque.
 */
export async function creerAdaptateurDemo(horodatage: string, options: OptionsDemo = {}): Promise<MemoryAdapter> {
  const adapter = new MemoryAdapter();
  await initialiserDossier(adapter, PROJET_DEMO, horodatage);
  const users = { ...collectionVide('users', horodatage, AUTEUR_INITIALISATION), version: 1, records: utilisateursDemo() };
  await adapter.writeText(FICHIER_UTILISATEURS, serialiserJson(users));
  for (const f of fichiersDemo(horodatage, options)) {
    const texte =
      Array.isArray(f.contenu) && f.chemin.endsWith('.ndjson')
        ? f.contenu.map((l) => JSON.stringify(l)).join('\n') + '\n'
        : serialiserJson(f.contenu);
    await adapter.writeText(f.chemin, texte);
  }
  return adapter;
}

/**
 * Date de référence de la démonstration : `null` (défaut du kit) = date réelle du poste ; une application dont les données de
 * démonstration sont datées fixe ici leur date (retards et échéances restent ceux de la SPEC quelle que soit la date réelle).
 * `?today=AAAA-MM-JJ` la remplace en démonstration ; il est ignoré sur un dossier réel.
 */
export const DATE_DEMO: string | null = null;
