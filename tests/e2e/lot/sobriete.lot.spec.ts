import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { REGLAGES_SOBRES } from '../../../src/core/themes/sobriete';
import { appUrl, ouvrirAvecApparence } from './app';
import { routesDeLApplication } from './routes';

// Sobriété numérique de fin de lot : pour chaque écran déclaré (hors adresses à paramètre), les trois indicateurs
// mesurés par la méthode EcoIndex (taille du DOM, nombre de requêtes, poids chargé), comparés aux budgets de
// package.json « sobriete ». Le poids budgété est celui que l'écran ajoute au fichier de l'application (lui-même
// limité par « budget.fichierMo », npm run budget). La note EcoIndex n'est pas calculée ici (méthode sous licence
// non commerciale) : elle s'obtient avec l'extension GreenIT-Analysis ou sur ecoindex.fr. Rapport écrit dans
// reports/sobriete.json, puis fiche RSE réécrite (même en cas de dépassement).
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const budgets = { mode: 'standard', domMax: 1000, requetesMax: 10, poidsMo: 1, ...(pkg.sobriete ?? {}) } as {
  mode: string;
  domMax: number;
  requetesMax: number;
  poidsMo: number;
};
const reglages = budgets.mode === 'sobre' ? REGLAGES_SOBRES : { decor: true, transparenceReduite: false };
const fichierApplication = appUrl.split('#')[0];

type Mesure = { route: string; dom: number; requetes: number; poidsKo: number; ajoutKo: number };
type Compteur = { requetes: number; enCours: number; tailles: Promise<{ application: boolean; octets: number }>[] };

/**
 * Compte les requêtes (même en échec) et le poids des réponses d'une page. Cache du navigateur coupé : une ressource déjà
 * chargée par un écran précédent est comptée de nouveau, comme à une ouverture dans un contexte neuf.
 */
async function compteur(page: Page): Promise<Compteur> {
  const c: Compteur = { requetes: 0, enCours: 0, tailles: [] };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const ignoree = (url: string) => url.startsWith('data:') || url.startsWith('blob:');
  page.on('request', (requete) => {
    if (ignoree(requete.url())) return;
    c.requetes += 1;
    c.enCours += 1;
  });
  page.on('requestfailed', (requete) => {
    if (!ignoree(requete.url())) c.enCours -= 1;
  });
  page.on('requestfinished', (requete) => {
    const url = requete.url();
    if (ignoree(url)) return;
    c.enCours -= 1;
    const sansAncre = url.split('#')[0] ?? url;
    const application = sansAncre === fichierApplication;
    if (url.startsWith('file:')) {
      c.tailles.push(Promise.resolve({ application, octets: statSync(fileURLToPath(sansAncre)).size }));
    } else {
      c.tailles.push(
        requete
          .sizes()
          .then((s) => ({ application, octets: s.responseBodySize + s.responseHeadersSize }))
          .catch(() => ({ application, octets: 0 })),
      );
    }
  });
  return c;
}

/** Écran stabilisé : aucune requête en cours pendant 300 ms (5 s au plus), puis deux comptages identiques du DOM. */
async function mesurerDom(page: Page, c: Compteur): Promise<number> {
  for (let attente = 0, calme = 0; attente < 5000 && calme < 300; attente += 50) {
    await page.waitForTimeout(50);
    calme = c.enCours > 0 ? 0 : calme + 50;
  }
  // Éléments du DOM, sans les enfants des images SVG (même convention que la méthode EcoIndex).
  const compter = () => page.evaluate(() => document.getElementsByTagName('*').length - document.querySelectorAll('svg *').length);
  let dom = await compter();
  for (let essai = 0; essai < 10; essai += 1) {
    await page.waitForTimeout(200);
    const suivant = await compter();
    if (suivant === dom) break;
    dom = suivant;
  }
  return dom;
}

/** Bilan des requêtes depuis `depuis` (nombre et rang de la première réponse à compter). */
async function bilan(c: Compteur, depuis: { requetes: number; reponses: number }) {
  const reponses = await Promise.all(c.tailles.slice(depuis.reponses));
  return {
    requetes: c.requetes - depuis.requetes,
    total: reponses.reduce((a, r) => a + r.octets, 0),
    ajout: reponses.filter((r) => !r.application).reduce((a, r) => a + r.octets, 0),
  };
}

function depassementsDe(mesures: Mesure[]): string[] {
  return mesures.flatMap((m) => [
    ...(m.dom > budgets.domMax ? [`${m.route} · DOM ${m.dom} éléments (budget ${budgets.domMax})`] : []),
    ...(m.requetes > budgets.requetesMax ? [`${m.route} · ${m.requetes} requêtes (budget ${budgets.requetesMax})`] : []),
    ...(m.ajoutKo > budgets.poidsMo * 1024
      ? [`${m.route} · ${(m.ajoutKo / 1024).toFixed(2)} Mo ajoutés au fichier de l'application (budget ${budgets.poidsMo} Mo)`]
      : []),
  ]);
}

// Page témoin : la mesure voit un DOM trop lourd et des requêtes en trop (même en échec), sinon elle ne protège de rien.
test('Sobriété : le contrôle détecte les dépassements (page témoin)', async ({ page }) => {
  const c = await compteur(page);
  const images = Array.from({ length: budgets.requetesMax + 1 }, (_, i) => `<img alt="" src="file:///absent-${i}.png">`).join('');
  await page.setContent(`<!doctype html><body>${'<div></div>'.repeat(budgets.domMax + 1)}${images}</body>`);
  const dom = await mesurerDom(page, c);
  const b = await bilan(c, { requetes: 0, reponses: 0 });
  const trouves = depassementsDe([{ route: 'témoin', dom, requetes: b.requetes, poidsKo: 0, ajoutKo: 0 }]);
  expect(trouves.map((t) => t.split(' · ')[1]!.split(' ')[0])).toEqual(['DOM', String(budgets.requetesMax + 1)]);
});

test('Sobriété : DOM, requêtes et poids de chaque écran', async ({ page }) => {
  test.setTimeout(300_000);
  // Une seule ouverture de l'application (coût de base : fichier et ressources du démarrage), puis chaque écran par son
  // ancre : ses requêtes et son poids s'ajoutent à ceux de l'ouverture, comme s'il était ouvert dans un contexte neuf.
  // (v24.2 : avant, l'application de plusieurs Mo était rechargée pour chaque écran, pour les mêmes chiffres.)
  const c = await compteur(page);
  await ouvrirAvecApparence(page, 'classique', 'clair', reglages);
  await mesurerDom(page, c);
  const ouverture = await bilan(c, { requetes: 0, reponses: 0 });
  const routes = await routesDeLApplication(page);

  const mesures: Mesure[] = [];
  for (const route of routes) {
    const depuis = { requetes: c.requetes, reponses: c.tailles.length };
    await page.evaluate((r) => (window.location.hash = r), route);
    const dom = await mesurerDom(page, c);
    const ecran = await bilan(c, depuis);
    mesures.push({
      route,
      dom,
      requetes: ouverture.requetes + ecran.requetes,
      poidsKo: Math.round((ouverture.total + ecran.total) / 1024),
      ajoutKo: Math.round((ouverture.ajout + ecran.ajout) / 1024),
    });
  }

  const depassements = depassementsDe(mesures);
  mkdirSync('reports', { recursive: true });
  writeFileSync(
    'reports/sobriete.json',
    `${JSON.stringify({ date: new Date().toISOString(), budgets, ecrans: mesures, depassements }, null, 2)}\n`,
  );
  // Fiche RSE réécrite avant le verdict, pour qu'un dépassement y figure aussi.
  try {
    execFileSync(process.execPath, ['tools/conformite.mjs', '--fiche-rse-seule'], { stdio: 'ignore' });
  } catch {
    // Configuration de conformité absente ou incomplète : la fiche sera écrite par npm run conformite.
  }
  console.log(
    [
      '[sobriete] Écran · DOM · requêtes · poids total (dont ajouté par l’écran)',
      ...mesures.map((m) => `  ${m.route} · ${m.dom} · ${m.requetes} · ${m.poidsKo} Ko (${m.ajoutKo} Ko)`),
    ].join('\n'),
  );
  expect(
    depassements,
    `Budgets de sobriété dépassés (package.json « sobriete ») : alléger l'écran (pagination, listes virtualisées, images) ou demander un nouveau budget dans plan/GARDE-FOUS.md, justifié dans docs/DECISIONS.md.\n${depassements.join('\n')}`,
  ).toEqual([]);
});
