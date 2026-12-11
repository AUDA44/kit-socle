// Importe des thèmes de la référence Glassy v2 (docs/references/glassy-themes-v2.html) dans le contrat du socle.
//   node tools/importer-themes.mjs                 → importe la sélection ci-dessous
//   node tools/importer-themes.mjs ajout cinema    → ajoute un thème à la sélection pour cette exécution
// Produit : src/styles/themes/<id>.css (un fichier par thème), src/styles/themes/catalogue.genere.css (imports)
// et src/core/themes/catalogue.genere.ts (métadonnées). Les thèmes Classique et Glassy du socle ne sont pas touchés.
import { readFileSync, writeFileSync } from 'node:fs';

const REFERENCE = 'docs/references/glassy-themes-v2.html';

/** Thèmes importés : visibles et actifs par défaut, puis thèmes de saison (désactivés par défaut). */
const SELECTION = {
  actifs: ['agrume', 'ardoise', 'onyx', 'platine', 'contraste', 'daltonisme', 'basse-lumiere', 'heure', 'meteo'],
  saisons: ['valentin', 'saint-patrick', 'printemps', 'fete-musique', 'ete', 'halloween', 'climat', 'blackfriday', 'noel'],
};
/** Décors des thèmes de fête : pilotés par data-theme dans la référence, sans champ « decor ». */
const DECORS_DE_FETE = { valentin: 'hearts', halloween: 'halloween', climat: 'climat', blackfriday: 'blackfriday', noel: 'snow' };
const DYNAMIQUES = {
  heure: ['heure-aube', 'heure-jour', 'heure-crepuscule', 'heure-nuit'],
  meteo: ['meteo-soleil', 'meteo-pluie', 'meteo-neige', 'meteo-brouillard', 'meteo-orage'],
};

/** Correspondance des variables de la référence (par mode) vers celles du socle. */
const PAR_MODE = {
  '--bg': ['--bg'],
  '--text': ['--ink'],
  '--muted': ['--muted'],
  '--accent': ['--accent'],
  '--on-accent': ['--on-accent'],
  '--glass': ['--surface'],
  '--glass-solid': ['--surface-opaque'],
  '--border': ['--surface-line'],
  '--shadow': ['--surface-shadow'],
  '--chip': ['--chip', '--surface-plate', '--field'],
  '--chip-border': ['--chip-line', '--field-line'],
  '--grid': ['--line', '--row-line'],
  '--track': ['--track'],
  '--line': ['--chart-line'],
  '--area': ['--chart-area'],
  '--good': ['--positive'],
  '--bad': ['--negative'],
  '--c1': ['--chart-1'],
  '--c2': ['--chart-2'],
  '--c3': ['--chart-3'],
  '--c4': ['--chart-4'],
  '--ok-bg': ['--statut-ok-bg'],
  '--ok-fg': ['--statut-ok-fg'],
  '--ok-bd': ['--statut-ok-bd'],
  '--wait-bg': ['--statut-attente-bg'],
  '--wait-fg': ['--statut-attente-fg'],
  '--wait-bd': ['--statut-attente-bd'],
  '--fail-bg': ['--statut-echec-bg'],
  '--fail-fg': ['--statut-echec-fg'],
  '--fail-bd': ['--statut-echec-bd'],
  '--nav-on': ['--nav-actif'],
  '--nav-on-border': ['--nav-actif-bord'],
  '--logo-bg': ['--logo-bg'],
  '--logo-fg': ['--logo-fg'],
  '--progress': ['--progress'],
};
const HALOS = [
  ['--halo1', '--h1o', '--halo-1'],
  ['--halo2', '--h2o', '--halo-2'],
  ['--halo3', '--h3o', '--halo-3'],
];
const IGNOREES = new Set(HALOS.flat());
/** Variables propres au thème (communes aux deux modes). */
const COMMUNES = [
  '--font-body',
  '--font-display',
  '--display-weight',
  '--display-track',
  '--r-card',
  '--r-panel',
  '--r-ctl',
  '--r-nav',
  '--r-avatar',
  '--r-logo',
  '--nav-bar',
  '--accent-glow',
  '--blur',
  '--sat',
];
const CATEGORIES = {
  Essentiels: 'Essentiels',
  Premium: 'Premium',
  Accessibilité: 'Accessibilité',
  Intelligents: 'Intelligents',
  'Saisons et fêtes': 'Saisons et fêtes',
};

const ref = readFileSync(REFERENCE, 'utf8');
const ajouts = process.argv[2] === 'ajout' ? process.argv.slice(3) : [];
const ids = [...SELECTION.actifs, ...ajouts, ...SELECTION.saisons];

const bloc = (sel) => {
  const i = ref.indexOf(`${sel} {`);
  if (i < 0) return null;
  const corps = ref.slice(i + sel.length + 2, ref.indexOf('}', i));
  return Object.fromEntries([...corps.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};
const racine = bloc(':root') ?? {};
const registreRef = ref.slice(ref.indexOf('window.GlassyThemes = ['));
const meta = (id) => {
  const ligne = registreRef.match(new RegExp(`\\{ id: '${id}',[^\\n]*`))?.[0];
  if (!ligne) throw new Error(`Thème ${id} absent du registre de la référence`);
  const champ = (k) => ligne.match(new RegExp(`${k}: '((?:[^'\\\\]|\\\\.)*)'`))?.[1]?.replace(/\\'/g, "'") ?? null;
  const sw = ligne.match(/sw: \[([^\]]*)\]/)?.[1].match(/#[0-9A-Fa-f]{3,8}/g) ?? [];
  return {
    nom: champ('name'),
    cat: champ('cat'),
    desc: champ('desc') ?? '',
    sw,
    decor: champ('decor'),
    fx: champ('fx'),
    dynamique: /dynamic: true/.test(ligne),
    masque: /hidden: true/.test(ligne),
  };
};
const saisons = Object.fromEntries(
  [...ref.matchAll(/\{ id: '([a-z-]+)', name: '[^']*', from: \[(\d+), (\d+)\], to: \[(\d+), (\d+)\] \}/g)].map((m) => [
    m[1],
    { du: [+m[2] + 1, +m[3]], au: [+m[4] + 1, +m[5]] },
  ]),
);

const reprises = new Set();
const pourcent = (o) => `${Math.round(parseFloat(o) * 100)}%`;
function convertirMode(src, id, mode) {
  if (!src) throw new Error(`Bloc ${mode} absent pour ${id}`);
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (IGNOREES.has(k)) continue;
    const cibles = PAR_MODE[k];
    if (!cibles) {
      reprises.add(k);
      out[k] = v;
      continue;
    }
    for (const c of cibles) out[c] = v;
  }
  // Fond : --bg reste une couleur pleine (utilisable partout) ; un dégradé éventuel passe dans --bg-degrade.
  const fond = out['--bg'] ?? '';
  if (/gradient\(/.test(fond)) {
    out['--bg-degrade'] = fond;
    out['--bg'] = fond.match(/#[0-9A-Fa-f]{6}\b/)?.[0] ?? '#000000';
  } else out['--bg-degrade'] = 'none';
  for (const [couleur, opacite, cible] of HALOS) {
    out[cible] = src[couleur] ? `color-mix(in srgb, ${src[couleur]} ${pourcent(src[opacite] ?? '0.3')}, transparent)` : 'transparent';
  }
  Object.assign(out, {
    '--side': 'var(--surface)',
    '--side-ink': 'var(--ink)',
    '--side-muted': 'var(--muted)',
    '--side-line': 'var(--surface-line)',
  });
  return out;
}
function convertirCommunes(src) {
  const v = { ...Object.fromEntries(COMMUNES.map((k) => [k, racine[k]]).filter(([, x]) => x)), ...(src ?? {}) };
  return {
    '--font-body': v['--font-body'],
    '--font-display': v['--font-display'],
    '--display-weight': v['--display-weight'],
    '--display-track': v['--display-track'],
    '--surface-blur': `blur(${v['--blur']}) saturate(${v['--sat']})`,
    '--radius-surface': v['--r-card'],
    '--r-panel': v['--r-panel'],
    '--r-ctl': v['--r-ctl'],
    '--r-nav': v['--r-nav'],
    '--r-avatar': v['--r-avatar'],
    '--r-logo': v['--r-logo'],
    '--nav-bar': v['--nav-bar'] ?? 'none',
    '--accent-glow': v['--accent-glow'] ?? 'none',
  };
}
const css = (sel, vars) =>
  `${sel} {\n${Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n')}\n}\n`;

const catalogue = [];
const fichiers = [];
for (const id of ids) {
  const m = meta(id);
  const enfants = DYNAMIQUES[id] ?? [];
  const entree = {
    id,
    nom: m.nom,
    categorie: CATEGORIES[m.cat] ?? m.cat,
    description: m.desc,
    pastilles: m.sw,
    halos: true,
    animation: m.decor ?? DECORS_DE_FETE[id] ?? null,
    effet: m.fx,
    masque: false,
    actifParDefaut: !SELECTION.saisons.includes(id),
    ...(m.dynamique ? { dynamique: id, variantes: enfants } : {}),
    ...(saisons[id] ? { saison: saisons[id] } : {}),
  };
  for (const cible of m.dynamique ? enfants : [id]) {
    const clair = bloc(`[data-theme="${cible}"][data-mode="light"]`);
    const sombre = bloc(`[data-theme="${cible}"][data-mode="dark"]`);
    const communes = convertirCommunes(bloc(`[data-theme="${cible}"]`));
    const vClair = { ...communes, ...convertirMode(clair, cible, 'clair') };
    const vSombre = convertirMode(sombre, cible, 'sombre');
    writeFileSync(
      `src/styles/themes/${cible}.css`,
      `/* GÉNÉRÉ par tools/importer-themes.mjs depuis ${REFERENCE} — ne pas modifier à la main. */\n` +
        css(`[data-theme='${cible}']`, vClair) +
        '\n' +
        css(`[data-theme='${cible}'][data-mode='sombre']`, vSombre),
    );
    fichiers.push(cible);
    const apercu = (v) => ({
      fond: v['--bg'],
      surface: v['--surface'],
      bordure: v['--surface-line'],
      menu: v['--surface'],
      accent: v['--accent'],
    });
    if (cible === id) entree.apercu = { clair: apercu(vClair), sombre: apercu(vSombre) };
    else {
      const mc = meta(cible);
      catalogue.push({
        id: cible,
        nom: mc.nom,
        categorie: entree.categorie,
        description: mc.desc,
        pastilles: mc.sw,
        halos: true,
        animation: mc.decor,
        effet: mc.fx,
        masque: true,
        actifParDefaut: entree.actifParDefaut,
        apercu: { clair: apercu(vClair), sombre: apercu(vSombre) },
      });
    }
  }
  if (!entree.apercu) entree.apercu = catalogue.find((c) => c.id === enfants[1] || c.id === enfants[0]).apercu;
  catalogue.push(entree);
}

writeFileSync(
  'src/styles/themes/catalogue.genere.css',
  `/* GÉNÉRÉ par tools/importer-themes.mjs — un import par thème importé. */\n${fichiers.map((f) => `@import './${f}.css';`).join('\n')}\n`,
);
writeFileSync(
  'src/core/themes/catalogue.genere.ts',
  `// GÉNÉRÉ par tools/importer-themes.mjs depuis ${REFERENCE} — ne pas modifier à la main.\nimport type { ThemeDefinition } from './types';\n\nexport const CATALOGUE_IMPORTE: readonly ThemeDefinition[] = ${JSON.stringify(catalogue, null, 2)};\n\nexport const FICHIERS_THEMES_IMPORTES = ${JSON.stringify(fichiers)};\n`,
);
console.log(`[themes] Variables propres aux décors reprises telles quelles : ${[...reprises].sort().join(', ')}`);
console.log(
  `[themes] ${catalogue.filter((c) => !c.masque).length} thèmes importés (${fichiers.length} fichiers CSS, dont variantes heure / météo).`,
);
