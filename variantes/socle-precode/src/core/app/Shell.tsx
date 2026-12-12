import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Avatar, cx, Icon } from '@core/ui';
import { useModal } from '@core/ui/useModal';
import { useMotionReduite } from '@core/ui/useMotionReduite';
import { registreActif, SECTIONS_MENU, type EntreeMenuEnregistree, type Registre } from '@core/registry';
import { selectionnerPret, useApp } from '@core/store';
import { useLecture } from './lecture';
import type { Route } from './router';
import { formatHash } from './router';
import type { DonneesShell, EtatSynchro } from './shellData';
import { NOM_APPLICATION, SOUS_TITRE_APPLICATION } from '@core/app/marque';
import { deProjet, motProjet } from '@core/domain/parametres';
import { initialeApplication } from './favicon';
import { useEcranLarge } from './useEcranLarge';
import { basculerSection, cleMenuPlie, deplierSectionActive, lireSectionsPliees, memoriserSectionsPliees } from './menuPliable';

interface SectionAffichee {
  titre: (typeof SECTIONS_MENU)[number];
  entrees: readonly EntreeMenuEnregistree[];
}

/** Menu latéral construit depuis le registre : sections dans l'ordre de la maquette, sections vides omises. */
export function sectionsMenu(registre: Registre = registreActif()): SectionAffichee[] {
  return SECTIONS_MENU.map((titre) => ({ titre, entrees: registre.menu.filter((e) => e.section === titre) })).filter(
    (s) => s.entrees.length > 0,
  );
}

/**
 * Routes pour lesquelles une entrée est active : `actifSur`, sinon les routes du module ayant le même chemin ; plus les routes
 * qui se déclarent sous cette entrée (`actifSous`, écrans sans entrée propre).
 */
export function routesActives(entree: EntreeMenuEnregistree, registre: Registre): readonly string[] {
  const propres = entree.actifSur ?? registre.routes.filter((r) => r.chemin === entree.chemin).map((r) => r.nom);
  const sous = registre.routes.filter((r) => r.actifSous === entree.id).map((r) => r.nom);
  return sous.length === 0 ? propres : [...propres, ...sous];
}

const POINT_SYNCHRO: Record<EtatSynchro, string> = {
  ok: 'bg-side-ok',
  attente: 'bg-st-jalon',
  erreur: 'bg-st-retard',
  demo: 'bg-st-avenir',
};

/** Routes dont le contenu est produit à chaque construction et ne peut pas avoir de capture de référence stable. */
const ROUTES_CONTENU_GENERE = new Set(['qualite']); // écran du module optionnel Qualité

const BOUTON_PIED =
  'inline-flex flex-none items-center justify-center rounded-lg text-side-ink hover:bg-side-hover hover:text-side-ink-strong';

function SelecteurProjet({ donnees, onChoisir, reduit }: { donnees: DonneesShell; onChoisir: (code: string) => void; reduit: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  const idMenu = useId();
  const conteneur = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const surClic = (e: MouseEvent) => {
      if (!conteneur.current?.contains(e.target as Node)) setOuvert(false);
    };
    // Échap ferme d'abord ce menu, pas la fenêtre qui le contient (tiroir) : écouteur posé sur `window` en capture, avant
    // celui de la fenêtre modale (sur `document`), et propagation arrêtée.
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOuvert(false);
      }
    };
    document.addEventListener('mousedown', surClic);
    window.addEventListener('keydown', surTouche, true);
    conteneur.current?.querySelector<HTMLElement>('[role="menuitemradio"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', surClic);
      window.removeEventListener('keydown', surTouche, true);
    };
  }, [ouvert]);

  // Un seul projet accessible (mot choisi dans src/parametres.ts) : nom affiché sans menu (rien à choisir).
  if (donnees.projets.length <= 1) {
    return (
      <div
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-ctl border border-side-select-line bg-side-select px-3 text-[13px] text-side-ink-strong"
        title={reduit ? donnees.projet.nom : undefined}
        data-testid="espace-courant"
      >
        {reduit ? (
          <>
            <Icon nom="dossier" taille={18} />
            <span className="sr-only">
              {motProjet({ majuscule: true })} : {donnees.projet.nom}
            </span>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="h-2 w-2 flex-none rounded-full bg-side-ok" />
            <span className="flex-1 truncate">
              <span className="sr-only">{motProjet({ majuscule: true })} : </span>
              {donnees.projet.nom}
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <div ref={conteneur} className="relative min-w-0 flex-1">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={ouvert ? idMenu : undefined}
        aria-label={`${motProjet({ majuscule: true })} : ${donnees.projet.nom}. Changer ${deProjet()}`}
        title={reduit ? donnees.projet.nom : undefined}
        onClick={() => setOuvert((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 rounded-ctl border border-side-select-line bg-side-select px-3 text-left text-[13px] text-side-ink-strong"
        data-testid="selecteur-projet"
      >
        {reduit ? (
          <Icon nom="dossier" taille={18} />
        ) : (
          <>
            <span aria-hidden="true" className="h-2 w-2 flex-none rounded-full bg-side-ok" />
            <span className="flex-1 truncate">{donnees.projet.nom}</span>
            <Icon nom="chevron-bas" taille={14} epaisseur={2} />
          </>
        )}
      </button>
      {ouvert && (
        <div
          id={idMenu}
          role="menu"
          aria-label={motProjet({ pluriel: true, majuscule: true })}
          className={cx(
            'absolute left-0 top-full z-50 mt-1 flex flex-col gap-0.5 rounded-ctl border border-side-select-line bg-side-select p-1 shadow-pop',
            reduit ? 'w-72 max-w-[80vw]' : 'right-0',
          )}
        >
          {donnees.projets.map((p) => {
            const actif = p.code === donnees.projet.code;
            return (
              <button
                key={p.code}
                type="button"
                role="menuitemradio"
                aria-checked={actif}
                onClick={() => {
                  onChoisir(p.code);
                  setOuvert(false);
                }}
                className="flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-side-ink hover:bg-side-hover hover:text-side-ink-strong"
              >
                <span className="w-4 flex-none">{actif && <Icon nom="coche" taille={14} epaisseur={2} />}</span>
                <span className="flex-1 truncate">{p.nom}</span>
                <span className="font-mono text-[11px] text-side-count">{p.code}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface ShellProps {
  route: Route;
  donnees: DonneesShell;
  presentation: boolean;
  onChoisirProjet: (code: string) => void;
  onDeconnexion: () => void;
  /** Ouvre « Changer le mot de passe » (compte connecté). */
  onChangerMotDePasse?: () => void;
  /** Ouvre le thème d'affichage et les préférences personnelles de confort visuel. */
  onChoisirTheme?: () => void;
  /** Entrées du menu affichées (droits du rôle courant) ; toutes par défaut. */
  entreeVisible?: (entree: EntreeMenuEnregistree) => boolean;
  children: ReactNode;
}

/**
 * Tiroir du menu (téléphone et tablette, v24.2) : glisse depuis la gauche par-dessus la page, fond assombri. Fenêtre modale :
 * focus piégé puis rendu au bouton « Menu », fermeture par Échap, par un clic sur le fond ou après le choix d'une page ;
 * défilement de la page bloqué tant qu'il est ouvert ; sans animation en mouvement réduit.
 */
function TiroirMenu({ id, ouvert, onFermer, children }: { id: string; ouvert: boolean; onFermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduit = useMotionReduite();
  useModal(ref, ouvert, onFermer);

  useEffect(() => {
    if (!ouvert) return;
    // Défilement bloqué ; la place de la barre de défilement est gardée (pas de décalage de la page sur un poste).
    const racine = document.documentElement;
    const avant = { overflow: racine.style.overflow, gouttiere: racine.style.scrollbarGutter };
    racine.style.overflow = 'hidden';
    racine.style.scrollbarGutter = 'stable';
    return () => {
      racine.style.overflow = avant.overflow;
      racine.style.scrollbarGutter = avant.gouttiere;
    };
  }, [ouvert]);

  return createPortal(
    <AnimatePresence>
      {ouvert && (
        <div className="fixed inset-0 z-40" data-testid="tiroir-menu-fond">
          <motion.div
            className="absolute inset-0 bg-overlay"
            onClick={onFermer}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduit ? 0 : 0.2 }}
            aria-hidden="true"
            data-testid="tiroir-menu-voile"
          />
          <motion.div
            ref={ref}
            id={id}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            tabIndex={-1}
            className="absolute bottom-0 left-0 top-0 flex w-full flex-col overflow-y-auto overscroll-contain fond-menu-opaque text-side-ink shadow-pop outline-none sm:w-[320px] sm:max-w-[85vw]"
            initial={reduit ? false : { x: '-100%' }}
            animate={{ x: 0 }}
            exit={reduit ? { opacity: 0 } : { x: '-100%' }}
            transition={{ duration: reduit ? 0 : 0.3, ease: [0.2, 0.8, 0.2, 1] }}
            data-testid="menu-tiroir"
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/**
 * Coquille. Écran large (à partir de `SEUIL_BUREAU_PX`, src/core/app/seuils.ts) : menu latéral sombre, réductible, et zone
 * principale. Téléphone et tablette : barre d'en-tête fixe (bouton « Menu », logo, nom, actions des modules comme la cloche)
 * et menu complet dans un tiroir.
 */
export function Shell({
  route,
  donnees,
  presentation,
  onChoisirProjet,
  onDeconnexion,
  onChangerMotDePasse,
  onChoisirTheme,
  entreeVisible = () => true,
  children,
}: ShellProps) {
  const registre = registreActif();
  const pret = useApp(selectionnerPret);
  const etatLecture = useLecture();
  const large = useEcranLarge();
  /** Droit de la route (rôle) et, si l'entrée le déclare, sa condition propre (ex. profil du compte). */
  const montree = (e: EntreeMenuEnregistree) => entreeVisible(e) && (e.visible?.(etatLecture) ?? true);
  const [menuReduit, setMenuReduit] = useState(false);
  const [tiroirOuvert, setTiroirOuvert] = useState(false);
  const idSections = useId();
  const idTiroir = useId();
  // Passage à un écran large tiroir ouvert (rotation, fenêtre agrandie) : le tiroir n'existe plus, il est fermé.
  if (large && tiroirOuvert) setTiroirOuvert(false);
  const sections = sectionsMenu(registre)
    .map((s) => ({ ...s, entrees: s.entrees.filter(montree) }))
    .filter((s) => s.entrees.length > 0);
  const estActive = (e: EntreeMenuEnregistree) => routesActives(e, registre).includes(route.nom);
  const sectionActive = sections.find((s) => s.entrees.some(estActive))?.titre ?? null;
  /** Sections pliées : mémorisées par compte sur le poste ; celle de l'écran courant est dépliée à chaque arrivée. */
  const cleMenu = cleMenuPlie(donnees.utilisateur?.login ?? donnees.utilisateur?.nom);
  const [pli, setPli] = useState(() => ({
    cle: cleMenu,
    route: route.nom,
    pliees: deplierSectionActive(lireSectionsPliees(cleMenu), sectionActive),
  }));
  if (pli.cle !== cleMenu || pli.route !== route.nom) {
    const base = pli.cle !== cleMenu ? lireSectionsPliees(cleMenu) : pli.pliees;
    setPli({ cle: cleMenu, route: route.nom, pliees: deplierSectionActive(base, sectionActive) });
  }
  const basculer = (titre: string) => {
    const pliees = basculerSection(pli.pliees, titre);
    memoriserSectionsPliees(cleMenu, pliees);
    setPli({ ...pli, pliees });
  };
  /** Sous le nom du compte : libellé fourni par un module (ex. profil), sinon celui du rôle. */
  const libelleCompte =
    (pret ? registre.modules.map((m) => m.libelleCompte?.(etatLecture) ?? null).find((l) => l !== null) : null) ??
    donnees.utilisateur?.role;

  const fermerTiroir = () => setTiroirOuvert(false);
  /** Dans le tiroir, une action qui ouvre une autre fenêtre ferme d'abord le tiroir (une seule fenêtre à la fois). */
  const depuisTiroir = (action: () => void) => (large ? action : () => (fermerTiroir(), action()));
  const actionsModules = (classe: string) =>
    registre.modules.map((module) => {
      const ActionCoquille = module.actionCoquille;
      return ActionCoquille ? (
        <div key={module.id} className={classe}>
          <ActionCoquille />
        </div>
      ) : null;
    });

  const logo = (
    <div
      aria-hidden="true"
      className="flex h-9 w-9 flex-none items-center justify-center rounded-ctl bg-accent text-[16px] font-bold text-accent-ink"
      data-testid="logo-application"
    >
      {initialeApplication(NOM_APPLICATION)}
    </div>
  );

  /** Contenu du menu, le même dans le menu latéral (écran large) et dans le tiroir (téléphone, tablette). */
  const reduit = large && menuReduit;
  const contenuMenu = (
    <>
      <div className={cx('flex flex-none items-center gap-2 pb-3 pt-1.5', reduit ? 'flex-col' : 'px-1')} data-testid="entete-menu">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {logo}
          <div className={reduit ? 'sr-only' : 'flex min-w-0 flex-col'}>
            <span className="text-[15px] font-semibold text-side-ink-strong [overflow-wrap:anywhere]">{NOM_APPLICATION}</span>
            <span className="text-[12px] text-side-sub [overflow-wrap:anywhere]">{SOUS_TITRE_APPLICATION}</span>
          </div>
        </div>

        {large ? (
          <button
            type="button"
            onClick={() => setMenuReduit((actuel) => !actuel)}
            aria-label={menuReduit ? 'Développer le menu' : 'Réduire le menu'}
            title={menuReduit ? 'Développer le menu' : 'Réduire le menu'}
            aria-expanded={!menuReduit}
            aria-controls="navigation-principale"
            className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg hover:bg-side-hover hover:text-side-ink-strong"
            data-testid="basculer-menu"
          >
            <Icon nom={menuReduit ? 'chevron-droite' : 'chevron-gauche'} taille={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={fermerTiroir}
            aria-label="Fermer le menu"
            className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-lg hover:bg-side-hover hover:text-side-ink-strong"
            data-testid="fermer-menu"
          >
            <Icon nom="fermer" taille={20} epaisseur={2} />
          </button>
        )}
      </div>

      <div className={cx('mx-1 mb-1.5 flex flex-none items-center gap-1.5', reduit && 'flex-col')} data-testid="outils-projet-menu">
        <SelecteurProjet donnees={donnees} onChoisir={onChoisirProjet} reduit={reduit} />
        {/* Téléphone et tablette : les actions des modules (cloche) sont dans la barre d'en-tête, toujours visibles. */}
        {large && actionsModules('flex flex-none items-center justify-center')}
      </div>

      <div className="liens-menu" data-testid="liens-menu">
        {sections.map((section, i) => {
          const liens = section.entrees.map((e) => {
            const actif = estActive(e);
            const compteur = pret ? (e.compteur?.(etatLecture) ?? undefined) : undefined;
            return (
              <a
                key={e.id}
                href={formatHash(e.chemin)}
                aria-current={actif ? 'page' : undefined}
                aria-label={reduit ? e.libelle : undefined}
                title={reduit ? e.libelle : undefined}
                data-testid={`nav-${e.id}`}
                // Tiroir : le choix d'une page le ferme (le lien change l'adresse, le focus revient au bouton « Menu »).
                onClick={large ? undefined : fermerTiroir}
                className={cx(
                  'flex items-center gap-2.5 rounded-ctl px-3 text-[14px] no-underline transition-colors duration-200 hover:text-side-ink-strong',
                  large ? 'min-h-10' : 'min-h-11',
                  reduit && 'justify-center',
                  actif
                    ? 'bg-side-active text-side-ink-strong shadow-[inset_0_0_0_1px_var(--side-active-ring)]'
                    : 'text-side-ink hover:bg-side-hover',
                )}
              >
                <Icon nom={e.icone} taille={18} />
                <span className={reduit ? 'sr-only' : 'min-w-0 [overflow-wrap:anywhere]'}>{e.libelle}</span>
                {!reduit && compteur !== undefined && (
                  <span className="ml-auto font-mono text-[12px] text-side-count" data-testid={`compteur-${e.id}`}>
                    {compteur}
                  </span>
                )}
              </a>
            );
          });
          // Section d'une seule entrée du même nom (Accueil) : l'entrée seule, sans en-tête à plier.
          if (section.entrees.length === 1 && section.entrees[0]!.libelle === section.titre) {
            return liens;
          }
          const pliee = pli.pliees.has(section.titre);
          const idListe = `${idSections}-section-${i}`;
          return [
            <button
              key={`${section.titre}-entete`}
              type="button"
              aria-expanded={!pliee}
              aria-controls={idListe}
              title={reduit ? `${section.titre} (${pliee ? 'déplier' : 'replier'})` : undefined}
              onClick={() => basculer(section.titre)}
              className={cx(
                'menu-section flex w-full items-center rounded-ctl text-side-sec hover:bg-side-hover hover:text-side-ink-strong',
                reduit
                  ? 'mt-3 min-h-6 justify-center gap-1.5'
                  : cx('mt-1.5 gap-2.5 px-3 text-[11px] uppercase tracking-[0.08em]', large ? 'min-h-8' : 'min-h-11'),
              )}
              data-testid={`section-${section.titre}`}
            >
              {reduit ? <span className="sr-only">{section.titre}</span> : section.titre}
            </button>,
            pliee ? (
              <div key={`${section.titre}-liste`} id={idListe} hidden />
            ) : (
              <div key={`${section.titre}-liste`} id={idListe} className="flex flex-col gap-0.5" data-testid={`liste-${section.titre}`}>
                {liens}
              </div>
            ),
          ];
        })}
      </div>

      <div
        className={cx('mt-auto flex flex-none flex-col gap-2.5 border-t border-side-line pb-1 pt-3.5', reduit ? 'items-center' : 'px-3')}
      >
        <div className="flex items-center gap-2 text-[12px] text-side-count" data-testid="etat-synchro" title={donnees.synchro.libelle}>
          <span aria-hidden="true" className={cx('h-2 w-2 flex-none rounded-full', POINT_SYNCHRO[donnees.synchro.etat])} />
          <span className={reduit ? 'sr-only' : undefined}>{donnees.synchro.libelle}</span>
        </div>
        <div className={cx('flex items-center gap-2.5', reduit && 'flex-col')}>
          {donnees.utilisateur ? (
            <>
              <Avatar nom={donnees.utilisateur.nom} couleur="bg-accent" bordure="border-side" />
              <div className={reduit ? 'sr-only' : 'flex min-w-0 flex-1 flex-col'}>
                <span className="truncate text-[13px] text-side-ink-strong">{donnees.utilisateur.nom}</span>
                <span className="truncate text-[12px] text-side-sub" title={libelleCompte} data-testid="libelle-compte">
                  {libelleCompte}
                </span>
              </div>
            </>
          ) : (
            <span className="flex-1 text-[13px] text-side-sub">Non connecté</span>
          )}
          {donnees.utilisateur && onChoisirTheme && (
            <button
              type="button"
              onClick={depuisTiroir(onChoisirTheme)}
              aria-label="Thème d’affichage"
              title="Thème d’affichage"
              className={cx(BOUTON_PIED, large ? 'h-9 w-9' : 'h-11 w-11')}
              data-testid="choisir-theme"
            >
              <Icon nom="palette" taille={18} />
            </button>
          )}
          {donnees.utilisateur && onChangerMotDePasse && (
            <button
              type="button"
              onClick={depuisTiroir(onChangerMotDePasse)}
              aria-label="Changer le mot de passe"
              title="Changer le mot de passe"
              className={cx(BOUTON_PIED, large ? 'h-9 w-9' : 'h-11 w-11')}
              data-testid="changer-mot-de-passe"
            >
              <Icon nom="verrou" taille={18} />
            </button>
          )}
          {donnees.utilisateur && (
            <button
              type="button"
              onClick={depuisTiroir(onDeconnexion)}
              aria-label="Se déconnecter"
              title="Se déconnecter"
              className={cx(BOUTON_PIED, large ? 'h-9 w-9' : 'h-11 w-11')}
              data-testid="deconnexion"
            >
              <Icon nom="deconnexion" taille={18} />
            </button>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className={cx('socle-coquille flex min-h-screen bg-bg', large ? 'flex-wrap' : 'flex-col')}>
      {/* Lien d'évitement (RGAA 12.7) : premier élément atteint au clavier. Le routage passe par le hash : le lien
          garde href="#contenu" pour les aides techniques, mais le clic place le focus sans changer d'adresse. */}
      <a
        href="#contenu"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('contenu')?.focus();
        }}
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 text-[13px] font-medium text-ink shadow-md focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        data-testid="aller-au-contenu"
      >
        Aller au contenu
      </a>
      {!presentation && large && (
        <nav
          aria-label="Navigation principale"
          id="navigation-principale"
          className={cx(
            'flex flex-col gap-0.5 bg-side py-[14px] text-side-ink',
            menuReduit ? 'w-[72px] flex-none px-2' : 'flex-[1_1_236px] px-3',
          )}
          data-testid="menu-lateral"
          data-surface="navigation"
          data-reduit={menuReduit}
        >
          {contenuMenu}
        </nav>
      )}
      {!presentation && !large && (
        <>
          <header
            className="entete-mobile sticky top-0 z-30 flex min-h-14 flex-none items-center gap-2 border-b border-side-line fond-menu-opaque py-1.5 pl-1.5 pr-2 text-side-ink"
            data-testid="entete-mobile"
          >
            <button
              type="button"
              onClick={() => setTiroirOuvert(true)}
              aria-label="Menu"
              aria-haspopup="dialog"
              aria-expanded={tiroirOuvert}
              aria-controls={tiroirOuvert ? idTiroir : undefined}
              className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-lg hover:bg-side-hover hover:text-side-ink-strong"
              data-testid="ouvrir-menu"
            >
              <Icon nom="menu" taille={22} epaisseur={2} />
            </button>
            {logo}
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-side-ink-strong" data-testid="entete-mobile-nom">
              {NOM_APPLICATION}
            </span>
            <div className="entete-mobile__actions flex flex-none items-center gap-1.5">
              {actionsModules('flex flex-none items-center')}
            </div>
          </header>
          <TiroirMenu id={idTiroir} ouvert={tiroirOuvert} onFermer={fermerTiroir}>
            <nav aria-label="Navigation principale" className="flex min-h-full flex-col gap-0.5 px-3 py-[14px]">
              {contenuMenu}
            </nav>
          </TiroirMenu>
        </>
      )}

      <main
        className={cx('flex min-w-0 flex-col gap-5 px-4 pb-14 pt-6 outline-none sm:px-8', large ? 'flex-[999_1_560px]' : 'flex-1')}
        id="contenu"
        tabIndex={-1}
        data-testid="contenu"
        // Écrans dont tout le contenu vient d'un rapport réécrit à chaque construction (module optionnel Qualité) :
        // masqués dans les captures de référence (mécanisme prévu par le test des captures), contrôlés pour le reste.
        data-capture-masque={ROUTES_CONTENU_GENERE.has(route.nom) ? '' : undefined}
      >
        {children}
      </main>
    </div>
  );
}
