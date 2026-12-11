// @vitest-environment node
import '@/testRegistre';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FichierCollection } from '@core/domain/types';
import type { VueEnregistree } from '@core/vues/domain/types';
import { CAMILLE, depot, dossierAvecVues, HUGO, vue } from '@core/storage/testOutils';
import type { MemoryAdapter } from '@core/storage/memoryAdapter';
import type { Depot } from '@core/storage/repository';
import { creerActionsCollection } from './actionsCollection';
import { annuler, etatAnnulation, viderAnnulation } from './undo';
import { brancherDepot, lireApp, recordsDe, reinitialiserApp } from './useApp';

/**
 * Écriture concurrente : deux dépôts (deux postes) sur le même stockage mémoire. Le poste A est branché sur le store
 * et garde un état en retard ; le poste B écrit directement. Les formes rejouables de `creerActionsCollection`
 * doivent calculer sur la liste relue au moment de l'écriture.
 */
class Refus extends Error {}

const actions = creerActionsCollection('vues', (id) => `Vue ${id}`);
const ajouter = (v: VueEnregistree) => (f: FichierCollection<VueEnregistree>) => ({ ...f, records: [...f.records, v] });

/** Identifiant suivant, calculé sur une liste : vue_00000001 → vue_00000002. */
const suivant = (records: readonly VueEnregistree[]): string => {
  const max = records.reduce((m, r) => Math.max(m, Number(r.id.slice(4))), 0);
  return `vue_${String(max + 1).padStart(8, '0')}`;
};

let adapter: MemoryAdapter;
let posteA: Depot;
let posteB: Depot;
let debrancher: () => void;

beforeEach(async () => {
  adapter = dossierAvecVues([vue('vue_00000001', 'Mes tickets')]);
  posteA = depot(adapter, HUGO);
  posteB = depot(adapter, CAMILLE);
  await posteA.chargerTout();
  await posteB.chargerTout();
  debrancher = brancherDepot(posteA);
  viderAnnulation();
});

afterEach(() => {
  debrancher();
  reinitialiserApp();
  viderAnnulation();
});

const versionDisque = async (): Promise<number> => (await posteB.load('vues', { recharger: true })).version;

describe('creerActionsCollection · création rejouable creer((records) => objet)', () => {
  it('la fabrique reçoit la liste relue : l’objet écrit par l’autre poste est vu, identifiants distincts', async () => {
    await posteB.mutate('vues', ajouter(vue('vue_00000002', 'Créée sur le poste B')));
    expect(recordsDe(lireApp(), 'vues')).toHaveLength(1); // poste A en retard
    const vus: number[] = [];
    const cree = await actions.creer((records) => {
      vus.push(records.length);
      return vue(suivant(records), 'Créée sur le poste A');
    });
    expect(cree.id).toBe('vue_00000003');
    expect(vus.at(-1)).toBe(2);
    expect(recordsDe(lireApp(), 'vues').map((v) => v.id)).toEqual(['vue_00000001', 'vue_00000002', 'vue_00000003']);
  });

  it('deux créations simultanées (Promise.all sur les deux postes) → deux identifiants distincts, aucune refusée', async () => {
    const [a] = await Promise.all([
      actions.creer((records) => vue(suivant(records), 'Poste A')),
      posteB.mutate('vues', (f: FichierCollection<VueEnregistree>) => ajouter(vue(suivant(f.records), 'Poste B'))(f)),
    ]);
    const ids = (await posteB.load('vues', { recharger: true })).records.map((v) => v.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toContain(a.id);
  });

  it('libellé d’annulation en fonction de l’identifiant calculé dans l’écriture', async () => {
    await actions.creer((records) => vue(suivant(records)), { libelle: (id) => `Création : vue ${id}` });
    expect(etatAnnulation().prochaine).toBe('Création : vue vue_00000002');
  });

  it('la fabrique qui refuse sur la liste relue : erreur du module propagée telle quelle, aucune écriture', async () => {
    await posteB.mutate('vues', ajouter(vue('vue_00000002', 'Doublon')));
    const avant = await versionDisque();
    const essai = actions.creer((records) => {
      if (records.some((r) => r.nom === 'Doublon')) throw new Refus('Nom déjà pris.');
      return vue(suivant(records), 'Doublon');
    });
    await expect(essai).rejects.toBeInstanceOf(Refus);
    await expect(essai).rejects.toThrow('Nom déjà pris.');
    expect(await versionDisque()).toBe(avant);
    expect(etatAnnulation().annulables).toBe(0);
  });

  it('la fabrique ne peut pas altérer la liste écrite (elle reçoit une copie)', async () => {
    await actions.creer((records) => {
      (records[0] as VueEnregistree).nom = 'Altéré';
      return vue(suivant(records));
    });
    const relu = await posteB.load('vues', { recharger: true });
    expect(relu.records[0]?.nom).toBe('Mes tickets');
  });

  it('l’objet fixe reste accepté ; clé déjà présente sur le disque → refus « existe déjà » (contrôle conservé)', async () => {
    await expect(actions.creer(vue('vue_00000005'))).resolves.toMatchObject({ id: 'vue_00000005' });
    await posteB.mutate('vues', ajouter(vue('vue_00000006')));
    await expect(actions.creer(vue('vue_00000006'))).rejects.toThrow('Vue vue_00000006 existe déjà.');
  });
});

describe('creerActionsCollection · modification rejouable modifier(id, (objet, records) => suivant)', () => {
  it('reçoit la liste relue (objet créé entre-temps par l’autre poste) et peut refuser sans écrire', async () => {
    await posteB.mutate('vues', ajouter(vue('vue_00000002', 'Sprint')));
    const avant = await versionDisque();
    const renommer = (nom: string) =>
      actions.modifier('vue_00000001', (v, records) => {
        if (records.some((r) => r.id !== v.id && r.nom === nom)) throw new Refus(`Une vue porte déjà ce nom : ${nom}.`);
        return { ...v, nom };
      });
    await expect(renommer('Sprint')).rejects.toThrow('Une vue porte déjà ce nom : Sprint.');
    expect(await versionDisque()).toBe(avant);
    await expect(renommer('Recette')).resolves.toMatchObject({ nom: 'Recette' });
  });
});

describe('creerActionsCollection · écriture groupée ecrireEnsemble((records) => changements)', () => {
  it('crée et modifie en une seule version du fichier, calculée sur la liste relue ; une seule entrée d’annulation', async () => {
    await posteB.mutate('vues', ajouter(vue('vue_00000002', 'Créée sur le poste B')));
    const avant = await versionDisque();
    const ecrits = await actions.ecrireEnsemble(
      (records) => {
        const premiere = records.find((r) => r.id === 'vue_00000001');
        if (!premiere) throw new Refus('introuvable');
        return [{ creer: vue(suivant(records), 'Nouvelle') }, { modifier: { ...premiere, nom: 'Renommée' } }];
      },
      { libelle: (id) => `Groupe : ${id}` },
    );
    expect(ecrits.map((v) => [v.id, v.nom])).toEqual([
      ['vue_00000003', 'Nouvelle'],
      ['vue_00000001', 'Renommée'],
    ]);
    expect(await versionDisque()).toBe(avant + 1);
    expect(etatAnnulation()).toMatchObject({ annulables: 1, prochaine: 'Groupe : vue_00000003' });
  });

  it('refus calculé sur la liste relue (l’autre poste a modifié l’objet) : rien n’est écrit, ni création ni modification', async () => {
    await posteB.mutate('vues', (f: FichierCollection<VueEnregistree>) => ({
      ...f,
      records: f.records.map((r) => (r.id === 'vue_00000001' ? { ...r, partagee: true } : r)),
    }));
    const avant = await versionDisque();
    const essai = actions.ecrireEnsemble((records) => {
      const premiere = records.find((r) => r.id === 'vue_00000001');
      if (!premiere || premiere.partagee) throw new Refus('Vue partagée entre-temps.');
      return [{ creer: vue(suivant(records)) }, { modifier: { ...premiere, nom: 'X' } }];
    });
    await expect(essai).rejects.toThrow('Vue partagée entre-temps.');
    expect(await versionDisque()).toBe(avant);
    expect((await posteB.load('vues', { recharger: true })).records).toHaveLength(1);
    expect(etatAnnulation().annulables).toBe(0);
  });

  it('contrôles conservés : création d’une clé existante, modification d’un objet absent, même objet deux fois → refus sans écriture', async () => {
    const avant = await versionDisque();
    await expect(actions.ecrireEnsemble(() => [{ creer: vue('vue_00000001') }])).rejects.toThrow('Vue vue_00000001 existe déjà.');
    await expect(actions.ecrireEnsemble(() => [{ modifier: vue('vue_00000009') }])).rejects.toThrow(/Vue vue_00000009 est introuvable/);
    await expect(
      actions.ecrireEnsemble((records) => [
        { creer: vue('vue_00000002') },
        { modifier: { ...(records[0] as VueEnregistree), id: 'vue_00000002' } },
      ]),
    ).rejects.toThrow('Vue vue_00000002 apparaît deux fois dans la même écriture.');
    expect(await versionDisque()).toBe(avant);
  });

  it('retrait groupé : objets relus retirés en une version (absent → refus sans écriture) ; « Annuler » les rétablit', async () => {
    await posteB.mutate('vues', ajouter(vue('vue_00000002', 'Créée sur le poste B')));
    const avant = await versionDisque();
    await expect(actions.ecrireEnsemble(() => [{ supprimer: vue('vue_00000009') }])).rejects.toThrow(/introuvable/);
    expect(await versionDisque()).toBe(avant);
    // Calculé sur la liste relue : la vue du poste B (absente de l'état du poste A) est vue et retirée.
    const retires = await actions.ecrireEnsemble((records) => records.map((r) => ({ supprimer: r })), { libelle: 'Purge' });
    expect(retires.map((v) => v.id)).toEqual(['vue_00000001', 'vue_00000002']);
    expect(await versionDisque()).toBe(avant + 1);
    expect((await posteB.load('vues', { recharger: true })).records).toEqual([]);
    expect(etatAnnulation()).toMatchObject({ annulables: 1, prochaine: 'Purge' });
    // « Annuler » joué : les deux vues retirées reviennent sur le disque, telles qu'avant le retrait (ordre du fichier libre :
    // les objets sont repérés par leur identifiant).
    expect((await annuler())?.libelle).toBe('Purge');
    const retablies = (await posteB.load('vues', { recharger: true })).records;
    expect(retablies.map((v) => [v.id, v.nom]).sort()).toEqual([
      ['vue_00000001', 'Mes tickets'],
      ['vue_00000002', 'Créée sur le poste B'],
    ]);
    expect(await versionDisque()).toBe(avant + 2);
    expect(etatAnnulation().annulables).toBe(0);
  });
});
