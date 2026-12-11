import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cible, OUTILS } from './deploiement-cible.mjs';

const ENV = {
  SUPABASE_ACCESS_TOKEN: 'jeton',
  SUPABASE_PROJECT_REF: 'abcd',
  SUPABASE_DB_PASSWORD: 'mdp',
  VITE_SUPABASE_URL: 'https://abcd.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'publique',
  VITE_DOMAINE_COMPTES: 'exemple.fr',
  DEPLOIEMENT_HEBERGEUR: 'vercel',
  VERCEL_TOKEN: 't',
  VERCEL_ORG_ID: 'o',
  VERCEL_PROJECT_ID: 'p',
};

function projet() {
  const p = mkdtempSync(join(tmpdir(), 'projet-'));
  writeFileSync(join(p, 'package.json'), JSON.stringify({ appFile: 'Suivi.html' }));
  mkdirSync(join(p, 'dist'));
  writeFileSync(join(p, 'dist', 'Suivi.html'), '<html>');
  return p;
}
function outils(codes = {}) {
  const appels = [];
  return {
    appels,
    executer: (cmd, args, options) => (
      appels.push({ commande: [cmd, ...args].join(' '), env: options?.env }),
      codes[args.find((a) => ['build', 'link', 'push', 'deploy'].includes(a))] ?? 0
    ),
    lire: () => null,
    afficher: () => undefined,
  };
}
const lancer = async (etapes) => {
  for (const e of etapes) await e.faire();
};

describe('déploiement V3 · Supabase', () => {
  it('configuration : Supabase, application et hébergeur', () => {
    expect(cible.verifierConfig(ENV)).toEqual([]);
    expect(cible.verifierConfig({ ...ENV, DEPLOIEMENT_HEBERGEUR: 'netlify' })).toEqual(['NETLIFY_AUTH_TOKEN', 'NETLIFY_SITE_ID']);
    expect(cible.verifierConfig({ ...ENV, DEPLOIEMENT_HEBERGEUR: 'ailleurs' })[0]).toMatch(/DEPLOIEMENT_HEBERGEUR/);
    expect(cible.verifierConfig({ DEPLOIEMENT_HEBERGEUR: 'aucun' })).toHaveLength(6);
  });

  it('contrôles sur une construction sans configuration ; tests SQL si PostgreSQL est là', async () => {
    expect(cible.envControles().env).toMatchObject({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' });
    const sans = outils();
    await lancer(cible.controles({ env: {}, outils: sans }));
    expect(sans.appels).toEqual([]);
    const avec = outils();
    await lancer(cible.controles({ env: { PGHOST: 'localhost' }, outils: avec }));
    expect(avec.appels.map((a) => a.commande)).toEqual(['npm run supabase:tester']);
  });

  it('construction configurée, migrations, puis mise en ligne (versions épinglées)', async () => {
    const o = outils();
    const p = projet();
    await lancer(cible.etapes({ env: ENV, horodatage: '20261106-130700', version: 'abc1234', outils: o, projet: p }));
    expect(o.appels.map((a) => a.commande)).toEqual([
      'npm run build',
      `npx --yes ${OUTILS.supabase} link --project-ref abcd`,
      `npx --yes ${OUTILS.supabase} db push`,
      `npx --yes ${OUTILS.vercel} deploy livraison/sites/20261106-130700-abc1234 --prod --yes --token t`,
    ]);
    expect(o.appels[0].env).toMatchObject({ VITE_SUPABASE_URL: 'https://abcd.supabase.co', VITE_DOMAINE_COMPTES: 'exemple.fr' });
    expect(readFileSync(join(p, 'livraison/sites/20261106-130700-abc1234/index.html'), 'utf8')).toBe('<html>');
    expect(readFileSync(join(p, 'livraison/sites/en-ligne.txt'), 'utf8')).toBe('livraison/sites/20261106-130700-abc1234');
  });

  it('migration refusée : le site n’est pas mis en ligne', async () => {
    const o = outils({ push: 1 });
    await expect(lancer(cible.etapes({ env: ENV, horodatage: 'h', version: 'v', outils: o, projet: projet() }))).rejects.toThrow(
      /Migration refusée/,
    );
    expect(o.appels.some((a) => a.commande.includes('deploy'))).toBe(false);
  });

  it('hébergeur « aucun » : base seulement ; netlify : commande dédiée', async () => {
    const o = outils();
    await lancer(
      cible.etapes({ env: { ...ENV, DEPLOIEMENT_HEBERGEUR: 'aucun' }, horodatage: 'h', version: 'v', outils: o, projet: projet() }),
    );
    expect(o.appels).toHaveLength(3);
    const n = outils();
    await lancer(
      cible.etapes({
        env: { ...ENV, DEPLOIEMENT_HEBERGEUR: 'netlify', NETLIFY_AUTH_TOKEN: 'n', NETLIFY_SITE_ID: 's' },
        horodatage: 'h',
        version: 'v',
        outils: n,
        projet: projet(),
      }),
    );
    expect(n.appels.at(-1).commande).toBe(`npx --yes ${OUTILS.netlify} deploy --dir livraison/sites/h-v --prod --site s --auth n`);
  });

  it('retour : remet le site précédent gardé sur le poste, la base n’est pas touchée', async () => {
    const p = projet();
    await lancer(cible.etapes({ env: ENV, horodatage: '20261101-080000', version: 'a', outils: outils(), projet: p }));
    await lancer(cible.etapes({ env: ENV, horodatage: '20261102-080000', version: 'b', outils: outils(), projet: p }));
    const o = outils();
    await lancer(cible.retour({ env: ENV, outils: o, projet: p }));
    expect(o.appels.map((a) => a.commande)).toEqual([
      `npx --yes ${OUTILS.vercel} deploy livraison/sites/20261101-080000-a --prod --yes --token t`,
    ]);
    await expect(lancer(cible.retour({ env: ENV, outils: outils(), projet: p }))).rejects.toThrow(/Aucun site précédent/);
  });
});
