import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { executerCommande } from './deploiement.mjs';
import { cible, commandeServeur, verifierSante } from './deploiement-cible.mjs';

const SCRIPT = resolve('deploiement/serveur.sh');
const lancer = async (etapes) => {
  for (const e of etapes) await e.faire();
};

function projet(version) {
  const p = mkdtempSync(join(tmpdir(), 'projet-'));
  mkdirSync(join(p, 'dist'));
  mkdirSync(join(p, 'server'));
  mkdirSync(join(p, 'deploiement'));
  writeFileSync(join(p, 'dist', 'Application.html'), version);
  writeFileSync(join(p, 'server', 'index.ts'), '// serveur');
  writeFileSync(join(p, 'deploiement', 'serveur.sh'), readFileSync(SCRIPT));
  writeFileSync(join(p, 'package.json'), '{}');
  return p;
}

const outilsReels = { executer: executerCommande };

describe('déploiement V2 · serveur interne', () => {
  it('configuration par mode', () => {
    expect(cible.verifierConfig({})).toEqual(['DEPLOIEMENT_MODE (ssh ou dossier)', 'DEPLOIEMENT_RACINE']);
    expect(cible.verifierConfig({ DEPLOIEMENT_MODE: 'ssh', DEPLOIEMENT_RACINE: '/opt/a' })).toEqual(['DEPLOIEMENT_SSH']);
    expect(cible.verifierConfig({ DEPLOIEMENT_MODE: 'dossier', DEPLOIEMENT_RACINE: 'r' })).toEqual(['DEPLOIEMENT_COMMANDE']);
    expect(cible.destination({ DEPLOIEMENT_MODE: 'ssh', DEPLOIEMENT_SSH: 'app@srv', DEPLOIEMENT_RACINE: '/opt/a' })).toBe('app@srv:/opt/a');
    expect(commandeServeur('x {action} {racine} {version} {scripts}', { action: 'retour', racine: 'D:\\a', version: '' })).toBe(
      'x retour D:\\a  application/deploiement',
    );
    expect(commandeServeur('{scripts}', { action: 'mettre-a-jour', racine: 'r', version: 'v1' })).toBe('arrivee/v1/deploiement');
  });

  it('mode ssh : envoi par scp puis script du serveur, chemins protégés pour le shell', async () => {
    const commandes = [];
    const outils = { executer: (cmd, args) => (commandes.push([cmd, ...args]), 0) };
    const env = { DEPLOIEMENT_MODE: 'ssh', DEPLOIEMENT_SSH: 'app@srv', DEPLOIEMENT_RACINE: "/opt/l'app" };
    await lancer(cible.etapes({ env, horodatage: '20261106-130700', version: 'abc1234', outils, projet: projet('v1') }));
    expect(commandes.map((c) => c[0])).toEqual(['tar', 'ssh', 'scp', 'ssh']);
    expect(commandes[1].at(-1)).toBe(`mkdir -p '/opt/l'\\''app/arrivee/20261106-130700-abc1234'`);
    expect(commandes[3].at(-1)).toMatch(/serveur\.sh' mettre-a-jour '\/opt\/l'\\''app' '20261106-130700-abc1234'$/);
    const retour = [];
    await lancer(cible.retour({ env, outils: { executer: (cmd, args) => (retour.push([cmd, ...args]), 0) } }));
    expect(retour[0].at(-1)).toMatch(/application\/deploiement\/serveur\.sh' retour/);
  });

  // Script du serveur Linux (sh) : non lancé sous Windows.
  it.skipIf(process.platform === 'win32')(
    'mode dossier de bout en bout avec le vrai script du serveur : mise à jour, versions gardées, retour',
    async () => {
      const racine = mkdtempSync(join(tmpdir(), 'racine-'));
      const commande = `INSTALLATION=true REDEMARRAGE=true VERSIONS_CONSERVEES=2 sh "{racine}/{scripts}/serveur.sh" {action} "{racine}" "{version}"`;
      const env = { DEPLOIEMENT_MODE: 'dossier', DEPLOIEMENT_RACINE: racine, DEPLOIEMENT_COMMANDE: commande };
      for (const [i, v] of ['v1', 'v2', 'v3', 'v4'].entries()) {
        await lancer(cible.etapes({ env, horodatage: `2026110${i + 1}-080000`, version: v, outils: outilsReels, projet: projet(v) }));
        // Les noms de versions gardées sont à la seconde : on attend pour qu'ils diffèrent.
        await new Promise((r) => setTimeout(r, 1100));
      }
      expect(readFileSync(join(racine, 'application', 'dist', 'Application.html'), 'utf8')).toBe('v4');
      expect(readdirSync(join(racine, 'versions'))).toHaveLength(2);
      expect(readdirSync(join(racine, 'arrivee'))).toEqual([]);
      const retour = {
        ...env,
        DEPLOIEMENT_COMMANDE: `REDEMARRAGE=true sh "{racine}/application/deploiement/serveur.sh" {action} "{racine}"`,
      };
      await lancer(cible.retour({ env: retour, outils: outilsReels }));
      expect(readFileSync(join(racine, 'application', 'dist', 'Application.html'), 'utf8')).toBe('v3');
      expect(existsSync(join(racine, 'donnees'))).toBe(true);
    },
    15_000,
  );

  it.skipIf(process.platform === 'win32')(
    'échec d’installation ou de redémarrage : la version en place est conservée',
    async () => {
      const racine = mkdtempSync(join(tmpdir(), 'racine-'));
      const avec = (prefixe) => ({
        DEPLOIEMENT_MODE: 'dossier',
        DEPLOIEMENT_RACINE: racine,
        DEPLOIEMENT_COMMANDE: `${prefixe} sh "{racine}/arrivee/{version}/deploiement/serveur.sh" {action} "{racine}" "{version}"`,
      });
      await lancer(
        cible.etapes({
          env: avec('INSTALLATION=true REDEMARRAGE=true'),
          horodatage: 'h1',
          version: 'v1',
          outils: outilsReels,
          projet: projet('v1'),
        }),
      );
      await expect(
        lancer(
          cible.etapes({
            env: avec('INSTALLATION=false REDEMARRAGE=true'),
            horodatage: 'h2',
            version: 'v2',
            outils: outilsReels,
            projet: projet('v2'),
          }),
        ),
      ).rejects.toThrow(/mise à jour a échoué/);
      expect(readFileSync(join(racine, 'application', 'dist', 'Application.html'), 'utf8')).toBe('v1');
      await new Promise((r) => setTimeout(r, 1100));
      await expect(
        lancer(
          cible.etapes({
            env: avec('INSTALLATION=true REDEMARRAGE=false'),
            horodatage: 'h3',
            version: 'v3',
            outils: outilsReels,
            projet: projet('v3'),
          }),
        ),
      ).rejects.toThrow(/mise à jour a échoué/);
      expect(readFileSync(join(racine, 'application', 'dist', 'Application.html'), 'utf8')).toBe('v1');
    },
    15_000,
  );

  it('vérification de /api/sante : réessaie puis abandonne avec un message clair', async () => {
    let n = 0;
    await verifierSante('http://srv:3000/', {
      attente: 1,
      requete: async (url) => (n++ < 2 ? Promise.reject(new Error(url)) : { ok: true }),
    });
    expect(n).toBe(3);
    await expect(verifierSante('http://srv:3000', { attente: 1, essais: 2, requete: async () => ({ ok: false }) })).rejects.toThrow(
      /ne répond pas/,
    );
  });
});
