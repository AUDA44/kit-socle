import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { addDays, parseISO } from '@core/calendar/holidays';
import { ecartJours, estDateValide } from '@core/calendar/dates';
import { lundiSemaine, libelleSemaine } from '@core/calendar/semaines';
import { cx } from './cx';
import { Icon } from './Icon';
import { formaterDate } from './format';

/**
 * Diagramme de Gantt de lecture (planning d’objets ou de personnes) : lignes regroupées, barres datées
 * (plusieurs par ligne, rangées en couloirs quand elles se chevauchent), jalons, ligne « aujourd'hui ». Sans dépendance : DOM
 * pour ce qui se lit et se focalise (barres, jalons, libellés), SVG pour la grille. Positions en % de la frise (aucune mesure).
 *
 * Accessibilité : un seul arrêt de tabulation (focus itinérant) ; flèches gauche et droite entre les éléments d'une ligne, haut
 * et bas entre les lignes (élément le plus proche dans le temps), Début / Fin, Ctrl + Début / Fin, Page haut / bas ; Entrée
 * ouvre l'élément. Chaque barre et chaque jalon a un nom texte complet (fourni par l'appelant) ; aucune information n'est
 * portée par la seule couleur (libellés, forme des jalons, légende). Sobriété : `lignesMax` lignes rendues d'abord, « Afficher
 * les N lignes suivantes » pour le reste ; les barres hors de la période ne sont pas rendues.
 */

/** Couleur d'une barre ou d'un groupe : jetons de graphiques (contraste 3:1 garanti par le thème) ou neutre. */
export type TonGantt = 'chart-1' | 'chart-2' | 'chart-3' | 'chart-4' | 'neutre';
export type EtatJalonGantt = 'a_venir' | 'atteint' | 'en_retard';
export type EchelleGantt = 'mois' | 'semaine';

export interface BarreGantt {
  id: string;
  /** Premier jour (`AAAA-MM-JJ`). */
  debut: string;
  /** Dernier jour, inclus (`AAAA-MM-JJ`). */
  fin: string;
  /** Nom accessible complet (et info-bulle) : objet, dates, état. */
  libelle: string;
  ton?: TonGantt;
  /** Part réalisée, de 0 à 1 (partie pleine de la barre) ; absente : barre sans avancement. */
  avancement?: number | null;
  /** Contour en pointillés (objet annulé, prévisionnel). */
  pointille?: boolean;
  /**
   * Texte court visible dans la barre (« PRJ-011 · 3 j/sem. »), tronqué à sa largeur ; `libelle` reste le nom complet. Dès qu'une
   * barre en a un, toutes les barres passent à 18 px de haut. Éviter avec `avancement` (texte sur la partie pleine).
   */
  texte?: string;
}

export interface JalonGantt {
  id: string;
  date: string;
  /** Nom accessible complet (et info-bulle). */
  libelle: string;
  etat: EtatJalonGantt;
}

export interface LigneGantt {
  id: string;
  /** Contenu de la colonne des libellés. */
  titre: ReactNode;
  /** Nom texte de la ligne (lecteurs d'écran). */
  libelle: string;
  /** Groupe de la ligne (`GroupeGantt.id`). */
  groupe?: string;
  barres: readonly BarreGantt[];
  jalons?: readonly JalonGantt[];
}

export interface GroupeGantt {
  id: string;
  libelle: string;
  ton?: TonGantt;
}

export type ElementGantt = { type: 'barre'; barre: BarreGantt } | { type: 'jalon'; jalon: JalonGantt };

export interface GanttProps {
  lignes: readonly LigneGantt[];
  /** Groupes, dans l'ordre d'affichage ; absents : pas de regroupement. Les lignes sans groupe connu viennent après. */
  groupes?: readonly GroupeGantt[];
  /** Date du jour (`AAAA-MM-JJ`) : ligne « aujourd'hui » et période par défaut. */
  aujourdhui: string;
  echelle?: EchelleGantt;
  /** Période affichée ; par défaut, celle des barres, des jalons et du jour, arrondie à l'unité. */
  debut?: string;
  fin?: string;
  /** Nom accessible du diagramme. */
  libelle: string;
  /** Titre de la colonne des libellés. */
  titreLignes?: string;
  /** Largeur de la colonne des libellés (longueur CSS) ; par défaut 16 rem. */
  largeurLibelles?: string;
  /** Clic ou Entrée sur une barre ou un jalon. */
  onActiver?: (ligne: LigneGantt, element: ElementGantt) => void;
  /** Lignes rendues d'abord (sobriété) ; par défaut 60. */
  lignesMax?: number;
  /** Légende ajoutée à celle des jalons (couleurs des groupes). */
  legende?: ReactNode;
  /** Contenu à la place du diagramme quand il n'y a aucune ligne. */
  vide?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

// ───────────────────────── Calculs (fonctions pures, testées) ─────────────────────────

/** Largeur d'une unité de la frise, en pixels (mois, semaine). */
export const LARGEUR_UNITE: Readonly<Record<EchelleGantt, number>> = { mois: 64, semaine: 30 };
/** Hauteur d'un couloir et marge verticale d'une ligne, en pixels. */
const PAS_COULOIR = 20;
const MARGE_LIGNE = 8;
const HAUTEUR_BARRE = 14;
/** Barres avec texte (`BarreGantt.texte`) : 18 px de haut, couloirs de 22 px. */
const HAUTEUR_BARRE_TEXTE = 18;
const PAS_COULOIR_TEXTE = 22;
const HAUTEUR_LIGNE = 36;
/** Largeur par défaut de la colonne des libellés (hors de la zone qui défile). */
const LARGEUR_LIBELLES = '16rem';
const HAUTEUR_GROUPE = 30;

const premierDuMois = (iso: string) => `${iso.slice(0, 8)}01`;
function moisSuivant(iso: string): string {
  const d = parseISO(premierDuMois(iso));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

/** Début de l'unité qui contient `iso`. */
export function debutUnite(iso: string, echelle: EchelleGantt): string {
  return echelle === 'mois' ? premierDuMois(iso) : lundiSemaine(iso);
}

/** Début de l'unité suivante. */
export function uniteSuivante(iso: string, echelle: EchelleGantt): string {
  return echelle === 'mois' ? moisSuivant(iso) : addDays(lundiSemaine(iso), 7);
}

export interface PeriodeGantt {
  /** Premier jour affiché (début d'unité). */
  debut: string;
  /** Lendemain du dernier jour affiché (début d'unité, exclu). */
  finExclue: string;
}

/**
 * Période affichée : du début de l'unité de la plus petite date (barres, jalons, jour) au début de l'unité qui suit la plus
 * grande ; au moins 3 unités. Dates invalides ignorées ; sans aucune date valide, les 3 unités autour du jour.
 */
export function periodeGantt(
  lignes: readonly Pick<LigneGantt, 'barres' | 'jalons'>[],
  aujourdhui: string,
  echelle: EchelleGantt,
  bornes: { debut?: string; fin?: string } = {},
): PeriodeGantt {
  let min = estDateValide(aujourdhui) ? aujourdhui : null;
  let max = min;
  const voir = (d: string) => {
    if (!estDateValide(d)) return;
    if (min === null || d < min) min = d;
    if (max === null || d > max) max = d;
  };
  for (const l of lignes) {
    for (const b of l.barres) {
      voir(b.debut);
      voir(b.fin);
    }
    for (const j of l.jalons ?? []) voir(j.date);
  }
  if (bornes.debut && estDateValide(bornes.debut)) min = bornes.debut;
  if (bornes.fin && estDateValide(bornes.fin)) max = bornes.fin;
  if (min === null || max === null) min = max = '2026-01-01';
  if (max < min) max = min;
  const debut = debutUnite(min, echelle);
  let finExclue = uniteSuivante(max, echelle);
  let n = unitesDe({ debut, finExclue }, echelle).length;
  while (n < 3) {
    finExclue = uniteSuivante(finExclue, echelle);
    n++;
  }
  return { debut, finExclue };
}

/** Débuts des unités de la période. */
export function unitesDe(periode: PeriodeGantt, echelle: EchelleGantt): string[] {
  const unites: string[] = [];
  for (let d = periode.debut; d < periode.finExclue && unites.length < 2000; d = uniteSuivante(d, echelle)) unites.push(d);
  return unites;
}

/** Position d'un jour (son début) dans la période, de 0 à 1 (bornée). */
export function position(iso: string, periode: PeriodeGantt): number {
  const total = ecartJours(periode.debut, periode.finExclue);
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, ecartJours(periode.debut, iso) / total));
}

export interface Segment {
  /** Gauche et largeur, de 0 à 1. */
  gauche: number;
  largeur: number;
  /** La barre commence avant la période (ou finit après) : bord coupé. */
  coupeeAvant: boolean;
  coupeeApres: boolean;
}

/** Segment affiché d'une barre (jours inclus) ; `null` si elle est hors de la période ou si ses dates sont invalides. */
export function segment(barre: Pick<BarreGantt, 'debut' | 'fin'>, periode: PeriodeGantt): Segment | null {
  if (!estDateValide(barre.debut) || !estDateValide(barre.fin)) return null;
  const fin = barre.fin < barre.debut ? barre.debut : barre.fin;
  const finExclue = addDays(fin, 1);
  if (finExclue <= periode.debut || barre.debut >= periode.finExclue) return null;
  const g = position(barre.debut, periode);
  const d = position(finExclue, periode);
  return { gauche: g, largeur: d - g, coupeeAvant: barre.debut < periode.debut, coupeeApres: finExclue > periode.finExclue };
}

/**
 * Couloirs d'une ligne : chaque barre prend le premier couloir libre (barres triées par début) ; deux barres qui se chevauchent
 * (même un jour) ne partagent jamais un couloir. Renvoie le couloir de chaque barre (par identifiant) et le nombre de couloirs.
 */
export function couloirs(barres: readonly Pick<BarreGantt, 'id' | 'debut' | 'fin'>[]): { couloir: Map<string, number>; nombre: number } {
  const tries = [...barres].sort((a, b) => a.debut.localeCompare(b.debut) || a.fin.localeCompare(b.fin) || a.id.localeCompare(b.id));
  const finsParCouloir: string[] = [];
  const couloir = new Map<string, number>();
  for (const b of tries) {
    let i = finsParCouloir.findIndex((fin) => fin < b.debut);
    if (i === -1) {
      i = finsParCouloir.length;
      finsParCouloir.push(b.fin);
    } else finsParCouloir[i] = b.fin;
    couloir.set(b.id, i);
  }
  return { couloir, nombre: Math.max(1, finsParCouloir.length) };
}

export interface ElementNavigable {
  cle: string;
  date: string;
  element: ElementGantt;
}

/** Éléments focalisables d'une ligne (barres et jalons visibles dans la période), dans l'ordre du temps ; barre avant jalon. */
export function elementsDeLaLigne(ligne: Pick<LigneGantt, 'id' | 'barres' | 'jalons'>, periode: PeriodeGantt): ElementNavigable[] {
  const elements: ElementNavigable[] = [];
  for (const b of ligne.barres)
    if (segment(b, periode))
      elements.push({
        cle: cleElement(ligne.id, 'b', b.id),
        date: b.debut < periode.debut ? periode.debut : b.debut,
        element: { type: 'barre', barre: b },
      });
  for (const j of ligne.jalons ?? [])
    if (estDateValide(j.date) && j.date >= periode.debut && j.date < periode.finExclue)
      elements.push({ cle: cleElement(ligne.id, 'j', j.id), date: j.date, element: { type: 'jalon', jalon: j } });
  return elements.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.element.type === b.element.type ? 0 : a.element.type === 'barre' ? -1 : 1),
  );
}

export const cleElement = (ligneId: string, type: 'b' | 'j', id: string) => `${ligneId}\u001f${type}\u001f${id}`;

/** Élément d'une ligne le plus proche d'une date (navigation haut / bas). */
export function plusProche(elements: readonly ElementNavigable[], date: string): ElementNavigable | null {
  let meilleur: ElementNavigable | null = null;
  let ecart = Infinity;
  for (const e of elements) {
    const d = Math.abs(ecartJours(date, e.date));
    if (d < ecart) {
      ecart = d;
      meilleur = e;
    }
  }
  return meilleur;
}

/** Lignes dans l'ordre d'affichage : groupes dans l'ordre donné, puis les lignes sans groupe connu ; ordre reçu dans un groupe. */
export function ordonnerLignes<L extends Pick<LigneGantt, 'groupe'>>(
  lignes: readonly L[],
  groupes: readonly Pick<GroupeGantt, 'id'>[] | undefined,
): { groupe: string | null; lignes: L[] }[] {
  if (!groupes || groupes.length === 0) return [{ groupe: null, lignes: [...lignes] }];
  const connus = new Set(groupes.map((g) => g.id));
  const blocs: { groupe: string | null; lignes: L[] }[] = groupes.map((g) => ({
    groupe: g.id,
    lignes: lignes.filter((l) => l.groupe === g.id),
  }));
  const autres = lignes.filter((l) => l.groupe === undefined || !connus.has(l.groupe));
  if (autres.length > 0) blocs.push({ groupe: null, lignes: autres });
  return blocs.filter((b) => b.lignes.length > 0);
}

const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });
const MOIS_LONG = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Libellé court d'une unité : « janv. », « S48 ». */
export function libelleUnite(iso: string, echelle: EchelleGantt): string {
  return echelle === 'mois' ? MOIS.format(parseISO(iso)) : libelleSemaine(iso);
}

/** Bandeau supérieur de l'en-tête : années (échelle mois) ou mois (échelle semaine), avec leur étendue. */
export function bandeauEntete(
  periode: PeriodeGantt,
  echelle: EchelleGantt,
): { cle: string; libelle: string; gauche: number; largeur: number }[] {
  const blocs: { cle: string; libelle: string; gauche: number; largeur: number }[] = [];
  let d = echelle === 'mois' ? `${periode.debut.slice(0, 4)}-01-01` : premierDuMois(periode.debut);
  while (d < periode.finExclue) {
    const suivant = echelle === 'mois' ? `${Number(d.slice(0, 4)) + 1}-01-01` : moisSuivant(d);
    const g = position(d < periode.debut ? periode.debut : d, periode);
    const f = position(suivant, periode);
    blocs.push({ cle: d, libelle: echelle === 'mois' ? d.slice(0, 4) : MOIS_LONG.format(parseISO(d)), gauche: g, largeur: f - g });
    d = suivant;
  }
  return blocs.filter((b) => b.largeur > 0);
}

// ───────────────────────── Composant ─────────────────────────

const VARIABLE_TON: Readonly<Record<TonGantt, string>> = {
  'chart-1': 'var(--chart-1)',
  'chart-2': 'var(--chart-2)',
  'chart-3': 'var(--chart-3)',
  'chart-4': 'var(--chart-4)',
  neutre: 'var(--ink-3)',
};

const LIBELLES_JALONS: Readonly<Record<EtatJalonGantt, string>> = {
  a_venir: 'Jalon à venir',
  atteint: 'Jalon atteint',
  en_retard: 'Jalon en retard',
};

const CLASSE_FOCUS =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';
const FOND_OPAQUE = 'bg-[var(--surface-opaque,var(--surface))]';

/** Losange d'un jalon : creux (à venir), plein (atteint), plein rouge cerclé (en retard). Forme doublée du libellé. */
function Losange({ etat, taille = 10 }: { etat: EtatJalonGantt; taille?: number }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'block rotate-45 rounded-sm border-2',
        etat === 'a_venir' && `border-ink-2 ${FOND_OPAQUE}`,
        etat === 'atteint' && 'border-ink-2 bg-ink-2',
        etat === 'en_retard' && 'border-danger bg-danger ring-2 ring-danger-bg',
      )}
      style={{ width: taille, height: taille }}
    />
  );
}

const pourcent = (x: number) => `${(x * 100).toFixed(4)}%`;

/** Diagramme de Gantt de lecture (voir l'en-tête du fichier). */
export function Gantt({
  lignes,
  groupes,
  aujourdhui,
  echelle = 'mois',
  debut,
  fin,
  libelle,
  titreLignes = 'Libellé',
  largeurLibelles = LARGEUR_LIBELLES,
  onActiver,
  lignesMax = 60,
  legende,
  vide,
  className,
  ...reste
}: GanttProps) {
  const id = useId();
  const defilement = useRef<HTMLDivElement>(null);
  const racine = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  const nombreRendu = pages * lignesMax;
  const [actif, setActif] = useState<string | null>(null);
  const aFocaliser = useRef<string | null>(null);

  const periode = useMemo(() => periodeGantt(lignes, aujourdhui, echelle, { debut, fin }), [lignes, aujourdhui, echelle, debut, fin]);
  const unites = useMemo(() => unitesDe(periode, echelle), [periode, echelle]);
  const bandeau = useMemo(() => bandeauEntete(periode, echelle), [periode, echelle]);
  const blocs = useMemo(() => ordonnerLignes(lignes, groupes), [lignes, groupes]);
  const ordre = useMemo(() => blocs.flatMap((b) => b.lignes), [blocs]);
  const rendues = useMemo(() => new Set(ordre.slice(0, nombreRendu).map((l) => l.id)), [ordre, nombreRendu]);
  const navigation = useMemo(
    () => ordre.filter((l) => rendues.has(l.id)).map((l) => ({ ligne: l, elements: elementsDeLaLigne(l, periode) })),
    [ordre, rendues, periode],
  );
  const largeurFrise = unites.length * LARGEUR_UNITE[echelle];
  const xAujourdhui =
    estDateValide(aujourdhui) && aujourdhui >= periode.debut && aujourdhui < periode.finExclue ? position(aujourdhui, periode) : null;
  const aDesJalons = lignes.some((l) => (l.jalons?.length ?? 0) > 0);
  const avecTexte = lignes.some((l) => l.barres.some((b) => Boolean(b.texte)));
  const hauteurBarre = avecTexte ? HAUTEUR_BARRE_TEXTE : HAUTEUR_BARRE;
  const pasCouloir = avecTexte ? PAS_COULOIR_TEXTE : PAS_COULOIR;
  const nomsGroupes = useMemo(() => new Map((groupes ?? []).map((g) => [g.id, g])), [groupes]);

  // Élément actif par défaut (focus itinérant) : le premier de la première ligne ; corrigé si l'actif disparaît.
  const cles = useMemo(() => new Set(navigation.flatMap((n) => n.elements.map((e) => e.cle))), [navigation]);
  const premier = navigation.find((n) => n.elements.length > 0)?.elements[0]?.cle ?? null;
  const cleActive = actif !== null && cles.has(actif) ? actif : premier;

  // À l'ouverture, la frise se place sur le jour (un tiers de la largeur visible avant lui).
  const place = useRef(false);
  useLayoutEffect(() => {
    const el = defilement.current;
    if (place.current || !el || xAujourdhui === null || el.clientWidth === 0) return;
    place.current = true;
    el.scrollLeft = Math.max(0, xAujourdhui * largeurFrise - el.clientWidth / 3);
  });

  // Après un déplacement au clavier : focus sur l'élément, frise défilée pour qu'il soit visible.
  useEffect(() => {
    const cle = aFocaliser.current;
    if (cle === null) return;
    aFocaliser.current = null;
    const cible = Array.from(racine.current?.querySelectorAll<HTMLElement>('[data-gantt-element]') ?? []).find(
      (el) => el.dataset.ganttElement === cle,
    );
    if (!cible) return;
    cible.focus();
    const zone = defilement.current;
    if (!zone) return;
    const r = cible.getBoundingClientRect();
    const z = zone.getBoundingClientRect();
    if (r.left < z.left + 8) zone.scrollLeft -= z.left + 8 - r.left + 24;
    else if (r.right > z.right - 8) zone.scrollLeft += r.right - (z.right - 8) + 24;
  });

  const aller = (cle: string | undefined) => {
    if (!cle) return;
    setActif(cle);
    aFocaliser.current = cle;
  };

  const surTouche = (e: KeyboardEvent<HTMLElement>, ligneIndex: number, cle: string) => {
    const courant = navigation[ligneIndex];
    if (!courant) return;
    const i = courant.elements.findIndex((x) => x.cle === cle);
    const date = courant.elements[i]?.date ?? periode.debut;
    const versLigne = (pas: number) => {
      for (let k = ligneIndex + pas; k >= 0 && k < navigation.length; k += pas) {
        const cible = plusProche(navigation[k]?.elements ?? [], date);
        if (cible) return cible.cle;
      }
      return undefined;
    };
    const extremite = (depuis: number, pas: number) => {
      for (let k = depuis; k >= 0 && k < navigation.length; k += pas) {
        const c = navigation[k]?.elements[0]?.cle;
        if (c) return c;
      }
      return undefined;
    };
    let cible: string | undefined;
    switch (e.key) {
      case 'ArrowRight':
        cible = courant.elements[i + 1]?.cle;
        break;
      case 'ArrowLeft':
        cible = courant.elements[i - 1]?.cle;
        break;
      case 'ArrowDown':
        cible = versLigne(1);
        break;
      case 'ArrowUp':
        cible = versLigne(-1);
        break;
      case 'PageDown':
        cible = versLigne(Math.min(10, Math.max(1, navigation.length - 1 - ligneIndex))) ?? versLigne(1);
        break;
      case 'PageUp':
        cible = versLigne(-Math.min(10, Math.max(1, ligneIndex))) ?? versLigne(-1);
        break;
      case 'Home':
        cible = e.ctrlKey ? extremite(0, 1) : courant.elements[0]?.cle;
        break;
      case 'End':
        cible = e.ctrlKey ? extremite(navigation.length - 1, -1) : courant.elements[courant.elements.length - 1]?.cle;
        break;
      default:
        return;
    }
    e.preventDefault();
    aller(cible);
  };

  if (lignes.length === 0)
    return (
      <div className={className} data-testid={reste['data-testid'] ?? 'gantt'}>
        {vide ?? <p className="px-4 py-8 text-center text-[13px] text-muted">Aucune ligne à afficher.</p>}
      </div>
    );

  const restantes = ordre.length - rendues.size;
  const derniereLigne = ordre[ordre.length - 1];
  const avecEntete = Boolean(groupes && groupes.length > 0);
  // Mise en page des lignes rendues (hauteur, couloirs), partagée par la colonne des libellés et la frise.
  const dispositions = new Map(
    navigation.map(({ ligne }) => {
      const visibles = ligne.barres.filter((b) => segment(b, periode));
      const { couloir, nombre } = couloirs(visibles);
      const contenu = nombre * pasCouloir - (pasCouloir - hauteurBarre);
      const hauteur = Math.max(HAUTEUR_LIGNE, contenu + MARGE_LIGNE * 2);
      return [ligne.id, { couloir, hauteur, decalage: (hauteur - contenu) / 2 }] as const;
    }),
  );
  const blocsRendus = blocs
    .map((bloc) => ({
      ...bloc,
      visibles: bloc.lignes.filter((l) => rendues.has(l.id)),
      info: bloc.groupe !== null ? nomsGroupes.get(bloc.groupe) : undefined,
    }))
    .filter((b) => b.visibles.length > 0);
  const indexDe = new Map(navigation.map((n, i) => [n.ligne.id, i]));

  return (
    <div ref={racine} className={cx('flex flex-col', className)} data-testid={reste['data-testid'] ?? 'gantt'}>
      <p id={`${id}-aide`} className="sr-only" data-testid="gantt-description">
        {`${libelle} : ${ordre.length} ligne${ordre.length > 1 ? 's' : ''}, du ${formaterDate(periode.debut)} au ${formaterDate(addDays(periode.finExclue, -1))}`}
        {estDateValide(aujourdhui) ? `, aujourd’hui le ${formaterDate(aujourdhui)}` : ''}. Flèches gauche et droite : élément précédent ou
        suivant de la ligne ; haut et bas : ligne précédente ou suivante ; Début et Fin : premier ou dernier élément ; Entrée : ouvrir.
      </p>
      <div className="flex">
        {/* Colonne des libellés, hors de la zone qui défile (le nom de chaque ligne est aussi celui de son groupe accessible). */}
        <div aria-hidden="true" className="shrink-0 border-r border-line" style={{ width: largeurLibelles }} data-gantt-libelles="">
          <div className="flex h-12 items-end border-b border-line px-3 pb-1.5 text-[12px] font-medium text-muted">{titreLignes}</div>
          {blocsRendus.map((bloc) => (
            <div key={bloc.groupe ?? '∅'}>
              {avecEntete && (
                <div
                  className="flex items-center gap-2 border-b border-line bg-surface-2 px-3 text-[12px] font-semibold text-ink-2"
                  style={{ height: HAUTEUR_GROUPE }}
                >
                  <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: VARIABLE_TON[bloc.info?.ton ?? 'neutre'] }} />
                  <span className="truncate">{bloc.info?.libelle ?? 'Autres'}</span>
                  <span className="ml-auto font-mono text-[11px] font-medium text-muted">{bloc.lignes.length}</span>
                </div>
              )}
              {bloc.visibles.map((ligne) => (
                <div
                  key={ligne.id}
                  className={cx('flex min-w-0 items-center px-3 text-[13px]', ligne !== derniereLigne && 'border-b border-line-soft')}
                  style={{ height: dispositions.get(ligne.id)?.hauteur ?? HAUTEUR_LIGNE }}
                >
                  {ligne.titre}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div ref={defilement} className="min-w-0 flex-1 overflow-x-auto" data-testid="gantt-defilement">
          <div role="group" aria-label={libelle} aria-describedby={`${id}-aide`} className="relative" style={{ width: largeurFrise }}>
            {/* En-tête : bandeau (années ou mois), unités, repère du jour. */}
            <div className="relative h-12 border-b border-line" aria-hidden="true">
              {bandeau.map((b) => (
                // Libellé collant au bord gauche de la zone visible tant que sa période l'est : l'année (ou le mois) en cours reste
                // lisible quand la frise s'ouvre sur le jour ou défile (le conteneur n'a pas d'`overflow` pour ne pas arrêter `sticky`).
                <span
                  key={b.cle}
                  className="absolute top-0 flex h-6 border-l border-line"
                  style={{ left: pourcent(b.gauche), width: pourcent(b.largeur) }}
                >
                  <span className="sticky left-0 truncate pl-2 pr-1 pt-1 text-[12px] font-semibold text-ink-2">{b.libelle}</span>
                </span>
              ))}
              {unites.map((u) => (
                <span
                  key={u}
                  className="absolute bottom-0 h-6 truncate pl-1.5 pt-1 text-[11px] tabular-nums text-muted"
                  style={{ left: pourcent(position(u, periode)), width: LARGEUR_UNITE[echelle] }}
                >
                  {libelleUnite(u, echelle)}
                </span>
              ))}
              {xAujourdhui !== null && (
                <span
                  className="absolute top-0.5 z-[1] -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-medium leading-4 text-[var(--surface-opaque,var(--surface))]"
                  style={{ left: pourcent(xAujourdhui) }}
                  data-testid="gantt-aujourdhui-etiquette"
                >
                  Aujourd’hui
                </span>
              )}
            </div>

            {/* Grille des unités et ligne du jour, sous les barres (SVG : rien à focaliser). */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-12"
              width={largeurFrise}
              style={{ height: 'calc(100% - 3rem)' }}
              data-testid="gantt-grille"
            >
              {unites.map((u, i) =>
                i === 0 ? null : (
                  <line
                    key={u}
                    x1={position(u, periode) * largeurFrise}
                    x2={position(u, periode) * largeurFrise}
                    y1="0"
                    y2="100%"
                    stroke="var(--line-soft)"
                    strokeWidth="1"
                  />
                ),
              )}
              {xAujourdhui !== null && (
                <line
                  x1={xAujourdhui * largeurFrise}
                  x2={xAujourdhui * largeurFrise}
                  y1="0"
                  y2="100%"
                  stroke="var(--ink-3)"
                  strokeWidth="2"
                  data-testid="gantt-aujourdhui"
                />
              )}
            </svg>

            {blocsRendus.map((bloc) => (
              <div
                key={bloc.groupe ?? '∅'}
                role="group"
                aria-label={
                  avecEntete
                    ? `${bloc.info?.libelle ?? 'Autres'}, ${bloc.lignes.length} ligne${bloc.lignes.length > 1 ? 's' : ''}`
                    : undefined
                }
                data-testid={`gantt-groupe-${bloc.groupe ?? 'autres'}`}
              >
                {avecEntete && <div aria-hidden="true" className="border-b border-line bg-surface-2" style={{ height: HAUTEUR_GROUPE }} />}
                {bloc.visibles.map((ligne) => {
                  const indexLigne = indexDe.get(ligne.id) ?? -1;
                  const d = dispositions.get(ligne.id) ?? {
                    couloir: new Map<string, number>(),
                    hauteur: HAUTEUR_LIGNE,
                    decalage: (HAUTEUR_LIGNE - hauteurBarre) / 2,
                  };
                  return (
                    <div
                      key={ligne.id}
                      role="group"
                      aria-label={ligne.libelle}
                      className={cx('relative', ligne !== derniereLigne && 'border-b border-line-soft')}
                      style={{ height: d.hauteur }}
                      data-testid={`gantt-ligne-${ligne.id}`}
                    >
                      {ligne.barres.map((barre) => {
                        const s = segment(barre, periode);
                        if (!s) return null;
                        const cle = cleElement(ligne.id, 'b', barre.id);
                        const av =
                          barre.avancement === null || barre.avancement === undefined ? null : Math.min(1, Math.max(0, barre.avancement));
                        const couleur = VARIABLE_TON[barre.ton ?? 'neutre'];
                        return (
                          <button
                            key={cle}
                            type="button"
                            data-gantt-element={cle}
                            data-testid={`gantt-barre-${barre.id}`}
                            tabIndex={cle === cleActive ? 0 : -1}
                            aria-label={barre.libelle}
                            title={barre.libelle}
                            onFocus={() => setActif(cle)}
                            onClick={() => onActiver?.(ligne, { type: 'barre', barre })}
                            onKeyDown={(e) => surTouche(e, indexLigne, cle)}
                            className={cx(
                              'absolute overflow-hidden border-[1.5px] p-0 transition-shadow duration-150 hover:shadow-pop',
                              barre.pointille && 'border-dashed',
                              s.coupeeAvant ? 'rounded-l-none border-l-0' : 'rounded-l-barre',
                              s.coupeeApres ? 'rounded-r-none border-r-0' : 'rounded-r-barre',
                              onActiver ? 'cursor-pointer' : 'cursor-default',
                              CLASSE_FOCUS,
                            )}
                            style={{
                              left: pourcent(s.gauche),
                              width: `max(6px, ${pourcent(s.largeur)})`,
                              top: d.decalage + (d.couloir.get(barre.id) ?? 0) * pasCouloir,
                              height: hauteurBarre,
                              borderColor: couleur,
                              background: `color-mix(in srgb, ${couleur} ${barre.pointille ? 10 : 24}%, transparent)`,
                            }}
                          >
                            {av !== null && av > 0 && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-0 left-0 w-full origin-left"
                                style={{ transform: `scaleX(${av})`, background: couleur }}
                              />
                            )}
                            {barre.texte && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none relative block truncate px-1.5 text-left text-[11px] font-medium leading-[15px] text-ink"
                                data-gantt-texte=""
                              >
                                {barre.texte}
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {(ligne.jalons ?? []).map((jalon) => {
                        if (!estDateValide(jalon.date) || jalon.date < periode.debut || jalon.date >= periode.finExclue) return null;
                        const cle = cleElement(ligne.id, 'j', jalon.id);
                        const x = (position(jalon.date, periode) + position(addDays(jalon.date, 1), periode)) / 2;
                        return (
                          <button
                            key={cle}
                            type="button"
                            data-gantt-element={cle}
                            data-testid={`gantt-jalon-${jalon.id}`}
                            data-etat={jalon.etat}
                            tabIndex={cle === cleActive ? 0 : -1}
                            aria-label={jalon.libelle}
                            title={jalon.libelle}
                            onFocus={() => setActif(cle)}
                            onClick={() => onActiver?.(ligne, { type: 'jalon', jalon })}
                            onKeyDown={(e) => surTouche(e, indexLigne, cle)}
                            className={cx(
                              'absolute z-[1] flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md p-0 hover:bg-surface-hover',
                              onActiver ? 'cursor-pointer' : 'cursor-default',
                              CLASSE_FOCUS,
                            )}
                            style={{ left: pourcent(x), top: d.decalage + hauteurBarre / 2 }}
                          >
                            <Losange etat={jalon.etat} />
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {restantes > 0 && (
        <button
          type="button"
          onClick={() => {
            const suivante = ordre[nombreRendu];
            setPages((n) => n + 1);
            if (suivante) {
              const c = elementsDeLaLigne(suivante, periode)[0]?.cle;
              if (c) aller(c);
            }
          }}
          className={cx(
            'mx-3 my-2 inline-flex min-h-8 items-center justify-center gap-1.5 self-start rounded-ctl border border-dashed border-line-strong px-3 text-[13px] font-medium text-link hover:bg-surface-hover',
            CLASSE_FOCUS,
          )}
          data-testid="gantt-afficher-plus"
        >
          <Icon nom="chevron-bas" taille={14} />
          Afficher {restantes === 1 ? 'la ligne suivante' : `les ${Math.min(restantes, lignesMax)} lignes suivantes`}
          {restantes > lignesMax ? ` (${restantes} restantes)` : ''}
        </button>
      )}

      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-3 py-2 text-[12px] text-muted"
        data-testid="gantt-legende"
      >
        {legende}
        {aDesJalons &&
          (['a_venir', 'atteint', 'en_retard'] as const).map((etat) => (
            <span key={etat} className="inline-flex items-center gap-1.5">
              <Losange etat={etat} taille={9} />
              {LIBELLES_JALONS[etat]}
            </span>
          ))}
        {xAujourdhui !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-0.5 bg-ink-3" />
            Aujourd’hui ({formaterDate(aujourdhui)})
          </span>
        )}
      </div>
    </div>
  );
}
