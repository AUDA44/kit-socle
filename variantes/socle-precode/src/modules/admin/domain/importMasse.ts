import type { Personne } from '@core/annuaire/domain/types';
import { erreurLogin, normaliser, normaliserLogin, rapprocherPersonneParIdentite } from '@core/domain/normaliser';
import type { ProfilUtilisateur, Role, Utilisateur } from '@core/domain/types';
import { ROLE_PAR_DEFAUT, ROLES_APPLICATION, type DefinitionRole } from '@/parametres';
import { emailDeProfil, profilVide } from './profils';

export const CHAMPS_IMPORT_UTILISATEURS = ['identifiant', 'prenom', 'nom', 'nomAffichage', 'email', 'projet', 'role'] as const;

export type ChampImportUtilisateur = (typeof CHAMPS_IMPORT_UTILISATEURS)[number];
export type CorrespondanceImportUtilisateur = Record<ChampImportUtilisateur, number | null>;

export const ENTETES_MODELE_UTILISATEURS: readonly string[] = [
  'Identifiant',
  'Prénom',
  'Nom',
  'Nom d’affichage',
  'E-mail',
  'Projet',
  'Rôle',
];

const ALIAS_COLONNES: Record<ChampImportUtilisateur, readonly string[]> = {
  identifiant: ['identifiant', 'login', 'utilisateur', 'compte'],
  prenom: ['prenom', 'first name', 'given name'],
  nom: ['nom', 'last name', 'surname'],
  nomAffichage: ['nom affichage', 'nom d affichage', 'display name', 'nom complet'],
  email: ['email', 'e mail', 'courriel', 'adresse mail'],
  projet: ['projet', 'project', 'code projet'],
  role: ['role', 'droit'],
};

const CHAMPS_REQUIS: readonly ChampImportUtilisateur[] = ['identifiant', 'prenom', 'nom', 'projet'];
/** Noms acceptés pour chaque rôle à l'import : code, libellé et alias de `src/parametres.ts`. */
const ROLES_IMPORT: readonly { valeur: Role; alias: readonly string[] }[] = ROLES_APPLICATION.map((r) => {
  const definition: DefinitionRole = r;
  return { valeur: r.code, alias: [r.code, definition.libelle, ...(definition.alias ?? [])] };
});

export interface TableauImportUtilisateur {
  entetes: string[];
  lignes: { numero: number; cellules: string[] }[];
  separateur: string;
}

export interface LigneImportUtilisateur {
  numero: number;
  identifiant: string;
  prenom: string;
  nom: string;
  nomAffichage: string;
  email: string;
  projet: string;
  roleBrut: string;
  role: Role | null;
}

export interface ProjetImportUtilisateur {
  code: string;
  actif: boolean;
}

export interface ContexteImportUtilisateur {
  utilisateurs: readonly Utilisateur[];
  projets: readonly ProjetImportUtilisateur[];
  personnesParProjet: Readonly<Record<string, readonly Personne[]>>;
  identifiantsSupprimes?: readonly string[];
}

export interface OptionsPlanImportUtilisateur {
  mode: 'ajouter' | 'mettre-a-jour';
  misesAJourSelectionnees: ReadonlySet<string>;
  confirmerRolesAdmin: boolean;
  creerPersonnesManquantes: boolean;
  arbitragesIdentite: Readonly<Record<string, string>>;
}

export interface LignePlanImportUtilisateur {
  ligne: LigneImportUtilisateur;
  statut: 'invalide' | 'creation' | 'existant' | 'mise-a-jour';
  erreurs: string[];
  avertissements: string[];
  changements: string[];
  candidatPersonneId: string | null;
  modifierRattachement: boolean;
  creerPersonne: boolean;
  creationDistincte: boolean;
  candidatsPersonnes: readonly Personne[];
}

export interface PlanImportUtilisateurs {
  lignes: LignePlanImportUtilisateur[];
  comptesCrees: number;
  comptesExistants: number;
  comptesMisAJour: number;
  personnesLiees: number;
  personnesACreer: number;
  lignesRejetees: number;
  droitsProposes: number;
}

function compterSeparateurs(entete: string): Record<string, number> {
  const comptes: Record<string, number> = { ';': 0, ',': 0, '\t': 0 };
  let entreGuillemets = false;
  for (let index = 0; index < entete.length; index += 1) {
    const caractere = entete[index];
    if (caractere === '"') {
      if (entreGuillemets && entete[index + 1] === '"') index += 1;
      else entreGuillemets = !entreGuillemets;
    } else if (!entreGuillemets && caractere && caractere in comptes) {
      comptes[caractere] = (comptes[caractere] ?? 0) + 1;
    }
  }
  return comptes;
}

function separateurCSV(texte: string): string {
  const entete = texte.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/, 1)[0] ?? '';
  const comptes = compterSeparateurs(entete);
  return ([';', '\t', ','] as string[]).sort((a, b) => (comptes[b] ?? 0) - (comptes[a] ?? 0))[0] ?? ';';
}

/** Parseur CSV/TSV UTF-8 avec guillemets échappés et retours à la ligne dans une cellule. */
export function parserTableauUtilisateurs(texte: string): TableauImportUtilisateur {
  const contenu = texte.replace(/^\uFEFF/, '');
  const separateur = separateurCSV(contenu);
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = '';
  let entreGuillemets = false;

  for (let index = 0; index < contenu.length; index += 1) {
    const caractere = contenu[index] ?? '';
    if (caractere === '"') {
      if (entreGuillemets && contenu[index + 1] === '"') {
        cellule += '"';
        index += 1;
      } else {
        entreGuillemets = !entreGuillemets;
      }
    } else if (!entreGuillemets && caractere === separateur) {
      ligne.push(cellule.trim());
      cellule = '';
    } else if (!entreGuillemets && (caractere === '\n' || caractere === '\r')) {
      if (caractere === '\r' && contenu[index + 1] === '\n') index += 1;
      ligne.push(cellule.trim());
      if (ligne.some((valeur) => valeur !== '')) lignes.push(ligne);
      ligne = [];
      cellule = '';
    } else {
      cellule += caractere;
    }
  }
  if (entreGuillemets) throw new Error('Le tableau contient un guillemet non fermé.');
  ligne.push(cellule.trim());
  if (ligne.some((valeur) => valeur !== '')) lignes.push(ligne);
  if (lignes.length < 2) throw new Error('Le tableau doit contenir une ligne d’en-têtes et au moins une personne.');

  const entetes = (lignes[0] ?? []).map((valeur) => valeur.trim());
  const donnees = lignes.slice(1).map((cellules, index) => ({
    numero: index + 2,
    cellules: entetes.map((_, colonne) => cellules[colonne] ?? ''),
  }));
  return { entetes, lignes: donnees, separateur };
}

function trouverColonne(entetes: readonly string[], alias: readonly string[]): number | null {
  const aliases = new Set(alias.map(normaliser));
  const index = entetes.findIndex((entete) => aliases.has(normaliser(entete)));
  return index < 0 ? null : index;
}

export function proposerCorrespondancesUtilisateurs(entetes: readonly string[]): CorrespondanceImportUtilisateur {
  return Object.fromEntries(
    CHAMPS_IMPORT_UTILISATEURS.map((champ) => [champ, trouverColonne(entetes, ALIAS_COLONNES[champ])]),
  ) as CorrespondanceImportUtilisateur;
}

export function champsObligatoiresManquants(correspondances: CorrespondanceImportUtilisateur): ChampImportUtilisateur[] {
  return CHAMPS_REQUIS.filter((champ) => correspondances[champ] === null);
}

export function convertirTableauUtilisateurs(
  tableau: TableauImportUtilisateur,
  correspondances: CorrespondanceImportUtilisateur,
): LigneImportUtilisateur[] {
  const lire = (cellules: readonly string[], champ: ChampImportUtilisateur) => {
    const index = correspondances[champ];
    return index === null ? '' : (cellules[index] ?? '').trim();
  };
  return tableau.lignes
    .map(({ numero, cellules }) => {
      const roleBrut = lire(cellules, 'role');
      const roleNormalise = normaliser(roleBrut);
      const role = ROLES_IMPORT.find((roleImport) => roleImport.alias.some((alias) => normaliser(alias) === roleNormalise))?.valeur ?? null;
      return {
        numero,
        identifiant: lire(cellules, 'identifiant'),
        prenom: lire(cellules, 'prenom'),
        nom: lire(cellules, 'nom'),
        nomAffichage: lire(cellules, 'nomAffichage'),
        email: lire(cellules, 'email'),
        projet: lire(cellules, 'projet').toUpperCase(),
        roleBrut,
        role,
      };
    })
    .filter((ligne) => Object.values(ligne).some((valeur) => typeof valeur === 'string' && valeur.trim() !== ''));
}

function cleArbitrage(ligne: LigneImportUtilisateur): string {
  return `${ligne.numero}:${ligne.projet}`;
}

function libelleRole(utilisateur: Utilisateur, projet: string): Role | null {
  return utilisateur.roles[projet] ?? utilisateur.roles['*'] ?? null;
}

function profilUtilisateur(utilisateur: Utilisateur, projet: string): ProfilUtilisateur {
  return utilisateur.profilsProjet?.[projet] ?? profilVide();
}

function changementsPourLigne(
  ligne: LigneImportUtilisateur,
  utilisateur: Utilisateur,
  personneId: string | null,
  modifierRattachement: boolean,
): string[] {
  const changements: string[] = [];
  if (ligne.nomAffichage.trim() && ligne.nomAffichage.trim() !== utilisateur.nom) changements.push('Nom d’affichage');
  const profil = profilUtilisateur(utilisateur, ligne.projet);
  if (ligne.email.trim() && normaliser(ligne.email) !== normaliser(profil.email)) changements.push('E-mail');
  if (ligne.role && libelleRole(utilisateur, ligne.projet) !== ligne.role) changements.push('Rôle');
  if (modifierRattachement && personneId !== profil.personneId) changements.push('Rattachement annuaire');
  return changements;
}

/** Valide toutes les lignes sans écrire ; les conflits d’identité restent en attente d’arbitrage. */
export function planifierImportUtilisateurs(
  lignes: readonly LigneImportUtilisateur[],
  contexte: ContexteImportUtilisateur,
  options: OptionsPlanImportUtilisateur,
): PlanImportUtilisateurs {
  const utilisateursParLogin = new Map(contexte.utilisateurs.map((utilisateur) => [normaliserLogin(utilisateur.login), utilisateur]));
  const projets = new Map(contexte.projets.map((projet) => [projet.code.toUpperCase(), projet]));
  const plan: LignePlanImportUtilisateur[] = lignes.map((ligne) => {
    const erreurs: string[] = [];
    const avertissements: string[] = [];
    const identifiant = normaliserLogin(ligne.identifiant);
    const projet = projets.get(ligne.projet.toUpperCase());
    const utilisateurExistant = utilisateursParLogin.get(identifiant);

    const problemeLogin = erreurLogin(identifiant);
    if (problemeLogin) erreurs.push(problemeLogin);
    if (!utilisateurExistant && contexte.identifiantsSupprimes?.includes(identifiant)) {
      erreurs.push(
        'Cet identifiant appartient à un compte supprimé. Choisissez un nouvel identifiant pour ne pas reprendre son historique.',
      );
    }
    if (!ligne.prenom.trim() || !ligne.nom.trim()) erreurs.push('Le prénom et le nom sont obligatoires.');
    if (!projet || !projet.actif) erreurs.push(`Le projet « ${ligne.projet || '(vide)'} » n’existe pas ou est inactif.`);
    if (ligne.roleBrut.trim() && !ligne.role) erreurs.push(`Le rôle « ${ligne.roleBrut} » est inconnu.`);
    if (ligne.role === 'admin' && !options.confirmerRolesAdmin)
      erreurs.push('Confirmez explicitement l’attribution du rôle administrateur.');
    if (ligne.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ligne.email.trim())) {
      erreurs.push('L’adresse e-mail est invalide.');
    }

    if (utilisateurExistant && options.mode === 'ajouter') {
      avertissements.push('Ce compte existe déjà ; « Ajouter seulement » le laissera inchangé.');
    }
    if (!utilisateurExistant && ligne.role === null) {
      avertissements.push('Aucun rôle indiqué : le rôle Lecteur sera proposé.');
    }

    let candidatPersonneId: string | null = null;
    let modifierRattachement = false;
    let creerPersonne = false;
    let creationDistincte = false;
    let candidatsPersonnes: readonly Personne[] = [];
    if (projet && !erreurs.some((erreur) => erreur.startsWith('Le projet'))) {
      const annuaire = contexte.personnesParProjet[projet.code] ?? [];
      const choix = options.arbitragesIdentite[cleArbitrage(ligne)];
      const rapprochement = rapprocherPersonneParIdentite(`${ligne.prenom} ${ligne.nom}`, ligne.email, annuaire);
      if (rapprochement.statut === 'ambigu' || rapprochement.statut === 'divergence') {
        candidatsPersonnes = rapprochement.candidats;
      }
      if (choix === '__aucun__') {
        modifierRattachement = true;
      } else if (choix === '__nouvelle__') {
        const emailPris = ligne.email.trim() && annuaire.some((personne) => normaliser(personne.email) === normaliser(ligne.email));
        if (!ligne.email.trim() || emailPris) {
          erreurs.push('Pour créer une personne distincte, fournissez un e-mail qui n’est pas déjà utilisé dans cet annuaire.');
        } else {
          creerPersonne = true;
          modifierRattachement = true;
          creationDistincte = true;
        }
      } else if (choix) {
        const choisie = annuaire.find((personne) => personne.id === choix);
        if (!choisie) erreurs.push('La personne choisie n’existe plus dans cet annuaire.');
        else {
          candidatPersonneId = choisie.id;
          modifierRattachement = true;
        }
      } else if (rapprochement.statut === 'correspondance') {
        if (rapprochement.emailAmbigu) {
          candidatsPersonnes = annuaire.filter((personne) => normaliser(personne.email) === normaliser(ligne.email));
          erreurs.push(
            'Cette adresse e-mail est partagée ; choisissez explicitement la personne à rattacher ou conservez le compte sans lien.',
          );
        } else {
          candidatPersonneId = rapprochement.personne.id;
          modifierRattachement = true;
        }
      } else if (rapprochement.statut === 'ambigu' || rapprochement.statut === 'divergence') {
        erreurs.push(
          rapprochement.statut === 'divergence'
            ? 'L’e-mail et le nom désignent des personnes différentes ; choisissez un rattachement ou conservez le compte sans lien.'
            : 'Cette identité doit être confirmée ; choisissez un rattachement ou conservez le compte sans lien.',
        );
      } else if (options.creerPersonnesManquantes) {
        creerPersonne = true;
        modifierRattachement = true;
      } else {
        avertissements.push('Aucune personne correspondante ; le compte sera créé sans rattachement annuaire.');
      }
    }

    if (projet && ligne.email.trim() && !emailPrisParAutreCompte(ligne, utilisateurExistant, contexte)) {
      // L’adresse peut être conservée si elle appartient déjà au compte concerné.
    } else if (projet && ligne.email.trim()) {
      erreurs.push(`L’adresse e-mail est déjà utilisée par un autre compte sur ${projet.code}.`);
    }

    let statut: LignePlanImportUtilisateur['statut'] = 'creation';
    let changements: string[] = [];
    if (utilisateurExistant) {
      if (options.mode === 'ajouter' || !options.misesAJourSelectionnees.has(identifiant)) {
        statut = 'existant';
      } else {
        statut = 'mise-a-jour';
        changements = changementsPourLigne(ligne, utilisateurExistant, candidatPersonneId, modifierRattachement);
        if (changements.length === 0 && !creerPersonne) avertissements.push('Aucune différence à appliquer sur ce projet.');
      }
    }
    return {
      ligne: { ...ligne, identifiant },
      statut: erreurs.length ? 'invalide' : statut,
      erreurs,
      avertissements,
      changements,
      candidatPersonneId,
      modifierRattachement,
      creerPersonne,
      creationDistincte,
      candidatsPersonnes,
    };
  });

  const ajouterErreur = (cible: LignePlanImportUtilisateur, message: string) => {
    cible.erreurs.push(message);
    cible.statut = 'invalide';
  };
  const parIdentifiant = new Map<string, LignePlanImportUtilisateur[]>();
  for (const ligne of plan) {
    const cle = ligne.ligne.identifiant;
    parIdentifiant.set(cle, [...(parIdentifiant.get(cle) ?? []), ligne]);
  }
  for (const lignesCompte of parIdentifiant.values()) {
    const identites = new Set(lignesCompte.map((item) => normaliser(`${item.ligne.prenom} ${item.ligne.nom}`)));
    const affichages = new Set(lignesCompte.map((item) => normaliser(item.ligne.nomAffichage || `${item.ligne.prenom} ${item.ligne.nom}`)));
    if (identites.size > 1 || affichages.size > 1) {
      for (const ligne of lignesCompte) ajouterErreur(ligne, 'Les lignes du même identifiant contiennent des noms d’affichage différents.');
    }
    const parProjet = new Map<string, LignePlanImportUtilisateur[]>();
    for (const ligne of lignesCompte) {
      const code = ligne.ligne.projet.toUpperCase();
      parProjet.set(code, [...(parProjet.get(code) ?? []), ligne]);
    }
    for (const lignesProjet of parProjet.values()) {
      if (lignesProjet.length > 1) {
        for (const ligne of lignesProjet) ajouterErreur(ligne, 'Cet identifiant apparaît plusieurs fois pour le même projet.');
      }
    }
  }

  const parEmailProjet = new Map<string, LignePlanImportUtilisateur[]>();
  for (const ligne of plan) {
    if (!ligne.ligne.email.trim()) continue;
    const cle = `${ligne.ligne.projet.toUpperCase()}:${normaliser(ligne.ligne.email)}`;
    parEmailProjet.set(cle, [...(parEmailProjet.get(cle) ?? []), ligne]);
  }
  for (const groupes of parEmailProjet.values()) {
    if (new Set(groupes.map((item) => item.ligne.identifiant)).size > 1) {
      for (const ligne of groupes) ajouterErreur(ligne, 'Cette adresse apparaît sur plusieurs identifiants dans le même projet.');
    }
  }

  const lignesValides = plan.filter((ligne) => ligne.statut !== 'invalide');
  const comptesCrees = new Set(lignesValides.filter((ligne) => ligne.statut === 'creation').map((ligne) => ligne.ligne.identifiant)).size;
  const comptesExistants = new Set(lignesValides.filter((ligne) => ligne.statut === 'existant').map((ligne) => ligne.ligne.identifiant))
    .size;
  const comptesMisAJour = new Set(
    lignesValides.filter((ligne) => ligne.statut === 'mise-a-jour' && ligne.changements.length > 0).map((ligne) => ligne.ligne.identifiant),
  ).size;
  const lignesApplicables = lignesValides.filter(
    (ligne) => ligne.statut === 'creation' || (ligne.statut === 'mise-a-jour' && (ligne.changements.length > 0 || ligne.creerPersonne)),
  );
  return {
    lignes: plan,
    comptesCrees,
    comptesExistants,
    comptesMisAJour,
    personnesLiees: lignesApplicables.filter(
      (ligne) =>
        ligne.creerPersonne ||
        (ligne.candidatPersonneId !== null && (ligne.statut === 'creation' || ligne.changements.includes('Rattachement annuaire'))),
    ).length,
    personnesACreer: lignesApplicables.filter((ligne) => ligne.creerPersonne).length,
    lignesRejetees: plan.filter((ligne) => ligne.statut === 'invalide').length,
    droitsProposes: lignesApplicables.filter((ligne) => {
      if (ligne.statut === 'creation') return (ligne.ligne.role ?? ROLE_PAR_DEFAUT) !== ROLE_PAR_DEFAUT;
      const utilisateur = utilisateursParLogin.get(ligne.ligne.identifiant);
      return utilisateur !== undefined && ligne.ligne.role !== null && libelleRole(utilisateur, ligne.ligne.projet) !== ligne.ligne.role;
    }).length,
  };
}

function emailPrisParAutreCompte(
  ligne: LigneImportUtilisateur,
  utilisateurCourant: Utilisateur | undefined,
  contexte: ContexteImportUtilisateur,
): boolean {
  const annuaire = contexte.personnesParProjet[ligne.projet] ?? [];
  return contexte.utilisateurs.some(
    (utilisateur) =>
      utilisateur.login !== utilisateurCourant?.login &&
      normaliser(emailDeProfil(utilisateur, ligne.projet, annuaire)) === normaliser(ligne.email),
  );
}
