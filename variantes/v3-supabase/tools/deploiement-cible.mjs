// Cible de déploiement V3 : base Supabase (migrations) puis site statique chez l'hébergeur choisi au cadrage (D5).
//   Supabase : SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD (CLI Supabase, version épinglée)
//   Application : VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_DOMAINE_COMPTES (clé publique seulement)
//   Hébergeur : DEPLOIEMENT_HEBERGEUR = vercel (VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID)
//                                     | netlify (NETLIFY_AUTH_TOKEN, NETLIFY_SITE_ID) | aucun (base seulement)
// Les contrôles (check:lot) tournent sur une construction sans configuration ; la construction mise en ligne reçoit la
// configuration ensuite. Chaque site mis en ligne est gardé dans livraison/sites/ pour un retour arrière (site seulement :
// une migration de base ne s'annule pas automatiquement).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifierCode } from './deploiement.mjs';

/** En-têtes HTTP du site (Netlify : _headers ; Vercel : vercel.json) : pas d'affichage dans un cadre (clickjacking). */
export const ENTETES_NETLIFY =
  "/*\n  Content-Security-Policy: frame-ancestors 'none'\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n";
export const ENTETES_VERCEL = `${JSON.stringify(
  {
    headers: [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ],
  },
  null,
  2,
)}\n`;

export const OUTILS = { supabase: 'supabase@2.121.0', vercel: 'vercel@65.2.0', netlify: 'netlify-cli@27.14.2' };
const SITES = join('livraison', 'sites');
const sites = (projet) => join(projet, SITES);

const HEBERGEURS = {
  vercel: {
    variables: ['VERCEL_TOKEN', 'VERCEL_ORG_ID', 'VERCEL_PROJECT_ID'],
    commande: (env, dossier) => ['npx', ['--yes', OUTILS.vercel, 'deploy', dossier, '--prod', '--yes', '--token', env.VERCEL_TOKEN]],
  },
  netlify: {
    variables: ['NETLIFY_AUTH_TOKEN', 'NETLIFY_SITE_ID'],
    commande: (env, dossier) => [
      'npx',
      ['--yes', OUTILS.netlify, 'deploy', '--dir', dossier, '--prod', '--site', env.NETLIFY_SITE_ID, '--auth', env.NETLIFY_AUTH_TOKEN],
    ],
  },
  aucun: { variables: [], commande: null },
};

function fichierApplication(projet) {
  return JSON.parse(readFileSync(join(projet, 'package.json'), 'utf8')).appFile ?? 'Application.html';
}

function mettreEnLigne(env, dossier, outils, projet) {
  const h = HEBERGEURS[env.DEPLOIEMENT_HEBERGEUR];
  if (!h.commande) return;
  const [cmd, args] = h.commande(env, dossier);
  verifierCode(
    outils.executer(cmd, args, { cwd: projet, env: { ...process.env, ...env } }),
    `Mise en ligne refusée par ${env.DEPLOIEMENT_HEBERGEUR}.`,
  );
  writeFileSync(join(sites(projet), 'en-ligne.txt'), dossier);
}

export const cible = {
  nom: 'V3 · Supabase',
  verifierConfig: (env) => {
    const h = HEBERGEURS[env.DEPLOIEMENT_HEBERGEUR];
    const requises = [
      'SUPABASE_ACCESS_TOKEN',
      'SUPABASE_PROJECT_REF',
      'SUPABASE_DB_PASSWORD',
      'VITE_SUPABASE_URL',
      'VITE_SUPABASE_ANON_KEY',
      'VITE_DOMAINE_COMPTES',
      ...(h?.variables ?? []),
    ];
    return [...(h ? [] : ['DEPLOIEMENT_HEBERGEUR (vercel, netlify ou aucun)']), ...requises.filter((v) => !env[v])];
  },
  destination: (env) => `Supabase ${env.SUPABASE_PROJECT_REF} + ${env.DEPLOIEMENT_HEBERGEUR}`,
  // Contrôles sur une construction sans configuration (comportement attendu par les tests du navigateur).
  envControles: () => ({ env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } }),
  controles: ({ env, outils }) => [
    {
      libelle: 'Tests SQL de la migration (npm run supabase:tester)',
      faire: () => {
        if (!env.PGHOST && outils.lire('psql', ['--version']) === null) {
          outils.afficher('[deployer] PostgreSQL local absent : tests SQL non lancés (ils le sont par le bouton GitHub).');
          return;
        }
        verifierCode(outils.executer('npm', ['run', 'supabase:tester']), 'Tests SQL en échec : rien n’a été déployé.');
      },
    },
  ],
  etapes: ({ env, horodatage, version, outils, projet = '.' }) => {
    const dossier = join(SITES, `${horodatage}-${version}`);
    const supabase = (args, message) =>
      verifierCode(outils.executer('npx', ['--yes', OUTILS.supabase, ...args], { cwd: projet, env: { ...process.env, ...env } }), message);
    return [
      {
        libelle: 'Construire l’application avec la configuration Supabase',
        faire: () => {
          const vite = {
            VITE_SUPABASE_URL: env.VITE_SUPABASE_URL,
            VITE_SUPABASE_ANON_KEY: env.VITE_SUPABASE_ANON_KEY,
            VITE_DOMAINE_COMPTES: env.VITE_DOMAINE_COMPTES,
          };
          verifierCode(
            outils.executer('npm', ['run', 'build'], { cwd: projet, env: { ...process.env, ...vite } }),
            'Construction impossible.',
          );
          // La CSP doit viser le projet Supabase exact (pas *.supabase.co) : sinon rien n'est mis en ligne.
          const livre = readFileSync(join(projet, 'dist', fichierApplication(projet)), 'utf8');
          if (/connect-src[^;"]*\*\.supabase\.co/i.test(livre))
            throw new Error('CSP trop large (*.supabase.co) : VITE_SUPABASE_URL absente ou invalide au build ; rien n’a été déployé.');
          mkdirSync(join(projet, dossier), { recursive: true });
          copyFileSync(join(projet, 'dist', fichierApplication(projet)), join(projet, dossier, 'index.html'));
          // En-têtes que la balise CSP ne peut pas porter : interdiction d'afficher l'application dans un cadre d'un autre site.
          writeFileSync(join(projet, dossier, '_headers'), ENTETES_NETLIFY);
          writeFileSync(join(projet, dossier, 'vercel.json'), ENTETES_VERCEL);
        },
      },
      {
        libelle: `Appliquer les migrations à la base (${OUTILS.supabase} db push)`,
        faire: () => {
          supabase(
            ['link', '--project-ref', env.SUPABASE_PROJECT_REF], // mot de passe lu par la CLI dans SUPABASE_DB_PASSWORD (environnement)
            'Liaison au projet Supabase impossible (jeton, référence ou mot de passe).',
          );
          supabase(
            ['db', 'push'],
            'Migration refusée : la base n’a pas été modifiée par la migration en erreur ; le site n’a pas été mis en ligne.',
          );
        },
      },
      ...(env.DEPLOIEMENT_HEBERGEUR === 'aucun'
        ? []
        : [
            { libelle: `Mettre le site en ligne (${env.DEPLOIEMENT_HEBERGEUR})`, faire: () => mettreEnLigne(env, dossier, outils, projet) },
          ]),
    ];
  },
  retour: ({ env, outils, projet = '.' }) => [
    {
      libelle: `Remettre en ligne le site précédent (${SITES}/) — la base n’est pas modifiée`,
      faire: () => {
        if (env.DEPLOIEMENT_HEBERGEUR === 'aucun') throw new Error('Aucun hébergeur configuré : rien à remettre.');
        const enLigne = join(sites(projet), 'en-ligne.txt');
        const actuel = existsSync(enLigne) ? readFileSync(enLigne, 'utf8').trim() : '';
        const liste = existsSync(sites(projet))
          ? readdirSync(sites(projet))
              .filter((s) => s !== 'en-ligne.txt')
              .sort()
              .map((s) => join(SITES, s))
          : [];
        const precedent = actuel ? liste.filter((s) => s < actuel).at(-1) : liste.at(-2);
        if (!precedent)
          throw new Error(`Aucun site précédent dans ${SITES} sur ce poste : relancez le bouton GitHub sur la version (commit) voulue.`);
        mettreEnLigne(env, precedent, outils, projet);
      },
    },
  ],
};
