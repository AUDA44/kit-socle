import { useMemo, useSyncExternalStore } from 'react';
import { registreActif, type DefinitionRoute, type Registre, type Route } from '@core/registry';

/** Paramètres de requête du hash (`#/tickets?vue=kanban` → `{ vue: 'kanban' }`). */
export type Query = Record<string, string>;

export interface Emplacement {
  /** Chemin normalisé, commence par `/`, sans `/` final (sauf racine). */
  chemin: string;
  /** Segments décodés du chemin. */
  segments: string[];
  query: Query;
}

export type { Route } from '@core/registry/types';

/** Chemin d'accueil préféré (si un module le déclare), sinon la première entrée du menu. */
export const ROUTE_PAR_DEFAUT = '/accueil';

/** Route d'un chemin inconnu (ou d'un écran d'un module inactif). */
export const ROUTE_INTROUVABLE = 'introuvable';

const decoder = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Analyse un hash (`#/a/b?x=1`) ; accepte aussi une chaîne sans `#`. */
export function parseHash(hash: string): Emplacement {
  let brut = hash.startsWith('#') ? hash.slice(1) : hash;
  const iQ = brut.indexOf('?');
  const chaineQuery = iQ >= 0 ? brut.slice(iQ + 1) : '';
  brut = iQ >= 0 ? brut.slice(0, iQ) : brut;
  const segments = brut
    .split('/')
    .filter((s) => s.length > 0)
    .map(decoder);
  const query: Query = {};
  if (chaineQuery) {
    new URLSearchParams(chaineQuery).forEach((valeur, cle) => {
      if (cle) query[cle] = valeur;
    });
  }
  return { chemin: '/' + segments.map(encodeURIComponent).join('/'), segments, query };
}

/** Construit un hash `#/chemin?cle=valeur` ; les valeurs vides ou absentes sont omises. */
export function formatHash(chemin: string, query: Partial<Query> = {}): string {
  const segments = chemin.split('/').filter((s) => s.length > 0);
  const params = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(query)) {
    if (valeur !== undefined && valeur !== '') params.set(cle, valeur);
  }
  const q = params.toString();
  return '#/' + segments.join('/') + (q ? `?${q}` : '');
}

/** Chemin de la page d'accueil pour le registre donné. */
export function cheminParDefaut(registre: Registre = registreActif()): string {
  if (registre.routes.some((r) => r.chemin === ROUTE_PAR_DEFAUT)) return ROUTE_PAR_DEFAUT;
  return registre.menu[0]?.chemin ?? '/connexion';
}

/** Vrai si une route de ce nom est déclarée par le socle ou un module actif. */
export function routeExiste(nom: string, registre: Registre = registreActif()): boolean {
  return registre.routes.some((r) => r.nom === nom);
}

interface SegmentMotif {
  litteral?: string;
  parametre?: string;
  facultatif: boolean;
}

function decouperMotif(motif: string): SegmentMotif[] {
  return motif
    .split('/')
    .filter((s) => s.length > 0)
    .map((s) =>
      s.startsWith(':') ? { parametre: s.slice(1).replace(/\?$/, ''), facultatif: s.endsWith('?') } : { litteral: s, facultatif: false },
    );
}

/** Paramètres extraits si les segments correspondent à la route, sinon `null`. */
function correspondre(definition: DefinitionRoute, segments: readonly string[]): Route | null {
  const motif = decouperMotif(definition.chemin);
  if (segments.length > motif.length) return null;
  const route: Route = { nom: definition.nom };
  for (const [i, m] of motif.entries()) {
    const valeur = segments[i];
    if (m.litteral !== undefined) {
      if (valeur !== m.litteral) return null;
      continue;
    }
    const nom = m.parametre ?? '';
    const regle = definition.parametres?.[nom];
    if (valeur === undefined) {
      if (!m.facultatif) return null;
      if (regle?.defaut !== undefined) route[nom] = regle.defaut;
      continue;
    }
    if (regle?.valeurs && !regle.valeurs.includes(valeur)) return null;
    route[nom] = valeur;
  }
  return route;
}

const nbLitteraux = (d: DefinitionRoute) => decouperMotif(d.chemin).filter((m) => m.litteral !== undefined).length;

/** Associe un emplacement à une route du registre (la plus spécifique), `introuvable` sinon. */
export function resoudreRoute(emplacement: Pick<Emplacement, 'segments' | 'chemin'>, registre: Registre = registreActif()): Route {
  const segments = emplacement.segments.length > 0 ? emplacement.segments : parseHash(cheminParDefaut(registre)).segments;
  let meilleure: { route: Route; score: number } | null = null;
  for (const definition of registre.routes) {
    const route = correspondre(definition, segments);
    if (!route) continue;
    const score = nbLitteraux(definition);
    if (!meilleure || score > meilleure.score) meilleure = { route, score };
  }
  return meilleure?.route ?? { nom: ROUTE_INTROUVABLE, chemin: emplacement.chemin };
}

/** Chemin canonique d'une route (inverse de `resoudreRoute`). */
export function cheminDe(route: Route, registre: Registre = registreActif()): string {
  if (route.nom === ROUTE_INTROUVABLE) return route.chemin ?? '/';
  const definition = registre.routes.find((r) => r.nom === route.nom);
  if (!definition) return '/' + encodeURIComponent(route.nom);
  const parties: string[] = [];
  for (const m of decouperMotif(definition.chemin)) {
    if (m.litteral !== undefined) {
      parties.push(m.litteral);
      continue;
    }
    const valeur = route[m.parametre ?? ''] ?? definition.parametres?.[m.parametre ?? '']?.defaut;
    if (valeur === undefined || valeur === '') break;
    parties.push(encodeURIComponent(valeur));
  }
  return '/' + parties.join('/');
}

/** Lien `href` vers une route, avec paramètres optionnels. */
export function lien(route: Route, query?: Partial<Query>): string {
  return formatHash(cheminDe(route), query);
}

export interface OptionsNavigation {
  /** Remplace l'entrée courante de l'historique au lieu d'en ajouter une. */
  remplacer?: boolean;
}

/** Navigue vers un chemin (`/tickets`) ou une route, avec paramètres. */
export function navigate(cible: string | Route, query?: Partial<Query>, options: OptionsNavigation = {}): void {
  const hash = formatHash(typeof cible === 'string' ? cible : cheminDe(cible), query);
  if (window.location.hash === hash) return;
  if (options.remplacer) {
    const url = window.location.href.split('#')[0] + hash;
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

/** Met à jour un ou plusieurs paramètres de la route courante (valeur vide = suppression). */
export function modifierQuery(modifs: Partial<Query>, options: OptionsNavigation = { remplacer: true }): void {
  const courant = parseHash(window.location.hash);
  navigate(courant.chemin, { ...courant.query, ...modifs }, options);
}

const abonner = (rappel: () => void) => {
  window.addEventListener('hashchange', rappel);
  return () => window.removeEventListener('hashchange', rappel);
};
const lireHash = () => window.location.hash;

export interface RouteCourante {
  route: Route;
  emplacement: Emplacement;
}

/** Route courante, mise à jour à chaque changement de hash. */
export function useRoute(): RouteCourante {
  const hash = useSyncExternalStore(abonner, lireHash, () => '');
  return useMemo(() => {
    const emplacement = parseHash(hash);
    return { emplacement, route: resoudreRoute(emplacement) };
  }, [hash]);
}
