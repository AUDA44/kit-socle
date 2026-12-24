import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deployer, horodatage, lireEnv, lireOptions } from './deploiement.mjs';

/** Outils simulés : git propre, contrôles verts, terminal interactif qui répond « oui ». */
function outils(options = {}) {
  const sortie = [];
  const journal = [];
  const commandes = [];
  return {
    sortie,
    journalLignes: journal,
    commandes,
    executer: (cmd, args) => {
      commandes.push([cmd, ...args].join(' '));
      return options.controles === 'rouge' && args.includes('check:lot') ? 1 : 0;
    },
    lire: (cmd, args) => (args[0] === 'status' ? (options.git ?? '') : args[0] === 'rev-parse' ? 'abc1234' : null),
    demander: async () => options.reponse ?? 'oui',
    interactif: () => options.interactif ?? true,
    journal: (l) => journal.push(l),
    afficher: (t) => sortie.push(t),
    maintenant: () => new Date('2026-11-06T13:07:00.000Z'),
    moduleInstalle: () => options.qualite ?? false,
  };
}

function cibleFactice(faits = [], { echec } = {}) {
  return {
    nom: 'factice',
    verifierConfig: (env) => (env.CIBLE ? [] : ['CIBLE']),
    destination: (env) => env.CIBLE,
    etapes: () => [
      { libelle: 'Étape 1', faire: () => faits.push('1') },
      {
        libelle: 'Étape 2',
        faire: () => {
          if (echec) throw new Error('panne');
          faits.push('2');
        },
      },
    ],
    retour: () => [{ libelle: 'Retour', faire: () => faits.push('retour') }],
  };
}

const env = { CIBLE: '/partage' };
const normal = { essai: false, retour: false, oui: false };

describe('déploiement · commun', () => {
  it('lit .env.local (commentaires, guillemets) et les options', () => {
    const f = join(mkdtempSync(join(tmpdir(), 'env-')), '.env.local');
    writeFileSync(f, '# commentaire\nA=1\nB = "deux mots"\n  C=\'x\'\nmauvaise ligne\n');
    expect(lireEnv(f)).toEqual({ A: '1', B: 'deux mots', C: 'x' });
    expect(lireEnv(join(tmpdir(), 'absent.env'))).toEqual({});
    expect(lireOptions(['--essai', '--oui'])).toEqual({ essai: true, retour: false, oui: true });
    expect(() => lireOptions(['--force'])).toThrow(/Option inconnue/);
    expect(horodatage(new Date('2026-11-06T13:07:05.123Z'))).toBe('20261106-130705');
  });

  it('configuration incomplète : rien n’est lancé', async () => {
    const o = outils();
    expect(await deployer({ cible: cibleFactice(), options: normal, env: {}, outils: o })).toBe(1);
    expect(o.sortie.join('\n')).toMatch(/Configuration incomplète.*CIBLE/);
    expect(o.commandes).toEqual([]);
  });

  it('modifications non commitées : refus (sauf essai à blanc)', async () => {
    const o = outils({ git: ' M src/x.ts' });
    expect(await deployer({ cible: cibleFactice(), options: normal, env, outils: o })).toBe(1);
    expect(o.sortie.join('\n')).toMatch(/pas commitées/);
    expect(await deployer({ cible: cibleFactice(), options: { ...normal, essai: true }, env, outils: o })).toBe(0);
  });

  it('essai à blanc : affiche le plan sans rien exécuter', async () => {
    const faits = [];
    const o = outils();
    expect(await deployer({ cible: cibleFactice(faits), options: { ...normal, essai: true }, env, outils: o })).toBe(0);
    expect(o.sortie.join('\n')).toMatch(
      /version abc1234 → \/partage[\s\S]*1\. Garde-fous[\s\S]*2\. Conformité[\s\S]*3\. Contrôles complets[\s\S]*Essai à blanc/,
    );
    expect(faits).toEqual([]);
    expect(o.commandes).toEqual([]);
    expect(o.journalLignes).toEqual([]);
  });

  it('confirmation : « non » abandonne ; sans terminal, --oui est exigé', async () => {
    const faits = [];
    expect(await deployer({ cible: cibleFactice(faits), options: normal, env, outils: outils({ reponse: 'non' }) })).toBe(1);
    const o = outils({ interactif: false });
    expect(await deployer({ cible: cibleFactice(faits), options: normal, env, outils: o })).toBe(1);
    expect(o.sortie.join('\n')).toMatch(/réservé à un humain/);
    // Même avec --oui : sans terminal, seul le bouton GitHub déploie.
    const sansTerminal = outils({ interactif: false });
    expect(await deployer({ cible: cibleFactice(faits), options: { ...normal, oui: true }, env, outils: sansTerminal })).toBe(1);
    const github = { ...outils({ interactif: false }), automatisation: () => true };
    expect(faits).toEqual([]);
    expect(await deployer({ cible: cibleFactice(faits), options: { ...normal, oui: true }, env, outils: github })).toBe(0);
    expect(faits).toEqual(['1', '2']);
  });

  it('déploiement confirmé : contrôles d’abord, étapes dans l’ordre, journal', async () => {
    const faits = [];
    const o = outils();
    expect(await deployer({ cible: cibleFactice(faits), options: normal, env, outils: o })).toBe(0);
    expect(o.commandes).toEqual([
      'node tools/garde-fous.mjs --strict',
      'node tools/conformite.mjs --strict',
      'npm run check:lot -- --forcer',
    ]);
    expect(faits).toEqual(['1', '2']);
    expect(o.journalLignes).toEqual(['2026-11-06T13:07:00.000Z OK abc1234 factice → /partage']);
  });

  it('module Qualité installé : reconstruction après les contrôles, avant les étapes de la cible', async () => {
    const faits = [];
    const o = outils({ qualite: true });
    expect(await deployer({ cible: cibleFactice(faits), options: normal, env, outils: o })).toBe(0);
    expect(o.commandes).toEqual([
      'node tools/garde-fous.mjs --strict',
      'node tools/conformite.mjs --strict',
      'npm run check:lot -- --forcer',
      'npm run build',
    ]);
    expect(faits).toEqual(['1', '2']);
  });

  it('contrôles rouges : rien n’est déployé', async () => {
    const faits = [];
    const o = outils({ controles: 'rouge' });
    expect(await deployer({ cible: cibleFactice(faits), options: { ...normal, oui: true }, env, outils: o })).toBe(1);
    expect(faits).toEqual([]);
    expect(o.sortie.join('\n')).toMatch(/Contrôles en échec/);
  });

  it('panne en cours : arrêt, retour arrière proposé, échec journalisé', async () => {
    const faits = [];
    const o = outils();
    expect(await deployer({ cible: cibleFactice(faits, { echec: true }), options: { ...normal, oui: true }, env, outils: o })).toBe(1);
    expect(faits).toEqual(['1']);
    expect(o.sortie.join('\n')).toMatch(/ÉCHEC à l’étape « Étape 2 » : panne[\s\S]*--retour/);
    expect(o.journalLignes[0]).toMatch(/ÉCHEC abc1234 factice : panne/);
  });

  it('retour arrière : sans contrôles ni vérification git', async () => {
    const faits = [];
    const o = outils({ git: ' M x' });
    expect(await deployer({ cible: cibleFactice(faits), options: { ...normal, retour: true, oui: true }, env, outils: o })).toBe(0);
    expect(faits).toEqual(['retour']);
    expect(o.commandes).toEqual([]);
    expect(o.journalLignes[0]).toMatch(/OK retour factice/);
  });
});
