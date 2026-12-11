import { collectionsEnregistrees } from '@core/domain/collections';
import type { LigneJournal, NomCollection, OptionsProjet, Projet, ValeurJson } from '@core/domain/types';
import { fichierProjetSchema } from '@core/projet/data/schema';
import { optionsProjetParDefaut } from '@core/projet/domain/projet';
import type { FichierProjet } from '@core/projet/domain/types';
import { verifierMotDePasse, type Empreinte } from '@core/auth/crypto';
import type { EtatVerrou } from '@core/storage/locks';
import {
  comparerInstantane,
  restaurerFichier,
  restaurerObjet,
  restaurerProjet,
  valeurALaDate,
  type Comparaison,
} from '@core/storage/restauration';
import { joindreChemin } from '@core/storage/adapter';
import { Depot, type CleFichier } from '@core/storage/repository';
import { Instantanes, type InstantaneListe, type VerificationInstantane } from '@core/storage/snapshots';
import { personneDeUtilisateur } from '@core/domain/profilsUtilisateur';
import { idAleatoire } from '@core/domain/ids';
import { appliquerActionComptes, comptesPurgeables, personnesReferencees, projetsDuCompte } from '../domain/gestionUtilisateurs';

export type { CleFichier, Comparaison, EtatVerrou, InstantaneListe, VerificationInstantane };

export interface EtatAdministrationDonnees {
  instantanes: InstantaneListe[];
  verifications: Record<string, VerificationInstantane>;
  verrous: (EtatVerrou & { nom: string })[];
  journal: LigneJournal[];
}

export interface RestaurationObjetAdmin {
  valeur: ValeurJson | Record<string, unknown> | null;
  lignes: number;
  instantane: string;
}

export function fichiersProjetAdmin(): { cle: CleFichier; nom: string }[] {
  return [
    { cle: 'projet', nom: 'projet.json · Listes du projet' },
    ...collectionsEnregistrees()
      .filter((definition) => definition.niveau === 'projet')
      .map((definition) => ({ cle: definition.nom, nom: definition.fichier })),
  ];
}

export function collectionsProjetAdmin(): { nom: NomCollection; fichier: string }[] {
  return collectionsEnregistrees()
    .filter((definition) => definition.niveau === 'projet')
    .map((definition) => ({ nom: definition.nom, fichier: definition.fichier }));
}

export async function chargerDonneesAdministration(depot: Depot): Promise<EtatAdministrationDonnees> {
  const sauvegardes = new Instantanes(depot);
  const instantanes = await sauvegardes.lister();
  const verifications = await Promise.all(
    instantanes.slice(0, 20).map(async (instantane) => [instantane.nom, await sauvegardes.verifier(instantane.nom)] as const),
  );
  const [verrous, lectureJournal] = await Promise.all([depot.verrous.lister(depot.dossierProjet), depot.journal().lire()]);
  return {
    instantanes,
    verifications: Object.fromEntries(verifications),
    verrous,
    journal: lectureJournal.lignes.slice(-100).reverse(),
  };
}

export function sauvegarderMaintenant(depot: Depot) {
  return new Instantanes(depot).creer('manuel');
}

export function comparerSauvegarde(depot: Depot, nom: string): Promise<Comparaison> {
  return comparerInstantane(depot, new Instantanes(depot), nom);
}

export function restaurerProjetDepuis(depot: Depot, nom: string) {
  return restaurerProjet(depot, new Instantanes(depot), nom);
}

export function restaurerFichierDepuis(depot: Depot, nom: string, cle: CleFichier) {
  return restaurerFichier(depot, new Instantanes(depot), nom, cle);
}

export async function lireObjetAlaDate(depot: Depot, collection: NomCollection, id: string, date: string): Promise<RestaurationObjetAdmin> {
  const resultat = await valeurALaDate(depot, new Instantanes(depot), collection, id, date);
  return { valeur: resultat.valeur, lignes: resultat.lignes, instantane: resultat.instantane };
}

export function restaurerObjetDepuis(depot: Depot, collection: NomCollection, id: string, date: string) {
  return restaurerObjet(depot, new Instantanes(depot), collection, id, date);
}

export async function forcerVerrouDepuisAdmin(depot: Depot, nom: string): Promise<void> {
  const cle = fichiersProjetAdmin().find((fichier) => fichier.cle === nom)?.cle;
  if (!cle) throw new Error(`Le verrou « ${nom} » ne correspond pas à un fichier de ce projet.`);
  await depot.forceUnlock(cle, 'Déverrouillage forcé depuis Administration › Données');
}

export async function filtrerJournalAdministration(
  depot: Depot,
  filtres: { texte: string; collection: string; user: string },
): Promise<LigneJournal[]> {
  const lecture = await depot.journal().lire({
    ...(filtres.texte.trim() ? { texte: filtres.texte.trim() } : {}),
    ...(filtres.collection ? { collection: filtres.collection } : {}),
    ...(filtres.user.trim() ? { user: filtres.user.trim() } : {}),
  });
  return lecture.lignes.slice(-200).reverse();
}

export async function enregistrerProjetJson(depot: Depot, valeur: unknown): Promise<FichierProjet> {
  const parse = fichierProjetSchema.safeParse(valeur);
  if (!parse.success) {
    const details = parse.error.issues
      .map((issue) => {
        const chemin = issue.path.length ? issue.path.join('.') : 'racine';
        return `${chemin} : ${issue.message}`;
      })
      .join('\n');
    throw new Error(`projet.json ne respecte pas le schéma :\n${details}`);
  }
  const resultat = await depot.mutate('projet', () => parse.data, { motif: 'Édition des listes du projet depuis Administration' });
  return resultat.donnees;
}

async function initialiserCollection<C extends NomCollection>(depot: Depot, cle: C): Promise<void> {
  await depot.mutate(cle, (fichier) => fichier, { motif: 'Initialisation du nouveau projet' });
}

export async function creerProjetAdministration(
  depot: Depot,
  code: string,
  nom: string,
  options: OptionsProjet = optionsProjetParDefaut(),
): Promise<Projet> {
  const codeNormalise = code.trim().toUpperCase();
  const nomNormalise = nom.trim();
  if (!/^[A-Z][A-Z0-9-]{1,31}$/.test(codeNormalise)) {
    throw new Error('Le code doit commencer par une lettre et contenir uniquement des lettres, chiffres ou tirets (2 à 32 caractères).');
  }
  if (!nomNormalise) throw new Error('Le nom du projet est obligatoire.');
  const dossier = `projets/${codeNormalise}`;
  if ((await depot.adapter.list(dossier)).length > 0 || (await depot.adapter.exists(`${dossier}/projet.json`))) {
    throw new Error(`Le dossier ${dossier} contient déjà des données.`);
  }
  const nouveau: Projet = { code: codeNormalise, nom: nomNormalise, dossier, actif: true, options };
  const depotProjet = new Depot({
    adapter: depot.adapter,
    dossierProjet: dossier,
    identite: depot.identite,
  });
  await depotProjet.mutate('projet', (fichier) => fichier, { motif: 'Initialisation du nouveau projet' });
  for (const definition of collectionsEnregistrees()) {
    if (definition.niveau === 'projet') await initialiserCollection(depotProjet, definition.nom);
  }
  await depot.mutate(
    'projets',
    (fichier) => {
      if (fichier.records.some((projet) => projet.code.toUpperCase() === codeNormalise)) {
        throw new Error(`Le code « ${codeNormalise} » existe déjà ou vient d’être créé depuis un autre poste.`);
      }
      return { ...fichier, records: [...fichier.records, nouveau] };
    },
    { motif: `Création du projet ${codeNormalise}` },
  );
  return nouveau;
}

export interface DemandePurge {
  /** Collections du projet à vider. */
  collections: NomCollection[];
  /** Oublie aussi les modèles d’import mémorisés (empreintes de fusion, classeurs d’export). */
  oublierModelesImport: boolean;
  supprimerUtilisateurs?: boolean;
  supprimerAnnuaire?: boolean;
}

export interface ResultatPurge {
  avantPurge: string;
  collections: NomCollection[];
}

export async function preparerPurge(depot: Depot, demande: DemandePurge) {
  const [users, projets, annuaire] = await Promise.all([
    depot.load('users', { recharger: true }),
    depot.load('projets', { recharger: true }),
    depot.load('personnes', { recharger: true }),
  ]);
  const projet = projets.records.find((p) => p.dossier === depot.dossierProjet);
  if (!projet) throw new Error('Le projet à purger est introuvable.');
  const admin = users.records.find((c) => c.login === depot.identite.user && c.actif);
  if (!admin || (admin.roles[projet.code] ?? admin.roles['*']) !== 'admin')
    throw new Error('La purge est réservée à un administrateur actif.');
  let comptes = users.records;
  const supprimes: string[] = [];
  const retires: string[] = [];
  if (demande.supprimerUtilisateurs) {
    for (const login of comptesPurgeables(users.records, depot.identite.user, projet.code)) {
      const compte = comptes.find((c) => c.login === login)!;
      const exclusif = !compte.roles['*'] && projetsDuCompte(compte, projets.records).every((code) => code === projet.code);
      comptes = appliquerActionComptes(comptes, projets.records, depot.identite.user, projet.code, [login], {
        type: exclusif ? 'supprimer' : 'retirer',
      });
      (exclusif ? supprimes : retires).push(login);
    }
  }
  const protections = new Set(comptes.map((c) => personneDeUtilisateur(c, projet.code)).filter((id): id is string => !!id));
  const versions: Partial<Record<NomCollection, number>> = {};
  const ids = new Set(annuaire.records.map((p) => p.id));
  // En purge partielle, toute référence encore conservée protège sa personne.
  for (const definition of collectionsProjetAdmin().filter((c) => c.nom !== 'personnes')) {
    const fichier = await depot.load(definition.nom, { recharger: true });
    versions[definition.nom] = fichier.version;
    if (!demande.collections.includes(definition.nom)) {
      for (const id of personnesReferencees(fichier.records, ids)) protections.add(id);
    }
  }
  const personnes = demande.supprimerAnnuaire ? annuaire.records.filter((p) => !protections.has(p.id)).map((p) => p.id) : [];
  return { demande, users, projets, annuaire, versions, comptes, supprimes, retires, personnes, protections: [...protections] };
}

export type PlanPurge = Awaited<ReturnType<typeof preparerPurge>>;

/**
 * Contrôle la double confirmation de la purge : code du projet ressaisi et mot de passe
 * de l’administrateur connecté. Retourne un message utilisateur, ou null si tout est correct.
 */
export async function controlerPurge(
  saisie: { codeSaisi: string; motDePasse: string },
  attendu: { codeProjet: string; empreinte: Empreinte; verifier?: (motDePasse: string) => Promise<boolean> },
): Promise<string | null> {
  if (saisie.codeSaisi.trim().toUpperCase() !== attendu.codeProjet.trim().toUpperCase()) {
    return `Saisissez exactement le code du projet (${attendu.codeProjet}) pour confirmer.`;
  }
  if (!saisie.motDePasse) return 'Saisissez votre mot de passe pour confirmer.';
  // V2 et V3 : l'empreinte servie au navigateur est masquée, le service vérifie le mot de passe (`verifier`).
  const correct = attendu.verifier
    ? await attendu.verifier(saisie.motDePasse)
    : await verifierMotDePasse(saisie.motDePasse, attendu.empreinte);
  if (!correct) return 'Le mot de passe est incorrect.';
  return null;
}

async function viderCollection<C extends NomCollection>(depot: Depot, cle: C): Promise<void> {
  await depot.mutate(cle, (fichier) => ({ ...fichier, records: [] }), { motif: 'Purge du projet depuis Administration' });
}

/**
 * Remet le projet à zéro avant un nouvel import : instantané « avant purge » puis vidage
 * des collections choisies. Les identités ne sont retirées que par les options explicites.
 */
export async function purgerProjet(depot: Depot, demande: DemandePurge, apercu?: PlanPurge): Promise<ResultatPurge> {
  const autorisees = new Set(collectionsProjetAdmin().map((collection) => collection.nom));
  const collections = [...new Set(demande.collections.filter((nom) => nom !== 'personnes' && autorisees.has(nom)))];
  if (collections.length === 0 && !demande.oublierModelesImport && !demande.supprimerUtilisateurs && !demande.supprimerAnnuaire)
    throw new Error('Choisissez au moins un élément à vider.');
  const plan = await preparerPurge(depot, demande);
  if (
    apercu &&
    (JSON.stringify(apercu.demande) !== JSON.stringify(demande) ||
      apercu.users.version !== plan.users.version ||
      apercu.projets.version !== plan.projets.version ||
      apercu.annuaire.version !== plan.annuaire.version ||
      JSON.stringify(apercu.versions) !== JSON.stringify(plan.versions))
  ) {
    throw new Error('Les données ont changé depuis l’aperçu. Vérifiez à nouveau les impacts avant de confirmer.');
  }
  const instantane = await new Instantanes(depot).creer('avant-purge');
  try {
    if (demande.supprimerUtilisateurs) {
      await depot.mutate(
        'users',
        (fichier) => {
          if (fichier.version !== plan.users.version)
            throw new Error('Les utilisateurs ont changé. Aucun compte n’a été supprimé ; préparez à nouveau la purge.');
          return {
            ...fichier,
            records: plan.comptes.map((compte) => {
              const avant = fichier.records.find((c) => c.login === compte.login);
              return JSON.stringify(avant?.roles) !== JSON.stringify(compte.roles)
                ? { ...compte, versionAuthentification: idAleatoire('auth') }
                : compte;
            }),
          };
        },
        {
          motif: `Purge ${depot.dossierProjet} : comptes exclusifs supprimés et accès projet retirés · ${plan.supprimes.concat(plan.retires).join(', ')}`,
        },
      );
    }
    for (const nom of collections) await viderCollection(depot, nom);
    if (demande.supprimerAnnuaire) {
      const comptesActuels = await depot.load('users', { recharger: true });
      const protegees = new Set(plan.protections);
      const code = plan.projets.records.find((p) => p.dossier === depot.dossierProjet)?.code;
      if (!code) throw new Error('Le projet à purger est introuvable.');
      for (const compte of comptesActuels.records) {
        const id = personneDeUtilisateur(compte, code);
        if (id) protegees.add(id);
      }
      for (const definition of collectionsProjetAdmin().filter((c) => c.nom !== 'personnes' && !collections.includes(c.nom))) {
        const fichier = await depot.load(definition.nom, { recharger: true });
        for (const id of personnesReferencees(fichier.records, new Set(plan.personnes))) protegees.add(id);
      }
      await depot.mutate(
        'personnes',
        (fichier) => {
          if (fichier.version !== plan.annuaire.version)
            throw new Error(
              'L’annuaire a changé pendant la purge. Les personnes n’ont pas été supprimées ; consultez la sauvegarde Avant purge.',
            );
          if (plan.personnes.some((id) => protegees.has(id)))
            throw new Error(
              'Un compte ou une référence protège maintenant une personne de l’aperçu. Annuaire conservé ; préparez à nouveau la purge.',
            );
          return { ...fichier, records: fichier.records.filter((p) => !plan.personnes.includes(p.id)) };
        },
        { motif: 'Purge de l’annuaire : administrateurs, comptes conservés et références restantes protégés' },
      );
    }
    if (demande.oublierModelesImport) {
      await depot.mutate(
        'projet',
        (fichier) => ({
          ...fichier,
          parametres: { ...fichier.parametres, modelesImport: {} },
        }),
        { motif: 'Purge du projet : modèles d’import oubliés' },
      );
    }
    return { avantPurge: instantane.nom, collections };
  } catch (e) {
    throw new Error(
      `Purge interrompue ; certains fichiers peuvent déjà avoir été modifiés. Sauvegarde projet : ${instantane.nom}. Les copies des comptes sont dans _admin/_backups. ${e instanceof Error ? e.message : 'Vérifiez les droits du dossier partagé.'}`,
    );
  }
}

/** Dossier de copie secondaire saisi (relatif à la racine) mis sous forme canonique ; lève une erreur si invalide. */
export function normaliserCopieSecondaire(saisie: string): string | null {
  const texte = saisie.trim();
  return texte ? joindreChemin(texte) : null;
}
