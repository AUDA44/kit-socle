// Thème aux couleurs d'une marque, dérivé de Glassy (verre dépoli, halos) :
//   npm run theme-couleurs -- <id> "<Nom>" <couleur principale> [couleur 2] [couleur 3] [couleur 4] [--defaut]
// Exemple : npm run theme-couleurs -- orange-business "Orange Business" "#FF7900" "#4BB4E6" "#50BE87" "#A885D8" --defaut
// Produit src/styles/themes/<id>.css, l'importe dans tokens.css et l'inscrit au registre (src/core/themes/registre.ts) ;
// --defaut en fait le thème par défaut. Lisibilité garantie : la couleur principale est foncée (mode clair) ou éclaircie
// (mode sombre) là où elle sert de texte, jusqu'au contraste AA (4,5:1) ; les couleurs des graphiques, jusqu'à 3:1.
// La couleur d'origine reste sur le logo, les barres de progression et les pastilles.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FOND_CLAIR = '#edeff7';
const FOND_SOMBRE = '#0a0e1f';
const SURFACE_CLAIRE = '#ffffff';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) =>
  `#${c
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const lineaire = (v) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (h) => {
  const [r, g, b] = rgb(h).map(lineaire);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Contraste WCAG entre deux couleurs #RRGGBB. */
export function contraste(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Fonce (vers le noir) ou éclaircit (vers le blanc) la couleur jusqu'au contraste visé contre chaque fond. */
export function ajuster(couleur, fonds, cible) {
  const sombre = fonds.every((f) => luminance(f) < 0.2);
  const vers = sombre ? [255, 255, 255] : [0, 0, 0];
  const depart = rgb(couleur);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = hex(depart.map((v, i) => v + (vers[i] - v) * t));
    if (fonds.every((f) => contraste(c, f) >= cible)) return c;
  }
  return sombre ? '#ffffff' : '#000000';
}

/** Texte posé sur la couleur : le plus lisible des deux. */
export const texteSur = (fond, clair = '#ffffff', fonce = '#141833') => (contraste(clair, fond) >= contraste(fonce, fond) ? clair : fonce);

const rgba = (h, a) => `rgba(${rgb(h).join(', ')}, ${a})`;

/** Valeurs des variables du thème, par mode. */
export function palette(couleurs) {
  const [principale, ...autres] = couleurs;
  const graph = [principale, ...autres, '#0f8f82', '#b45309', '#be3f73'].slice(0, 4);
  const accentClair = ajuster(principale, [SURFACE_CLAIRE, FOND_CLAIR], 4.5);
  const accentSombre = ajuster(principale, [FOND_SOMBRE], 4.5);
  return {
    clair: {
      '--accent': accentClair,
      '--on-accent': texteSur(accentClair),
      '--chart-line': ajuster(principale, [SURFACE_CLAIRE, FOND_CLAIR], 3),
      ...Object.fromEntries(graph.map((c, i) => [`--chart-${i + 1}`, ajuster(c, [SURFACE_CLAIRE, FOND_CLAIR], 3)])),
      '--halo-2': rgba(graph[1], 0.28),
      '--halo-3': rgba(graph[2], 0.22),
      '--nav-actif': rgba(accentClair, 0.12),
      '--nav-actif-bord': rgba(accentClair, 0.2),
      '--logo-bg': principale,
      '--logo-fg': texteSur(principale),
      '--progress': principale,
    },
    sombre: {
      '--accent': accentSombre,
      '--on-accent': texteSur(accentSombre, '#ffffff', FOND_SOMBRE),
      '--chart-line': ajuster(principale, [FOND_SOMBRE], 3),
      ...Object.fromEntries(graph.map((c, i) => [`--chart-${i + 1}`, ajuster(c, [FOND_SOMBRE], 3)])),
      '--halo-2': rgba(graph[1], 0.35),
      '--halo-3': rgba(graph[2], 0.28),
      '--logo-bg': principale,
      '--logo-fg': texteSur(principale, '#ffffff', FOND_SOMBRE),
      '--progress': accentSombre,
    },
  };
}

/** CSS du thème : celui de Glassy, sélecteurs renommés et couleurs remplacées. */
export function genererCss(cssGlassy, id, nom, couleurs) {
  const p = palette(couleurs);
  const blocs = cssGlassy.split(/(?=\[data-theme='glassy'\])/);
  const remplacer = (bloc, valeurs) =>
    Object.entries(valeurs).reduce(
      (b, [cle, v]) => (b.includes(`${cle}:`) ? b.replace(new RegExp(`(${cle}:\\s*)[^;]+;`), `$1${v};`) : b),
      bloc,
    );
  const corps = blocs
    .map((b) => {
      if (b.startsWith("[data-theme='glassy'][data-mode='sombre']")) return remplacer(b, p.sombre);
      if (b.startsWith("[data-theme='glassy']")) return remplacer(b, p.clair);
      return '';
    })
    .join('')
    .replaceAll("[data-theme='glassy']", `[data-theme='${id}']`);
  return `/*\n * Thème « ${nom} » : Glassy (verre dépoli, halos) aux couleurs ${couleurs.join(', ')}.\n * Généré par « npm run theme-couleurs » ; relancer l'outil plutôt que modifier ce fichier à la main.\n */\n${corps}`;
}

/** Entrée du registre des thèmes. */
export function entreeRegistre(id, nom, couleurs) {
  const p = palette(couleurs);
  const pastilles = [couleurs[0], couleurs[1] ?? p.clair['--chart-2'], couleurs[2] ?? p.clair['--chart-3']];
  return `  {
    id: '${id}',
    nom: '${nom.replace(/'/g, "\\'")}',
    categorie: 'Essentiels',
    description: 'Verre dépoli aux couleurs ${nom.replace(/'/g, "\\'")}.',
    pastilles: [${pastilles.map((c) => `'${c.toUpperCase()}'`).join(', ')}],
    halos: true,
    animation: null,
    effet: null,
    masque: false,
    actifParDefaut: true,
    apercu: {
      clair: {
        fond: '${FOND_CLAIR.toUpperCase()}',
        surface: 'rgba(255,255,255,0.55)',
        bordure: 'rgba(255,255,255,0.85)',
        menu: 'rgba(255,255,255,0.55)',
        accent: '${p.clair['--accent'].toUpperCase()}',
      },
      sombre: {
        fond: '${FOND_SOMBRE.toUpperCase()}',
        surface: 'rgba(255,255,255,0.07)',
        bordure: 'rgba(255,255,255,0.16)',
        menu: 'rgba(255,255,255,0.07)',
        accent: '${p.sombre['--accent'].toUpperCase()}',
      },
    },
  },
`;
}

function principal(args) {
  const defaut = args.includes('--defaut');
  const [id, nom, ...couleursBrutes] = args.filter((a) => a !== '--defaut');
  const couleurs = couleursBrutes.map((c) => (c.startsWith('#') ? c : `#${c}`).toLowerCase());
  if (
    !id ||
    !/^[a-z][a-z0-9-]*$/.test(id) ||
    !nom ||
    !couleurs.length ||
    couleurs.length > 4 ||
    couleurs.some((c) => !/^#[0-9a-f]{6}$/.test(c))
  ) {
    console.error('Usage : npm run theme-couleurs -- <id-en-minuscules> "<Nom>" "#RRGGBB" ["#RRGGBB" …, 4 au plus] [--defaut]');
    return 1;
  }
  const registre = 'src/core/themes/registre.ts';
  const tokens = 'src/styles/tokens.css';
  const fichier = `src/styles/themes/${id}.css`;
  let texteRegistre = readFileSync(registre, 'utf8');
  if (existsSync(fichier) || texteRegistre.includes(`id: '${id}'`)) {
    console.error(`[theme-couleurs] Le thème « ${id} » existe déjà : choisissez un autre identifiant.`);
    return 1;
  }
  writeFileSync(fichier, genererCss(readFileSync('src/styles/themes/glassy.css', 'utf8'), id, nom, couleurs));
  const texteTokens = readFileSync(tokens, 'utf8');
  writeFileSync(
    tokens,
    texteTokens.replace("@import './themes/glassy.css';\n", `@import './themes/glassy.css';\n@import './themes/${id}.css';\n`),
  );
  const fin = texteRegistre.indexOf('];\n\nexport const THEMES');
  if (fin < 0) {
    console.error(`[theme-couleurs] Registre des thèmes inattendu (${registre}) : ajoutez l'entrée à la main.`);
    return 1;
  }
  texteRegistre = texteRegistre.slice(0, fin) + entreeRegistre(id, nom, couleurs) + texteRegistre.slice(fin);
  if (defaut)
    texteRegistre = texteRegistre.replace(/^export const THEME_PAR_DEFAUT = '[^']*';/m, `export const THEME_PAR_DEFAUT = '${id}';`);
  writeFileSync(registre, texteRegistre);
  // Mise au format (prettier local) : le hook de commit refuse un fichier mal formaté.
  const prettier = 'node_modules/prettier/bin/prettier.cjs';
  if (existsSync(prettier))
    spawnSync(process.execPath, [prettier, '--write', '--log-level', 'warn', fichier, tokens, registre], { stdio: 'inherit' });
  else console.warn(`[theme-couleurs] prettier absent (npm install) : lancez « npx prettier --write ${fichier} ${tokens} ${registre} ».`);
  const p = palette(couleurs);
  console.log(
    `[theme-couleurs] Thème « ${nom} » créé (${fichier})${defaut ? ', thème par défaut' : ''}. Couleur principale en texte : ${p.clair['--accent']} (clair), ${p.sombre['--accent']} (sombre).`,
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(principal(process.argv.slice(2)));
