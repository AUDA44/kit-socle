import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

/**
 * Grille dense personne × semaine du plan de charge, sans règle métier : l'appelant donne, pour chaque case, son
 * texte, son niveau (sous-charge, normale, surcharge, indisponible, absent), ses hachures (charge proposée) et sa marque
 * d'absence ; la grille les dessine, regroupe les lignes (équipes), fait défiler les semaines et se pilote au clavier.
 *
 * Accessibilité : tableau `role="grid"` à un seul arrêt de tabulation (focus itinérant) ; flèches entre les cases (la fenêtre de
 * semaines suit), Début / Fin (première ou dernière semaine), Ctrl + Début / Fin (première ou dernière ligne), Page haut / bas
 * (10 lignes) ; Entrée ou Espace ouvre la case. Chaque case a un nom texte complet ; le niveau est toujours écrit (taux ou jours,
 * « Absent »), jamais porté par la seule couleur ; légende en pied. Sobriété : seules les semaines visibles (13 au plus, selon la
 * largeur) et `lignesMax` lignes sont rendues ; une case = une cellule (aucun élément imbriqué hors pastille d'absence).
 */

/** Niveau d'une case (couleur et forme) ; `vide` : aucune capacité ni charge à montrer. */
export type NiveauCaseCharge = 'sous_charge' | 'normale' | 'surcharge' | 'indisponible' | 'absent' | 'vide';

export interface CaseGrilleCharge {
  /** Texte principal (« 3 j », « 120 % », « Absent »). */
  texte: string;
  /** Texte secondaire sous le premier (« sur 2,5 j ») ; masqué en mode compact. */
  detail?: string;
  niveau: NiveauCaseCharge;
  /** Une partie de la charge est proposée, pas encore confirmée : hachures. */
  proposee?: boolean;
  /** Absence dans la semaine : validée (pastille pleine) ou à valider (pastille creuse). */
  absence?: 'validee' | 'a_valider' | null;
  /** Nom accessible complet (personne, semaine, jours, capacité, taux, niveau, absence). */
  libelle: string;
}

export interface LigneGrilleCharge {
  id: string;
  /** Contenu de la colonne des libellés. */
  titre: ReactNode;
  /** Nom texte de la ligne. */
  libelle: string;
  /** Groupe de la ligne (`GroupeGrilleCharge.id`). */
  groupe?: string;
  /** Ligne de total : en retrait, non focalisable, jamais « ouverte ». */
  total?: boolean;
  /** Cases par identifiant de colonne ; une colonne absente est une case vide. */
  cases: ReadonlyMap<string, CaseGrilleCharge>;
}

export interface ColonneGrilleCharge {
  id: string;
  /** Libellé court (« S49 »). */
  libelle: string;
  /** Second libellé (« 30/11 »). */
  detail?: string;
  /** Info-bulle et nom accessible de l'en-tête (« Semaine 2026-W52, du 21/12 au 25/12 ; férié : Noël »). */
  info?: string;
  /** Marque « * » (semaine avec un jour férié, expliquée dans la légende). */
  marque?: boolean;
  /** Semaine du jour. */
  courante?: boolean;
}

export interface GroupeGrilleCharge {
  id: string;
  libelle: string;
  /** Couleur de la pastille du groupe (jeton de graphique). */
  ton?: 'chart-1' | 'chart-2' | 'chart-3' | 'chart-4' | 'neutre';
}

export interface PositionCase {
  ligne: string;
  colonne: string;
}

export interface GrilleChargeProps {
  lignes: readonly LigneGrilleCharge[];
  colonnes: readonly ColonneGrilleCharge[];
  groupes?: readonly GroupeGrilleCharge[];
  /** Nom accessible de la grille. */
  libelle: string;
  /** Titre de la colonne des libellés (« 32 personnes »). */
  titreLignes?: string;
  /** Mode compact : lignes de 28 px, sans texte secondaire (~45 lignes sur un écran). */
  compact?: boolean;
  /** Semaines visibles au plus (13 par défaut ; moins si la largeur manque, 6 au moins). */
  visiblesMax?: number;
  /** Index de la première colonne visible (contrôlé) ; sinon interne, 1 colonne avant la colonne courante. */
  premiere?: number;
  onPremiere?: (index: number) => void;
  /** Case ouverte (fiche) : marquée sélectionnée. */
  active?: PositionCase | null;
  /** Clic, Entrée ou Espace sur une case d'une ligne qui n'est pas un total. */
  onActiver?: (ligne: LigneGrilleCharge, colonne: ColonneGrilleCharge) => void;
  /** Lignes rendues d'abord (sobriété) ; par défaut 60. */
  lignesMax?: number;
  /** Légende ajoutée à celle des niveaux. */
  legende?: ReactNode;
  /** Réglages d'affichage (unité, mode compact) au bout de la barre de navigation des semaines, à droite. */
  outils?: ReactNode;
  /** Contenu à la place de la grille quand il n'y a aucune ligne. */
  vide?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

// ───────────────────────── Calculs (fonctions pures, testées) ─────────────────────────

/** Largeur de la colonne des libellés (rem) et largeur minimale d'une semaine (px). */
export const LARGEUR_LIBELLES_REM = 15;
export const LARGEUR_SEMAINE_MIN = 60;
/** Pas des boutons « semaines précédentes / suivantes ». */
export const PAS_SEMAINES = 4;

/** Première colonne bornée pour que la fenêtre de `nombre` colonnes tienne dans `total`. */
export function bornerPremiere(premiere: number, nombre: number, total: number): number {
  return Math.max(0, Math.min(premiere, Math.max(0, total - nombre)));
}

/** Première colonne par défaut : une colonne avant la courante (l'historique immédiat reste visible), bornée. */
export function premiereParDefaut(colonnes: readonly Pick<ColonneGrilleCharge, 'courante'>[], nombre: number): number {
  const i = colonnes.findIndex((c) => c.courante);
  return bornerPremiere(i < 0 ? 0 : i - 1, nombre, colonnes.length);
}

/** Nombre de semaines visibles pour une largeur disponible (px) : entre 6 et `max` ; largeur inconnue (0) → `max`. */
export function semainesVisibles(largeur: number, max: number, largeurLibellesPx = LARGEUR_LIBELLES_REM * 16): number {
  if (largeur <= 0) return max;
  return Math.max(Math.min(6, max), Math.min(max, Math.floor((largeur - largeurLibellesPx) / LARGEUR_SEMAINE_MIN)));
}

/**
 * Fenêtre qui garde la colonne `index` visible : inchangée si elle l'est, sinon décalée juste ce qu'il faut (flèches au bord).
 */
export function fenetrePour(index: number, premiere: number, nombre: number, total: number): number {
  if (index < premiere) return bornerPremiere(index, nombre, total);
  if (index >= premiere + nombre) return bornerPremiere(index - nombre + 1, nombre, total);
  return bornerPremiere(premiere, nombre, total);
}

/** Déplacement au clavier dans la grille (lignes focalisables seulement) ; `null` pour une touche sans effet. */
export function deplacementClavier(
  touche: string,
  ctrl: boolean,
  position: { ligne: number; colonne: number },
  bornes: { lignes: number; colonnes: number },
): { ligne: number; colonne: number } | null {
  const borne = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  const { ligne, colonne } = position;
  switch (touche) {
    case 'ArrowRight':
      return { ligne, colonne: borne(colonne + 1, bornes.colonnes) };
    case 'ArrowLeft':
      return { ligne, colonne: borne(colonne - 1, bornes.colonnes) };
    case 'ArrowDown':
      return { ligne: borne(ligne + 1, bornes.lignes), colonne };
    case 'ArrowUp':
      return { ligne: borne(ligne - 1, bornes.lignes), colonne };
    case 'PageDown':
      return { ligne: borne(ligne + 10, bornes.lignes), colonne };
    case 'PageUp':
      return { ligne: borne(ligne - 10, bornes.lignes), colonne };
    case 'Home':
      return ctrl ? { ligne: 0, colonne } : { ligne, colonne: 0 };
    case 'End':
      return ctrl ? { ligne: bornes.lignes - 1, colonne } : { ligne, colonne: bornes.colonnes - 1 };
    default:
      return null;
  }
}

/** Lignes dans l'ordre d'affichage : groupes dans l'ordre donné (lignes sans groupe connu à la fin) ; ordre reçu dans un groupe. */
export function blocsDeLignes<L extends Pick<LigneGrilleCharge, 'groupe'>>(
  lignes: readonly L[],
  groupes: readonly Pick<GroupeGrilleCharge, 'id'>[] | undefined,
): { groupe: string | null; lignes: L[] }[] {
  if (!groupes || groupes.length === 0) return [{ groupe: null, lignes: [...lignes] }];
  const connus = new Set(groupes.map((g) => g.id));
  const blocs = groupes.map((g) => ({ groupe: g.id as string | null, lignes: lignes.filter((l) => l.groupe === g.id) }));
  const autres = lignes.filter((l) => l.groupe === undefined || !connus.has(l.groupe));
  if (autres.length > 0) blocs.push({ groupe: null, lignes: autres });
  return blocs.filter((b) => b.lignes.length > 0);
}

// ───────────────────────── Composant ─────────────────────────

const CLASSES_NIVEAU: Readonly<Record<NiveauCaseCharge, string>> = {
  sous_charge: 'bg-surface-2 text-ink-2',
  normale: 'bg-success-bg text-success',
  surcharge: 'bg-danger-bg text-danger font-semibold ring-1 ring-inset ring-danger-line',
  indisponible: 'bg-danger-bg text-danger font-semibold ring-1 ring-inset ring-danger-line',
  absent: 'text-muted',
  vide: 'text-muted',
};

/** Hachures : charge proposée (diagonales) et absence de toute la semaine (fond rayé neutre). Jetons du thème, aucune couleur en dur. */
const HACHURES_PROPOSEE =
  'repeating-linear-gradient(135deg, transparent 0 4px, color-mix(in srgb, var(--ink-3) 45%, transparent) 4px 5.5px)';
const HACHURES_ABSENT = 'repeating-linear-gradient(135deg, var(--charge-absence-a) 0 6px, var(--charge-absence-b) 6px 12px)';

const LIBELLES_LEGENDE: ReadonlyArray<[NiveauCaseCharge, string]> = [
  ['sous_charge', 'Sous-charge (moins de 80 %)'],
  ['normale', 'Normale (80 à 100 %)'],
  ['surcharge', 'Surcharge (plus de 100 %)'],
  ['absent', 'Absent'],
];

const VARIABLE_TON: Readonly<Record<NonNullable<GroupeGrilleCharge['ton']>, string>> = {
  'chart-1': 'var(--chart-1)',
  'chart-2': 'var(--chart-2)',
  'chart-3': 'var(--chart-3)',
  'chart-4': 'var(--chart-4)',
  neutre: 'var(--ink-3)',
};

/**
 * Sobriété (budget de 1 000 éléments par écran) : une case = une seule cellule. Le texte secondaire (`data-detail`) et la
 * pastille d'absence (`data-absence`) sont dessinés par des pseudo-éléments ; le nom accessible de la case les dit déjà.
 */
const DETAIL = 'after:block after:text-[11px] after:font-normal after:content-[attr(data-detail)]';
const PASTILLE = "before:absolute before:right-1 before:top-1 before:h-[7px] before:w-[7px] before:rounded-full before:content-['']";

const CLASSE_FOCUS =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';
const FOND_OPAQUE = 'bg-[var(--surface-opaque,var(--surface))]';

/**
 * Charge proposée : hachures en deux bandes de 5 px, en haut et en bas de la case, pour que les diagonales ne traversent pas les
 * chiffres (passe de design C2 : « 4 j sur 5 j » devenait difficile à lire sous les hachures pleine case).
 */
const BANDES_PROPOSEE: CSSProperties = {
  backgroundImage: `${HACHURES_PROPOSEE}, ${HACHURES_PROPOSEE}`,
  backgroundSize: '100% 5px, 100% 5px',
  backgroundPosition: 'top left, bottom left',
  backgroundRepeat: 'no-repeat',
};

function styleCase(c: CaseGrilleCharge | undefined): CSSProperties | undefined {
  if (!c) return undefined;
  if (c.niveau === 'absent') return { backgroundImage: HACHURES_ABSENT };
  if (c.proposee) return BANDES_PROPOSEE;
  return undefined;
}

/** Pastille d'absence (pleine : validée ; creuse : à valider), aussi dite dans le nom de la case et la légende. */
function Pastille({ etat, legende = false }: { etat: 'validee' | 'a_valider'; legende?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'block h-[7px] w-[7px] rounded-full',
        etat === 'validee' ? 'bg-ink-2' : 'border-[1.5px] border-ink-2',
        !legende && 'absolute right-1 top-1',
      )}
    />
  );
}

/** Grille du plan de charge (voir l'en-tête du fichier). */
export function GrilleCharge({
  lignes,
  colonnes,
  groupes,
  libelle,
  titreLignes = 'Personnes',
  compact = false,
  visiblesMax = 13,
  premiere: premiereControlee,
  onPremiere,
  active = null,
  onActiver,
  lignesMax = 60,
  legende,
  outils,
  vide,
  className,
  ...reste
}: GrilleChargeProps) {
  const id = useId();
  const racine = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(0);
  const nombre = Math.min(colonnes.length, semainesVisibles(largeur, visiblesMax));
  const [premiereInterne, setPremiereInterne] = useState<number | null>(null);
  const premiere = bornerPremiere(premiereControlee ?? premiereInterne ?? premiereParDefaut(colonnes, nombre), nombre, colonnes.length);
  const changerPremiere = (i: number) => {
    const b = bornerPremiere(i, nombre, colonnes.length);
    setPremiereInterne(b);
    onPremiere?.(b);
  };
  const visibles = useMemo(() => colonnes.slice(premiere, premiere + nombre), [colonnes, premiere, nombre]);
  const [pages, setPages] = useState(1);
  const nombreRendu = pages * lignesMax;
  const blocs = useMemo(() => blocsDeLignes(lignes, groupes), [lignes, groupes]);
  const ordre = useMemo(() => blocs.flatMap((b) => b.lignes), [blocs]);
  const rendues = useMemo(() => new Set(ordre.slice(0, nombreRendu).map((l) => l.id)), [ordre, nombreRendu]);
  // Lignes focalisables (hors totaux), dans l'ordre d'affichage.
  const navigables = useMemo(() => ordre.filter((l) => !l.total && rendues.has(l.id)), [ordre, rendues]);
  const indexLigne = useMemo(() => new Map(navigables.map((l, i) => [l.id, i])), [navigables]);
  const indexColonne = useMemo(() => new Map(colonnes.map((c, i) => [c.id, i])), [colonnes]);
  const nomsGroupes = useMemo(() => new Map((groupes ?? []).map((g) => [g.id, g])), [groupes]);

  // Case active du focus itinérant : celle choisie si elle existe encore, sinon la première ligne, première colonne visible.
  const [focus, setFocus] = useState<PositionCase | null>(null);
  const focusValide = focus !== null && indexLigne.has(focus.ligne) && indexColonne.has(focus.colonne) ? focus : null;
  const cible: PositionCase | null =
    focusValide && visibles.some((c) => c.id === focusValide.colonne)
      ? focusValide
      : navigables[0] && visibles[0]
        ? { ligne: focusValide?.ligne ?? navigables[0].id, colonne: visibles[0].id }
        : null;
  const aFocaliser = useRef(false);

  // Largeur disponible : nombre de semaines visibles (ResizeObserver ; absent en test : 13 semaines).
  useLayoutEffect(() => {
    const el = racine.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entrees) => setLargeur(Math.round(entrees[0]?.contentRect.width ?? 0)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!aFocaliser.current || !cible) return;
    aFocaliser.current = false;
    const cle = `${cible.ligne}|${cible.colonne}`;
    Array.from(racine.current?.querySelectorAll<HTMLElement>('[data-case]') ?? [])
      .find((el) => el.dataset.case === cle)
      ?.focus();
  });

  const surTouche = (e: KeyboardEvent<HTMLElement>, ligne: LigneGrilleCharge, colonne: ColonneGrilleCharge) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActiver?.(ligne, colonne);
      return;
    }
    const position = { ligne: indexLigne.get(ligne.id) ?? 0, colonne: indexColonne.get(colonne.id) ?? 0 };
    const suivante = deplacementClavier(e.key, e.ctrlKey || e.metaKey, position, { lignes: navigables.length, colonnes: colonnes.length });
    if (!suivante) return;
    e.preventDefault();
    const l = navigables[suivante.ligne];
    const c = colonnes[suivante.colonne];
    if (!l || !c) return;
    const p = fenetrePour(suivante.colonne, premiere, nombre, colonnes.length);
    if (p !== premiere) changerPremiere(p);
    setFocus({ ligne: l.id, colonne: c.id });
    aFocaliser.current = true;
  };

  if (lignes.length === 0)
    return (
      <div className={className} data-testid={reste['data-testid'] ?? 'grille-charge'}>
        {vide ?? <p className="px-4 py-8 text-center text-[13px] text-muted">Aucune ligne à afficher.</p>}
      </div>
    );

  const restantes = ordre.length - rendues.size;
  const debut = visibles[0];
  const fin = visibles[visibles.length - 1];
  const indexCourante = colonnes.findIndex((c) => c.courante);
  const avecGroupes = Boolean(groupes && groupes.length > 0);
  const hauteur = compact ? 'h-7' : 'h-11';
  const aMarques = colonnes.some((c) => c.marque);

  return (
    <div ref={racine} className={cx('flex flex-col', className)} data-testid={reste['data-testid'] ?? 'grille-charge'}>
      {/* Défilement des semaines : 4 par 4, retour à la semaine du jour. */}
      <div className="flex flex-wrap items-center gap-2 px-3 pb-2 pt-3" data-testid="grille-navigation">
        <div className="flex items-center gap-1" role="group" aria-label="Semaines affichées">
          <button
            type="button"
            className={cx(
              'inline-flex h-8 w-8 items-center justify-center rounded-ctl border border-line text-ink-2 hover:bg-surface-hover disabled:opacity-40',
              CLASSE_FOCUS,
            )}
            onClick={() => changerPremiere(premiere - PAS_SEMAINES)}
            disabled={premiere === 0}
            aria-label={`${PAS_SEMAINES} semaines plus tôt`}
            title={`${PAS_SEMAINES} semaines plus tôt`}
            data-testid="grille-precedentes"
          >
            <Icon nom="chevron-gauche" taille={16} />
          </button>
          <button
            type="button"
            className={cx(
              'inline-flex h-8 items-center rounded-ctl border border-line px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-hover disabled:opacity-40',
              CLASSE_FOCUS,
            )}
            onClick={() => changerPremiere(premiereParDefaut(colonnes, nombre))}
            disabled={indexCourante < 0 || premiere === premiereParDefaut(colonnes, nombre)}
            data-testid="grille-aujourdhui"
          >
            Cette semaine
          </button>
          <button
            type="button"
            className={cx(
              'inline-flex h-8 w-8 items-center justify-center rounded-ctl border border-line text-ink-2 hover:bg-surface-hover disabled:opacity-40',
              CLASSE_FOCUS,
            )}
            onClick={() => changerPremiere(premiere + PAS_SEMAINES)}
            disabled={premiere + nombre >= colonnes.length}
            aria-label={`${PAS_SEMAINES} semaines plus tard`}
            title={`${PAS_SEMAINES} semaines plus tard`}
            data-testid="grille-suivantes"
          >
            <Icon nom="chevron-droite" taille={16} />
          </button>
        </div>
        {debut && fin && (
          <span className="text-[13px] tabular-nums text-muted" aria-live="polite" data-testid="grille-periode">
            {debut.libelle} à {fin.libelle} · {premiere + 1}–{premiere + visibles.length} sur {colonnes.length} semaines
          </span>
        )}
        {outils && (
          <div className="ml-auto flex items-center gap-3" data-testid="grille-outils">
            {outils}
          </div>
        )}
      </div>

      <p id={`${id}-aide`} className="sr-only">
        {`${libelle} : ${navigables.length} ligne${navigables.length > 1 ? 's' : ''}, ${colonnes.length} semaines, ${visibles.length} affichées.`}{' '}
        Flèches : case voisine (les semaines défilent) ; Début et Fin : première ou dernière semaine ; Ctrl + Début et Ctrl + Fin : première
        ou dernière ligne ; Page haut et Page bas : 10 lignes ; Entrée : ouvrir la case.
      </p>
      <table
        role="grid"
        aria-label={libelle}
        aria-describedby={`${id}-aide`}
        aria-rowcount={navigables.length + 1}
        aria-colcount={colonnes.length + 1}
        className="w-full table-fixed border-separate border-spacing-0 text-[12px]"
        data-compact={compact ? '' : undefined}
      >
        <colgroup>
          <col style={{ width: `${LARGEUR_LIBELLES_REM}rem` }} />
          {visibles.map((c) => (
            <col key={c.id} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              className={cx(
                'sticky left-0 z-[1] border-b border-line px-3 pb-1.5 text-left align-bottom text-[12px] font-medium text-muted',
                FOND_OPAQUE,
              )}
            >
              {titreLignes}
            </th>
            {visibles.map((c) => (
              <th
                key={c.id}
                scope="col"
                aria-colindex={(indexColonne.get(c.id) ?? 0) + 2}
                title={c.info}
                aria-label={c.info ?? c.libelle}
                className={cx(
                  'border-b px-0.5 pb-1 pt-1 text-center align-bottom font-medium tabular-nums',
                  c.courante ? 'border-b-2 border-accent text-accent' : 'border-line text-ink-2',
                )}
                data-colonne={c.id}
                data-courante={c.courante ? '' : undefined}
              >
                <span className="block text-[12px] leading-4">
                  {c.libelle}
                  {c.marque ? <span aria-hidden="true"> *</span> : null}
                </span>
                {c.detail && !compact && <span className="block text-[11px] font-normal leading-4 text-muted">{c.detail}</span>}
              </th>
            ))}
          </tr>
        </thead>
        {blocs.map((bloc) => {
          const info = bloc.groupe !== null ? nomsGroupes.get(bloc.groupe) : undefined;
          const lignesBloc = bloc.lignes.filter((l) => rendues.has(l.id));
          if (lignesBloc.length === 0) return null;
          const nombrePersonnes = bloc.lignes.filter((l) => !l.total).length;
          return (
            <tbody key={bloc.groupe ?? '∅'} data-testid={`grille-groupe-${bloc.groupe ?? 'autres'}`}>
              {avecGroupes && (
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={visibles.length + 1}
                    className="border-b border-line bg-surface-2 px-3 py-1.5 text-left text-[12px] font-semibold text-ink-2"
                  >
                    <span className="sticky left-3 inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: VARIABLE_TON[info?.ton ?? 'neutre'] }}
                      />
                      {info?.libelle ?? 'Autres'}
                      <span className="font-mono text-[11px] font-medium text-muted">
                        {nombrePersonnes} personne{nombrePersonnes > 1 ? 's' : ''}
                      </span>
                    </span>
                  </th>
                </tr>
              )}
              {lignesBloc.map((ligne) => {
                const iLigne = indexLigne.get(ligne.id);
                return (
                  <tr
                    key={ligne.id}
                    aria-rowindex={iLigne === undefined ? undefined : iLigne + 2}
                    data-testid={`grille-ligne-${ligne.id}`}
                    data-total={ligne.total ? '' : undefined}
                  >
                    <th
                      scope="row"
                      className={cx(
                        'sticky left-0 z-[1] border-b border-line-soft px-3 text-left align-middle font-normal',
                        hauteur,
                        FOND_OPAQUE,
                        ligne.total && 'text-muted',
                      )}
                    >
                      {ligne.titre}
                    </th>
                    {visibles.map((c) => {
                      const k = ligne.cases.get(c.id);
                      if (ligne.total)
                        return (
                          <td
                            key={c.id}
                            role="gridcell"
                            aria-label={k?.libelle}
                            className={cx('border-b border-line-soft p-0.5 text-center align-middle tabular-nums text-muted', hauteur)}
                          >
                            {k ? k.texte : '–'}
                          </td>
                        );
                      const cle = `${ligne.id}|${c.id}`;
                      const estCible = cible !== null && cible.ligne === ligne.id && cible.colonne === c.id;
                      const selectionnee = active !== null && active.ligne === ligne.id && active.colonne === c.id;
                      return (
                        <td
                          key={c.id}
                          role="gridcell"
                          tabIndex={estCible ? 0 : -1}
                          aria-selected={selectionnee}
                          aria-label={k?.libelle ?? `${ligne.libelle}, ${c.info ?? c.libelle} : aucune donnée`}
                          title={k?.libelle}
                          data-case={cle}
                          data-niveau={k?.niveau ?? 'vide'}
                          data-proposee={k?.proposee ? '' : undefined}
                          data-detail={k?.detail && !compact ? k.detail : undefined}
                          data-absence={k?.absence ?? undefined}
                          data-testid={`case-${ligne.id}-${c.id}`}
                          onFocus={() => setFocus({ ligne: ligne.id, colonne: c.id })}
                          onClick={() => {
                            setFocus({ ligne: ligne.id, colonne: c.id });
                            onActiver?.(ligne, c);
                          }}
                          onKeyDown={(e) => surTouche(e, ligne, c)}
                          className={cx(
                            'relative cursor-pointer border-b border-l-2 border-b-line-soft border-l-transparent bg-clip-padding text-center align-middle leading-4 tabular-nums transition-[filter] duration-150 hover:brightness-95',
                            hauteur,
                            CLASSES_NIVEAU[k?.niveau ?? 'vide'],
                            k?.detail && !compact && DETAIL,
                            k?.absence === 'validee' && `${PASTILLE} before:bg-ink-2`,
                            k?.absence === 'a_valider' && `${PASTILLE} before:border-[1.5px] before:border-ink-2`,
                            selectionnee && 'outline outline-2 -outline-offset-2 outline-accent',
                            CLASSE_FOCUS,
                          )}
                          style={styleCase(k)}
                        >
                          {k ? k.texte : '–'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>

      {restantes > 0 && (
        <button
          type="button"
          onClick={() => setPages((n) => n + 1)}
          className={cx(
            'mx-3 my-2 inline-flex min-h-8 items-center justify-center gap-1.5 self-start rounded-ctl border border-dashed border-line-strong px-3 text-[13px] font-medium text-link hover:bg-surface-hover',
            CLASSE_FOCUS,
          )}
          data-testid="grille-afficher-plus"
        >
          <Icon nom="chevron-bas" taille={14} />
          Afficher {restantes === 1 ? 'la ligne suivante' : `les ${Math.min(restantes, lignesMax)} lignes suivantes`}
        </button>
      )}

      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-3 py-2 text-[12px] text-muted"
        data-testid="grille-legende"
      >
        {LIBELLES_LEGENDE.map(([niveau, texte]) => (
          <span key={niveau} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cx('inline-block h-3 w-5 rounded-[3px]', CLASSES_NIVEAU[niveau])}
              style={niveau === 'absent' ? { backgroundImage: HACHURES_ABSENT } : undefined}
            />
            {texte}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-3 w-5 rounded-[3px] bg-surface-2" style={BANDES_PROPOSEE} />
          Proposée, pas encore confirmée
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Pastille etat="validee" legende />
          Absence validée
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Pastille etat="a_valider" legende />
          Absence à valider
        </span>
        {aMarques && <span>* semaine avec un jour férié</span>}
        {legende}
      </div>
    </div>
  );
}
