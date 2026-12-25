// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CADENCE,
  FICHIER_NOTE,
  RESUME_COUVERTURE,
  SEUIL_FICHIERS,
  decider,
  estFichierDeDroits,
  estProtege,
  etatDepuisControleComplet,
  evaluerRisque,
  principal,
  rapideStandard,
} from './verification-tache.mjs';

describe('choix de la vérification', () => {
  it('tâche ordinaire dans un module : vérification rapide', () => {
    const fichiers = [
      'src/modules/clients/ui/ClientsPage.tsx',
      'src/modules/clients/domain/regles.ts',
      'src/modules/qualite/domain/controles.ts',
      'src/modules/qualite/ui/Parole.tsx',
      'plan/PROGRESS.md',
      'docs/SPEC.md',
    ];
    expect(evaluerRisque(fichiers)).toEqual([]);
    expect(decider({ fichiers, commitsDepuisComplet: 2 }).complet).toBe(false);
  });

  it('zones sensibles : vérification complète, avec la raison', () => {
    for (const f of [
      'src/core/storage/depot.ts',
      'src/modules/admin/domain/administrateurs.ts',
      'src/modules/admin/ui/ActionsComptes.tsx',
      'src/demo/comptes.ts',
      'src/modules/clients/domain/droits.ts',
      'src/modules/clients/domain/regles-acces.ts',
      'src/modules/clients/data/gestionUtilisateurs.ts',
      'src/modules/clients/domain/roles.ts',
      'server/droits.ts',
      'supabase/migrations/0002_ajout.sql',
      'package.json',
      'package-lock.json',
      'vite.config.ts',
      'index.html',
      'tools/csp.mjs',
      'deploiement/serveur.sh',
      'tests/e2e/smoke.spec.ts',
      'tests/e2e/lot/a11y.lot.spec.ts',
      'tests/e2e/perf/performance.perf.spec.ts',
      'tests/e2e/outils/connexion.ts',
      'tests/fakes/fauxSupabase.ts',
      'src/modules/index.ts',
      '.github/workflows/qualite.yml',
      '.claude/settings.json',
      '.vscode/settings.json',
      '.devcontainer/pare-feu.sh',
      '.github/skills/interface-socle/SKILL.md',
    ]) {
      const { complet, raisons } = decider({ fichiers: [f], commitsDepuisComplet: 0 });
      expect(complet, f).toBe(true);
      expect(raisons.join(' '), f).toContain(f);
    }
  });

  it('tout garde-fou de garde-fous.mjs déclenche la vérification complète', () => {
    for (const f of ['.secretlintignore', '.gitignore', 'stryker.config.mjs', 'garde-fous.lock.json', 'AGENTS.md', 'PROMPTS.md']) {
      expect(estProtege(f), f).toBe(true);
      expect(decider({ fichiers: [f], commitsDepuisComplet: 0 }).complet, f).toBe(true);
    }
    expect(estProtege('src/modules/clients/ui/Liste.tsx')).toBe(false);
  });

  it('fichiers de droits reconnus par les mots du nom, sans faux positifs courants', () => {
    for (const f of [
      'admin.ts',
      'estAdmin.ts',
      'privileges.ts',
      'visibiliteProjets.ts',
      'policies.ts',
      'rls.sql',
      'AUTH.ts',
      'droits.ts',
      'regles-acces.ts',
      'gestionUtilisateurs.ts',
      'roles.ts',
      'authentification.ts',
      'ActionsComptes.tsx',
      'profils.ts',
      'acces.ts',
      'AUTHService.ts',
    ])
      expect(estFichierDeDroits(`src/modules/x/${f}`), f).toBe(true);
    expect(estFichierDeDroits('src/modules/habilitations/domain/regles.ts')).toBe(true);
    expect(estFichierDeDroits('src/modules/utilisateurs/ui/Page.tsx')).toBe(true);
    for (const f of [
      'compteur.ts',
      'accessibilite.ts',
      'comptes-rendus.ts',
      'CompteRendu.tsx',
      'sessions.ts',
      'SessionsPage.tsx',
      'authors.ts',
      'roleplay.ts',
      'profilage.ts',
      'controles.ts',
      'Parole.tsx',
      'droits.md',
      'politiqueTarifaire.ts',
      'connexionImprimante.ts',
    ])
      expect(estFichierDeDroits(`src/modules/x/${f}`), f).toBe(false);
  });

  it('modification étendue : vérification complète', () => {
    const fichiers = Array.from({ length: SEUIL_FICHIERS + 1 }, (_, i) => `src/modules/m/ui/F${i}.tsx`);
    expect(decider({ fichiers, commitsDepuisComplet: 0 }).complet).toBe(true);
  });

  it('cadence, incertitude et --complet', () => {
    expect(decider({ fichiers: [], commitsDepuisComplet: CADENCE - 1 }).complet).toBe(false);
    expect(decider({ fichiers: [], commitsDepuisComplet: CADENCE }).complet).toBe(true);
    expect(decider({ incertitude: 'aucun contrôle complet noté' }).complet).toBe(true);
    expect(decider({ fichiers: [], commitsDepuisComplet: 0, force: true }).complet).toBe(true);
  });
});

describe('dans un vrai dépôt git', () => {
  const dossiers = [];
  afterEach(() => {
    for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const git = (racine, ...args) =>
    execFileSync('git', ['-c', 'user.name=essai', '-c', 'user.email=essai@exemple.test', ...args], {
      cwd: racine,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const ecrire = (racine, chemin, contenu = 'export {};\n') => {
    mkdirSync(dirname(join(racine, chemin)), { recursive: true });
    writeFileSync(join(racine, chemin), contenu);
  };
  const commit = (racine, message = 'commit') => {
    git(racine, 'add', '-A');
    git(racine, 'commit', '-qm', message, '--no-verify');
    return git(racine, 'rev-parse', 'HEAD').trim();
  };
  /** Dépôt avec un premier commit ; `sousDossier` : le projet est dans un sous-dossier du dépôt. */
  const depot = (sousDossier = '') => {
    const depotGit = mkdtempSync(join(tmpdir(), 'verif-tache-'));
    dossiers.push(depotGit);
    git(depotGit, 'init', '-q');
    const racine = join(depotGit, sousDossier);
    ecrire(racine, 'src/core/base.ts');
    ecrire(racine, 'src/core/deplace.ts');
    ecrire(racine, 'src/modules/clients/ui/Liste.tsx');
    return { racine, note: { commit: commit(depotGit) } };
  };

  it('dépôt sans commit : incertain, donc vérification complète', () => {
    const racine = mkdtempSync(join(tmpdir(), 'verif-tache-'));
    dossiers.push(racine);
    git(racine, 'init', '-q');
    expect(etatDepuisControleComplet(racine, { commit: 'abc' }).incertitude).toBeTruthy();
  });

  it('aucune note, ou note illisible : incertain', () => {
    const { racine } = depot();
    expect(etatDepuisControleComplet(racine, null).incertitude).toMatch(/aucun contrôle complet/);
    expect(etatDepuisControleComplet(racine, { commit: 'HEAD' }).incertitude).toMatch(/aucun contrôle complet/);
  });

  it('noms accentués, espaces, nouveaux fichiers, déplacements et suppressions', () => {
    const { racine, note } = depot();
    ecrire(racine, 'src/core/règle commune.ts');
    mkdirSync(join(racine, 'src/modules/échéances'), { recursive: true });
    git(racine, 'mv', 'src/core/deplace.ts', 'src/modules/échéances/deplace.ts');
    ecrire(racine, 'src/modules/échéances/écran.tsx');
    unlinkSync(join(racine, 'src/modules/clients/ui/Liste.tsx'));
    const { fichiers } = etatDepuisControleComplet(racine, note);
    expect(fichiers).toEqual(
      expect.arrayContaining([
        'src/core/règle commune.ts',
        'src/core/deplace.ts',
        'src/modules/échéances/deplace.ts',
        'src/modules/échéances/écran.tsx',
        'src/modules/clients/ui/Liste.tsx',
      ]),
    );
    expect(decider({ fichiers, commitsDepuisComplet: 0 }).complet).toBe(true);
  });

  it('une zone sensible déjà commitée reste due jusqu’au prochain contrôle complet', () => {
    const { racine, note } = depot();
    ecrire(racine, 'src/core/base.ts', 'export const v = 2;\n');
    commit(racine, 'socle commité avant la vérification');
    const etat = etatDepuisControleComplet(racine, note);
    expect(etat.fichiers).toContain('src/core/base.ts');
    expect(etat.commitsDepuisComplet).toBe(1);
    expect(decider(etat).complet).toBe(true);
  });

  it('check:rapide adapté par l’application : son étape ajoutée continue de tourner (v24.8)', () => {
    const { racine } = depot();
    const scripts = (rapide) => ecrire(racine, 'package.json', JSON.stringify({ scripts: { 'check:rapide': rapide } }));
    scripts('npm run check:statique && vitest run --changed HEAD');
    expect(rapideStandard(racine)).toBe(true);
    scripts('npm run check:statique && node mon-controle.mjs && vitest run --changed HEAD');
    expect(rapideStandard(racine)).toBe(false);
    expect(rapideStandard(join(racine, 'absent'))).toBe(false);
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));
    expect(pkg.scripts['check:rapide']).toBe('npm run check:statique && vitest run --changed HEAD');
  });

  it('vérifié puis commité : la tâche suivante, ordinaire, est rapide (un seul contrôle complet)', () => {
    const { racine } = depot();
    ecrire(racine, 'package.json', JSON.stringify({ scripts: { 'check:rapide': 'npm run check:statique && vitest run --changed HEAD' } }));
    const silence = () => {};
    const lances = [];
    const lancer = (_r, s) => (lances.push(s), 0);
    const lancerTests = (_r, depuis) => (lances.push(`tests depuis ${depuis.slice(0, 7)}`), 0);
    principal({ racine, lancer, lancerTests, journal: silence }); // première note
    commit(racine, 'note');
    // Tâche sensible, vérifiée AVANT le commit (nouveau fichier non suivi compris), puis commitée.
    ecrire(racine, 'src/core/base.ts', 'export const v = 4;\n');
    ecrire(racine, 'src/modules/index.ts', 'export const modules = [];\n');
    principal({ racine, lancer, journal: silence });
    commit(racine, 'S01');
    // Tâche ordinaire suivante.
    ecrire(racine, 'src/modules/clients/ui/Autre.tsx');
    principal({ racine, lancer, lancerTests, journal: silence });
    // Rapide : une seule série de tests, depuis le contrôle complet (commit S01 et fichiers non commités).
    const verifie = JSON.parse(readFileSync(join(racine, FICHIER_NOTE), 'utf8')).commit.slice(0, 7);
    expect(lances).toEqual(['check:all', 'check:all', 'check:statique', `tests depuis ${verifie}`]);
    // Un fichier sensible modifié APRÈS le contrôle redevient dû.
    ecrire(racine, 'src/core/base.ts', 'export const v = 5;\n');
    principal({ racine, lancer, lancerTests, journal: silence });
    expect(lances.at(-1)).toBe('check:all');
  });

  it('fichier non suivi, vérifié et inchangé : la vérification suivante est rapide', () => {
    const { racine } = depot();
    const lances = [];
    const lancer = (_r, s) => (lances.push(s), 0);
    principal({ racine, lancer, journal: () => {} });
    ecrire(racine, 'src/core/nouveau.ts');
    principal({ racine, lancer, journal: () => {} }); // socle non suivi → complet
    ecrire(racine, 'src/modules/clients/ui/Retouche.tsx');
    principal({ racine, lancer, journal: () => {} }); // toujours non commité, inchangé → rapide
    expect(lances).toEqual(['check:all', 'check:all', 'check:rapide']);
    expect(git(racine, 'status', '--porcelain')).toContain('?? src/core/');
  });

  it('fichier modifié pendant le contrôle complet : pas noté comme vérifié', () => {
    const { racine } = depot();
    const lances = [];
    principal({
      racine,
      lancer: (_r, s) => (lances.push(s), ecrire(racine, 'src/core/base.ts', 'export const pendant = 1;\n'), 0),
      journal: () => {},
    });
    principal({ racine, lancer: (_r, s) => (lances.push(s), 0), journal: () => {} });
    expect(lances).toEqual(['check:all', 'check:all']);
  });

  it('note sans arbre (ou arbre nettoyé) : repli sur le commit noté', () => {
    const { racine, note } = depot();
    ecrire(racine, 'src/modules/clients/ui/Autre.tsx');
    const etat = etatDepuisControleComplet(racine, { ...note, arbre: 'f'.repeat(40) });
    expect(etat.fichiers).toEqual(['src/modules/clients/ui/Autre.tsx']);
  });

  it('cadence : 5 commits ordinaires déclenchent la vérification complète', () => {
    const { racine, note } = depot();
    for (let i = 0; i < CADENCE; i++) {
      ecrire(racine, `src/modules/clients/ui/F${i}.tsx`);
      commit(racine, `F${i}`);
    }
    const etat = etatDepuisControleComplet(racine, note);
    expect(etat.commitsDepuisComplet).toBe(CADENCE);
    expect(decider(etat).complet).toBe(true);
  });

  it('historique revenu en arrière : incertain', () => {
    const { racine } = depot();
    ecrire(racine, 'src/modules/clients/ui/A.tsx');
    const apres = commit(racine, 'A');
    git(racine, 'reset', '-q', '--hard', 'HEAD~1');
    expect(etatDepuisControleComplet(racine, { commit: apres }).incertitude).toMatch(/historique/);
  });

  it('projet dans un sous-dossier du dépôt : chemins relatifs au projet', () => {
    const { racine, note } = depot('kit');
    ecrire(racine, 'tools/outil.mjs');
    ecrire(racine, 'src/core/base.ts', 'export const v = 3;\n');
    ecrire(join(racine, '..'), 'hors-projet.txt', 'x');
    const { fichiers } = etatDepuisControleComplet(racine, note);
    expect(fichiers).toEqual(expect.arrayContaining(['tools/outil.mjs', 'src/core/base.ts']));
    expect(fichiers.some((f) => f.startsWith('kit/') || f.includes('hors-projet'))).toBe(false);
    expect(decider({ fichiers, commitsDepuisComplet: 0 }).complet).toBe(true);
  });

  it('principal : lance le bon script, note seulement après un contrôle complet réussi', () => {
    const { racine } = depot();
    const lances = [];
    const silence = () => {};
    // Sans note : complet ; échec → pas de note.
    expect(principal({ racine, lancer: (_r, s) => (lances.push(s), 1), journal: silence })).toBe(1);
    expect(() => readFileSync(join(racine, FICHIER_NOTE))).toThrow();
    // Complet réussi → note sur HEAD.
    expect(principal({ racine, lancer: (_r, s) => (lances.push(s), 0), journal: silence })).toBe(0);
    const note = JSON.parse(readFileSync(join(racine, FICHIER_NOTE), 'utf8'));
    expect(note.commit).toBe(git(racine, 'rev-parse', 'HEAD').trim());
    // Tâche ordinaire ensuite → rapide.
    ecrire(racine, 'src/modules/clients/ui/Nouveau.tsx');
    expect(principal({ racine, lancer: (_r, s) => (lances.push(s), 0), journal: silence })).toBe(0);
    expect(lances).toEqual(['check:all', 'check:all', 'check:rapide']);
  });

  it('parcours modifié (v24.7) : vérification rapide, puis ce parcours ; supprimé : contrôle complet', () => {
    const { racine } = depot();
    const silence = () => {};
    ecrire(racine, 'tests/e2e/clients.spec.ts', 'un');
    expect(principal({ racine, args: ['--complet'], lancer: () => 0, journal: silence })).toBe(0);
    ecrire(racine, 'tests/e2e/clients.spec.ts', 'deux');
    const lances = [];
    const options = {
      racine,
      journal: silence,
      lancer: (_r, s) => (lances.push(s), 0),
      lancerE2e: (_r, p) => (lances.push(p), 0),
    };
    expect(principal(options)).toBe(0);
    expect(lances).toEqual(['check:rapide', ['tests/e2e/clients.spec.ts']]);
    expect(principal({ ...options, lancerE2e: () => 1 })).toBe(1); // parcours rouge : tâche rouge
    lances.length = 0;
    rmSync(join(racine, 'tests/e2e/clients.spec.ts'));
    expect(principal(options)).toBe(0);
    expect(lances).toEqual(['check:all']);
  });

  it('principal : --couverture (check:lot) mesure la couverture pendant le contrôle complet, une seule fois', () => {
    const { racine } = depot();
    const appels = [];
    // Le faux check:all produit la mesure, comme vitest quand vite.config.ts lit KIT_COUVERTURE.
    const lancer = (r, s, env) => {
      appels.push({ s, env });
      if (env?.KIT_COUVERTURE === '1') ecrire(r, RESUME_COUVERTURE, '{}');
      return 0;
    };
    ecrire(racine, RESUME_COUVERTURE, '{"ancienne":true}');
    expect(principal({ racine, args: ['--complet', '--couverture'], lancer, journal: () => {} })).toBe(0);
    expect(appels).toEqual([{ s: 'check:all', env: { KIT_COUVERTURE: '1' } }]);
    expect(readFileSync(join(racine, RESUME_COUVERTURE), 'utf8')).toBe('{}'); // l'ancienne mesure n'est jamais relue
    // Sans l'option, ou pour une vérification rapide, aucune couverture n'est demandée.
    appels.length = 0;
    expect(principal({ racine, args: ['--complet'], lancer, journal: () => {} })).toBe(0);
    ecrire(racine, 'src/modules/clients/ui/Autre.tsx');
    expect(principal({ racine, args: ['--couverture'], lancer, journal: () => {} })).toBe(0);
    expect(appels.map((a) => a.env)).toEqual([undefined, undefined]);
  });

  it('principal : --couverture échoue si la mesure n’a pas été produite (config sans KIT_COUVERTURE)', () => {
    const { racine } = depot();
    const erreur = console.error;
    console.error = () => {};
    try {
      ecrire(racine, RESUME_COUVERTURE, '{"ancienne":true}');
      expect(principal({ racine, args: ['--complet', '--couverture'], lancer: () => 0, journal: () => {} })).toBe(1);
    } finally {
      console.error = erreur;
    }
  });

  it('principal : option inconnue refusée, sans rien lancer', () => {
    const { racine } = depot();
    const lances = [];
    const erreur = console.error;
    console.error = () => {};
    try {
      expect(principal({ racine, args: ['--complete'], lancer: (_r, s) => (lances.push(s), 0), journal: () => {} })).toBe(2);
      expect(principal({ racine, args: ['--noter'], lancer: (_r, s) => (lances.push(s), 0), journal: () => {} })).toBe(2);
    } finally {
      console.error = erreur;
    }
    expect(lances).toEqual([]);
  });
});
