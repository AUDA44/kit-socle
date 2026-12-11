import '@/testRegistre';
import { describe, expect, it } from 'vitest';
import { creerAdaptateurDemo } from '@/demo/amorcage';
import { creerIdentite } from '@core/storage/identite';
import { Depot } from '@core/storage/repository';
import { listerCopies } from '@core/storage/backups';
import { preparerActionComptes, confirmerActionComptes } from './gestionUtilisateurs';

async function contexte() {
  const adapter = await creerAdaptateurDemo('2026-10-27T08:00:00.000Z');
  const depot = new Depot({ adapter, dossierProjet: 'projets/DEMO-2026', identite: creerIdentite('admin.demo', 'Admin Démo') });
  return { depot, adapter };
}
describe('actions persistantes sur les comptes', () => {
  it('supprime définitivement avec confirmation, copie, journal et refus de réutiliser le login', async () => {
    const { depot, adapter } = await contexte();
    const avant = (await depot.load('users')).records.find((c) => c.login === 'lecteur.demo')!;
    const plan = await preparerActionComptes(depot, 'DEMO-2026', ['lecteur.demo'], { type: 'supprimer' });
    await expect(confirmerActionComptes(depot, plan, 'faux')).rejects.toThrow('Saisissez');
    await confirmerActionComptes(depot, plan, 'lecteur.demo');
    expect((await depot.load('users')).records.some((c) => c.login === 'lecteur.demo')).toBe(false);
    expect((await listerCopies(adapter, '_admin', 'users')).length).toBeGreaterThan(0);
    expect((await depot.journal('users').lire()).lignes.some((l) => l.action === 'delete' && l.id === 'lecteur.demo')).toBe(true);
    await expect(depot.mutate('users', (f) => ({ ...f, records: [...f.records, avant] }))).rejects.toThrow('compte supprimé');
    const second = new Depot({ adapter, dossierProjet: depot.dossierProjet, identite: depot.identite });
    expect((await second.load('users')).records.some((c) => c.login === 'lecteur.demo')).toBe(false);
  });
  it('refuse tout le lot si une autre session a changé un compte depuis l’aperçu', async () => {
    const { depot, adapter } = await contexte();
    const plan = await preparerActionComptes(depot, 'DEMO-2026', ['contributeur.demo', 'lecteur.demo'], {
      type: 'role',
      role: 'contributeur',
    });
    const second = new Depot({ adapter, dossierProjet: depot.dossierProjet, identite: depot.identite });
    await second.mutate('users', (f) => ({
      ...f,
      records: f.records.map((c) => (c.login === 'lecteur.demo' ? { ...c, nom: 'Modifié ailleurs' } : c)),
    }));
    await expect(confirmerActionComptes(depot, plan, '')).rejects.toThrow('changé depuis');
    expect(
      (await second.load('users', { recharger: true })).records.find((c) => c.login === 'contributeur.demo')?.roles['DEMO-2026'],
    ).toBeUndefined();
  });
  it('applique un rôle en une écriture et révoque les anciens jetons sans réinitialiser les mots de passe', async () => {
    const { depot } = await contexte();
    const plan = await preparerActionComptes(depot, 'DEMO-2026', ['contributeur.demo', 'lecteur.demo'], {
      type: 'role',
      role: 'contributeur',
    });
    await confirmerActionComptes(depot, plan, '');
    const apres = await depot.load('users');
    for (const login of plan.logins) {
      const c = apres.records.find((c) => c.login === login)!;
      expect(c.roles['DEMO-2026']).toBe('contributeur');
      expect(c.versionAuthentification).not.toBe(plan.users.records.find((u) => u.login === login)?.versionAuthentification);
      expect(c.hash).toBe(plan.users.records.find((u) => u.login === login)?.hash);
    }
    expect(apres.version).toBe(plan.users.version + 1);
  });
});
