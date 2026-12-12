// Module en mode maquette (cadrage express) :
//   npm run nouveau-module -- <id> "<Nom>" [PREFIXE] --maquette "<champs>" [--vues "<vues>"]
// Champs : « nom:type » séparés par des virgules ; types : texte, nombre, date, booleen, liste(Valeur 1|Valeur 2|…),
// ref(<module>) (lien vers un objet d'un autre module maquette, à créer d'abord). Exemples réalistes conseillés pour
// les textes et les nombres : texte(Alice Martin|Bruno Leroy|…), nombre(7|14|21) (repris en boucle dans la démonstration).
// Vues (facultatives, séparées par des virgules) :
//   kanban:<champ liste>        tableau par colonnes, glisser-déposer (souris ou clavier) = changement de valeur
//   calendrier:<champ date>     calendrier mensuel ; clic sur un événement = fiche détaillée
//   indicateurs                 cartes d'indicateurs et graphiques (répartitions, par mois, par objet lié)
//   export                      bouton « Exporter (Excel) » : un vrai fichier .xlsx de la liste affichée
//   notification:<champ>=<val>  avis dans la cloche quand un objet passe à cette valeur (création ou Kanban)
// Exemple : --maquette "titre:texte,statut:liste(Nouveau|En cours|Terminé),echeance:date,montant:nombre"
//           --vues "kanban:statut,calendrier:echeance,indicateurs,export,notification:statut=Terminé"
// Le module produit une liste filtrable, un formulaire de création, une fiche détaillée, les vues demandées et des
// exemples de démonstration (8, ou 16 avec des vues), datés autour du jour de création. Les règles métier ne sont pas
// codées : la tâche Fxx du module part de cette maquette et la complète (validation, droits fins, règles).

const TYPES = new Set(['texte', 'nombre', 'date', 'booleen']);
const NOMS_DEMO = [
  'Alpha',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel',
  'India',
  'Juliett',
  'Kilo',
  'Lima',
  'Mike',
  'November',
  'Oscar',
  'Papa',
];
const TONS = ['accent', 'info', 'succes', 'avertissement', 'danger', 'neutre'];

/** Lit la description des champs ; lève une erreur lisible si elle est invalide. */
export function lireChamps(spec) {
  if (!spec || !spec.trim()) throw new Error('Champs manquants : --maquette "titre:texte,statut:liste(A|B),echeance:date"');
  const champs = [];
  for (const brut of spec.split(/,(?![^(]*\))/)) {
    const m =
      /^\s*([a-z][a-zA-Z0-9]*)\s*:\s*(texte|nombre|date|booleen|liste\(([^)]*)\)|ref\(([a-z][a-z0-9-]*)\)|(texte|nombre)\(([^)]*)\))\s*$/.exec(
        brut,
      );
    if (!m)
      throw new Error(
        `Champ invalide : « ${brut.trim()} » (attendu nom:type, types : texte, nombre, date, booleen, liste(A|B), ref(module) ; exemples : texte(A|B), nombre(1|2)).`,
      );
    const [, nom, type, options, module, typeExemples, exemplesBruts] = m;
    if (nom === 'id' || nom === 'creeLe') throw new Error(`Le champ « ${nom} » est réservé.`);
    if (champs.some((c) => c.nom === nom)) throw new Error(`Champ en double : « ${nom} ».`);
    if (TYPES.has(type)) champs.push({ nom, type });
    else if (typeExemples) {
      const exemples = exemplesBruts
        .split('|')
        .map((v) => v.trim())
        .filter(Boolean);
      if (!exemples.length) throw new Error(`Le champ « ${nom} » annonce des exemples vides.`);
      if (typeExemples === 'nombre' && exemples.some((v) => !Number.isFinite(Number(v.replace(',', '.')))))
        throw new Error(`Le champ « ${nom} » : les exemples d’un nombre doivent être des nombres (ex. nombre(7|14|21)).`);
      champs.push({
        nom,
        type: typeExemples,
        exemples: typeExemples === 'nombre' ? exemples.map((v) => Number(v.replace(',', '.'))) : exemples,
      });
    } else if (module) champs.push({ nom, type: 'ref', module });
    else {
      const valeurs = options
        .split('|')
        .map((v) => v.trim())
        .filter(Boolean);
      if (valeurs.length < 2) throw new Error(`La liste « ${nom} » doit proposer au moins 2 valeurs.`);
      champs.push({ nom, type: 'liste', valeurs });
    }
  }
  if (!champs.some((c) => c.type === 'texte')) throw new Error('Au moins un champ texte est nécessaire (titre de l’objet).');
  return champs;
}

/** Lit la description des vues ; lève une erreur lisible si elle est invalide. */
export function lireVues(spec, champs) {
  const vues = { kanban: null, calendrier: null, indicateurs: false, export: false, notification: null };
  if (spec === null || spec === undefined) return vues;
  if (!spec.trim()) throw new Error('Vues manquantes : --vues "kanban:statut,calendrier:echeance,indicateurs,export"');
  const champ = (nom, type, vue) => {
    const c = champs.find((x) => x.nom === nom);
    if (!c) throw new Error(`Vue « ${vue} » : le champ « ${nom} » n’existe pas.`);
    if (c.type !== type) throw new Error(`Vue « ${vue} » : le champ « ${nom} » doit être de type ${type}.`);
    return c;
  };
  const vus = new Set();
  for (const brut of spec.split(',')) {
    const [vue, arg = ''] = brut
      .trim()
      .split(/:(.*)/s)
      .map((s) => s.trim());
    if (vus.has(vue)) throw new Error(`Vue en double : « ${vue} ».`);
    vus.add(vue);
    if (vue === 'kanban') vues.kanban = champ(arg, 'liste', vue);
    else if (vue === 'calendrier') vues.calendrier = champ(arg, 'date', vue);
    else if (vue === 'indicateurs' && !arg) vues.indicateurs = true;
    else if (vue === 'export' && !arg) vues.export = true;
    else if (vue === 'notification') {
      const [nom, valeur] = arg.split('=').map((s) => (s ?? '').trim());
      const c = champ(nom, 'liste', vue);
      if (!c.valeurs.includes(valeur))
        throw new Error(`Vue « notification » : « ${valeur} » n’est pas une valeur de « ${nom} » (${c.valeurs.join(', ')}).`);
      vues.notification = { champ: c, valeur };
    } else
      throw new Error(
        `Vue inconnue : « ${brut.trim()} » (vues : kanban:champ, calendrier:champ, indicateurs, export, notification:champ=valeur).`,
      );
  }
  return vues;
}

const libelleChamp = (nom) =>
  nom
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/^Echeance$/, 'Échéance');
const chaine = (t) => `'${String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const camelDe = (id) => id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

/** Date ISO décalée de n jours (calcul en UTC, sans dépendre du fuseau). */
export function decalerJours(iso, n) {
  const [a, m, j] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}

/**
 * Valeur de démonstration n° i, déterministe. `contexte.base` : jour autour duquel les dates sont réparties
 * (10 jours avant à 34 jours après) ; `contexte.refs` : { module: { prefixe, nombre } } pour les champs ref.
 */
export function valeurDemo(champ, i, nomModule, contexte = {}) {
  const base = contexte.base ?? '2026-11-02';
  switch (champ.type) {
    case 'texte':
      return champ.exemples ? champ.exemples[i % champ.exemples.length] : `${nomModule} ${NOMS_DEMO[i % NOMS_DEMO.length]}`;
    case 'nombre':
      return champ.exemples ? champ.exemples[(i * 3) % champ.exemples.length] : ((i % 8) + 1) * 125;
    case 'date':
      return decalerJours(base, ((i * 7) % 45) - 10);
    case 'booleen':
      return i % 3 === 0;
    case 'ref': {
      const ref = contexte.refs?.[champ.module];
      if (!ref) throw new Error(`Champ « ${champ.nom} » : le module « ${champ.module} » est absent (créez-le d’abord en maquette).`);
      return `${ref.prefixe}-${String((i % ref.nombre) + 1).padStart(3, '0')}`;
    }
    default: {
      // Répartition irrégulière, plus fournie sur les premières valeurs (plus réaliste qu'un partage égal).
      const tirage = ((i * 37 + champ.nom.length * 11) % 97) / 97;
      return champ.valeurs[Math.min(champ.valeurs.length - 1, Math.floor(champ.valeurs.length * tirage ** 1.3))];
    }
  }
}

function typeTs(c) {
  if (c.type === 'nombre') return 'number';
  if (c.type === 'booleen') return 'boolean';
  if (c.type === 'liste') return c.valeurs.map(chaine).join(' | ');
  return 'string';
}

function schemaZod(c) {
  if (c.type === 'texte') return 'texte';
  if (c.type === 'nombre') return 'z.number()';
  if (c.type === 'booleen') return 'z.boolean()';
  if (c.type === 'date') return 'z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/)';
  if (c.type === 'ref') return 'z.string()';
  return `z.enum([${c.valeurs.map(chaine).join(', ')}])`;
}

function valeurInitiale(c) {
  if (c.type === 'nombre') return '0';
  if (c.type === 'booleen') return 'false';
  if (c.type === 'liste') return chaine(c.valeurs[0]);
  if (c.type === 'date') return 'AUJOURDHUI';
  return "''";
}

/** Fichiers du module en mode maquette (chemins relatifs au dossier du module). */
export function fichiersMaquette({
  id,
  nom,
  prefixe,
  camel,
  Pascal,
  CONSTANTE,
  varModule,
  champs,
  vues: vuesArg,
  contexte = {},
  section = 'Métier',
}) {
  const vues = vuesArg ?? lireVues(null, champs);
  const nomTs = nom.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const nomJsx = nom.replace(/"/g, '&quot;');
  const E = `${Pascal}Element`;
  const titre = champs.find((c) => c.type === 'texte').nom;
  const listes = champs.filter((c) => c.type === 'liste');
  const filtre = listes[0];
  const nombre = champs.find((c) => c.type === 'nombre');
  const date = champs.find((c) => c.type === 'date');
  const refs = champs.filter((c) => c.type === 'ref');
  const modulesRef = [...new Set(refs.map((c) => c.module))];
  const avecVues = Boolean(vues.kanban || vues.calendrier || vues.indicateurs || vues.export || vues.notification);
  const nbDemo = avecVues ? 16 : 8;
  const demo = Array.from({ length: nbDemo }, (_, i) => {
    const o = { id: `${prefixe}-${String(i + 1).padStart(3, '0')}` };
    for (const c of champs) o[c.nom] = valeurDemo(c, i, nom, contexte);
    o.creeLe = `2026-01-${String(5 + i).padStart(2, '0')}`;
    return o;
  });
  const affichages = [
    ['liste', 'Liste'],
    ...(vues.kanban ? [['kanban', 'Tableau']] : []),
    ...(vues.calendrier ? [['calendrier', 'Calendrier']] : []),
    ...(vues.indicateurs ? [['indicateurs', 'Indicateurs']] : []),
  ];
  const besoinDate = Boolean(date);
  const besoinNombre = Boolean(nombre) && true;
  const notif = vues.notification;

  const colonne = (c) => {
    const rendu =
      c.type === 'booleen'
        ? `(e) => (e.${c.nom} ? 'Oui' : 'Non')`
        : c.type === 'liste'
          ? `(e) => <Tag>{e.${c.nom}}</Tag>`
          : c.type === 'nombre'
            ? `(e) => FORMAT_NOMBRE.format(e.${c.nom})`
            : c.type === 'date'
              ? `(e) => <time dateTime={e.${c.nom}}>{formaterDate(e.${c.nom})}</time>`
              : c.type === 'ref'
                ? `(e) => noms.get(e.${c.nom}) ?? e.${c.nom}`
                : `(e) => e.${c.nom}`;
    const align = c.type === 'nombre' ? ", alignement: 'droite'" : '';
    return `    { cle: '${c.nom}', entete: ${chaine(libelleChamp(c.nom))}, rendu: ${rendu}${align} },`;
  };
  const saisie = (c) => {
    const l = chaine(libelleChamp(c.nom));
    if (c.type === 'booleen')
      return `          <label className="flex items-center gap-2 text-[13px] font-medium">
            <input type="checkbox" checked={saisie.${c.nom}} onChange={(ev) => maj('${c.nom}', ev.target.checked)} />
            {${l}}
          </label>`;
    if (c.type === 'liste' || c.type === 'ref') {
      const options =
        c.type === 'liste'
          ? `{VALEURS_${c.nom.toUpperCase()}.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}`
          : `<option value="">À choisir</option>
              {${camelDe(c.module)}Liens.map((r) => (
                <option key={r.id} value={r.id}>
                  {noms.get(r.id)}
                </option>
              ))}`;
      const conv = c.type === 'liste' ? ` as ${E}['${c.nom}']` : '';
      return `          <label className="flex flex-col gap-1.5 text-[13px] font-medium">
            {${l}}
            <select
              aria-label={${l}}
              className="min-h-11 rounded-[10px] border border-line-input bg-surface px-3.5 text-[14px] text-ink"
              value={saisie.${c.nom}}
              onChange={(ev) => maj('${c.nom}', ev.target.value${conv})}
            >
              ${options}
            </select>
          </label>`;
    }
    const type = c.type === 'nombre' ? 'number' : c.type === 'date' ? 'date' : 'text';
    const valeur = c.type === 'nombre' ? `String(saisie.${c.nom})` : `saisie.${c.nom}`;
    const conv = c.type === 'nombre' ? 'Number(ev.target.value)' : 'ev.target.value';
    return `          <Champ libelle={${l}} type="${type}" value={${valeur}} onChange={(ev) => maj('${c.nom}', ${conv})} />`;
  };
  const valeurExport = (c) =>
    c.type === 'ref' ? `noms.get(e.${c.nom}) ?? e.${c.nom}` : c.type === 'date' ? `formaterDate(e.${c.nom})` : `e.${c.nom}`;

  // ---- Imports de l'écran (seulement ce qui sert : le typage refuse un import inutilisé).
  const importsUi = [
    'Button',
    'Champ',
    ...(notif ? ['CentreNotifications'] : []),
    ...(vues.calendrier ? ['CalendrierMois'] : []),
    'Dialog',
    ...(vues.kanban ? ['Kanban'] : []),
    ...(vues.indicateurs ? ['KpiCard'] : []),
    ...(filtre || affichages.length > 1 ? ['Segmented'] : []),
    'Table',
    ...(listes.length ? ['Tag'] : []),
    'useToast',
    'type ColonneTable',
    ...(notif ? ['type NotificationCentre'] : []),
  ];
  const graphiques = vues.indicateurs
    ? [...(listes.length || date || refs.length ? ['GraphiqueBarres'] : []), ...(listes.length > 1 ? ['GraphiqueAnneau'] : [])]
    : [];
  const fonctionsRegles = [
    ...(vues.indicateurs ? ['compterPar'] : []),
    ...(filtre ? ['filtrer'] : []),
    ...(refs.length ? ['indexerTitres'] : []),
    'libelle',
    'prochainId',
    ...(vues.indicateurs && nombre && refs.length ? ['sommerPar'] : []),
  ];
  const usesMemo = refs.length > 0;
  const importReact = `import { ${usesMemo ? 'useMemo, ' : ''}useState } from 'react';`;

  // ---- Indicateurs : cartes et graphiques déterminés par les champs.
  const indicateurs = () => {
    const ref = refs[0];
    const cartes = [
      `        <KpiCard libelle="Total" valeur={elements.length} />`,
      ...(filtre
        ? filtre.valeurs
            .slice(0, nombre ? 2 : 3)
            .map((v) => `        <KpiCard libelle=${JSON.stringify(v)} valeur={parValeur.get(${chaine(v)}) ?? 0} />`)
        : []),
      ...(nombre
        ? [
            `        <KpiCard libelle=${JSON.stringify(`${libelleChamp(nombre.nom)} (total)`)} valeur={FORMAT_NOMBRE.format(elements.reduce((s, e) => s + e.${nombre.nom}, 0))} />`,
          ]
        : []),
    ];
    const blocs = [];
    if (filtre)
      blocs.push(`        <GraphiqueBarres
          titre=${JSON.stringify(`Répartition par ${libelleChamp(filtre.nom).toLowerCase()}`)}
          donnees={VALEURS_${filtre.nom.toUpperCase()}.map((v) => ({ categorie: v, nombre: parValeur.get(v) ?? 0 }))}
          cleX="categorie"
          series={[{ cle: 'nombre', libelle: 'Nombre' }]}
        />`);
    if (listes[1])
      blocs.push(`        <GraphiqueAnneau
          titre=${JSON.stringify(`Répartition par ${libelleChamp(listes[1].nom).toLowerCase()}`)}
          parts={VALEURS_${listes[1].nom.toUpperCase()}.map((v) => ({ libelle: v, valeur: compterPar(elements, (e) => e.${listes[1].nom}).get(v) ?? 0 }))}
        />`);
    if (date)
      blocs.push(`        <GraphiqueBarres
          titre=${JSON.stringify(`Par mois (${libelleChamp(date.nom).toLowerCase()})`)}
          donnees={[...compterPar(elements, (e) => e.${date.nom}.slice(0, 7))]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([mois, n]) => ({ categorie: formaterMois(mois), nombre: n }))}
          cleX="categorie"
          series={[{ cle: 'nombre', libelle: 'Nombre' }]}
        />`);
    if (ref) {
      const total = nombre
        ? `sommerPar(elements, (e) => e.${ref.nom}, (e) => e.${nombre.nom})`
        : `compterPar(elements, (e) => e.${ref.nom})`;
      const libelleSerie = nombre ? libelleChamp(nombre.nom) : 'Nombre';
      blocs.push(`        <GraphiqueBarres
          titre=${JSON.stringify(`Par ${libelleChamp(ref.nom).toLowerCase()} (10 premiers)`)}
          orientation="horizontale"
          donnees={[...${total}]
            .sort(([, a], [, b]) => b - a)
            .slice(0, 10)
            .map(([cle, n]) => ({ categorie: noms.get(cle) ?? cle, valeur: n }))}
          cleX="categorie"
          series={[{ cle: 'valeur', libelle: ${chaine(libelleSerie)} }]}
        />`);
    }
    return `function Indicateurs({ elements${refs.length ? ', noms' : ''} }: { elements: readonly ${E}[]${refs.length ? '; noms: ReadonlyMap<string, string>' : ''} }) {
${filtre ? `  const parValeur = compterPar(elements, (e) => e.${filtre.nom});\n` : ''}  return (
    <div className="flex flex-col gap-4" data-testid="${id}-indicateurs">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
${cartes.join('\n')}
      </div>
${blocs.length ? `      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">\n${blocs.join('\n')}\n      </div>\n` : ''}    </div>
  );
}
`;
  };

  const colonnesCode = refs.length
    ? `function creerColonnes(noms: ReadonlyMap<string, string>): ReadonlyArray<ColonneTable<${E}>> {
  return [
    { cle: 'id', entete: 'Référence', rendu: (e) => e.id, mono: true },
${champs.map(colonne).join('\n')}
  ];
}`
    : `const COLONNES: ReadonlyArray<ColonneTable<${E}>> = [
  { cle: 'id', entete: 'Référence', rendu: (e) => e.id, mono: true },
${champs.map(colonne).join('\n')}
];`;

  const lignes = filtre ? 'lignes' : 'elements';
  const notifier = notif
    ? `
  const notifier = (e: ${E}) => {
    const titreAvis = \`\${libelle(e.id, e.${titre})} : ${notif.valeur.replace(/[`\\$]/g, '')}\`;
    setNotifications((ns) => [{ id: \`\${e.id}-\${ns.length + 1}\`, titre: titreAvis, date: new Date().toISOString(), lue: false }, ...ns]);
    toast.afficher({ message: \`Avis envoyé : \${titreAvis}\`, ton: 'succes' });
  };
`
    : '';
  const deplacer = vues.kanban
    ? `
  const deplacer = async (e: ${E}, vers: string) => {
    try {
      await actions${Pascal}.modifier(e.id, { ${vues.kanban.nom}: vers as ${E}['${vues.kanban.nom}'] });
${notif && notif.champ.nom === vues.kanban.nom ? `      if (vers === ${chaine(notif.valeur)}) notifier(e);\n` : ''}    } catch (err) {
      toast.afficher({ message: err instanceof Error ? err.message : String(err), ton: 'erreur' });
    }
  };
`
    : '';
  const exporter = vues.export
    ? `
  const exporter = async () => {
    const contenu = await creerXlsxVue({
      nomOnglet: ${chaine(nom)},
      entetes: ['Référence', ${champs.map((c) => chaine(libelleChamp(c.nom))).join(', ')}],
      lignes: ${lignes}.map((e) => [e.id, ${champs.map(valeurExport).join(', ')}]),
    });
    telecharger('${id}.xlsx', new Blob([contenu], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  };
`
    : '';
  const moisInitial = date ? decalerJours(contexte.base ?? '2026-11-02', 0).slice(0, 7) + '-01' : null;

  const page = `${importReact}
import { Page } from '@core/app/Page';
${vues.export ? "import { creerXlsxVue } from '@core/excel/exportVue';\n" : ''}import { recordsDe, useApp } from '@core/store';
import { ${importsUi.join(', ')} } from '@core/ui';
${graphiques.length ? `import { ${graphiques.join(', ')} } from '@core/ui/graphiques';\n` : ''}import { actions${Pascal} } from '../data/actions';
import { ${fonctionsRegles.join(', ')} } from '../domain/regles';
import { ${listes.map((c) => `VALEURS_${c.nom.toUpperCase()}, `).join('')}type ${E} } from '../domain/types';

// MAQUETTE (cadrage express) : liste, ${affichages.length > 1 ? 'vues, ' : ''}filtre, fiche et création ; à compléter selon la tâche Fxx.
${besoinNombre ? "const FORMAT_NOMBRE = new Intl.NumberFormat('fr-FR');\n" : ''}${
    besoinDate ? "const formaterDate = (iso: string) => iso.split('-').reverse().join('/');\n" : ''
  }${
    vues.indicateurs && date
      ? "const formaterMois = (mois: string) =>\n  new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mois}-01T00:00:00Z`));\n"
      : ''
  }${
    vues.calendrier && listes[0]
      ? `const TONS = [${TONS.map(chaine).join(', ')}] as const;
const tonDe = (valeur: string) => TONS[Math.max(0, VALEURS_${listes[0].nom.toUpperCase()}.indexOf(valeur as never)) % TONS.length] ?? 'neutre';
`
      : ''
  }${
    vues.export
      ? `function telecharger(nomFichier: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichier;
  document.body.append(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
`
      : ''
  }const AUJOURDHUI = new Date().toISOString().slice(0, 10);
${affichages.length > 1 ? `type Affichage = ${affichages.map(([v]) => chaine(v)).join(' | ')};\n` : ''}
${colonnesCode}

type Saisie = Omit<${E}, 'id' | 'creeLe'>;
const SAISIE_VIDE: Saisie = { ${champs.map((c) => `${c.nom}: ${valeurInitiale(c)}`).join(', ')} };
${vues.indicateurs ? `\n${indicateurs()}` : ''}
export function Page${Pascal}() {
  const elements = useApp((etat) => recordsDe(etat, '${id}'));
${modulesRef.map((m) => `  const ${camelDe(m)}Liens = useApp((etat) => recordsDe(etat, '${m}'));`).join('\n')}${modulesRef.length ? '\n' : ''}${
    refs.length
      ? `  const noms = useMemo(() => indexerTitres([${modulesRef.map((m) => `...${camelDe(m)}Liens`).join(', ')}]), [${modulesRef
          .map((m) => `${camelDe(m)}Liens`)
          .join(', ')}]);
  const colonnes = useMemo(() => creerColonnes(noms), [noms]);
`
      : ''
  }  const toast = useToast();
${filtre ? `  const [choix, setChoix] = useState<string>('tous');\n  const lignes = filtrer(elements, choix);\n` : ''}${
    affichages.length > 1 ? `  const [affichage, setAffichage] = useState<Affichage>('liste');\n` : ''
  }  const [detail, setDetail] = useState<${E} | null>(null);
${notif ? `  const [notifications, setNotifications] = useState<NotificationCentre[]>([]);\n` : ''}  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState<Saisie>(SAISIE_VIDE);
  const maj = <K extends keyof Saisie>(cle: K, valeur: Saisie[K]) => setSaisie((s) => ({ ...s, [cle]: valeur }));
${notifier}${deplacer}${exporter}
  const creer = async () => {
    try {
${
  notif
    ? `      const cree = await actions${Pascal}.creer({ id: prochainId(elements.map((e) => e.id)), ...saisie, creeLe: AUJOURDHUI });
      if (cree.${notif.champ.nom} === ${chaine(notif.valeur)}) notifier(cree);
`
    : `      await actions${Pascal}.creer({ id: prochainId(elements.map((e) => e.id)), ...saisie, creeLe: AUJOURDHUI });
`
}      setOuvert(false);
      setSaisie(SAISIE_VIDE);
    } catch (e) {
      toast.afficher({ message: e instanceof Error ? e.message : String(e), ton: 'erreur' });
    }
  };

  return (
    <Page
      titre="${nomJsx}"
      data-testid="page-${id}"
      actions={
        <>
${
  notif
    ? `          <CentreNotifications
            notifications={notifications}
            onLue={(idAvis) => setNotifications((ns) => ns.map((n) => (n.id === idAvis ? { ...n, lue: true } : n)))}
            onToutLu={() => setNotifications((ns) => ns.map((n) => ({ ...n, lue: true })))}
          />
`
    : ''
}${
    vues.export
      ? `          <Button onClick={() => void exporter()} data-testid="${id}-exporter">
            Exporter (Excel)
          </Button>
`
      : ''
  }          <Button variante="primaire" onClick={() => setOuvert(true)} data-testid="${id}-nouveau">
            Nouveau
          </Button>
        </>
      }
    >
${
  affichages.length > 1
    ? `      <Segmented
        libelle="Affichage"
        valeur={affichage}
        onChange={setAffichage}
        options={[${affichages.map(([v, l]) => `{ valeur: ${chaine(v)}, libelle: ${chaine(l)}, testId: '${id}-vue-${v}' }`).join(', ')}]}
      />
`
    : ''
}${
    filtre
      ? `      <Segmented
        libelle="Filtrer par ${libelleChamp(filtre.nom).toLowerCase()}"
        valeur={choix}
        onChange={setChoix}
        options={[{ valeur: 'tous', libelle: 'Tous' }, ...VALEURS_${filtre.nom.toUpperCase()}.map((v) => ({ valeur: v, libelle: v }))]}
      />
`
      : ''
  }${affichages.length > 1 ? `      {affichage === 'liste' && (\n` : ''}      <Table
        legende="${nomJsx}"
        colonnes={${refs.length ? 'colonnes' : 'COLONNES'}}
        lignes={${lignes}}
        cleLigne={(e) => e.id}
        vide="Aucun élément pour l’instant."
        data-testid="${id}-liste"
      />${affichages.length > 1 ? '\n      )}' : ''}
${
  vues.kanban
    ? `      {affichage === 'kanban' && (
        <Kanban
          libelle=${JSON.stringify(`${nom} par ${libelleChamp(vues.kanban.nom).toLowerCase()}`)}
          colonnes={VALEURS_${vues.kanban.nom.toUpperCase()}.map((v) => ({ id: v, titre: v }))}
          cartes={${lignes}}
          colonneDe={(e) => e.${vues.kanban.nom}}
          cleCarte={(e) => e.id}
          libelleCarte={(e) => libelle(e.id, e.${titre})}
          rendreCarte={(e) => (
            <span className="text-[13px]">
              <b className="font-mono">{e.id}</b> · {e.${titre}}
            </span>
          )}
          onDeplacer={(e, vers) => void deplacer(e, vers)}
        />
      )}
`
    : ''
}${
    vues.calendrier
      ? `      {affichage === 'calendrier' && (
        <CalendrierMois
          libelle=${JSON.stringify(`${nom} : calendrier`)}
          moisInitial="${moisInitial}"
          evenements={${lignes}.map((e) => ({ id: e.id, date: e.${vues.calendrier.nom}, libelle: e.${titre}${listes[0] ? `, ton: tonDe(e.${listes[0].nom})` : ''} }))}
          onEvenement={(ev) => setDetail(elements.find((e) => e.id === ev.id) ?? null)}
        />
      )}
`
      : ''
  }${vues.indicateurs ? `      {affichage === 'indicateurs' && <Indicateurs elements={${lignes}}${refs.length ? ' noms={noms}' : ''} />}\n` : ''}      <Dialog ouvert={detail !== null} onFermer={() => setDetail(null)} titre={detail ? libelle(detail.id, detail.${titre}) : ''}>
        {detail && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px]" data-testid="${id}-fiche">
            {${refs.length ? 'colonnes' : 'COLONNES'}.map((c) => (
              <div key={c.cle} className="contents">
                <dt className="text-muted">{c.entete}</dt>
                <dd className="m-0">{c.rendu(detail)}</dd>
              </div>
            ))}
          </dl>
        )}
      </Dialog>
      <Dialog
        ouvert={ouvert}
        onFermer={() => setOuvert(false)}
        titre="Nouvel élément"
        actions={
          <>
            <Button onClick={() => setOuvert(false)}>Annuler</Button>
            <Button variante="primaire" onClick={() => void creer()} data-testid="${id}-enregistrer">
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
${champs.map(saisie).join('\n')}
        </div>
      </Dialog>
    </Page>
  );
}
`;

  const vuesListe = [
    ...(vues.kanban ? [`Kanban par \`${vues.kanban.nom}\``] : []),
    ...(vues.calendrier ? [`calendrier sur \`${vues.calendrier.nom}\``] : []),
    ...(vues.indicateurs ? ['indicateurs et graphiques'] : []),
    ...(vues.export ? ['export Excel'] : []),
    ...(notif ? [`avis quand \`${notif.champ.nom}\` passe à « ${notif.valeur} »`] : []),
  ];

  return {
    'index.ts': `// Porte d'entrée unique du module « ${nom} » : seuls ces exports sont visibles des autres modules.
export { ${varModule} } from './module';
export type { ${E} } from './domain/types';
`,
    'module.ts': `import { createElement } from 'react';
import type { ModuleDefinition } from '@core/registry';
import { COLLECTION_${CONSTANTE} } from './data/schema';
import { libelle } from './domain/regles';
import { Page${Pascal} } from './ui/Page${Pascal}';

// MAQUETTE (cadrage express) : écrans et données de démonstration ; règles métier à coder dans la tâche Fxx.
export const ${varModule}: ModuleDefinition = {
  id: '${id}',
  nom: '${nomTs}',
  routes: [{ nom: '${id}', chemin: '/${id}', droit: '${id}.lire', ecran: () => createElement(Page${Pascal}) }],
  menu: [{ id: '${id}', section: '${section}', libelle: '${nomTs}', chemin: '/${id}', icone: 'dossier', ordre: 50 }],
  droits: [
    { id: '${id}.lire', libelle: 'Consulter', roles: ['admin', 'gestionnaire', 'contributeur', 'lecteur'] },
    { id: '${id}.modifier', libelle: 'Modifier', roles: ['admin', 'gestionnaire', 'contributeur'] },
  ],
  collections: [COLLECTION_${CONSTANTE}],
  recherche: (etat) =>
    etat.records('${id}').map((element) => ({
      id: \`${id}:\${element.id}\`,
      titre: libelle(element.id, element.${titre}),
      texte: element.${titre},
      categorie: '${nomTs}',
      chemin: '/${id}',
    })),
};
`,
    'events.ts': `// Événements publiés par le module « ${nom} » (format 'module/evenement').
declare module '@core/events/bus' {
  interface EventMap {
    '${id}/cree': { id: string; par: string };
  }
}
export {};
`,
    'domain/types.ts': `/** Objet géré par le module « ${nom} » (maquette : champs proposés au cadrage express, à confirmer). */
export interface ${E} {
  id: string;
${champs.map((c) => `  ${c.nom}: ${typeTs(c)};${c.type === 'ref' ? ` // identifiant d'un objet du module « ${c.module} »` : ''}`).join('\n')}
  creeLe: string;
}
${listes.map((c) => `\nexport const VALEURS_${c.nom.toUpperCase()} = [${c.valeurs.map(chaine).join(', ')}] as const;`).join('')}
`,
    'data/schema.ts': `import { z } from 'zod';
import { definirCollection } from '@core/domain/collections';
import { conforme, texte } from '@core/domain/schemas';
import type { ${E} } from '../domain/types';

declare module '@core/domain/types' {
  interface RecordsParCollection {
    '${id}': ${E};
  }
}

export const ${camel}ElementSchema = conforme<${E}>()(
  z
    .object({
      id: z.string().regex(/^${prefixe}-\\d{3,}$/),
${champs.map((c) => `      ${c.nom}: ${schemaZod(c)},`).join('\n')}
      creeLe: z.string(),
    })
    .passthrough(),
);

export const COLLECTION_${CONSTANTE} = definirCollection({
  nom: '${id}',
  fichier: '${id}.json',
  niveau: 'projet',
  cle: 'id',
  ordre: 50,
  schema: ${camel}ElementSchema,
  demo: (): ${E}[] => ${JSON.stringify(demo, null, 2).replace(/\n/g, '\n  ')},
});
`,
    'data/actions.ts': `import { creerActionsCollection } from '@core/store';

/** Créer, modifier, supprimer un objet « ${nom} » (verrou, validation, journal, annulation). */
export const actions${Pascal} = creerActionsCollection('${id}', (id) => \`${nomTs} \${id}\`);
`,
    'domain/regles.ts': `// Règles métier du module « ${nom} » : fonctions pures uniquement (pas de React, store, stockage ni Excel).
// MAQUETTE : identifiant, filtre et calculs d'affichage ; les règles du cadrage sont à ajouter dans la tâche Fxx.

export function libelle(id: string, titre: string): string {
  return \`\${id} · \${titre}\`;
}

/** Identifiant suivant : ${prefixe}-001, ${prefixe}-002… (le plus grand numéro existant + 1). */
export function prochainId(ids: readonly string[]): string {
  const max = ids.reduce((m, id) => Math.max(m, Number(/^${prefixe}-(\\d+)$/.exec(id)?.[1] ?? 0)), 0);
  return \`${prefixe}-\${String(max + 1).padStart(3, '0')}\`;
}
${
  filtre
    ? `
/** Objets dont « ${filtre.nom} » vaut la valeur choisie (« tous » : aucun filtre). */
export function filtrer<T extends { ${filtre.nom}: string }>(elements: readonly T[], valeur: string): readonly T[] {
  return valeur === 'tous' ? elements : elements.filter((e) => e.${filtre.nom} === valeur);
}
`
    : ''
}${
      vues.indicateurs
        ? `
/** Nombre d'objets par clé (indicateurs, graphiques). */
export function compterPar<T>(elements: readonly T[], cle: (e: T) => string): Map<string, number> {
  const resultat = new Map<string, number>();
  for (const e of elements) resultat.set(cle(e), (resultat.get(cle(e)) ?? 0) + 1);
  return resultat;
}
${
  nombre && refs.length
    ? `
/** Somme d'une valeur par clé (indicateurs, graphiques). */
export function sommerPar<T>(elements: readonly T[], cle: (e: T) => string, valeur: (e: T) => number): Map<string, number> {
  const resultat = new Map<string, number>();
  for (const e of elements) resultat.set(cle(e), (resultat.get(cle(e)) ?? 0) + valeur(e));
  return resultat;
}
`
    : ''
}`
        : ''
    }${
      refs.length
        ? `
/** Libellé « référence · titre » de chaque objet lié (titre : premier champ texte de l'objet). */
export function indexerTitres(objets: ReadonlyArray<{ id: string }>): Map<string, string> {
  const resultat = new Map<string, string>();
  for (const o of objets) {
    const titre = Object.entries(o).find(([cle, v]) => cle !== 'id' && cle !== 'creeLe' && typeof v === 'string' && v !== '')?.[1];
    resultat.set(o.id, typeof titre === 'string' ? libelle(o.id, titre) : o.id);
  }
  return resultat;
}
`
        : ''
    }`,
    'domain/regles.test.ts': `// Règles pures : tourne sous node (rapide). Un test qui touche au DOM est un .test.tsx, ou porte en tête l'annotation
// d'environnement jsdom de Vitest (npm run tests:environnement la repère et l'ajoute).
import { describe, expect, it } from 'vitest';
import { ${fonctionsRegles.join(', ')} } from './regles';

describe('${id} · règles', () => {
  it('compose le libellé', () => {
    expect(libelle('${prefixe}-001', 'Exemple')).toBe('${prefixe}-001 · Exemple');
  });

  it('donne l’identifiant suivant', () => {
    expect(prochainId([])).toBe('${prefixe}-001');
    expect(prochainId(['${prefixe}-002', '${prefixe}-010', 'AUTRE-99'])).toBe('${prefixe}-011');
  });
${
  filtre
    ? `
  it('filtre sur « ${filtre.nom} »', () => {
    const elements = [{ ${filtre.nom}: ${chaine(filtre.valeurs[0])} }, { ${filtre.nom}: ${chaine(filtre.valeurs[1])} }];
    expect(filtrer(elements, 'tous')).toHaveLength(2);
    expect(filtrer(elements, ${chaine(filtre.valeurs[1])})).toEqual([{ ${filtre.nom}: ${chaine(filtre.valeurs[1])} }]);
  });
`
    : ''
}${
      vues.indicateurs
        ? `
  it('compte par clé', () => {
    expect([...compterPar(['a', 'b', 'a'], (x) => x)]).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
  });
${
  nombre && refs.length
    ? `
  it('additionne par clé', () => {
    const lignes = [
      { k: 'a', v: 2 },
      { k: 'a', v: 3 },
      { k: 'b', v: 1 },
    ];
    expect(sommerPar(lignes, (l) => l.k, (l) => l.v).get('a')).toBe(5);
  });
`
    : ''
}`
        : ''
    }${
      refs.length
        ? `
  it('indexe les titres des objets liés', () => {
    const objets = [
      { id: 'X-001', titre: 'Premier' },
      { id: 'X-002', titre: '' },
    ];
    const noms = indexerTitres(objets);
    expect(noms.get('X-001')).toBe('X-001 · Premier');
    expect(noms.get('X-002')).toBe('X-002');
  });
`
        : ''
    }});
`,
    [`ui/Page${Pascal}.tsx`]: page,
    'README.md': `# Module ${nom} (maquette)

> **Maquette** générée au cadrage express : liste, filtre, fiche, création${vuesListe.length ? `, ${vuesListe.join(', ')}` : ''} et ${nbDemo}
> exemples de démonstration. Champs, statuts et règles sont des propositions à confirmer ; la tâche Fxx du module part de ce
> code et le complète.

| Rubrique | Contenu |
|---|---|
| Rôle | |
| Collections possédées | \`${id}\` (fichier \`${id}.json\` du projet, identifiants \`${prefixe}-001\`) |
| Champs proposés | ${champs.map((c) => `\`${c.nom}\` (${c.type === 'liste' ? `liste : ${c.valeurs.join(', ')}` : c.type === 'ref' ? `lien vers « ${c.module} »` : c.type})`).join(', ')} |
| Vues | Liste${vuesListe.length ? `, ${vuesListe.join(', ')}` : ''} |
${refs.length ? `| Liens (maquette) | Lecture directe de ${modulesRef.map((m) => `\`${m}\``).join(', ')} : la tâche Fxx la remplace par le sélecteur public du module lié |\n` : ''}| Événements publiés | \`${id}/cree\` |
| Événements écoutés | |
| API publique (\`index.ts\`) | \`${varModule}\`, type \`${E}\` |
| Écrans et routes | \`/${id}\` |
`,
  };
}
