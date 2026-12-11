/**
 * Registre des modules : assemble routes, menu, droits, collections et raccourcis déclarés par le socle
 * et les modules actifs. `installerRegistre` le rend actif pour l'application (main.tsx) et les tests.
 */
import { enregistrerCollections } from '@core/domain/collections';
import { verifierParametres } from '@core/domain/parametres';
import { SECTIONS_MENU, type ContexteModule, type DefinitionRoute, type ModuleDefinition, type Registre } from './types';

function verifierUnicite(type: string, ids: readonly string[]): void {
  const vus = new Set<string>();
  for (const id of ids) {
    if (vus.has(id)) throw new Error(`${type} « ${id} » déclaré(e) deux fois dans le registre.`);
    vus.add(id);
  }
}

/** Construit le registre ; lève une erreur en cas de doublon (module, route, chemin, menu, droit, collection). */
export function construireRegistre(modules: readonly ModuleDefinition[]): Registre {
  verifierParametres();
  verifierUnicite(
    'Module',
    modules.map((m) => m.id),
  );
  const routes = modules.flatMap((m) => m.routes.map((r) => ({ ...r, module: m.id })));
  verifierUnicite(
    'Route',
    routes.map((r) => r.nom),
  );
  verifierUnicite(
    'Chemin',
    routes.map((r) => r.chemin),
  );
  const menu = modules
    .flatMap((m) => m.menu.map((e) => ({ ...e, module: m.id })))
    .sort((a, b) => SECTIONS_MENU.indexOf(a.section) - SECTIONS_MENU.indexOf(b.section) || a.ordre - b.ordre);
  verifierUnicite(
    'Entrée de menu',
    menu.map((e) => e.id),
  );
  const droits = modules.flatMap((m) => m.droits);
  verifierUnicite(
    'Droit',
    droits.map((d) => d.id),
  );
  const collections = modules.flatMap((m) => m.collections);
  verifierUnicite(
    'Collection',
    collections.map((c) => c.nom),
  );
  const raccourcis = modules.flatMap((m) => m.raccourcis ?? []);
  verifierUnicite(
    'Raccourci',
    raccourcis.map((r) => r.action),
  );
  return { modules, routes, menu, droits, collections, raccourcis };
}

let actif: Registre | null = null;

/** Rend le registre actif et alimente le catalogue des collections. */
export function installerRegistre(registre: Registre): void {
  enregistrerCollections(registre.collections);
  actif = registre;
}

/** Registre installé (lève une erreur s'il n'y en a pas). */
export function registreActif(): Registre {
  if (!actif) throw new Error('Aucun registre de modules installé (installerRegistre).');
  return actif;
}

/** Appelle `initialiser` de chaque module ; renvoie la fonction d'arrêt globale. */
export function demarrerModules(registre: Registre, ctx: ContexteModule): () => void {
  const arrets: (() => void)[] = [];
  for (const m of registre.modules) {
    const arret = m.initialiser?.(ctx);
    if (arret) arrets.push(arret);
  }
  return () => {
    for (const arret of arrets.reverse()) arret();
  };
}

/**
 * Adresses concrètes des écrans, pour les contrôles de fin de lot (accessibilité, clavier, captures) :
 * un paramètre à valeurs déclarées donne une adresse par valeur (`/admin/:onglet?` → `/admin/utilisateurs`, …) ;
 * un paramètre facultatif sans valeurs est omis ; une route à paramètre obligatoire sans valeurs n'est pas contrôlable.
 */
export function cheminsConcrets(routes: readonly Pick<DefinitionRoute, 'chemin' | 'parametres'>[]): string[] {
  const resultat: string[] = [];
  for (const { chemin, parametres } of routes) {
    let variantes = [''];
    let controlable = true;
    for (const segment of chemin.split('/').filter(Boolean)) {
      const m = /^:([A-Za-z0-9_]+)(\?)?$/.exec(segment);
      if (!m) {
        variantes = variantes.map((v) => `${v}/${segment}`);
        continue;
      }
      const valeurs = parametres?.[m[1]!]?.valeurs;
      if (valeurs?.length) variantes = variantes.flatMap((v) => valeurs.map((x) => `${v}/${x}`));
      else if (!m[2]) controlable = false;
    }
    if (controlable) resultat.push(...variantes.map((v) => v || '/'));
  }
  return [...new Set(resultat)];
}
