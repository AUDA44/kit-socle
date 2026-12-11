import ExcelJS from 'exceljs';

export type ValeurExportVue = string | number | boolean | Date | null;

export interface TableauExportVue {
  nomOnglet: string;
  entetes: readonly string[];
  lignes: readonly (readonly ValeurExportVue[])[];
}

function validerTableau(tableau: TableauExportVue): void {
  if (tableau.entetes.length === 0) throw new Error('Le tableau à exporter ne contient aucune colonne.');
  if (tableau.lignes.some((ligne) => ligne.length !== tableau.entetes.length)) {
    throw new Error('Le tableau à exporter contient des lignes dont le nombre de colonnes est incorrect.');
  }
}

function texteCsv(valeur: ValeurExportVue): string {
  if (valeur === null) return '';
  if (valeur instanceof Date) {
    if (Number.isNaN(valeur.getTime())) throw new Error('Le tableau à exporter contient une date invalide.');
    return new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC' }).format(valeur);
  }
  if (typeof valeur === 'number') {
    if (!Number.isFinite(valeur)) throw new Error('Le tableau à exporter contient un nombre invalide.');
    return new Intl.NumberFormat('fr-FR').format(valeur);
  }
  if (typeof valeur === 'boolean') return valeur ? 'Oui' : 'Non';
  return valeur;
}

function echapperCsv(valeur: string): string {
  return /[;"\r\n]/.test(valeur) ? `"${valeur.replaceAll('"', '""')}"` : valeur;
}

export function creerCsvVue(tableau: TableauExportVue): string {
  validerTableau(tableau);
  const lignes = [tableau.entetes, ...tableau.lignes];
  return `\uFEFF${lignes.map((ligne) => ligne.map((cellule) => echapperCsv(texteCsv(cellule))).join(';')).join('\r\n')}`;
}

function nomOngletValide(nom: string): string {
  const nettoye = nom
    .replace(/[[\]:*?/\\]/g, ' ')
    .trim()
    .slice(0, 31);
  if (!nettoye) throw new Error('Le nom de l’onglet Excel est vide ou invalide.');
  return nettoye;
}

export function creerClasseurVue(tableau: TableauExportVue): ExcelJS.Workbook {
  validerTableau(tableau);
  const classeur = new ExcelJS.Workbook();
  const feuille = classeur.addWorksheet(nomOngletValide(tableau.nomOnglet));
  feuille.addRow([...tableau.entetes]);
  for (const ligne of tableau.lignes) feuille.addRow([...ligne]);
  feuille.getRow(1).font = { bold: true };
  feuille.views = [{ state: 'frozen', ySplit: 1 }];
  feuille.columns = tableau.entetes.map((entete) => ({
    width: Math.max(14, Math.min(42, entete.length + 3)),
  }));
  return classeur;
}

export async function creerXlsxVue(tableau: TableauExportVue): Promise<ArrayBuffer> {
  const classeur = creerClasseurVue(tableau);
  const resultat = await classeur.xlsx.writeBuffer();
  const tampon = new ArrayBuffer(resultat.byteLength);
  new Uint8Array(tampon).set(new Uint8Array(resultat));
  return tampon;
}
