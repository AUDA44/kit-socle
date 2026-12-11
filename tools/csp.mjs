// Ajoute une politique de sécurité du contenu (CSP) au fichier livré, juste après la balise <meta charset>.
// Exécuté par `npm run build`. Les scripts inline autorisés sont exactement ceux du build (empreintes sha256) :
// un script injecté plus tard (donnée importée, extension, faille) ne s'exécute pas, et aucune connexion sortante
// n'est possible hors de la liste « csp.connect » de package.json (vide en V1, « 'self' » en V2, Supabase en V3).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Construit la politique à partir du HTML construit et de la configuration « csp » de package.json. */
export function construirePolitique(html, config = {}) {
  const empreintes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`,
  );
  const liste = (valeurs, defaut) => (valeurs && valeurs.length > 0 ? valeurs.join(' ') : defaut);
  return [
    "default-src 'none'",
    `script-src ${liste(empreintes, "'none'")}`,
    "style-src 'unsafe-inline'",
    `img-src data: blob: ${liste(config.img, '')}`.trim(),
    'font-src data:',
    `connect-src ${liste(config.connect, "'none'")}`,
    `worker-src ${liste(config.worker, "'none'")}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/**
 * Adresse Supabase réelle du projet (V3) : variable d'environnement, sinon `.env.production.local`, `.env.local`, `.env.production`, `.env`.
 * `null` si elle n'est pas connue (essai local, tests) : le joker `*.supabase.co` reste alors, avec un avertissement.
 */
export function adresseSupabase(env = process.env, lire = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')) {
  const brut =
    env.VITE_SUPABASE_URL ??
    ['.env.production.local', '.env.local', '.env.production', '.env']
      .map((f) => /^\s*VITE_SUPABASE_URL\s*=\s*["']?([^"'\s#]+)/m.exec(lire(f))?.[1])
      .find(Boolean);
  const m = /^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i.exec(brut ?? '');
  return m ? m[1] : null;
}

/** Remplace le joker Supabase par l'adresse exacte du projet quand elle est connue (OWASP A05 : pas d'envoi vers un autre projet). */
export function resserrerConnexions(connect = [], projet = null) {
  if (!projet) return connect;
  return connect.map((c) => c.replace(/^(https|wss):\/\/\*\.supabase\.co$/i, `$1://${projet}.supabase.co`));
}

export function appliquerCsp(html, config) {
  if (/http-equiv=["']Content-Security-Policy/i.test(html)) throw new Error('Une CSP est déjà présente dans le fichier.');
  const politique = construirePolitique(html, config);
  const meta = `<meta http-equiv="Content-Security-Policy" content="${politique}" />`;
  const sortie = html.replace(/(<meta charset=[^>]*>)/i, `$1\n    ${meta}`);
  if (sortie === html) throw new Error('Balise <meta charset> introuvable : CSP non insérée.');
  return { html: sortie, politique };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const fichier = `dist/${pkg.appFile ?? 'Application.html'}`;
  try {
    const config = { ...(pkg.csp ?? {}) };
    const projet = adresseSupabase();
    config.connect = resserrerConnexions(config.connect, projet);
    if (!projet && (config.connect ?? []).some((c) => c.includes('*.supabase.co')))
      console.warn('[csp] Adresse Supabase inconnue (VITE_SUPABASE_URL) : connexions autorisées vers tout projet *.supabase.co.');
    const { html, politique } = appliquerCsp(readFileSync(fichier, 'utf8'), config);
    writeFileSync(fichier, html);
    const connexions = politique.match(/connect-src ([^;]+)/)?.[1];
    console.log(`[csp] Politique ajoutée à ${fichier} (connexions sortantes : ${connexions}).`);
  } catch (e) {
    console.error(`[csp] ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
