import ExcelJS from 'exceljs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export type ValeurCellule = string | number | boolean | Date | null;

function sansDecorationsPourLecture(donnees: Uint8Array): Uint8Array {
  const archive = unzipSync(donnees);
  const chemins = Object.keys(archive);
  const contientDecorations = chemins.some((chemin) =>
    /^xl\/(?:drawings\/(?:drawing\d+\.xml|commentsDrawing\d+\.vml)|comments(?:\/comment\d+\.xml|\d+\.xml))$/.test(chemin),
  );
  if (!contientDecorations) return donnees;

  for (const chemin of chemins) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(chemin)) {
      const contenu = archive[chemin];
      if (contenu) archive[chemin] = strToU8(strFromU8(contenu).replace(/<(?:[\w.-]+:)?(?:drawing|legacyDrawing)\b[^>]*\/>/g, ''));
    } else if (/^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/.test(chemin)) {
      const contenu = archive[chemin];
      if (contenu) {
        const xml = strFromU8(contenu)
          .replace(/<Relationship\b(?=[^>]*\bType="[^"]*\/(?:drawing|comments|vmlDrawing)")[^>]*\/>/g, '')
          .replace(/Target="\/xl\/tables\/(table\d+\.xml)"/g, 'Target="../tables/$1"');
        archive[chemin] = strToU8(xml);
      }
    } else if (
      /^xl\/(?:drawings\/(?:drawing\d+\.xml|commentsDrawing\d+\.vml|_rels\/drawing\d+\.xml\.rels)|comments(?:\/comment\d+\.xml|\d+\.xml))$/.test(
        chemin,
      )
    ) {
      delete archive[chemin];
    }
  }
  return zipSync(archive);
}

export async function lireClasseur(donnees: ArrayBuffer | Uint8Array): Promise<ExcelJS.Workbook> {
  const classeur = new ExcelJS.Workbook();
  const octets = donnees instanceof Uint8Array ? donnees : new Uint8Array(donnees);
  await classeur.xlsx.load(sansDecorationsPourLecture(octets));
  return classeur;
}

export function valeurCellule(cellule: ExcelJS.Cell): ValeurCellule {
  const valeur = cellule.value;
  if (valeur === null || valeur === undefined) return null;
  if (typeof valeur === 'string' || typeof valeur === 'number' || typeof valeur === 'boolean' || valeur instanceof Date) return valeur;
  if ('result' in valeur) {
    const resultat: unknown = valeur.result;
    if (typeof resultat === 'string' || typeof resultat === 'number' || typeof resultat === 'boolean' || resultat instanceof Date)
      return resultat;
    return null;
  }
  if ('text' in valeur && typeof valeur.text === 'string') return valeur.text;
  if ('richText' in valeur) return valeur.richText.map((partie) => partie.text).join('');
  return null;
}

export function texteCellule(cellule: ExcelJS.Cell): string {
  const valeur = valeurCellule(cellule);
  return valeur instanceof Date ? valeur.toISOString() : valeur === null ? '' : String(valeur).trim();
}

export function dateCellule(cellule: ExcelJS.Cell): string | null {
  const valeur = valeurCellule(cellule);
  if (valeur instanceof Date && !Number.isNaN(valeur.getTime())) return valeur.toISOString().slice(0, 10);
  if (typeof valeur !== 'string') return null;
  const texte = valeur.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(texte);
  if (iso) {
    const date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return date.getUTCFullYear() === Number(iso[1]) && date.getUTCMonth() === Number(iso[2]) - 1 && date.getUTCDate() === Number(iso[3])
      ? `${iso[1]}-${iso[2]}-${iso[3]}`
      : null;
  }
  const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texte);
  if (!fr) return null;
  const date = new Date(Date.UTC(Number(fr[3]), Number(fr[2]) - 1, Number(fr[1])));
  return date.getUTCFullYear() === Number(fr[3]) && date.getUTCMonth() === Number(fr[2]) - 1 && date.getUTCDate() === Number(fr[1])
    ? `${fr[3]}-${String(Number(fr[2])).padStart(2, '0')}-${String(Number(fr[1])).padStart(2, '0')}`
    : null;
}

export function urlCellule(cellule: ExcelJS.Cell): string | null {
  const valeur = cellule.value;
  if (valeur && typeof valeur === 'object' && 'hyperlink' in valeur && typeof valeur.hyperlink === 'string') return valeur.hyperlink;
  const formule = valeur && typeof valeur === 'object' && 'formula' in valeur ? valeur.formula : null;
  if (typeof formule === 'string') {
    const match = /^HYPERLINK\(\s*"([^"]+)"/i.exec(formule);
    if (match?.[1]) return match[1];
  }
  return null;
}
