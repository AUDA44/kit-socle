import { expect, test } from '@playwright/test';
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

test('Sobriété : DOM, requêtes et poids de chaque écran', async ({ browser }) => {
  test.setTimeout(300_000);
  const premiere = await browser.newPage();
  await ouvrirAvecApparence(premiere, 'classique', 'clair', reglages);
  const routes = await routesDeLApplication(premiere);
  await premiere.close();

  const mesures: Mesure[] = [];
  for (const route of routes) {
    // Contexte neuf (cache vide) : coût d'une ouverture de l'application jusqu'à cet écran.
    const contexte = await browser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    const page = await contexte.newPage();
    // Toute requête compte (même en échec) ; le poids est celui des réponses reçues.
    const ignoree = (url: string) => url.startsWith('data:') || url.startsWith('blob:');
    let requetes = 0;
    page.on('request', (requete) => {
      if (!ignoree(requete.url())) requetes += 1;
    });
    const tailles: Promise<{ application: boolean; octets: number }>[] = [];
    page.on('requestfinished', (requete) => {
      const url = requete.url();
      if (ignoree(url)) return;
      const sansAncre = url.split('#')[0] ?? url;
      const application = sansAncre === fichierApplication;
      if (url.startsWith('file:')) {
        tailles.push(Promise.resolve({ application, octets: statSync(fileURLToPath(sansAncre)).size }));
      } else {
        tailles.push(
          requete
            .sizes()
            .then((s) => ({ application, octets: s.responseBodySize + s.responseHeadersSize }))
            .catch(() => ({ application, octets: 0 })),
        );
      }
    });
    await ouvrirAvecApparence(page, 'classique', 'clair', reglages);
    await page.evaluate((r) => (window.location.hash = r), route);
    // Écran stabilisé : réseau au repos, puis deux comptages identiques du DOM.
    await page.waitForLoadState('networkidle').catch(() => undefined);
    // Éléments du DOM, sans les enfants des images SVG (même convention que la méthode EcoIndex).
    const compter = () => page.evaluate(() => document.getElementsByTagName('*').length - document.querySelectorAll('svg *').length);
    let dom = await compter();
    for (let essai = 0; essai < 10; essai += 1) {
      await page.waitForTimeout(200);
      const suivant = await compter();
      if (suivant === dom) break;
      dom = suivant;
    }
    const reponses = await Promise.all(tailles);
    const total = reponses.reduce((a, r) => a + r.octets, 0);
    const ajout = reponses.filter((r) => !r.application).reduce((a, r) => a + r.octets, 0);
    mesures.push({ route, dom, requetes, poidsKo: Math.round(total / 1024), ajoutKo: Math.round(ajout / 1024) });
    await contexte.close();
  }

  const depassements = mesures.flatMap((m) => [
    ...(m.dom > budgets.domMax ? [`${m.route} · DOM ${m.dom} éléments (budget ${budgets.domMax})`] : []),
    ...(m.requetes > budgets.requetesMax ? [`${m.route} · ${m.requetes} requêtes (budget ${budgets.requetesMax})`] : []),
    ...(m.ajoutKo > budgets.poidsMo * 1024
      ? [`${m.route} · ${(m.ajoutKo / 1024).toFixed(2)} Mo ajoutés au fichier de l'application (budget ${budgets.poidsMo} Mo)`]
      : []),
  ]);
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
