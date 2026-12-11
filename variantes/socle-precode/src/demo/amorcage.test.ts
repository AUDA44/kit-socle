import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { verifierMotDePasse } from '@core/auth/crypto';
import { lireComptes } from '@core/auth/session';
import { etatDossier } from '@core/storage/initialisation';
import { CLE_MODE_DEMO, creerAdaptateurDemo, definirModeDemo, modeDemoActif } from './amorcage';
import { COMPTES_DEMO, LOGIN_ADMIN_DEMO, MOT_DE_PASSE_DEMO } from './comptes';

function stockage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (c: string) => m.get(c) ?? null,
    setItem: (c: string, v: string) => void m.set(c, v),
    removeItem: (c: string) => void m.delete(c),
  };
}

describe('amorçage du mode démo', () => {
  it('drapeau de session', () => {
    const s = stockage();
    expect(modeDemoActif(s)).toBe(false);
    definirModeDemo(true, s);
    expect(s.m.get(CLE_MODE_DEMO)).toBe('1');
    expect(modeDemoActif(s)).toBe(true);
    definirModeDemo(false, s);
    expect(modeDemoActif(s)).toBe(false);
    expect(modeDemoActif(null)).toBe(false);
    const enPanne = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => undefined,
    };
    expect(modeDemoActif(enPanne)).toBe(false);
    expect(() => definirModeDemo(true, enPanne)).not.toThrow();
  });

  it('crée un dossier initialisé en mémoire', async () => {
    const a = await creerAdaptateurDemo('2026-10-19T08:00:00.000Z');
    expect(a.kind).toBe('memory');
    expect(await etatDossier(a)).toBe('initialise');
    expect(await a.exists('projets/DEMO-2026/personnes.json')).toBe(true);
  });

  it('cinq comptes de démonstration, un par rôle, valides au schéma', async () => {
    const a = await creerAdaptateurDemo('2026-10-19T08:00:00.000Z');
    const lu = await lireComptes(a);
    expect(lu.ok).toBe(true);
    if (!lu.ok) return;
    expect(lu.utilisateurs.map((u) => [u.login, u.nom, u.roles['*']])).toEqual(COMPTES_DEMO.map((c) => [c.login, c.nom, c.role]));
    expect(lu.utilisateurs.map((u) => u.roles['*']).sort()).toEqual(['admin', 'contributeur', 'gestionnaire', 'lecteur']);
    expect(lu.utilisateurs.find((u) => u.login === LOGIN_ADMIN_DEMO)?.nom).toBe('Admin Démo');
    expect(lu.utilisateurs.every((u) => u.actif && !u.doitChangerMotDePasse)).toBe(true);
    const [lecteur] = lu.utilisateurs.filter((u) => u.login === 'lecteur.demo');
    expect(await verifierMotDePasse(MOT_DE_PASSE_DEMO, lecteur!)).toBe(true);
  }, 20_000);

  it('prépare le volume cible de test sans altérer le jeu de démonstration standard', async () => {
    const standard = await creerAdaptateurDemo('2026-10-19T08:00:00.000Z');
    const charge = await creerAdaptateurDemo('2026-10-19T08:00:00.000Z', { chargePerformance: true });
    const collection = z.object({ records: z.array(z.unknown()) });
    const lire = async (adapter: typeof standard, fichier: string) => {
      const contenu = await adapter.readText(`projets/DEMO-2026/${fichier}`);
      if (!contenu) throw new Error(`${fichier} absent du jeu de démonstration.`);
      return collection.parse(JSON.parse(contenu.text)).records;
    };
    expect(await lire(standard, 'personnes.json')).toHaveLength(7);
    expect(await lire(charge, 'personnes.json')).toHaveLength(2_000);
  });
});
