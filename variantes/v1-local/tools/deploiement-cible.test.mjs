import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cible, VERSIONS } from './deploiement-cible.mjs';

function projet(contenu) {
  const p = mkdtempSync(join(tmpdir(), 'projet-'));
  writeFileSync(join(p, 'package.json'), JSON.stringify({ appFile: 'Suivi.html' }));
  mkdirSync(join(p, 'dist'));
  writeFileSync(join(p, 'dist', 'Suivi.html'), contenu);
  return p;
}
const lancer = async (etapes) => {
  for (const e of etapes) await e.faire();
};

describe('déploiement V1 · dossier partagé', () => {
  it('exige DEPLOIEMENT_DOSSIER', () => {
    expect(cible.verifierConfig({})).toEqual(['DEPLOIEMENT_DOSSIER']);
    expect(cible.verifierConfig({ DEPLOIEMENT_DOSSIER: 'x' })).toEqual([]);
  });

  it('copie le fichier, garde les versions précédentes (10 au plus), retour arrière', async () => {
    const partage = mkdtempSync(join(tmpdir(), 'partage-'));
    const env = { DEPLOIEMENT_DOSSIER: partage };
    await lancer(cible.etapes({ env, horodatage: '20261101-080000', projet: projet('v1') }));
    expect(readFileSync(join(partage, 'Suivi.html'), 'utf8')).toBe('v1');
    expect(existsSync(join(partage, VERSIONS))).toBe(false);

    await lancer(cible.etapes({ env, horodatage: '20261102-080000', projet: projet('v2') }));
    expect(readFileSync(join(partage, 'Suivi.html'), 'utf8')).toBe('v2');
    expect(readdirSync(join(partage, VERSIONS))).toEqual(['Suivi-20261102-080000.html']);
    expect(readdirSync(partage).some((f) => f.includes('copie-en-cours'))).toBe(false);

    for (let i = 3; i <= 14; i++)
      await lancer(cible.etapes({ env, horodatage: `202611${String(i).padStart(2, '0')}-080000`, projet: projet(`v${i}`) }));
    expect(readdirSync(join(partage, VERSIONS))).toHaveLength(10);

    await lancer(cible.retour({ env, horodatage: '20261120-080000', projet: projet('inutile') }));
    expect(readFileSync(join(partage, 'Suivi.html'), 'utf8')).toBe('v13');
    expect(readdirSync(join(partage, VERSIONS))).toContain('Suivi-20261120-080000-avant-retour.html');
    await lancer(cible.retour({ env, horodatage: '20261121-080000', projet: projet('inutile') }));
    expect(readFileSync(join(partage, 'Suivi.html'), 'utf8')).toBe('v12');
  });

  it('dossier introuvable ou construction absente : erreur claire', async () => {
    await expect(
      lancer(cible.etapes({ env: { DEPLOIEMENT_DOSSIER: join(tmpdir(), 'absent-xyz') }, horodatage: 'h', projet: projet('x') })),
    ).rejects.toThrow(/Dossier introuvable/);
    const p = projet('x');
    writeFileSync(join(p, 'package.json'), JSON.stringify({ appFile: 'Autre.html' }));
    await expect(
      lancer(cible.etapes({ env: { DEPLOIEMENT_DOSSIER: mkdtempSync(join(tmpdir(), 'p-')) }, horodatage: 'h', projet: p })),
    ).rejects.toThrow(/dist\/Autre.html absent/);
    await expect(
      lancer(cible.retour({ env: { DEPLOIEMENT_DOSSIER: mkdtempSync(join(tmpdir(), 'p-')) }, horodatage: 'h', projet: p })),
    ).rejects.toThrow(/Aucune version précédente/);
  });
});
