// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { realpathSync, rmSync } from 'node:fs';
import {
  aideTelechargement,
  commandeSansShell,
  FICHIERS_DE_CREATION,
  MESSAGE_IDENTITE_AGENT,
  placeDuKit,
  candidatsNavigateur,
  etapes,
  identiteValide,
  MESSAGE_IDENTITE,
  restaurerModeles,
  suite,
  verifierPrerequis,
  versionAuMoins,
} from './demarrer.mjs';
import { refus } from './deployer-github.mjs';

describe('démarrage', () => {
  it('dossier neuf : dépôt, dépendances, navigateur, contrôle, premier commit', () => {
    expect(etapes({ depot: false, commits: false, dependances: false }).map((e) => e.id)).toEqual([
      'git',
      'npm',
      'navigateur',
      'controle',
      'commit',
    ]);
  });
  it('déjà installé : seulement le contrôle (relançable sans risque)', () => {
    expect(etapes({ depot: true, commits: true, dependances: true }).map((e) => e.id)).toEqual(['controle']);
  });
  it('propose un Chromium déjà présent si le téléchargement est bloqué', () => {
    const liste = candidatsNavigateur({ PW_EXECUTABLE_PATH: '/x/chrome' }, () => [
      'chromium_headless_shell-1243',
      'chromium-1243',
      'ffmpeg-1011',
    ]);
    expect(liste).toEqual([
      '/x/chrome',
      '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
      '/opt/pw-browsers/chromium-1243/chrome-linux/chrome',
    ]);
  });
  it('donne la suite pour VS Code, Claude Code et claude.ai', () => {
    expect(suite()).toMatch(/Cadreur/);
    expect(suite()).toMatch(/claude\.ai/);
  });
});

describe('prérequis', () => {
  const complet = { node: '22.11.0', git: 'git version 2.47.0', code: '1.106.2', extensions: ['ms-python.python', 'GitHub.copilot-chat'] };
  const manquants = (sonde) =>
    verifierPrerequis(sonde)
      .filter((p) => !p.ok)
      .map((p) => p.id);
  it('compare les versions', () => {
    expect(versionAuMoins('1.106.0', '1.106')).toBe(true);
    expect(versionAuMoins('1.105.9', '1.106')).toBe(false);
    expect(versionAuMoins('1.110.1', '1.106')).toBe(true);
    expect(versionAuMoins('20.0.0', '20')).toBe(true);
    expect(versionAuMoins('18.19.1', '20')).toBe(false);
    expect(versionAuMoins(null, '1.106')).toBe(false);
  });
  it('poste complet : rien ne manque', () => {
    expect(manquants(complet)).toEqual([]);
  });
  it('signale chaque prérequis manquant ; Node et Git bloquent, VS Code et Copilot non', () => {
    expect(manquants({ ...complet, node: '18.19.0', git: null })).toEqual(['node', 'git']);
    expect(manquants({ ...complet, code: '1.104.0' })).toEqual(['vscode']);
    // Copilot Chat est intégré à VS Code 1.106 et plus : sans extension, il n'est signalé que sur un VS Code plus ancien.
    expect(manquants({ ...complet, extensions: ['ms-python.python'] })).toEqual([]);
    expect(manquants({ ...complet, code: '1.104.0', extensions: ['ms-python.python'] })).toEqual(['vscode', 'copilot']);
    const bloquants = verifierPrerequis({ node: '18.0.0', git: null, code: null, extensions: null }).filter((p) => !p.ok && p.bloquant);
    expect(bloquants.map((p) => p.id)).toEqual(['node', 'git']);
  });
  it('sans VS Code (Claude Code, claude.ai) : seul VS Code est signalé, pas l’extension', () => {
    expect(manquants({ ...complet, code: null, extensions: null })).toEqual(['vscode']);
  });
  it('propose une installation pour Git, VS Code absent et l’extension, un lien pour tout', () => {
    const p = verifierPrerequis({ node: '18.0.0', git: null, code: null, extensions: null });
    expect(p.every((x) => x.lien.startsWith('https://'))).toBe(true);
    expect(p.find((x) => x.id === 'git').installer[1]).toContain('Git.Git');
    expect(p.find((x) => x.id === 'vscode').installer[1]).toContain('Microsoft.VisualStudioCode');
    expect(p.find((x) => x.id === 'copilot').installer).toEqual(['code', ['--install-extension', 'GitHub.copilot-chat']]);
    expect(verifierPrerequis({ ...complet, code: '1.100.0' }).find((x) => x.id === 'vscode').installer).toBeNull();
  });
});

describe('déploiement par GitHub', () => {
  const protege = { protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'User' }] }] };
  it('accepte seulement avec le bouton et un relecteur requis', () => {
    expect(refus({ workflow: true, environnement: protege })).toEqual([]);
  });
  it('refuse sans relecteur requis, sans environnement ou sans bouton', () => {
    expect(refus({ workflow: true, environnement: { protection_rules: [{ type: 'wait_timer' }] } })[0]).toMatch(/aucune approbation/);
    expect(refus({ workflow: true, environnement: { protection_rules: [{ type: 'required_reviewers', reviewers: [] }] } })[0]).toMatch(
      /aucune approbation/,
    );
    expect(refus({ workflow: true, environnement: null })[0]).toMatch(/introuvable/);
    expect(refus({ workflow: false, environnement: protege })[0]).toMatch(/bouton absent/);
  });
});

describe('identité Git', () => {
  it('accepte un nom et un e-mail plausibles', () => {
    expect(identiteValide('Marie Durand', 'marie.durand@entreprise.fr')).toBe(true);
  });
  it('refuse un nom vide ou un e-mail incomplet', () => {
    expect(identiteValide('', 'a@b.fr')).toBe(false);
    expect(identiteValide('Marie', 'marie@entreprise')).toBe(false);
    expect(identiteValide('Marie', 'marie durand@entreprise.fr')).toBe(false);
  });
  it('donne les deux commandes à un agent (personne pour répondre)', () => {
    expect(MESSAGE_IDENTITE).toMatch(/git config --global user\.name/);
    expect(MESSAGE_IDENTITE).toMatch(/git config --global user\.email/);
  });
});

describe('aide après un téléchargement bloqué', () => {
  it('npm sans proxy : explique comment le régler et le certificat, sans désactiver la vérification', () => {
    const texte = aideTelechargement('npm', { env: {}, proxyNpm: 'null' }).join('\n');
    expect(texte).toMatch(/npm config set https-proxy/);
    expect(texte).toMatch(/npm config set cafile/);
    expect(texte).toMatch(/jamais/);
    expect(texte).not.toMatch(/strict-ssl=?\s*false\s*$/m);
  });
  it('npm avec un proxy déjà réglé : le rappelle au lieu de le redemander', () => {
    const texte = aideTelechargement('npm', { proxyNpm: 'http://proxy:8080' }).join('\n');
    expect(texte).toMatch(/déjà réglé \(http:\/\/proxy:8080\)/);
    expect(texte).not.toMatch(/npm config set https-proxy/);
  });
  it('navigateur : variable HTTPS_PROXY selon le système', () => {
    expect(aideTelechargement('navigateur', { windows: true }).join('\n')).toMatch(/set HTTPS_PROXY=/);
    expect(aideTelechargement('navigateur', { windows: false }).join('\n')).toMatch(/export HTTPS_PROXY=/);
    expect(aideTelechargement('navigateur', { env: { HTTPS_PROXY: 'http://p:3128' } }).join('\n')).toMatch(/déjà réglé/);
  });
  it('rien pour les autres étapes', () => {
    expect(aideTelechargement('controle')).toEqual([]);
  });
});

describe('modèles mis en veille sur le dépôt public du kit', () => {
  it('remet dependabot.yml en place, sans écraser un fichier existant', () => {
    const racine = mkdtempSync(join(tmpdir(), 'modeles-'));
    mkdirSync(join(racine, '.github'));
    writeFileSync(join(racine, '.github', 'dependabot.yml.modele'), 'version: 2\n');
    expect(restaurerModeles(racine)).toEqual(['.github/dependabot.yml']);
    expect(readFileSync(join(racine, '.github', 'dependabot.yml'), 'utf8')).toBe('version: 2\n');
    expect(existsSync(join(racine, '.github', 'dependabot.yml.modele'))).toBe(false);
    writeFileSync(join(racine, '.github', 'dependabot.yml.modele'), 'autre\n');
    expect(restaurerModeles(racine)).toEqual([]);
    expect(readFileSync(join(racine, '.github', 'dependabot.yml'), 'utf8')).toBe('version: 2\n');
  });
});

describe('installation par un agent (v24.6)', () => {
  it('commit quand le dépôt a un README mais pas encore le kit ; envoi seulement sur demande', () => {
    expect(etapes({ depot: true, commits: true, kitCommitte: false, dependances: true }).map((e) => e.id)).toEqual(['controle', 'commit']);
    expect(etapes({ depot: true, commits: true, kitCommitte: true, dependances: true, envoyer: true }).map((e) => e.id)).toEqual([
      'controle',
      'envoi',
    ]);
    expect(
      etapes({ depot: false, commits: false, dependances: true, version: 'v24.6' }).find((e) => e.id === 'commit').commande[1],
    ).toContain('Kit socle v24.6');
  });
  it('sous Windows : ni shell ni .cmd (pas de DEP0190, chemins avec espaces)', () => {
    const node = 'C:\\Program Files\\nodejs\\node.exe';
    const [exe, args] = commandeSansShell('npm', ['install'], { windows: true, node, existe: () => true });
    expect(exe).toBe(node);
    expect(args[0]).toMatch(/npm-cli\.js$/);
    expect(args.slice(1)).toEqual(['install']);
    expect(commandeSansShell('npx', ['playwright'], { windows: true, node, existe: () => true })[1][0]).toMatch(/npx-cli\.js$/);
    expect(commandeSansShell('git', ['init'], { windows: true, node })).toEqual(['git', ['init']]);
    expect(commandeSansShell('npm', ['ci'], { windows: true, node, existe: () => false })[0]).toBe('cmd.exe');
    expect(commandeSansShell('npm', ['ci'], { windows: false })).toEqual(['npm', ['ci']]);
  });
  it('identité inconnue : l’agent la demande dans le chat et la règle pour ce dépôt seulement', () => {
    expect(MESSAGE_IDENTITE_AGENT).toMatch(/dans le chat/);
    expect(MESSAGE_IDENTITE_AGENT).toMatch(/git config user\.name/);
    expect(MESSAGE_IDENTITE_AGENT).not.toMatch(/--global/);
  });
  describe('place du kit : toujours à la racine du dépôt, jamais de dépôt imbriqué', () => {
    const dossier = () => {
      const d = mkdtempSync(join(tmpdir(), 'place kit '));
      execFileSync('git', ['init', '-q'], { cwd: d });
      return d;
    };
    it('déjà à la racine, ou sans dépôt : rien à faire', () => {
      const d = dossier();
      expect(placeDuKit(d)).toEqual({ racine: realpathSync.native(d) });
      const libre = mkdtempSync(join(tmpdir(), 'sans depot '));
      expect(placeDuKit(libre, { git: null })).toEqual({ racine: realpathSync.native(libre) });
      rmSync(d, { recursive: true, force: true });
    });
    it('dézippé dans un sous-dossier d’un dépôt cloné (README de GitHub) : remonté à la racine', () => {
      const d = dossier();
      writeFileSync(join(d, 'README.md'), '# app\n');
      const sous = join(d, 'kit-socle-application-v24.6');
      mkdirSync(sous);
      for (const f of ['README.md', 'package.json', 'garde-fous.lock.json']) writeFileSync(join(sous, f), '{}');
      execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'add', 'README.md'], { cwd: d });
      execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init'], { cwd: d });
      expect(placeDuKit(sous)).toEqual({ remonter: { depuis: realpathSync.native(sous), vers: realpathSync.native(d) } });
      // README modifié localement : protégé, pas écrasé.
      writeFileSync(join(d, 'README.md'), '# app modifiée\n');
      expect(placeDuKit(sous).refus).toMatch(/README\.md/);
      // Casse différente (Windows, macOS) : conflit vu.
      writeFileSync(join(d, 'Package.json'), '{}');
      expect(placeDuKit(sous).refus).toMatch(/package\.json/);
      expect(FICHIERS_DE_CREATION).toContain('README.md');
      rmSync(d, { recursive: true, force: true });
    });
    it('refuse si la racine a déjà un kit, si le kit est trop profond, ou si un fichier serait écrasé', () => {
      const d = dossier();
      mkdirSync(join(d, 'a', 'b'), { recursive: true });
      expect(placeDuKit(join(d, 'a', 'b')).refus).toMatch(/plus d'un niveau/);
      writeFileSync(join(d, 'package.json'), '{}');
      writeFileSync(join(d, 'a', 'package.json'), '{}');
      expect(placeDuKit(join(d, 'a')).refus).toMatch(/sans écraser : package\.json/);
      writeFileSync(join(d, 'garde-fous.lock.json'), '{}');
      expect(placeDuKit(join(d, 'a')).refus).toMatch(/imbriqué/);
      rmSync(d, { recursive: true, force: true });
    });
  });
});
