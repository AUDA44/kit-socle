import '@/testRegistre';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { addDays } from '@core/calendar/holidays';
import { cleSemaineIso } from '@core/calendar/semaines';
import type { ManifesteInstantane, MotifInstantane } from '@core/domain/types';
import { depuisOctets, serialiserJson, type StorageAdapter } from './adapter';
import { MemoryAdapter } from './memoryAdapter';
import {
  appliquerRetention,
  compterObjets,
  decisionRetention,
  dossierInstantanes,
  Instantanes,
  lireNomInstantane,
  listerInstantanes,
  nomInstantane,
  RETENTION,
  sha256Hex,
  type NomInstantane,
} from './snapshots';
import { CAMILLE, depot, DOSSIER, dossierAvecVues, fichierVues, HUGO, T0, vue } from './testOutils';

const JOUR = 86_400_000;
const REP = dossierInstantanes(DOSSIER);

function horloge(depart = T0) {
  const h = { t: depart, maintenant: () => h.t };
  return h;
}

function instantanes(adapter: MemoryAdapter, h = horloge(), identite = HUGO) {
  return new Instantanes(depot(adapter, identite, { horloge: h.maintenant }));
}

async function lireManifeste(adapter: StorageAdapter, chemin: string): Promise<ManifesteInstantane> {
  return JSON.parse((await adapter.readText(chemin))?.text ?? '') as ManifesteInstantane;
}

describe('noms d’instantanés', () => {
  it('nom horodaté en UTC, à la minute, avec suffixe de rang', () => {
    const ms = Date.parse('2026-10-20T08:05:42.000Z');
    expect(nomInstantane(ms, 'quotidien')).toBe('2026-10-20_0805_quotidien');
    expect(nomInstantane(ms, 'avant-import', 1)).toBe('2026-10-20_0805_avant-import_2');
  });

  it('relit un nom avec ou sans extension, refuse les autres fichiers', () => {
    expect(lireNomInstantane('2026-10-20_0805_avant-import_2.zip')).toEqual({
      nom: '2026-10-20_0805_avant-import_2',
      date: '2026-10-20T08:05:00.000Z',
      jour: '2026-10-20',
      motif: 'avant-import',
      rang: 1,
    });
    expect(lireNomInstantane('2026-10-20_0805_manuel.manifest.json')?.motif).toBe('manuel');
    expect(lireNomInstantane('.jour-2026-10-20')).toBeNull();
    expect(lireNomInstantane('2026-02-30_0805_manuel.zip')).toBeNull();
    expect(lireNomInstantane('2026-10-20_0805_inconnu.zip')).toBeNull();
  });
});

describe('création, lecture, intégrité', () => {
  it('zip de tous les JSON du projet + manifeste (sha256, octets, nombre d’objets)', async () => {
    const adapter = dossierAvecVues([vue('vue_00000001'), vue('vue_00000002')]);
    await adapter.writeText(`${DOSSIER}/Libre.json`, '{"libre": true}');
    await adapter.writeText(`${DOSSIER}/vues.json.tmp`, 'temporaire');
    const inst = instantanes(adapter);
    const cree = await inst.creer('manuel');

    expect(cree.nom).toBe('2026-10-20_0800_manuel');
    expect(cree.secondaire).toBeNull();
    const manifeste = await lireManifeste(adapter, `${REP}/${cree.nom}.manifest.json`);
    expect(manifeste).toMatchObject({ date: '2026-10-20T08:00:00.000Z', motif: 'manuel', user: 'h.martin' });
    expect(manifeste.fichiers.map((f) => f.nom)).toEqual(['vues.json', 'Libre.json']);

    const zip = await adapter.readBinary(`${REP}/${cree.nom}.zip`);
    if (!zip) throw new Error('zip absent');
    const contenu = unzipSync(zip);
    expect(Object.keys(contenu).sort()).toEqual(['Libre.json', 'vues.json']); // « Libre » : aucun module ne peut porter ce nom (minuscules)
    const vues = contenu['vues.json'];
    if (!vues) throw new Error('vues.json absent du zip');
    expect(depuisOctets(vues)).toBe((await adapter.readText(`${DOSSIER}/vues.json`))?.text);
    const entree = manifeste.fichiers[0];
    expect(entree).toEqual({ nom: 'vues.json', octets: vues.length, sha256: await sha256Hex(vues), records: 2 });
    expect(manifeste.fichiers[1]?.records).toBe(1);

    const verification = await inst.verifier(cree.nom);
    expect(verification).toMatchObject({ valide: true, problemes: [] });
    const ouvert = await inst.ouvrir(cree.nom);
    expect(JSON.parse(ouvert.textes.get('vues.json') ?? '')).toMatchObject({ version: 1 });
  });

  it('sha256 conforme à la valeur de référence', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(compterObjets('{"records": [1, 2, 3]}')).toBe(3);
    expect(compterObjets('pas du json')).toBe(0);
  });

  it('détecte un fichier altéré, un fichier manquant, un zip absent', async () => {
    const adapter = dossierAvecVues();
    const inst = instantanes(adapter);
    const { nom } = await inst.creer('manuel');
    const chemin = `${REP}/${nom}.manifest.json`;
    const manifeste = await lireManifeste(adapter, chemin);

    const altere = { ...manifeste, fichiers: manifeste.fichiers.map((f) => ({ ...f, sha256: '0'.repeat(64) })) };
    await adapter.writeText(chemin, serialiserJson(altere));
    const v1 = await inst.verifier(nom);
    expect(v1.valide).toBe(false);
    expect(v1.problemes).toEqual(['vues.json : empreinte SHA-256 différente']);
    await expect(inst.ouvrir(nom)).rejects.toThrow('L’instantané 2026-10-20_0800_manuel est endommagé');

    const enPlus = {
      ...manifeste,
      fichiers: [...manifeste.fichiers, { nom: 'tickets.json', octets: 2, sha256: 'a'.repeat(64), records: 0 }],
    };
    await adapter.writeText(chemin, serialiserJson(enPlus));
    expect((await inst.verifier(nom)).problemes).toEqual(['tickets.json manque dans l’archive']);

    await adapter.writeText(chemin, serialiserJson(manifeste));
    await adapter.writeBinary(`${REP}/${nom}.zip`, new Uint8Array([1, 2, 3]));
    expect((await inst.verifier(nom)).problemes).toEqual(['archive zip illisible']);
    await adapter.remove(`${REP}/${nom}.zip`);
    expect((await inst.verifier(nom)).problemes).toEqual(['archive zip absente']);
    expect((await inst.lister())[0]?.complet).toBe(false);
  });

  it('deux instantanés dans la même minute ne s’écrasent pas', async () => {
    const inst = instantanes(dossierAvecVues());
    const a = await inst.creer('manuel');
    const b = await inst.creer('manuel');
    expect([a.nom, b.nom]).toEqual(['2026-10-20_0800_manuel', '2026-10-20_0800_manuel_2']);
    expect((await inst.lister()).map((i) => i.nom)).toEqual(['2026-10-20_0800_manuel_2', '2026-10-20_0800_manuel']);
  });
});

describe('instantané quotidien', () => {
  it('deux postes ouvrant le même jour ne créent qu’un instantané', async () => {
    const adapter = dossierAvecVues();
    const hugo = instantanes(adapter, horloge(T0), HUGO);
    const camille = instantanes(adapter, horloge(T0 + 3_600_000), CAMILLE);

    const [a, b] = await Promise.all([hugo.quotidien('2026-10-20'), camille.quotidien('2026-10-20')]);
    expect([a, b].filter((r) => r !== null)).toHaveLength(1);
    expect(await camille.quotidien('2026-10-20')).toBeNull();
    expect((await hugo.lister()).filter((i) => i.motif === 'quotidien')).toHaveLength(1);
    const marqueur = JSON.parse((await adapter.readText(`${REP}/.jour-2026-10-20`))?.text ?? '') as { poste: string };
    expect(['PC-0423', 'PC-0101']).toContain(marqueur.poste);
  });

  it('un nouveau jour crée un nouvel instantané et nettoie les anciens marqueurs', async () => {
    const adapter = dossierAvecVues();
    const h = horloge();
    const inst = instantanes(adapter, h);
    for (let i = 0; i < 4; i++) {
      h.t = T0 + i * JOUR;
      expect(await inst.quotidien(addDays('2026-10-20', i))).not.toBeNull();
    }
    const marqueurs = (await adapter.list(REP)).filter((e) => e.name.startsWith('.jour-')).map((e) => e.name);
    expect(marqueurs).toEqual(['.jour-2026-10-22', '.jour-2026-10-23']);
    expect(await inst.lister()).toHaveLength(4);
  });

  it('en cas d’échec, le marqueur du jour est retiré pour qu’un autre poste réessaie', async () => {
    const adapter = dossierAvecVues();
    class EchecZip extends MemoryAdapter {
      override async writeBinary(): Promise<void> {
        throw new Error('disque plein');
      }
    }
    const enEchec = new EchecZip({ fichiers: { [`${DOSSIER}/vues.json`]: fichierVues([vue('vue_00000001')]) } });
    await expect(instantanes(enEchec).quotidien('2026-10-20')).rejects.toThrow('disque plein');
    expect(await enEchec.exists(`${REP}/.jour-2026-10-20`)).toBe(false);
    expect(await instantanes(adapter).quotidien('2026-10-20')).not.toBeNull();
  });
});

describe('rétention 14 / 8 / 12', () => {
  const quotidiens = (jours: number, debut = '2025-09-16'): NomInstantane[] =>
    Array.from({ length: jours }, (_, i) => {
      const jour = addDays(debut, i);
      const ms = Date.parse(`${jour}T07:30:00.000Z`);
      return lireNomInstantane(nomInstantane(ms, 'quotidien')) as NomInstantane;
    });

  it('conserve exactement 14 quotidiens, 8 hebdomadaires et 12 mensuels sur 400 jours', () => {
    const liste = quotidiens(400);
    const { conserves, supprimes } = decisionRetention(liste);
    const par = (niveau: string) => conserves.filter((c) => c.niveau === niveau).map((c) => c.nom);
    expect(par('quotidien')).toHaveLength(RETENTION.quotidiens);
    expect(par('hebdomadaire')).toHaveLength(RETENTION.hebdomadaires);
    expect(par('mensuel')).toHaveLength(RETENTION.mensuels);
    expect(conserves).toHaveLength(34);
    expect(supprimes).toHaveLength(400 - 34);

    const derniers = liste
      .slice(-14)
      .map((i) => i.nom)
      .reverse();
    expect(par('quotidien')).toEqual(derniers);
    // Hebdomadaires : le plus ancien de chaque semaine ISO, 8 semaines distinctes.
    const hebdo = liste.filter((i) => par('hebdomadaire').includes(i.nom));
    expect(new Set(hebdo.map((i) => cleSemaineIso(i.jour))).size).toBe(8);
    for (const h of hebdo) {
      const semaine = liste.filter((i) => cleSemaineIso(i.jour) === cleSemaineIso(h.jour) && !par('quotidien').includes(i.nom));
      expect(semaine[0]?.nom).toBe(h.nom);
    }
    // Mensuels : 12 mois distincts.
    const mensuels = liste.filter((i) => par('mensuel').includes(i.nom));
    expect(new Set(mensuels.map((i) => i.jour.slice(0, 7))).size).toBe(12);
  });

  it('historique court : tout est conservé ; un seul quotidien par jour', () => {
    const liste = quotidiens(10);
    expect(decisionRetention(liste).supprimes).toEqual([]);
    const doublon = lireNomInstantane('2025-09-16_0900_quotidien') as NomInstantane;
    expect(decisionRetention([...liste, doublon]).supprimes).toEqual(['2025-09-16_0900_quotidien']);
  });

  it('instantanés ponctuels conservés tant qu’ils ne précèdent pas le plus ancien quotidien conservé', () => {
    const liste = quotidiens(400);
    const ponctuel = (jour: string, motif: MotifInstantane) =>
      lireNomInstantane(nomInstantane(Date.parse(`${jour}T10:00:00.000Z`), motif)) as NomInstantane;
    const recent = ponctuel('2026-10-15', 'avant-import');
    const ancien = ponctuel('2025-09-20', 'avant-restauration');
    const { conserves, supprimes } = decisionRetention([...liste, recent, ancien]);
    expect(conserves.find((c) => c.nom === recent.nom)?.niveau).toBe('ponctuel');
    expect(supprimes).toContain(ancien.nom);
  });

  it('horloge simulée sur 400 jours : le dossier contient exactement 34 instantanés quotidiens', async () => {
    const adapter = dossierAvecVues();
    const h = horloge(Date.parse('2025-09-16T07:30:00.000Z'));
    const inst = instantanes(adapter, h);
    for (let i = 0; i < 400; i++) {
      h.t = Date.parse(`${addDays('2025-09-16', i)}T07:30:00.000Z`);
      await inst.quotidien(addDays('2025-09-16', i));
    }
    const liste = await listerInstantanes(adapter, REP);
    expect(liste).toHaveLength(34);
    expect(liste.every((i) => i.complet)).toBe(true);
    const { conserves } = decisionRetention(liste);
    expect(conserves.filter((c) => c.niveau === 'quotidien')).toHaveLength(14);
    expect(conserves.filter((c) => c.niveau === 'hebdomadaire')).toHaveLength(8);
    expect(conserves.filter((c) => c.niveau === 'mensuel')).toHaveLength(12);
    expect(await appliquerRetention(adapter, REP)).toEqual([]);
  }, 120_000);
});

describe('copie secondaire', () => {
  const projets = (copieSecondaire: string | null) =>
    serialiserJson({
      collection: 'projets',
      schema: 1,
      version: 1,
      updatedAt: '2026-10-19T08:00:00.000Z',
      updatedBy: 'installation',
      records: [
        {
          code: 'DEMO-2026',
          nom: 'Projet de démonstration',
          dossier: DOSSIER,
          actif: true,
          options: {
            pentecoteChomee: true,
            alsaceMoselle: false,
            copieSecondaire,
          },
        },
      ],
    });

  it('désactivée par défaut', async () => {
    const adapter = dossierAvecVues();
    await adapter.writeText('projets.json', projets(null));
    const inst = instantanes(adapter);
    await inst.depot.load('projets');
    expect(inst.secondaire()).toBeNull();
    expect((await inst.creer('manuel')).secondaire).toBeNull();
  });

  it('copie zip et manifeste dans <copieSecondaire>/<CODE>/ avec la même rétention', async () => {
    const adapter = dossierAvecVues();
    await adapter.writeText('projets.json', projets('sauvegardes'));
    const inst = instantanes(adapter);
    await inst.depot.load('projets');
    const cree = await inst.creer('manuel');
    expect(cree.secondaire).toEqual({ dossier: 'sauvegardes/DEMO-2026', erreur: null });
    expect(await adapter.exists(`sauvegardes/DEMO-2026/${cree.nom}.zip`)).toBe(true);
    expect(await adapter.exists(`sauvegardes/DEMO-2026/${cree.nom}.manifest.json`)).toBe(true);
  });

  it('un échec de la copie secondaire n’empêche pas l’instantané principal', async () => {
    const adapter = dossierAvecVues();
    const enPanne: StorageAdapter = {
      ...adapter,
      kind: 'memory',
      readText: () => Promise.reject(new Error('réseau indisponible')),
      writeText: () => Promise.reject(new Error('réseau indisponible')),
      writeBinary: () => Promise.reject(new Error('réseau indisponible')),
      readBinary: () => Promise.resolve(null),
      remove: () => Promise.resolve(),
      list: () => Promise.resolve([]),
      exists: () => Promise.resolve(false),
      createIfAbsent: () => Promise.reject(new Error('réseau indisponible')),
    };
    const d = depot(adapter, HUGO, { horloge: () => T0 });
    const inst = new Instantanes(d, { secondaire: { adapter: enPanne, dossier: 'Z/DEMO-2026' } });
    const cree = await inst.creer('manuel');
    expect(cree.secondaire?.erreur).toContain('Copie secondaire impossible vers Z/DEMO-2026');
    expect((await inst.verifier(cree.nom)).valide).toBe(true);
  });
});

describe('repli sur un instantané', () => {
  it('trouve le dernier texte valide d’un fichier dans les instantanés', async () => {
    const adapter = dossierAvecVues([vue('vue_00000001')]);
    const h = horloge();
    const inst = instantanes(adapter, h);
    await inst.creer('quotidien');
    await adapter.writeText(`${DOSSIER}/vues.json`, '{ cassé');
    h.t += JOUR;
    await inst.creer('manuel');
    const trouve = await inst.dernierTexteValide('vues.json', (t) => {
      try {
        JSON.parse(t);
        return true;
      } catch {
        return false;
      }
    });
    expect(trouve?.nom).toBe('2026-10-20_0800_quotidien');
    expect(await inst.anterieurA('2026-10-20T07:59:00.000Z')).toBeNull();
    expect((await inst.anterieurA('2026-10-21T12:00:00.000Z'))?.nom).toBe('2026-10-21_0800_manuel');
  });
});
