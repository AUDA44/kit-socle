import { creerPersonnesImportees, type IntentionCreationPersonne } from '@core/annuaire/data/actions';
import type { Personne } from '@core/annuaire/domain/types';
import { hacherMotDePasse, genererMotDePasseTemporaire, type Empreinte } from '@core/auth/crypto';
import { idAleatoire, idUnique } from '@core/domain/ids';
import { normaliser } from '@core/domain/normaliser';
import type { ProfilUtilisateur, Projet, Utilisateur } from '@core/domain/types';
import { ROLE_PAR_DEFAUT } from '@core/auth/domain/comptes';
import { Depot } from '@core/storage/repository';
import { Instantanes } from '@core/storage/snapshots';
import { ErreurStockage } from '@core/storage/errors';
import { projetsSansAdministrateur } from '../domain/administrateurs';
import { emailDeProfil, profilVide } from '../domain/profils';
import type {
  ContexteImportUtilisateur,
  LignePlanImportUtilisateur,
  PlanImportUtilisateurs,
  ProjetImportUtilisateur,
} from '../domain/importMasse';

export interface ContexteChargeImportUtilisateurs {
  contexte: ContexteImportUtilisateur;
  depotsParProjet: ReadonlyMap<string, Depot>;
  versionsAnnuaire: Readonly<Record<string, number>>;
  versionComptes: number;
}

export interface SecretTemporaireUtilisateur {
  login: string;
  motDePasse: string;
}

export interface ResultatImportUtilisateurs {
  comptesCrees: number;
  comptesMisAJour: number;
  comptesExistants: number;
  personnesLiees: number;
  personnesCreees: number;
  lignesRejetees: number;
  droitsProposes: number;
  secretsTemporaires: SecretTemporaireUtilisateur[];
  avertissement: string | null;
}

export class ImportUtilisateursPartielError extends ErreurStockage {
  constructor(
    message: string,
    readonly personnesCreees: number,
  ) {
    super(message);
    this.name = 'ImportUtilisateursPartielError';
  }
}

export class ApercuImportPerimeError extends ErreurStockage {
  constructor(fichier: string) {
    super(`${fichier} a changé depuis l’aperçu. Rechargez les données et vérifiez à nouveau les différences avant de confirmer.`);
    this.name = 'ApercuImportPerimeError';
  }
}

function nouveauDepotProjet(depot: Depot, projet: Projet): Depot {
  return projet.dossier === depot.dossierProjet
    ? depot
    : new Depot({ adapter: depot.adapter, dossierProjet: projet.dossier, identite: depot.identite });
}

/** Charge une version fraîche des comptes, annuaires et référentiels des projets actifs du lot. */
export async function chargerContexteImportUtilisateurs(
  depot: Depot,
  projets: readonly Projet[],
): Promise<ContexteChargeImportUtilisateurs> {
  const comptes = await depot.load('users', { recharger: true });
  const journal = await depot.journal('users').lire();
  if (journal.invalides)
    throw new ErreurStockage(
      'Le journal des comptes est illisible. Impossible de vérifier les identifiants supprimés ; restaurez une copie valide du journal avant de créer des comptes.',
    );
  const identifiantsSupprimes = [...new Set(journal.lignes.filter((ligne) => ligne.action === 'delete').map((ligne) => ligne.id))];
  const depotsParProjet = new Map<string, Depot>();
  const personnesParProjet: Record<string, readonly Personne[]> = {};
  const projetsImport: ProjetImportUtilisateur[] = [];
  const versionsAnnuaire: Record<string, number> = {};

  for (const projet of projets.filter((item) => item.actif)) {
    const depotProjet = nouveauDepotProjet(depot, projet);
    depotsParProjet.set(projet.code, depotProjet);
    const annuaire = await depotProjet.load('personnes', { recharger: true });
    personnesParProjet[projet.code] = annuaire.records;
    versionsAnnuaire[projet.code] = annuaire.version;
    projetsImport.push({ code: projet.code, actif: projet.actif });
  }

  return {
    contexte: { utilisateurs: comptes.records, projets: projetsImport, personnesParProjet, identifiantsSupprimes },
    depotsParProjet,
    versionsAnnuaire,
    versionComptes: comptes.version,
  };
}

function cleLigne(ligne: LignePlanImportUtilisateur): string {
  return `${ligne.ligne.numero}:${ligne.ligne.projet}`;
}

function profilCourant(utilisateur: Utilisateur, projet: string, personnes: readonly Personne[]): ProfilUtilisateur {
  const profil = utilisateur.profilsProjet?.[projet];
  if (profil) return profil;
  return {
    ...profilVide(),
    personneId: Object.keys(utilisateur.profilsProjet ?? {}).length === 0 ? utilisateur.personneId : null,
    email: emailDeProfil(utilisateur, projet, personnes),
  };
}

function valeursProfil(ligne: LignePlanImportUtilisateur, profil: ProfilUtilisateur, personneId: string | null): ProfilUtilisateur {
  return {
    ...profil,
    personneId: ligne.modifierRattachement ? personneId : profil.personneId,
    email: ligne.ligne.email.trim() || profil.email,
  };
}

function produireSecretUnique(vus: Set<string>): string {
  for (let essai = 0; essai < 1000; essai += 1) {
    const secret = genererMotDePasseTemporaire();
    if (!vus.has(secret)) {
      vus.add(secret);
      return secret;
    }
  }
  throw new Error('Impossible de produire des mots de passe temporaires tous distincts.');
}

async function calculerEmpreintes(
  nouveauxLogins: readonly string[],
  hacher: (motDePasse: string) => Promise<Empreinte>,
): Promise<{ secrets: SecretTemporaireUtilisateur[]; empreintes: ReadonlyMap<string, Empreinte> }> {
  const secretsVus = new Set<string>();
  const secrets = nouveauxLogins.map((login) => ({ login, motDePasse: produireSecretUnique(secretsVus) }));
  const empreintes = await Promise.all(secrets.map(async (secret) => [secret.login, await hacher(secret.motDePasse)] as const));
  return { secrets, empreintes: new Map(empreintes) };
}

function regrouperParCompte(lignes: readonly LignePlanImportUtilisateur[]): Map<string, LignePlanImportUtilisateur[]> {
  const groupes = new Map<string, LignePlanImportUtilisateur[]>();
  for (const ligne of lignes) {
    const login = ligne.ligne.identifiant;
    groupes.set(login, [...(groupes.get(login) ?? []), ligne]);
  }
  return groupes;
}

function verifierVersions(
  initial: ContexteChargeImportUtilisateurs,
  actuel: ContexteChargeImportUtilisateurs,
  projetsConcernes: readonly string[],
): void {
  if (initial.versionComptes !== actuel.versionComptes) throw new ApercuImportPerimeError('_admin/users.json');
  for (const code of projetsConcernes) {
    if (initial.versionsAnnuaire[code] !== actuel.versionsAnnuaire[code]) {
      throw new ApercuImportPerimeError(`personnes.json de ${code}`);
    }
  }
}

function construireNouveauCompte(
  login: string,
  lignes: readonly LignePlanImportUtilisateur[],
  personnesCreees: Readonly<Record<string, string>>,
  projetsParCode: ReadonlyMap<string, ProjetImportUtilisateur>,
  empreinte: Empreinte,
): Utilisateur {
  const premiere = lignes[0];
  if (!premiere) throw new Error(`Aucune ligne valide pour le compte ${login}.`);
  const profilsProjet: Record<string, ProfilUtilisateur> = {};
  const roles: Utilisateur['roles'] = {};
  for (const ligne of lignes) {
    const code = ligne.ligne.projet;
    if (!projetsParCode.has(code)) throw new Error(`Le projet ${code} n’est plus disponible.`);
    const personneId = personnesCreees[cleLigne(ligne)] ?? ligne.candidatPersonneId;
    profilsProjet[code] = valeursProfil(ligne, profilVide(), personneId);
    roles[code] = ligne.ligne.role ?? ROLE_PAR_DEFAUT;
  }
  const nom = premiere.ligne.nomAffichage.trim() || `${premiere.ligne.prenom.trim()} ${premiere.ligne.nom.trim()}`;
  return {
    login,
    nom,
    personneId: null,
    profilsProjet,
    actif: true,
    ...empreinte,
    versionAuthentification: idAleatoire('auth'),
    doitChangerMotDePasse: true,
    roles,
    derniereConnexion: null,
  };
}

function mettreAJourCompte(
  utilisateur: Utilisateur,
  lignes: readonly LignePlanImportUtilisateur[],
  personnesCreees: Readonly<Record<string, string>>,
  contexte: ContexteImportUtilisateur,
  projetsParCode: ReadonlyMap<string, ProjetImportUtilisateur>,
): Utilisateur {
  const profilsProjet = { ...(utilisateur.profilsProjet ?? {}) };
  const roles = { ...utilisateur.roles };
  let nom = utilisateur.nom;
  for (const ligne of lignes) {
    if (ligne.ligne.nomAffichage.trim()) nom = ligne.ligne.nomAffichage.trim();
    const projet = ligne.ligne.projet;
    if (!projetsParCode.has(projet)) throw new Error(`Le projet ${projet} n’est plus disponible.`);
    const personnes = contexte.personnesParProjet[projet] ?? [];
    const courant = profilCourant(utilisateur, projet, personnes);
    const personneId = personnesCreees[cleLigne(ligne)] ?? ligne.candidatPersonneId;
    profilsProjet[projet] = valeursProfil(ligne, courant, personneId);
    if (ligne.ligne.role) roles[projet] = ligne.ligne.role;
  }
  return { ...utilisateur, nom, personneId: utilisateur.personneId, profilsProjet, roles };
}

/**
 * Écrit d’abord les annuaires concernés, puis les comptes globaux. Les mots de passe temporaires ne quittent
 * jamais la mémoire d’exécution et ne sont renvoyés qu’après vérification de l’écriture de users.json.
 */
export async function appliquerImportUtilisateursEnMasse(
  depot: Depot,
  projets: readonly Projet[],
  contexteCharge: ContexteChargeImportUtilisateurs,
  plan: PlanImportUtilisateurs,
  options: { hacher?: (motDePasse: string) => Promise<Empreinte> } = {},
): Promise<ResultatImportUtilisateurs> {
  const lignesValides = plan.lignes.filter(
    (ligne) => ligne.statut === 'creation' || (ligne.statut === 'mise-a-jour' && (ligne.changements.length > 0 || ligne.creerPersonne)),
  );
  if (lignesValides.length === 0) throw new Error('Aucune ligne valide à appliquer. Corrigez les erreurs ou annulez l’import.');
  const codesConcernes = [...new Set(lignesValides.map((ligne) => ligne.ligne.projet))];
  const projetParCode = new Map(projets.map((projet) => [projet.code, projet]));
  const contexteActuel = await chargerContexteImportUtilisateurs(depot, projets);
  verifierVersions(contexteCharge, contexteActuel, codesConcernes);

  const comptesAcreer = regrouperParCompte(lignesValides.filter((ligne) => ligne.statut === 'creation'));
  const comptesAMettreAJour = regrouperParCompte(lignesValides.filter((ligne) => ligne.statut === 'mise-a-jour'));
  const { secrets: secretsTemporaires, empreintes } = await calculerEmpreintes(
    [...comptesAcreer.keys()],
    options.hacher ?? hacherMotDePasse,
  );
  const personnesParProjetCreees: Record<string, string> = {};
  const personnesDemandeeParProjet = new Map<string, IntentionCreationPersonne[]>();
  const idsPersonnes = new Set(
    Object.values(contexteCharge.contexte.personnesParProjet).flatMap((personnes) => personnes.map((personne) => personne.id)),
  );
  for (const ligne of lignesValides.filter((item) => item.creerPersonne)) {
    const code = ligne.ligne.projet;
    const id = idUnique('p', idsPersonnes);
    idsPersonnes.add(id);
    const intentions = personnesDemandeeParProjet.get(code) ?? [];
    intentions.push({
      cle: cleLigne(ligne),
      id,
      prenom: ligne.ligne.prenom,
      nom: ligne.ligne.nom,
      email: ligne.ligne.email.trim() || null,
      distincte: ligne.creationDistincte,
    });
    personnesDemandeeParProjet.set(code, intentions);
  }

  for (const code of codesConcernes) {
    const projet = projetParCode.get(code);
    const depotProjet = contexteCharge.depotsParProjet.get(code);
    if (!projet || !depotProjet) throw new Error(`Le projet ${code} n’est plus accessible.`);
    await new Instantanes(depotProjet).creer('avant-import');
  }

  let nombrePersonnesCreees = 0;
  let nouveauxComptes: Utilisateur[] = [];
  try {
    for (const [code, intentions] of personnesDemandeeParProjet) {
      const depotProjet = contexteCharge.depotsParProjet.get(code);
      if (!depotProjet) throw new Error(`Le projet ${code} n’est plus accessible.`);
      const resultat = await creerPersonnesImportees(depotProjet, intentions);
      Object.assign(personnesParProjetCreees, resultat.personnesParCle);
      nombrePersonnesCreees += resultat.nombreCree;
    }

    nouveauxComptes = [...comptesAcreer.entries()].map(([login, lignes]) => {
      const empreinte = empreintes.get(login);
      if (!empreinte) throw new Error(`L’empreinte temporaire du compte ${login} est absente.`);
      return construireNouveauCompte(
        login,
        lignes,
        personnesParProjetCreees,
        new Map(contexteCharge.contexte.projets.map((projet) => [projet.code, projet])),
        empreinte,
      );
    });

    const resultatMutation = await depot.mutate(
      'users',
      (fichier) => {
        if (fichier.version !== contexteCharge.versionComptes) throw new ApercuImportPerimeError('_admin/users.json');
        const existants = new Map(fichier.records.map((utilisateur) => [utilisateur.login, utilisateur]));
        for (const utilisateur of nouveauxComptes) {
          if (existants.has(utilisateur.login)) {
            throw new Error(`Le compte ${utilisateur.login} est apparu depuis l’aperçu ; aucun compte n’a été écrasé. Rechargez l’import.`);
          }
        }
        for (const login of comptesAMettreAJour.keys()) {
          if (!existants.has(login)) {
            throw new Error(`Le compte ${login} n’existe plus ; rechargez l’aperçu avant de confirmer.`);
          }
        }
        let records = [...fichier.records, ...nouveauxComptes];
        records = records.map((utilisateur) => {
          const lignes = comptesAMettreAJour.get(utilisateur.login);
          if (!lignes) return utilisateur;
          return mettreAJourCompte(
            utilisateur,
            lignes,
            personnesParProjetCreees,
            contexteCharge.contexte,
            new Map(contexteCharge.contexte.projets.map((projet) => [projet.code, projet])),
          );
        });

        for (const ligne of lignesValides) {
          const profil = records.find((utilisateur) => utilisateur.login === ligne.ligne.identifiant)?.profilsProjet?.[ligne.ligne.projet];
          const email = normaliser(profil?.email);
          if (!email) continue;
          const annuaire = contexteCharge.contexte.personnesParProjet[ligne.ligne.projet] ?? [];
          if (
            records.some(
              (utilisateur) =>
                utilisateur.login !== ligne.ligne.identifiant &&
                normaliser(emailDeProfil(utilisateur, ligne.ligne.projet, annuaire)) === email,
            )
          ) {
            throw new Error(`L’adresse e-mail de ${ligne.ligne.identifiant} est devenue conflictuelle sur ${ligne.ligne.projet}.`);
          }
        }
        const projetsSansAdmin = projetsSansAdministrateur(
          fichier.records,
          records,
          projets.filter((projet) => projet.actif).map((projet) => projet.code),
        );
        if (projetsSansAdmin.length > 0) {
          throw new Error(`L’import retirerait le dernier administrateur actif de ${projetsSansAdmin.join(', ')}.`);
        }
        return { ...fichier, records };
      },
      { motif: 'Import en masse de comptes utilisateurs' },
    );

    if (!resultatMutation.ecrit && nouveauxComptes.length > 0) {
      throw new Error('Aucun nouveau compte n’a été écrit ; rechargez l’aperçu et vérifiez les comptes existants.');
    }
    return {
      comptesCrees: nouveauxComptes.length,
      comptesMisAJour: plan.comptesMisAJour,
      comptesExistants: plan.comptesExistants,
      personnesLiees: plan.personnesLiees,
      personnesCreees: nombrePersonnesCreees,
      lignesRejetees: plan.lignesRejetees,
      droitsProposes: plan.droitsProposes,
      secretsTemporaires,
      avertissement: null,
    };
  } catch (erreur) {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    if (nouveauxComptes.length > 0) {
      try {
        const relu = await depot.load('users', { recharger: true });
        const comptesPersistes = relu.records;
        const tousPersistes = nouveauxComptes.every((utilisateur) => {
          const actuel = comptesPersistes.find((compte) => compte.login === utilisateur.login);
          return actuel !== undefined && actuel.hash === utilisateur.hash && actuel.sel === utilisateur.sel;
        });
        if (tousPersistes) {
          return {
            comptesCrees: nouveauxComptes.length,
            comptesMisAJour: plan.comptesMisAJour,
            comptesExistants: plan.comptesExistants,
            personnesLiees: plan.personnesLiees,
            personnesCreees: nombrePersonnesCreees,
            lignesRejetees: plan.lignesRejetees,
            droitsProposes: plan.droitsProposes,
            secretsTemporaires,
            avertissement: `Les comptes et leurs mots de passe ont été enregistrés, mais une étape de journalisation a échoué : ${message}`,
          };
        }
      } catch {
        // L’erreur initiale reste prioritaire ; elle est explicitée ci-dessous.
      }
    }
    throw new ImportUtilisateursPartielError(
      `${message}${
        nombrePersonnesCreees > 0
          ? ` ${nombrePersonnesCreees} personne(s) ont été écrites dans l’annuaire avant l’échec. Relancez le même import : les comptes ne seront pas doublés.`
          : ''
      }`,
      nombrePersonnesCreees,
    );
  }
}
