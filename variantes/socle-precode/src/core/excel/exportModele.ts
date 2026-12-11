import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export interface LigneExportModele {
  cle: string;
  ligneOriginale?: number;
  alias?: readonly string[];
  valeurs: Readonly<Record<number, unknown>>;
}

export interface OngletExportModele {
  nom: string;
  ligneEntetes: number;
  colonneCle: number;
  colonnesSaisie: readonly number[];
  grille?: { codeAbsence: string };
  lignes: readonly LigneExportModele[];
}

export interface RapportOngletExportModele {
  onglet: string;
  reecrites: number;
  ajoutees: number;
  videes: number;
}

export interface ResultatExportModele {
  octets: Uint8Array;
  nomFichier: string;
  rapport: readonly RapportOngletExportModele[];
}

interface LigneXml {
  numero: number;
  xml: string;
}

const REGEX_CELLULE = /<(?:[A-Za-z_][\w.-]*:)?c\b[^>]*?\/>|<(?:[A-Za-z_][\w.-]*:)?c\b[^>]*?>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?c>/g;
const REGEX_LIGNE = /<(?:[A-Za-z_][\w.-]*:)?row\b[^>]*(?:\/>|>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?row>)/g;

function lireAttribut(xml: string, nom: string): string | null {
  const resultat = new RegExp(`(?:^|\\s)${nom}=(["'])(.*?)\\1`).exec(xml);
  return resultat?.[2] ?? null;
}

function remplacerAttribut(xml: string, nom: string, valeur: string): string {
  const motif = new RegExp(`(\\s${nom}=)(["'])(.*?)\\2`);
  if (motif.test(xml)) return xml.replace(motif, `$1"${valeur.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
  return xml.replace(/\s*\/?>$/, (fin) => ` ${nom}="${valeur}"${fin}`);
}

function decoderXml(texte: string): string {
  return texte.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entite, code: string) => {
    if (code === 'amp') return '&';
    if (code === 'lt') return '<';
    if (code === 'gt') return '>';
    if (code === 'quot') return '"';
    if (code === 'apos') return "'";
    const valeur = code.startsWith('#x') ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
    return Number.isFinite(valeur) ? String.fromCodePoint(valeur) : entite;
  });
}

function encoderXml(texte: string): string {
  if (
    [...texte].some((c) => {
      const n = c.charCodeAt(0);
      return n < 0x20 && n !== 0x09 && n !== 0x0a && n !== 0x0d;
    })
  ) {
    throw new Error('Une valeur contient un caractère interdit dans un fichier Excel.');
  }
  return texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function numeroColonne(reference: string): number {
  const lettres = /^([A-Z]+)/i.exec(reference)?.[1];
  if (!lettres) throw new Error(`Référence de cellule invalide : ${reference}.`);
  return [...lettres.toUpperCase()].reduce((total, lettre) => total * 26 + lettre.charCodeAt(0) - 64, 0);
}

function lettresColonne(numero: number): string {
  let reste = numero;
  let resultat = '';
  while (reste > 0) {
    reste -= 1;
    resultat = String.fromCharCode(65 + (reste % 26)) + resultat;
    reste = Math.floor(reste / 26);
  }
  return resultat;
}

function ligneDepuisReference(reference: string): number {
  const ligne = /\$?\d+$/.exec(reference)?.[0];
  return ligne ? Number(ligne.replace('$', '')) : 0;
}

function referenceCellule(cellule: string): string {
  return lireAttribut(cellule.slice(0, cellule.indexOf('>') + 1), 'r') ?? '';
}

function valeurCellule(cellule: string, chainesPartagees: readonly string[]): string {
  const type = lireAttribut(cellule.slice(0, cellule.indexOf('>') + 1), 't');
  if (type === 'inlineStr') {
    return [...cellule.matchAll(/<(?:[A-Za-z_][\w.-]*:)?t\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?t>/g)]
      .map((match) => decoderXml(match[1] ?? ''))
      .join('');
  }

  const valeur = /<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?v>/.exec(cellule)?.[1] ?? '';
  if (type === 's') return chainesPartagees[Number(valeur)] ?? '';
  return decoderXml(valeur);
}

function normaliserCle(valeur: string): string {
  return valeur
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('fr');
}

function lireChainePartagee(xml: string | undefined): string[] {
  if (!xml) return [];
  return [...xml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?si\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?si>/g)].map((item) =>
    [...(item[1] ?? '').matchAll(/<(?:[A-Za-z_][\w.-]*:)?t\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?t>/g)]
      .map((texte) => decoderXml(texte[1] ?? ''))
      .join(''),
  );
}

function celluleParColonne(ligne: string): Map<number, string> {
  return new Map(
    [...ligne.matchAll(REGEX_CELLULE)].map((match) => {
      const xml = match[0];
      return [numeroColonne(referenceCellule(xml)), xml];
    }),
  );
}

function lireLignes(xml: string): LigneXml[] {
  return [...xml.matchAll(REGEX_LIGNE)].map((match) => {
    const ligne = match[0];
    const numero = Number(lireAttribut(ligne.slice(0, ligne.indexOf('>') + 1), 'r'));
    if (!Number.isInteger(numero) || numero < 1) throw new Error('Le modèle contient une ligne Excel sans numéro valide.');
    return { numero, xml: ligne };
  });
}

function remplacerContenuCellule(cellule: string, contenu: string, type?: string): string {
  const balise = /^<(?:[A-Za-z_][\w.-]*:)?c\b[^>]*\/?>/.exec(cellule)?.[0];
  if (!balise) throw new Error('Le modèle contient une cellule Excel illisible.');
  let attributs = balise.replace(/\s*\/?>$/, '');
  attributs = attributs.replace(/\s+t=(["']).*?\1/, '');
  if (type) attributs += ` t="${type}"`;
  return `${attributs}>${contenu}</c>`;
}

function viderCacheFormule(cellule: string): string {
  return cellule
    .replace(/<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?v>/g, '<v></v>')
    .replace(/<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*\/>/g, '<v></v>');
}

function celluleAvecValeur(cellule: string, reference: string, valeur: unknown): string {
  if (valeur === null || valeur === undefined || valeur === '') {
    return remplacerContenuCellule(cellule, '');
  }
  if (valeur instanceof Date || (typeof valeur === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valeur))) {
    const date =
      valeur instanceof Date
        ? Date.UTC(valeur.getUTCFullYear(), valeur.getUTCMonth(), valeur.getUTCDate())
        : Date.parse(`${valeur}T00:00:00Z`);
    if (!Number.isFinite(date)) throw new Error(`Date invalide pour la cellule ${reference}.`);
    const serie = (date - Date.UTC(1899, 11, 30)) / 86_400_000;
    return remplacerContenuCellule(cellule, `<v>${serie}</v>`);
  }
  if (typeof valeur === 'string') {
    const contenu = encoderXml(valeur);
    const preservationEspaces = /^\s|\s$/.test(valeur) || /[\r\n]/.test(valeur);
    return remplacerContenuCellule(cellule, `<is><t${preservationEspaces ? ' xml:space="preserve"' : ''}>${contenu}</t></is>`, 'inlineStr');
  }
  if (typeof valeur === 'boolean') return remplacerContenuCellule(cellule, `<v>${valeur ? 1 : 0}</v>`, 'b');
  if (typeof valeur === 'number' && Number.isFinite(valeur)) {
    return remplacerContenuCellule(cellule, `<v>${valeur}</v>`);
  }
  throw new Error(`Type de valeur non pris en charge pour la cellule ${reference}.`);
}

function decalageFormule(formule: string, decalage: number): string {
  if (!decalage) return formule;
  return formule.replace(/("(?:[^"]|"")*"|'(?:[^']|'')*'|\$?[A-Z]{1,3}\$?\d+)/gi, (partie) => {
    if (partie.startsWith('"') || partie.startsWith("'")) return partie;
    const reference = /^(\$?)([A-Z]{1,3})(\$?)(\d+)$/i.exec(partie);
    if (!reference || reference[3] === '$') return partie;
    return `${reference[1]}${reference[2]}${reference[3]}${Number(reference[4]) + decalage}`;
  });
}

function deplacerReferenceCellule(cellule: string, delta: number): string {
  const ref = lireAttribut(cellule.slice(0, cellule.indexOf('>') + 1), 'r');
  if (!ref) return cellule;
  return cellule.replace(/(\sr=)(["'])(.*?)\2/, (_tout, prefixe: string, guillemet: string, valeur: string) => {
    const reference = /^(\$?[A-Z]+)(\$?)(\d+)$/i.exec(valeur);
    if (!reference) return `${prefixe}${guillemet}${valeur}${guillemet}`;
    return `${prefixe}${guillemet}${reference[1]}${reference[2]}${Number(reference[3]) + delta}${guillemet}`;
  });
}

function formulesPartagees(lignes: readonly LigneXml[]): Map<string, { formule: string; ligne: number }> {
  const resultat = new Map<string, { formule: string; ligne: number }>();
  for (const ligne of lignes) {
    for (const match of ligne.xml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?f\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?f>/g)) {
      if (lireAttribut(`<f${match[1]}>`, 't') !== 'shared') continue;
      const si = lireAttribut(`<f${match[1]}>`, 'si');
      if (si !== null && match[2]) resultat.set(si, { formule: match[2], ligne: ligne.numero });
    }
  }
  return resultat;
}

function clonerLigne(ligne: LigneXml, numero: number, formules: ReadonlyMap<string, { formule: string; ligne: number }>): string {
  const delta = numero - ligne.numero;
  return ligne.xml
    .replace(REGEX_CELLULE, (cellule) => {
      const deplacee = deplacerReferenceCellule(cellule, delta);
      return deplacee.replace(
        /<(?:[A-Za-z_][\w.-]*:)?f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?f>)/g,
        (_tout, attributs: string, contenu: string | undefined) => {
          const balise = `<f${attributs}>`;
          const partage = lireAttribut(balise, 't') === 'shared';
          const si = lireAttribut(balise, 'si');
          const source = contenu || (partage && si ? formules.get(si)?.formule : '');
          if (partage && !source) throw new Error('Le modèle contient une formule partagée sans formule de référence.');
          const formule = decalageFormule(source ?? '', partage && si ? numero - (formules.get(si)?.ligne ?? ligne.numero) : delta);
          const attributsConserves = attributs.replace(/\s(?:t|si|ref)=(["']).*?\1/g, '');
          return `<f${attributsConserves}>${formule}</f>`;
        },
      );
    })
    .replace(/(<(?:[A-Za-z_][\w.-]*:)?row\b[^>]*\sr=)(["'])\d+\2/, `$1"${numero}"`);
}

function patcherLigne(
  xml: string,
  numero: number,
  colonneCle: number,
  colonnesSaisie: ReadonlySet<number>,
  colonnesCalculees: ReadonlySet<number>,
  valeurs: Readonly<Record<number, unknown>> | null,
  stylesParColonne: ReadonlyMap<number, string>,
  chainesPartagees: readonly string[],
  codeAbsence?: string,
): string {
  const ouverture = /^<(?:[A-Za-z_][\w.-]*:)?row\b[^>]*>?/.exec(xml)?.[0];
  if (!ouverture) throw new Error('Le modèle contient une ligne Excel illisible.');
  const fermeture = /<\/(?:[A-Za-z_][\w.-]*:)?row>$/.exec(xml)?.[0] ?? '';
  const contenu = xml.slice(ouverture.length, fermeture ? -fermeture.length : undefined);
  const cellules = celluleParColonne(xml);
  for (const colonne of colonnesCalculees) {
    const cellule = cellules.get(colonne);
    if (cellule) cellules.set(colonne, viderCacheFormule(cellule));
  }
  for (const colonne of colonnesSaisie) {
    const reference = `${lettresColonne(colonne)}${numero}`;
    const existante = cellules.get(colonne);
    if (codeAbsence && !Object.prototype.hasOwnProperty.call(valeurs ?? {}, colonne)) {
      if (existante && normaliserCle(valeurCellule(existante, chainesPartagees)) === normaliserCle(codeAbsence)) {
        cellules.set(colonne, celluleAvecValeur(existante, reference, null));
      }
      continue;
    }
    const cellule = existante ?? `<c r="${reference}"${stylesParColonne.get(colonne) ?? ''}/>`;
    cellules.set(colonne, celluleAvecValeur(cellule, reference, valeurs?.[colonne] ?? null));
  }
  if (codeAbsence && Object.prototype.hasOwnProperty.call(valeurs ?? {}, colonneCle)) {
    const reference = `${lettresColonne(colonneCle)}${numero}`;
    const existante = cellules.get(colonneCle) ?? `<c r="${reference}"${stylesParColonne.get(colonneCle) ?? ''}/>`;
    cellules.set(colonneCle, celluleAvecValeur(existante, reference, valeurs?.[colonneCle] ?? null));
  }
  const contenuSansCellules = contenu.replace(REGEX_CELLULE, '');
  const cases = [...cellules.entries()]
    .sort(([a], [b]) => a - b)
    .map(([colonne, cellule]) => cellule.replace(/(\sr=)(["']).*?\2/, `$1"${lettresColonne(colonne)}${numero}"`))
    .join('');
  const rang = remplacerAttribut(ouverture, 'r', String(numero));
  const baliseOuverture = rang.replace(/\s*\/>$/, '>');
  return `${baliseOuverture}${cases}${contenuSansCellules}${fermeture || '</row>'}`;
}

function plageEtendue(plage: string, ligneEntetes: number, derniereLigne: number): string {
  return plage.replace(/(\$?[A-Z]{1,3}\$?\d+):(\$?[A-Z]{1,3}\$?)(\d+)/gi, (tout, debut: string, colonneFin: string, fin: string) => {
    const ligneDebut = ligneDepuisReference(debut);
    const ligneFin = Number(fin);
    return ligneDebut <= ligneEntetes + 1 && ligneFin >= ligneEntetes && ligneFin < derniereLigne
      ? `${debut}:${colonneFin}${derniereLigne}`
      : tout;
  });
}

function cheminNormalise(chemin: string): string {
  const segments: string[] = [];
  for (const segment of chemin.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  return segments.join('/');
}

function cheminCible(base: string, cible: string): string {
  return cheminNormalise(cible.startsWith('/') ? cible : `${base}${cible}`);
}

function cheminFeuille(nom: string, archive: Readonly<Record<string, Uint8Array>>): string {
  const classeur = archive['xl/workbook.xml'];
  const relations = archive['xl/_rels/workbook.xml.rels'];
  if (!classeur || !relations) throw new Error('Le modèle Excel ne contient pas les métadonnées du classeur.');
  const xmlClasseur = strFromU8(classeur);
  const xmlRelations = strFromU8(relations);
  const feuille = [...xmlClasseur.matchAll(/<(?:[A-Za-z_][\w.-]*:)?sheet\b[^>]*\/?>/g)].find(
    (match) => decoderXml(lireAttribut(match[0], 'name') ?? '') === nom,
  )?.[0];
  if (!feuille) throw new Error(`L’onglet « ${nom} » n’existe pas dans le modèle.`);
  const id = lireAttribut(feuille, 'r:id');
  const relation = [...xmlRelations.matchAll(/<(?:[A-Za-z_][\w.-]*:)?Relationship\b[^>]*\/?>/g)].find(
    (match) => lireAttribut(match[0], 'Id') === id,
  )?.[0];
  const cible = relation ? lireAttribut(relation, 'Target') : null;
  if (!cible) throw new Error(`Le fichier XML de l’onglet « ${nom} » est introuvable.`);
  return cheminCible('xl/', cible);
}

function etendreTableaux(archive: Record<string, Uint8Array>, chemin: string, ligneEntetes: number, derniereLigne: number): void {
  const cheminRels = chemin.replace(/([^/]+)$/, '_rels/$1.rels');
  const relations = archive[cheminRels];
  if (!relations) return;
  const base = chemin.slice(0, chemin.lastIndexOf('/') + 1);
  const xml = strFromU8(relations);
  for (const relation of xml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?Relationship\b[^>]*\/?>/g)) {
    const type = lireAttribut(relation[0], 'Type') ?? '';
    const target = lireAttribut(relation[0], 'Target');
    if (!target || (type !== 'table' && !type.endsWith('/table'))) continue;
    const cible = cheminCible(base, target);
    const table = archive[cible];
    if (!table) continue;
    const contenu = strFromU8(table).replace(
      /(\b(?:ref|autoFilter)\s*=\s*["'])([^"']+)(["'])/g,
      (_tout, avant: string, plage: string, apres: string) => `${avant}${plageEtendue(plage, ligneEntetes, derniereLigne)}${apres}`,
    );
    archive[cible] = strToU8(contenu);
  }
}

function etendrePlagesFeuille(xml: string, ligneEntetes: number, derniereLigne: number): string {
  let resultat = xml.replace(
    /(<(?:[A-Za-z_][\w.-]*:)?dimension\b[^>]*\bref=["'])([^"']+)(["'])/,
    (_tout, avant: string, plage: string, apres: string) => `${avant}${plageEtendue(plage, ligneEntetes, derniereLigne)}${apres}`,
  );
  resultat = resultat.replace(
    /\b(sqref|ref)=(")([^"]+)(")/g,
    (_tout, attribut: string, guillemet: string, plage: string, fin: string) =>
      `${attribut}=${guillemet}${plage
        .split(/\s+/)
        .map((item) => plageEtendue(item, ligneEntetes, derniereLigne))
        .join(' ')}${fin}`,
  );
  resultat = resultat.replace(
    /\b(sqref|ref)=(')([^']+)(')/g,
    (_tout, attribut: string, guillemet: string, plage: string, fin: string) =>
      `${attribut}=${guillemet}${plage
        .split(/\s+/)
        .map((item) => plageEtendue(item, ligneEntetes, derniereLigne))
        .join(' ')}${fin}`,
  );
  resultat = resultat.replace(
    /(<(?:[A-Za-z_][\w.-]*:)?sqref\b[^>]*>)([^<]+)(<\/(?:[A-Za-z_][\w.-]*:)?sqref>)/g,
    (_tout, debut: string, plage: string, fin: string) =>
      `${debut}${plage
        .split(/\s+/)
        .map((item) => plageEtendue(item, ligneEntetes, derniereLigne))
        .join(' ')}${fin}`,
  );
  return resultat;
}

function etendreNomsDefinis(xml: string, nomOnglet: string, ligneEntetes: number, derniereLigne: number): string {
  const nomsOnglets = [...xml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?sheet\b[^>]*\/?>/g)].map((match) =>
    decoderXml(lireAttribut(match[0], 'name') ?? ''),
  );
  const indexOnglet = nomsOnglets.indexOf(nomOnglet);
  if (indexOnglet < 0) return xml;
  return xml.replace(
    /<(?:[A-Za-z_][\w.-]*:)?definedName\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?definedName>/g,
    (balise, attributs: string, formule: string) => {
      const localSheetId = lireAttribut(`<definedName${attributs}>`, 'localSheetId');
      const porteeLocale = localSheetId !== null && Number(localSheetId) === indexOnglet;
      const etendue = formule.replace(
        /(?:(?:'((?:[^']|'')+)'|([A-Za-z0-9_.]+))!)?(\$?[A-Z]{1,3}\$?\d+:\$?[A-Z]{1,3}\$?\d+)/gi,
        (reference, nomEntreQuotes: string | undefined, nomSimple: string | undefined, plage: string) => {
          const feuilleReferencee = nomEntreQuotes?.replace(/''/g, "'") ?? nomSimple;
          if (feuilleReferencee ? feuilleReferencee !== nomOnglet : !porteeLocale) return reference;
          const plageNouvelle = plageEtendue(plage, ligneEntetes, derniereLigne);
          return reference.replace(plage, plageNouvelle);
        },
      );
      return etendue === formule ? balise : balise.replace(formule, etendue);
    },
  );
}

function mettreAJourRecalcul(archive: Record<string, Uint8Array>): void {
  const cheminCalcChain = 'xl/calcChain.xml';
  const presente = archive[cheminCalcChain] !== undefined;
  delete archive[cheminCalcChain];
  const relations = archive['xl/_rels/workbook.xml.rels'];
  if (presente && relations) {
    archive['xl/_rels/workbook.xml.rels'] = strToU8(
      strFromU8(relations).replace(/<(?:[A-Za-z_][\w.-]*:)?Relationship\b(?=[^>]*(?:calcChain|calcchain))[^>]*\/>/gi, ''),
    );
  }
  const types = archive['[Content_Types].xml'];
  if (presente && types) {
    archive['[Content_Types].xml'] = strToU8(
      strFromU8(types).replace(/<(?:[A-Za-z_][\w.-]*:)?Override\b(?=[^>]*PartName=["']\/xl\/calcChain\.xml["'])[^>]*\/>/i, ''),
    );
  }
  const classeur = archive['xl/workbook.xml'];
  if (!classeur) throw new Error('Le modèle Excel ne contient pas workbook.xml.');
  let xml = strFromU8(classeur);
  if (/<(?:[A-Za-z_][\w.-]*:)?calcPr\b[^>]*\/>/.test(xml)) {
    xml = xml.replace(/<(?:[A-Za-z_][\w.-]*:)?calcPr\b[^>]*\/>/, (balise) => remplacerAttribut(balise, 'fullCalcOnLoad', '1'));
  } else if (/<(?:[A-Za-z_][\w.-]*:)?calcPr\b[^>]*>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?calcPr>/.test(xml)) {
    xml = xml.replace(/<(?:[A-Za-z_][\w.-]*:)?calcPr\b[^>]*>/, (balise) => remplacerAttribut(balise, 'fullCalcOnLoad', '1'));
  } else {
    xml = xml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
  }
  archive['xl/workbook.xml'] = strToU8(xml);
}

function nomFichierExport(nomOriginal: string, date: string): string {
  const nom =
    nomOriginal
      .replace(/\.xlsx?$/i, '')
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/./gsu, (c) => (c.charCodeAt(0) < 0x20 ? '_' : c))
      .trim() || 'classeur';
  return `${nom}_${date}.xlsx`;
}

export function exporterModeleExcel(options: {
  modele: Uint8Array;
  nomOriginal: string;
  date: string;
  onglets: readonly OngletExportModele[];
}): ResultatExportModele {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(options.date)) throw new Error('La date d’export doit être au format AAAA-MM-JJ.');
  const archive = unzipSync(options.modele) as Record<string, Uint8Array>;
  const chainePartagees = lireChainePartagee(archive['xl/sharedStrings.xml'] ? strFromU8(archive['xl/sharedStrings.xml']) : undefined);
  const rapport: RapportOngletExportModele[] = [];

  for (const onglet of options.onglets) {
    if (onglet.nom === 'Listes') throw new Error('L’onglet « Listes » ne peut pas être réécrit.');
    if (!Number.isInteger(onglet.ligneEntetes) || onglet.ligneEntetes < 1) {
      throw new Error(`Ligne d’en-têtes invalide pour l’onglet « ${onglet.nom} ».`);
    }
    const chemin = cheminFeuille(onglet.nom, archive);
    const donneesXml = archive[chemin];
    if (!donneesXml) throw new Error(`Le contenu XML de l’onglet « ${onglet.nom} » est introuvable.`);
    let xml = strFromU8(donneesXml);
    const lignesInitiales = lireLignes(xml);
    const parNumero = new Map(lignesInitiales.map((ligne) => [ligne.numero, ligne]));
    const debutDonnees = onglet.ligneEntetes + 1;
    const premiereLigneDonnees = parNumero.get(debutDonnees)?.xml ?? '';
    const colonnesCalculees = new Set<number>();
    for (const [colonne, cellule] of celluleParColonne(premiereLigneDonnees)) {
      if (/<(?:[A-Za-z_][\w.-]*:)?f\b/.test(cellule)) colonnesCalculees.add(colonne);
    }
    const colonnesSaisie = new Set(onglet.colonnesSaisie.filter((colonne) => !colonnesCalculees.has(colonne)));
    const stylesParColonne = new Map<number, string>();
    for (const [colonne, cellule] of celluleParColonne(premiereLigneDonnees)) {
      const style = lireAttribut(cellule.slice(0, cellule.indexOf('>') + 1), 's');
      if (style !== null) stylesParColonne.set(colonne, ` s="${style}"`);
    }

    const parCle = new Map<string, LigneExportModele>();
    const records = new Set<LigneExportModele>();
    for (const ligne of onglet.lignes) {
      if (!ligne.cle || records.has(ligne)) throw new Error(`Clé vide ou dupliquée dans l’export de l’onglet « ${onglet.nom} ».`);
      records.add(ligne);
      for (const cle of [ligne.cle, ...(ligne.alias ?? [])]) {
        const normalisee = normaliserCle(cle);
        const existante = parCle.get(normalisee);
        if (!normalisee || (existante && existante !== ligne)) {
          throw new Error(`Clé vide ou dupliquée dans l’export de l’onglet « ${onglet.nom} ».`);
        }
        parCle.set(normalisee, ligne);
      }
    }
    const utilisees = new Set<string>();
    const recordParLigne = new Map<number, LigneExportModele>();
    for (const ligne of lignesInitiales) {
      if (ligne.numero < debutDonnees) continue;
      const celluleCle = celluleParColonne(ligne.xml).get(onglet.colonneCle);
      const cle = celluleCle ? valeurCellule(celluleCle, chainePartagees).trim() : '';
      const record = parCle.get(normaliserCle(cle));
      if (cle && record) {
        if (utilisees.has(record.cle))
          throw new Error(`La clé « ${cle} » apparaît plusieurs fois dans le modèle de l’onglet « ${onglet.nom} ».`);
        utilisees.add(record.cle);
        recordParLigne.set(ligne.numero, record);
      }
    }
    for (const record of new Set(parCle.values())) {
      const numero = record.ligneOriginale;
      if (!numero || numero < debutDonnees || !parNumero.has(numero)) continue;
      const recordExistant = recordParLigne.get(numero);
      if (recordExistant && recordExistant !== record) continue;
      recordParLigne.set(numero, record);
      utilisees.add(record.cle);
    }
    const nouvelles = [...parCle.values()]
      .filter((ligne) => !utilisees.has(ligne.cle))
      .filter((ligne, index, toutes) => toutes.indexOf(ligne) === index)
      .sort((a, b) => a.cle.localeCompare(b.cle, 'fr', { numeric: true, sensitivity: 'base' }));
    let prochaineNouvelle = 0;
    let dernierNumero = Math.max(onglet.ligneEntetes, ...lignesInitiales.map((ligne) => ligne.numero));
    const lignesExistantes = lignesInitiales.filter((ligne) => ligne.numero >= debutDonnees);
    const derniereLigneDonnees =
      [...lignesExistantes].reverse().find((ligne) => {
        const celluleCle = celluleParColonne(ligne.xml).get(onglet.colonneCle);
        return celluleCle && valeurCellule(celluleCle, chainePartagees).trim() !== '';
      }) ?? lignesExistantes[0];
    if (nouvelles.length > 0 && !derniereLigneDonnees) {
      throw new Error(`Aucune ligne modèle n’est disponible pour cloner l’onglet « ${onglet.nom} ».`);
    }
    const formules = formulesPartagees(lignesInitiales);
    const lignesAjoutees: string[] = [];
    let reecrites = 0;
    let ajoutees = 0;
    let videes = 0;
    const lignesPatchees = new Map<number, string>();

    for (const ligne of lignesExistantes) {
      const cellules = celluleParColonne(ligne.xml);
      const celluleCle = cellules.get(onglet.colonneCle);
      const cle = celluleCle ? valeurCellule(celluleCle, chainePartagees).trim() : '';
      const recordParCle = cle ? parCle.get(normaliserCle(cle)) : undefined;
      const record = recordParCle ?? recordParLigne.get(ligne.numero);
      if (recordParCle && recordParLigne.has(ligne.numero) && recordParLigne.get(ligne.numero) !== recordParCle) {
        throw new Error(`La ligne ${ligne.numero} de l’onglet « ${onglet.nom} » correspond à plusieurs clés.`);
      }
      if (record) {
        utilisees.add(record.cle);
        lignesPatchees.set(
          ligne.numero,
          patcherLigne(
            ligne.xml,
            ligne.numero,
            onglet.colonneCle,
            colonnesSaisie,
            colonnesCalculees,
            record.valeurs,
            stylesParColonne,
            chainePartagees,
            onglet.grille?.codeAbsence,
          ),
        );
        reecrites += 1;
        continue;
      }
      if (cle && !parCle.has(normaliserCle(cle))) {
        lignesPatchees.set(
          ligne.numero,
          patcherLigne(
            ligne.xml,
            ligne.numero,
            onglet.colonneCle,
            colonnesSaisie,
            colonnesCalculees,
            null,
            stylesParColonne,
            chainePartagees,
            onglet.grille?.codeAbsence,
          ),
        );
        videes += 1;
        continue;
      }
      if (nouvelles[prochaineNouvelle]) {
        const recordNouveau = nouvelles[prochaineNouvelle]!;
        prochaineNouvelle += 1;
        utilisees.add(recordNouveau.cle);
        lignesPatchees.set(
          ligne.numero,
          patcherLigne(
            ligne.xml,
            ligne.numero,
            onglet.colonneCle,
            colonnesSaisie,
            colonnesCalculees,
            recordNouveau.valeurs,
            stylesParColonne,
            chainePartagees,
            onglet.grille?.codeAbsence,
          ),
        );
        ajoutees += 1;
      } else {
        lignesPatchees.set(
          ligne.numero,
          patcherLigne(
            ligne.xml,
            ligne.numero,
            onglet.colonneCle,
            colonnesSaisie,
            colonnesCalculees,
            null,
            stylesParColonne,
            chainePartagees,
            onglet.grille?.codeAbsence,
          ),
        );
      }
    }

    while (prochaineNouvelle < nouvelles.length) {
      const recordNouveau = nouvelles[prochaineNouvelle]!;
      prochaineNouvelle += 1;
      dernierNumero += 1;
      const ligneClonee = clonerLigne(derniereLigneDonnees!, dernierNumero, formules);
      lignesAjoutees.push(
        patcherLigne(
          ligneClonee,
          dernierNumero,
          onglet.colonneCle,
          colonnesSaisie,
          colonnesCalculees,
          recordNouveau.valeurs,
          stylesParColonne,
          chainePartagees,
          onglet.grille?.codeAbsence,
        ),
      );
      ajoutees += 1;
    }

    const remplacement = new Map(lignesPatchees);
    xml = xml.replace(/<(?:[A-Za-z_][\w.-]*:)?sheetData\b[^>]*>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?sheetData>/, (sheetData) => {
      const inner = sheetData.replace(REGEX_LIGNE, (ligne) => {
        const numero = Number(lireAttribut(ligne.slice(0, ligne.indexOf('>') + 1), 'r'));
        return remplacement.get(numero) ?? ligne;
      });
      return lignesAjoutees.length
        ? inner.replace(/<\/(?:[A-Za-z_][\w.-]*:)?sheetData>$/, `${lignesAjoutees.join('')}</sheetData>`)
        : inner;
    });
    if (lignesAjoutees.length > 0) {
      xml = etendrePlagesFeuille(xml, onglet.ligneEntetes, dernierNumero);
      etendreTableaux(archive, chemin, onglet.ligneEntetes, dernierNumero);
      const classeur = archive['xl/workbook.xml'];
      if (!classeur) throw new Error('Le modèle Excel ne contient pas workbook.xml.');
      archive['xl/workbook.xml'] = strToU8(etendreNomsDefinis(strFromU8(classeur), onglet.nom, onglet.ligneEntetes, dernierNumero));
    }
    archive[chemin] = strToU8(xml);
    rapport.push({ onglet: onglet.nom, reecrites, ajoutees, videes });
  }

  mettreAJourRecalcul(archive);
  return {
    octets: zipSync(archive, { level: 6 }),
    nomFichier: nomFichierExport(options.nomOriginal, options.date),
    rapport,
  };
}
