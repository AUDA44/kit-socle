import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ouvrirAvecApparence } from './app';
import { routesDeLApplication } from './routes';
import { tousLesThemes } from './themes';
import { THEME_PAR_DEFAUT, THEMES as REGISTRE_THEMES } from '../../../src/core/themes/registre';

// Contrôle d'accessibilité de fin de lot : aucune violation serious/critical (WCAG 2.2 A et AA, règles automatiques d'axe-core).
// Couverture : accueil en clair et en sombre dans le thème par défaut, classique et glassy, ou dans chaque thème du registre (hors
// thèmes dynamiques) en finition, sur GitHub ou si un thème change (themes.ts) ; tous les écrans dans deux thèmes ;
// états ouverts : palette de commandes, fenêtre « Changer le mot de passe » vide puis en erreur.
// Toutes les violations (y compris moderate/minor, non bloquantes) sont écrites dans reports/accessibilite/
// pour le rapport qualité (tools/rapport-qualite.mjs).
type Violation = { id: string; impact?: string | null; nodes: unknown[] };
/** Couleurs mesurées par axe (contraste) : sans elles, un échec vu seulement sur GitHub ne s'explique pas. */
type Noeud = { any?: { data?: { fgColor?: string; bgColor?: string; contrastRatio?: number; expectedContrastRatio?: string } | null }[] };
const couleurs = (n?: Noeud) => {
  const d = n?.any?.[0]?.data;
  return d?.contrastRatio ? `, ${d.fgColor} sur ${d.bgColor} : ${d.contrastRatio} au lieu de ${d.expectedContrastRatio}` : '';
};
// Chaque test écrit son propre fichier : ils peuvent tourner en parallèle (dossier vidé avant par preparation.setup.ts).
test.describe.configure({ mode: 'parallel' });

function consigner(nom: string, ecrans: number, violations: { route: string; v: Violation }[]) {
  mkdirSync('reports/accessibilite', { recursive: true });
  const lignes = violations.map(({ route, v }) => ({ route, id: v.id, impact: v.impact ?? 'inconnu', elements: v.nodes.length }));
  writeFileSync(
    `reports/accessibilite/${nom.replace(/[^a-z0-9]+/gi, '-')}.json`,
    `${JSON.stringify({ nom, ecrans, violations: lignes }, null, 2)}\n`,
  );
}
/** WCAG 2.2 niveaux A et AA (exigence Orange et dernière version du W3C) : toutes les règles axe-core de ces niveaux. */
const NORMES_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
/** Thèmes du registre (socle et catalogue), hors thèmes dynamiques (heure, météo) qui reprennent les variantes des autres. */
const TOUS = REGISTRE_THEMES.filter((t) => !t.dynamique).map((t) => t.id);
const THEMES = tousLesThemes() ? TOUS : TOUS.filter((id) => [THEME_PAR_DEFAUT, 'classique', 'glassy'].includes(id));

for (const theme of THEMES) {
  for (const mode of ['clair', 'sombre'] as const) {
    test(`Accessibilité : thème ${theme} (${mode})`, async ({ page }) => {
      await ouvrirAvecApparence(page, theme, mode);
      const resultat = await new AxeBuilder({ page }).withTags(NORMES_WCAG).analyze();
      consigner(
        `${theme}-${mode}`,
        1,
        resultat.violations.map((v) => ({ route: '#/', v })),
      );
      const graves = resultat.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      const detail = graves.map(
        (v) =>
          `${v.impact} · ${v.id} · ${v.help} (${v.nodes.length} élément(s), ex. ${v.nodes[0]?.target.join(' ')}${couleurs(v.nodes[0] as Noeud)})`,
      );
      expect(detail, `Violations d'accessibilité graves :\n${detail.join('\n')}`).toEqual([]);
    });
  }
}

// Tous les écrans déclarés par les modules (window.__ROUTES__), dans un thème plein et un thème en verre.
for (const [theme, mode] of [
  ['classique', 'clair'],
  ['glassy', 'sombre'],
] as const) {
  test(`Accessibilité : tous les écrans (${theme} ${mode})`, async ({ page }) => {
    await ouvrirAvecApparence(page, theme, mode);
    const problemes: string[] = [];
    const toutes: { route: string; v: Violation }[] = [];
    const routes = await routesDeLApplication(page);
    // Limite proportionnelle au nombre d'écrans (v24.7) : fixe, elle finissait dépassée sur une grande application.
    test.setTimeout(60_000 + routes.length * 8_000);
    for (const route of routes) {
      await page.evaluate((r) => (window.location.hash = r), route);
      await page.waitForTimeout(150);
      const resultat = await new AxeBuilder({ page }).withTags(NORMES_WCAG).analyze();
      for (const v of resultat.violations) toutes.push({ route, v });
      for (const v of resultat.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical'))
        problemes.push(
          `${route} · ${v.impact} · ${v.id} · ${v.help} (ex. ${v.nodes[0]?.target.join(' ')}${couleurs(v.nodes[0] as Noeud)})`,
        );
    }
    consigner(`ecrans-${theme}-${mode}`, routes.length, toutes);
    expect(problemes, `Violations d'accessibilité graves :\n${problemes.join('\n')}`).toEqual([]);
  });
}

test('Accessibilité : états ouverts (palette, fenêtre, formulaire en erreur)', async ({ page }) => {
  await ouvrirAvecApparence(page, 'classique', 'clair');
  test.skip((await page.locator('#contenu').count()) === 0, 'Pas encore de coquille (kit nu, avant la variante).');
  const toutes: { route: string; v: Violation }[] = [];
  const analyser = async (etat: string) => {
    const resultat = await new AxeBuilder({ page }).withTags(NORMES_WCAG).analyze();
    for (const v of resultat.violations) toutes.push({ route: etat, v });
  };
  // Palette de commandes, puis fenêtre « Changer le mot de passe » ouverte et validée vide (messages d'erreur).
  // Un état qui ne s'ouvre pas fait échouer le test : rien n'est sauté en silence.
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('palette-commandes')).toBeVisible();
  await analyser('palette ouverte');
  await page.keyboard.press('Escape');
  const bouton = page.getByTestId('changer-mot-de-passe');
  await expect(bouton).toBeVisible();
  await bouton.click();
  await expect(page.getByTestId('dialogue-mot-de-passe')).toBeVisible();
  await analyser('fenêtre ouverte');
  await page.getByTestId('valider-mot-de-passe').click();
  await page.waitForTimeout(150);
  await analyser('formulaire en erreur');
  await page.keyboard.press('Escape');
  consigner('etats-ouverts', 3, toutes);
  const graves = toutes.filter(({ v }) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map(({ route, v }) => `${route} : ${v.id}`)).toEqual([]);
});
