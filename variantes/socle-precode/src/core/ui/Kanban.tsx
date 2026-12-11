import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { cx } from './cx';
import { Icon } from './Icon';
import { MenuActions } from './MenuActions';
import { useMotionReduite } from './useMotionReduite';
import {
  colonneVoisine,
  decider,
  etatLimite,
  libelleCompteur,
  libelleCompteurAccessible,
  messageDeplacement,
  placerCartes,
  type ColonneKanban,
} from './logiqueKanban';

export type { ColonneKanban } from './logiqueKanban';

export interface KanbanProps<T> {
  colonnes: ReadonlyArray<ColonneKanban>;
  cartes: readonly T[];
  /** Colonne dans laquelle se trouve une carte. */
  colonneDe: (carte: T) => string;
  cleCarte: (carte: T) => string;
  /** Nom court de la carte, utilisé pour les annonces et le nom accessible. */
  libelleCarte: (carte: T) => string;
  rendreCarte: (carte: T) => ReactNode;
  /** Appelé quand une carte change de colonne (souris ou clavier). */
  onDeplacer: (carte: T, versColonneId: string) => void;
  /** Retourne un message de refus (la carte n'est pas déplacée et le message est affiché), ou `null` pour autoriser. */
  peutDeplacer?: (carte: T, versColonneId: string) => string | null;
  /** Libellé accessible du tableau. */
  libelle: string;
  /** Contenu d'une colonne sans carte (défaut : « Aucune carte »). */
  vide?: (colonne: ColonneKanban) => ReactNode;
  /** Largeur des colonnes (classes Tailwind) ; par défaut 18 rem. */
  largeurColonne?: string;
  /** Contenu ajouté sous le titre d'une colonne (totaux, indicateurs). */
  enteteColonne?: (colonne: ColonneKanban) => ReactNode;
  /**
   * Cartes rendues d'abord par colonne (sobriété : taille du DOM), dans l'ordre reçu ; « Afficher les N autres » déplie la
   * colonne. Le compteur et l'en-tête portent toujours sur toutes les cartes ; une carte saisie ou déplacée reste visible.
   */
  cartesMax?: number;
  className?: string;
  'data-testid'?: string;
}

const CLASSE_FOCUS =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

interface EnveloppeProps {
  layoutId: string;
  animee: boolean;
  children: ReactNode;
}

/** Élément de liste : animé en layout (la carte glisse vers sa nouvelle place) sauf en mouvement réduit. */
function ElementCarte({ layoutId, animee, children }: EnveloppeProps) {
  if (!animee) return <li className="list-none">{children}</li>;
  return (
    <motion.li
      layout="position"
      layoutId={layoutId}
      initial={false}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="list-none"
    >
      {children}
    </motion.li>
  );
}

/**
 * Tableau Kanban générique : colonnes avec compteur et limite (WIP), cartes déplaçables à la souris (glisser-déposer)
 * ou au clavier (flèches gauche/droite sur une carte, ou bouton « Déplacer vers… »), avec annonce `aria-live`.
 */
export function Kanban<T>({
  colonnes,
  cartes,
  colonneDe,
  cleCarte,
  libelleCarte,
  rendreCarte,
  onDeplacer,
  peutDeplacer,
  libelle,
  vide,
  enteteColonne,
  largeurColonne = 'w-72 min-w-[16rem]',
  cartesMax,
  className,
  ...reste
}: KanbanProps<T>) {
  const id = useId();
  const reduit = useMotionReduite();
  const racine = useRef<HTMLDivElement>(null);
  const aRefocaliser = useRef<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState('');
  const [refus, setRefus] = useState<string | null>(null);
  // Glisser au clavier : Espace (ou Entrée) saisit la carte, les flèches choisissent la colonne, Espace dépose, Échap annule.
  const [saisie, setSaisie] = useState<{ cle: string; cible: string } | null>(null);
  const [depliees, setDepliees] = useState<ReadonlySet<string>>(() => new Set());

  const { parColonne } = useMemo(() => placerCartes(colonnes, cartes, colonneDe), [colonnes, cartes, colonneDe]);

  // Après un déplacement, la carte est recréée dans sa nouvelle colonne : on lui rend le focus.
  useEffect(() => {
    const cle = aRefocaliser.current;
    if (cle === null) return;
    const cible = Array.from(racine.current?.querySelectorAll<HTMLElement>('[data-kanban-poignee]') ?? []).find(
      (el) => el.dataset.kanbanPoignee === cle,
    );
    if (cible) {
      cible.focus();
      aRefocaliser.current = null;
    }
  });

  const titreDe = (idColonne: string) => colonnes.find((c) => c.id === idColonne)?.titre ?? idColonne;

  const tenter = (carte: T, vers: string, rendreFocus: boolean) => {
    const decision = decider(carte, colonneDe(carte), vers, peutDeplacer);
    if (decision.type === 'aucun') return;
    if (decision.type === 'refus') {
      const message = `Déplacement refusé : ${decision.message}`;
      setRefus(message);
      setAnnonce(message);
      return;
    }
    setRefus(null);
    const colonne = colonnes.find((c) => c.id === vers);
    const apres = (parColonne[vers]?.length ?? 0) + 1;
    let texte = messageDeplacement(libelleCarte(carte), titreDe(vers));
    if (etatLimite(apres, colonne?.limite) === 'depassee') texte += `. Limite dépassée (${apres} / ${colonne?.limite})`;
    setAnnonce(texte);
    if (rendreFocus) aRefocaliser.current = cleCarte(carte);
    // La carte déplacée reste visible même au-delà de `cartesMax` : la colonne d'arrivée est dépliée.
    if (cartesMax !== undefined) setDepliees((d) => (d.has(vers) ? d : new Set(d).add(vers)));
    onDeplacer(carte, vers);
  };

  const surToucheCarte = (e: KeyboardEvent<HTMLButtonElement>, carte: T) => {
    const cle = cleCarte(carte);
    const nom = libelleCarte(carte);
    const enSaisie = saisie?.cle === cle ? saisie : null;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!enSaisie) {
        setRefus(null);
        setSaisie({ cle, cible: colonneDe(carte) });
        setAnnonce(
          `Carte ${nom} saisie dans ${titreDe(colonneDe(carte))}. Flèches gauche et droite pour choisir la colonne, Espace pour déposer, Échap pour annuler.`,
        );
        return;
      }
      setSaisie(null);
      if (enSaisie.cible === colonneDe(carte)) setAnnonce(`Carte ${nom} reposée dans ${titreDe(enSaisie.cible)}`);
      else tenter(carte, enSaisie.cible, true);
      return;
    }
    if (e.key === 'Escape') {
      if (enSaisie) {
        e.preventDefault();
        setSaisie(null);
        setAnnonce(`Déplacement annulé : ${nom} reste dans ${titreDe(colonneDe(carte))}`);
      } else if (refus) setRefus(null);
      return;
    }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const sens = e.key === 'ArrowLeft' ? -1 : 1;
    if (enSaisie) {
      const cible = colonneVoisine(colonnes, enSaisie.cible, sens);
      if (!cible) return;
      setSaisie({ cle, cible });
      setAnnonce(`Colonne cible : ${titreDe(cible)}`);
      return;
    }
    const vers = colonneVoisine(colonnes, colonneDe(carte), sens);
    if (vers) tenter(carte, vers, true);
  };

  const trouverCarte = (cle: string | null): T | undefined => (cle === null ? undefined : cartes.find((c) => cleCarte(c) === cle));

  const surDepot = (e: DragEvent<HTMLElement>, idColonne: string) => {
    e.preventDefault();
    const carte = trouverCarte(enCours);
    setSurvol(null);
    setEnCours(null);
    if (carte) tenter(carte, idColonne, false);
  };

  return (
    <div ref={racine} className={cx('flex flex-col gap-3', className)} data-testid={reste['data-testid'] ?? 'kanban'}>
      <p id={`${id}-aide`} className="sr-only">
        Sur la poignée d’une carte : Espace saisit la carte, les flèches gauche et droite choisissent la colonne, Espace la dépose, Échap
        annule. Sans saisie, les flèches la déplacent vers la colonne voisine. Le bouton « Déplacer vers… » et la souris restent possibles.
      </p>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="kanban-annonce">
        {annonce}
      </div>
      {refus && (
        <div
          role="alert"
          data-testid="kanban-refus"
          className="flex items-center gap-2 rounded-ctl border border-danger-line bg-danger-bg px-3 py-2 text-[13px] text-danger"
        >
          <span className="flex-1">{refus}</span>
          <button
            type="button"
            onClick={() => setRefus(null)}
            className={cx('rounded-md px-2 py-1 text-[12px] font-medium hover:bg-surface-hover', CLASSE_FOCUS)}
          >
            Fermer
          </button>
        </div>
      )}
      <LayoutGroup id={id}>
        <div role="group" aria-label={libelle} className="flex items-start gap-4 overflow-x-auto pb-2">
          {colonnes.map((colonne) => {
            const liste = parColonne[colonne.id] ?? [];
            const garder = (c: T) => {
              const cle = cleCarte(c);
              return cle === saisie?.cle || cle === enCours;
            };
            const rendues =
              cartesMax === undefined || depliees.has(colonne.id) || liste.length <= cartesMax
                ? liste
                : liste.filter((c, i) => i < cartesMax || garder(c));
            const masquees = liste.length - rendues.length;
            const etat = etatLimite(liste.length, colonne.limite);
            const idTitre = `${id}-titre-${colonne.id}`;
            const cible = survol === colonne.id || saisie?.cible === colonne.id;
            return (
              <section
                key={colonne.id}
                aria-labelledby={idTitre}
                data-testid={`kanban-colonne-${colonne.id}`}
                data-survol={cible || undefined}
                onDragOver={(e) => {
                  if (enCours === null) return;
                  e.preventDefault();
                  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                  if (survol !== colonne.id) setSurvol(colonne.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol((s) => (s === colonne.id ? null : s));
                }}
                onDrop={(e) => surDepot(e, colonne.id)}
                className={cx(
                  'flex shrink-0 flex-col gap-3 rounded-card border bg-surface-2 p-3 transition-colors duration-150',
                  largeurColonne,
                  etat === 'depassee' ? 'border-danger-line' : 'border-line',
                  cible && 'border-accent bg-accent-soft',
                )}
              >
                <header className="flex items-center gap-2">
                  <h3 id={idTitre} className="m-0 flex-1 truncate text-[14px] font-semibold">
                    {colonne.titre}
                  </h3>
                  {etat === 'depassee' && (
                    <span className="rounded-md bg-danger-bg px-2 py-0.5 text-[12px] font-medium text-danger" data-testid="kanban-alerte">
                      Limite dépassée
                    </span>
                  )}
                  {etat === 'atteinte' && (
                    <span className="rounded-md bg-warning-bg px-2 py-0.5 text-[12px] font-medium text-warning">Limite atteinte</span>
                  )}
                  <span
                    className="rounded-md bg-neutral-bg px-2 py-0.5 font-mono text-[12px] text-neutral"
                    aria-label={libelleCompteurAccessible(liste.length, colonne.limite)}
                    data-testid={`kanban-compteur-${colonne.id}`}
                  >
                    {libelleCompteur(liste.length, colonne.limite)}
                  </span>
                </header>
                {enteteColonne && <div data-testid={`kanban-entete-${colonne.id}`}>{enteteColonne(colonne)}</div>}
                {liste.length === 0 && (
                  <div
                    className="rounded-ctl border border-dashed border-line-strong px-3 py-6 text-center text-[13px] text-muted"
                    data-testid={`kanban-vide-${colonne.id}`}
                  >
                    {vide ? vide(colonne) : 'Aucune carte'}
                  </div>
                )}
                <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={`Cartes de ${colonne.titre}`}>
                  {rendues.map((carte) => {
                    const cle = cleCarte(carte);
                    const nom = libelleCarte(carte);
                    const glisse = enCours === cle;
                    const saisieIci = saisie?.cle === cle;
                    const autres = colonnes.filter((c) => c.id !== colonne.id);
                    return (
                      <ElementCarte key={cle} layoutId={`${id}-${cle}`} animee={!reduit}>
                        <div
                          role="group"
                          draggable
                          aria-label={nom}
                          data-kanban-carte={cle}
                          data-glisse={glisse || undefined}
                          data-saisie={saisieIci || undefined}
                          onDragStart={(e) => {
                            e.dataTransfer?.setData('text/plain', cle);
                            if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
                            setEnCours(cle);
                          }}
                          onDragEnd={() => {
                            setEnCours(null);
                            setSurvol(null);
                          }}
                          className={cx(
                            'surface-plate relative cursor-grab p-3 text-[13px] text-ink active:cursor-grabbing',
                            'transition-shadow duration-150',
                            CLASSE_FOCUS,
                            glisse && !reduit && 'rotate-2 shadow-pop',
                            glisse && reduit && 'border-accent',
                            saisieIci && 'shadow-pop outline outline-2 outline-offset-2 outline-focus',
                          )}
                        >
                          <button
                            type="button"
                            aria-label={`Déplacer ${nom} au clavier`}
                            aria-describedby={`${id}-aide`}
                            aria-keyshortcuts="Space ArrowLeft ArrowRight Escape"
                            aria-pressed={saisieIci}
                            data-kanban-poignee={cle}
                            onKeyDown={(e) => surToucheCarte(e, carte)}
                            onBlur={() => setSaisie((s) => (s?.cle === cle ? null : s))}
                            className={cx(
                              'absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-hover hover:text-ink',
                              CLASSE_FOCUS,
                            )}
                          >
                            <Icon nom="poignee" taille={16} epaisseur={2} />
                          </button>
                          {autres.length > 0 && (
                            <div className="absolute right-9 top-1.5" role="group" aria-label={`Déplacer ${nom}`}>
                              <MenuActions
                                libelle="Déplacer vers…"
                                icone="plus-horizontal"
                                variante="fantome"
                                taille="sm"
                                actions={autres.map((c) => ({
                                  id: c.id,
                                  libelle: c.titre,
                                  onSelect: () => tenter(carte, c.id, true),
                                }))}
                                data-testid={`kanban-deplacer-${cle}`}
                              />
                            </div>
                          )}
                          <div className={autres.length > 0 ? 'pr-16' : 'pr-8'}>{rendreCarte(carte)}</div>
                        </div>
                      </ElementCarte>
                    );
                  })}
                </ul>
                {masquees > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      // Le bouton disparaît : le focus clavier passe sur la première carte dépliée.
                      const premiere = liste.find((c) => !rendues.includes(c));
                      if (premiere !== undefined) aRefocaliser.current = cleCarte(premiere);
                      setDepliees((d) => new Set(d).add(colonne.id));
                    }}
                    className={cx(
                      'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-ctl border border-dashed border-line-strong px-3 text-[13px] font-medium text-link hover:bg-surface-hover',
                      CLASSE_FOCUS,
                    )}
                    data-testid={`kanban-afficher-${colonne.id}`}
                  >
                    <Icon nom="chevron-bas" taille={14} />
                    Afficher {masquees === 1 ? 'l’autre carte' : `les ${masquees} autres cartes`}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
}
