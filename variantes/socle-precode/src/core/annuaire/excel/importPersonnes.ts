import type ExcelJS from 'exceljs';
import { z } from 'zod';
import { idUnique } from '@core/domain/ids';
import { cleNom, initiales, normaliser, rapprocherPersonneParIdentite } from '@core/domain/normaliser';
import { appliquerCorrespondances, detecterEntetes, type CorrespondancesColonnes } from '@core/excel/detecter';
import { creerControle, type ControleImport } from '@core/excel/controles';
import { texteCellule } from '@core/excel/lireClasseur';
import type { Personne } from '../domain/types';

/** Choix « créer une nouvelle personne » lors d'un arbitrage d'identité. */
export const NOUVELLE_PERSONNE_EXCEL = '__nouvelle__';

export const COLONNES_PERSONNES = {
  id: ['Identifiant', 'ID', 'Identifiant personne'],
  prenom: ['Prénom'],
  nom: ['Nom'],
  email: ['E-mail', 'Email', 'Adresse mail'],
  entite: ['Entité'],
  societe: ['Société'],
  fonction: ['Fonction'],
};

export function importerPersonnes(
  feuille: ExcelJS.Worksheet,
  options: {
    existantes: readonly Personne[];
    correspondances?: CorrespondancesColonnes;
    rapprochements?: Readonly<Record<string, string>>;
    idsNouveaux?: Map<string, string>;
  },
) {
  const entetes = appliquerCorrespondances(
    feuille,
    detecterEntetes(feuille, ['prenom', 'nom'], COLONNES_PERSONNES),
    ['prenom', 'nom'],
    options.correspondances,
  );
  if (!entetes.ligne || entetes.manquantes.length) throw new Error('Personnes : les colonnes Prénom et Nom sont obligatoires.');
  const controles: ControleImport[] = [];
  const personnes: Personne[] = [];
  const ids = new Set(options.existantes.map((personne) => personne.id));
  const vus = new Set<string>();
  const emails = new Set<string>();
  for (let numero = entetes.ligne + 1; numero <= feuille.rowCount; numero += 1) {
    const lire = (champ: string) => {
      const colonne = entetes.colonnes.get(champ);
      return colonne ? texteCellule(feuille.getCell(numero, colonne)) : '';
    };
    const prenom = lire('prenom');
    const nom = lire('nom');
    const idBrut = lire('id');
    const email = lire('email') || null;
    if (![prenom, nom, idBrut, email].some(Boolean)) continue;
    if (!prenom || !nom) throw new Error(`Personnes, ligne ${numero} : renseignez le prénom et le nom.`);
    if (email && !z.string().email().safeParse(email).success)
      throw new Error(`Personnes, ligne ${numero} : l’e-mail « ${email} » est invalide.`);
    const candidats = [...new Map([...options.existantes, ...personnes].map((personne) => [personne.id, personne])).values()];
    const parId = candidats.find((personne) => personne.id === idBrut);
    const identite = rapprocherPersonneParIdentite(`${prenom} ${nom}`, email, candidats);
    const cle = `Personnes:${numero}:personne`;
    const choix = options.rapprochements?.[cle];
    if (choix === '__libre__') {
      controles.push(
        creerControle(
          'personne-ignoree',
          'information',
          `La ligne « ${prenom} ${nom} » n’est pas intégrée à l’annuaire.`,
          feuille.name,
          numero,
          'nom',
          nom,
          'ignorer-ligne',
        ),
      );
      continue;
    }
    let existante = parId ?? (identite.statut === 'correspondance' ? identite.personne : null);
    if (choix && choix !== NOUVELLE_PERSONNE_EXCEL) {
      existante = candidats.find((personne) => personne.id === choix) ?? null;
      if (!existante) throw new Error(`Personnes, ligne ${numero} : le rapprochement choisi n’existe plus.`);
    } else if (choix === NOUVELLE_PERSONNE_EXCEL) existante = null;
    const divergenceId =
      parId && email && candidats.some((personne) => personne.id !== parId.id && normaliser(personne.email) === normaliser(email));
    if (!choix && (divergenceId || (!parId && (identite.statut === 'ambigu' || identite.statut === 'divergence')))) {
      controles.push({
        ...creerControle(
          'personne-identite-a-arbitrer',
          'avertissement',
          `Personnes : choisissez l’identité de « ${prenom} ${nom} », ou ignorez cette ligne.`,
          feuille.name,
          numero,
          'nom',
          nom,
          'arbitrer-identite',
        ),
        cleRapprochement: cle,
        candidats: candidats.map((personne) => ({
          id: personne.id,
          libelle: `${personne.prenom} ${personne.nom} · ${personne.email ?? personne.id}`,
        })),
      });
      continue;
    }
    const emailCle = normaliser(email);
    if (
      emailCle &&
      (emails.has(emailCle) || candidats.some((personne) => personne.id !== existante?.id && normaliser(personne.email) === emailCle))
    ) {
      throw new Error(
        `Personnes, ligne ${numero} : l’e-mail « ${email} » est déjà utilisé. Rattachez la ligne à la bonne personne ou ignorez-la.`,
      );
    }
    const cleNouvelle = idBrut || `${normaliser(prenom)}:${normaliser(nom)}:${emailCle}`;
    let id = existante?.id ?? idBrut;
    if (!id) {
      id = options.idsNouveaux?.get(cleNouvelle) ?? idUnique('p', ids);
      options.idsNouveaux?.set(cleNouvelle, id);
    }
    if (vus.has(id)) throw new Error(`Personnes, ligne ${numero} : l’identifiant « ${id} » est présent plusieurs fois.`);
    ids.add(id);
    vus.add(id);
    if (emailCle) emails.add(emailCle);
    const inverse = existante && cleNom(`${prenom} ${nom}`) === cleNom(`${existante.nom} ${existante.prenom}`);
    const prenomRetenu = existante && inverse ? existante.prenom : prenom;
    const nomRetenu = existante && inverse ? existante.nom : nom;
    personnes.push({
      id,
      prenom: prenomRetenu,
      nom: nomRetenu,
      initiales: initiales(prenomRetenu, nomRetenu),
      couleur: existante?.couleur ?? '#4F46E5',
      email: email ?? existante?.email ?? null,
      entite: lire('entite') || existante?.entite || null,
      societe: lire('societe') || existante?.societe || null,
      fonction: lire('fonction') || existante?.fonction || null,
      alias: [
        ...new Set([
          ...(existante?.alias ?? []),
          ...(existante ? [`${existante.prenom} ${existante.nom}`] : []),
          ...(idBrut ? [idBrut] : []),
          `${prenom} ${nom}`,
        ]),
      ],
    });
  }
  return { personnes, entetes, controles };
}
