/**
 * Icône d'onglet (favicon) et initiale du logo, d'après le nom de l'application (marque.ts) et les couleurs du thème.
 * L'icône est un SVG en data-URL, permis par la politique de sécurité du fichier livré (img-src data:).
 */

/** Initiale du logo et de l'icône d'onglet : première lettre ou premier chiffre du nom, en majuscule. */
export function initialeApplication(nom: string): string {
  const trouve = /[\p{L}\p{N}]/u.exec(nom.normalize('NFC'));
  return (trouve?.[0] ?? 'A').toLocaleUpperCase('fr-FR');
}

/** Couleur CSS sûre (#hex, rgb(), rgba()) ou null : rien d'autre n'entre dans le SVG. */
export function couleurSure(valeur: string | null | undefined): string | null {
  const v = (valeur ?? '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) || /^rgba?\([\d\s.,%]+\)$/i.test(v) ? v : null;
}

/** Icône carrée aux coins arrondis, initiale centrée, en data-URL. */
export function svgFavicon(initiale: string, fond: string, texte: string): string {
  const lettre = initialeApplication(initiale);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="${couleurSure(fond) ?? '#4f46e5'}"/>` +
    `<text x="32" y="45" font-family="system-ui,'Segoe UI',Arial,sans-serif" font-size="36" font-weight="700" ` +
    `text-anchor="middle" fill="${couleurSure(texte) ?? '#ffffff'}">${lettre}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Met à jour l'icône d'onglet avec les couleurs du logo du thème appliqué (à défaut, la couleur d'accent). */
export function appliquerFavicon(nom: string, racine: HTMLElement = document.documentElement): void {
  const style = getComputedStyle(racine);
  const lire = (variable: string) => couleurSure(style.getPropertyValue(variable));
  const fond = lire('--logo-bg') ?? lire('--accent') ?? '#4f46e5';
  const texte = lire('--logo-fg') ?? lire('--on-accent') ?? '#ffffff';
  let lien = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!lien) {
    lien = document.createElement('link');
    lien.rel = 'icon';
    document.head.append(lien);
  }
  lien.type = 'image/svg+xml';
  lien.href = svgFavicon(initialeApplication(nom), fond, texte);
}
