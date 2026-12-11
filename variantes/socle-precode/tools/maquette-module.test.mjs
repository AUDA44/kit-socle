import { describe, expect, it } from 'vitest';
import { decalerJours, fichiersMaquette, lireChamps, lireVues, valeurDemo } from './maquette-module.mjs';

const BASE = {
  id: 'contrats',
  nom: 'Contrats',
  prefixe: 'CTR',
  camel: 'contrats',
  Pascal: 'Contrats',
  CONSTANTE: 'CONTRATS',
  varModule: 'MODULE_CONTRATS',
};

describe('nouveau-module · mode maquette', () => {
  it('lit les champs, dont les listes', () => {
    expect(lireChamps('titre:texte, statut:liste(Nouveau|En cours|Terminé),montant:nombre,echeance:date,urgent:booleen')).toEqual([
      { nom: 'titre', type: 'texte' },
      { nom: 'statut', type: 'liste', valeurs: ['Nouveau', 'En cours', 'Terminé'] },
      { nom: 'montant', type: 'nombre' },
      { nom: 'echeance', type: 'date' },
      { nom: 'urgent', type: 'booleen' },
    ]);
  });

  it('refuse une description invalide avec un message clair', () => {
    expect(() => lireChamps('')).toThrow(/Champs manquants/);
    expect(() => lireChamps('titre:couleur')).toThrow(/Champ invalide/);
    expect(() => lireChamps('titre:texte,titre:texte')).toThrow(/en double/);
    expect(() => lireChamps('id:texte')).toThrow(/réservé/);
    expect(() => lireChamps('statut:liste(Seul)')).toThrow(/au moins 2 valeurs/);
    expect(() => lireChamps('montant:nombre')).toThrow(/champ texte/);
  });

  it('données de démonstration déterministes et valides', () => {
    expect(valeurDemo({ type: 'date' }, 0, 'X', { base: '2026-11-22' })).toBe('2026-11-12');
    expect(valeurDemo({ type: 'date' }, 5, 'X', { base: '2026-11-22' })).toBe('2026-12-17');
    const statut = { nom: 'statut', type: 'liste', valeurs: ['A', 'B', 'C', 'D'] };
    const tirage = Array.from({ length: 16 }, (_, i) => valeurDemo(statut, i, 'X'));
    expect(new Set(tirage)).toEqual(new Set(['A', 'B', 'C', 'D']));
    expect(tirage).toEqual(Array.from({ length: 16 }, (_, i) => valeurDemo(statut, i, 'X')));
    expect(valeurDemo({ type: 'texte' }, 0, 'Contrats')).toBe('Contrats Alpha');
    expect(valeurDemo({ type: 'texte', exemples: ['Alice', 'Bruno'] }, 3, 'X')).toBe('Bruno');
    expect(valeurDemo({ type: 'nombre', exemples: [7, 14] }, 1, 'X')).toBe(14);
    expect(valeurDemo({ nom: 'lien', type: 'ref', module: 'clients' }, 4, 'X', { refs: { clients: { prefixe: 'CLI', nombre: 3 } } })).toBe(
      'CLI-002',
    );
    expect(() => valeurDemo({ nom: 'lien', type: 'ref', module: 'clients' }, 0, 'X')).toThrow(/absent/);
    expect(decalerJours('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('lit les exemples et les liens', () => {
    expect(lireChamps('nom:texte(Alice Martin|Bruno Leroy),duree:nombre(7|3,5),client:ref(clients)')).toEqual([
      { nom: 'nom', type: 'texte', exemples: ['Alice Martin', 'Bruno Leroy'] },
      { nom: 'duree', type: 'nombre', exemples: [7, 3.5] },
      { nom: 'client', type: 'ref', module: 'clients' },
    ]);
    expect(() => lireChamps('nom:texte,duree:nombre(sept)')).toThrow(/doivent être des nombres/);
  });

  it('lit les vues et refuse les incohérences', () => {
    const champs = lireChamps('titre:texte,statut:liste(A|B),echeance:date');
    const vues = lireVues('kanban:statut, calendrier:echeance, indicateurs, export, notification:statut=B', champs);
    expect(vues.kanban?.nom).toBe('statut');
    expect(vues.calendrier?.nom).toBe('echeance');
    expect(vues.indicateurs && vues.export).toBe(true);
    expect(vues.notification).toEqual({ champ: champs[1], valeur: 'B' });
    expect(lireVues(null, champs)).toEqual({ kanban: null, calendrier: null, indicateurs: false, export: false, notification: null });
    expect(() => lireVues('kanban:echeance', champs)).toThrow(/type liste/);
    expect(() => lireVues('calendrier:inconnu', champs)).toThrow(/n’existe pas/);
    expect(() => lireVues('notification:statut=Z', champs)).toThrow(/pas une valeur/);
    expect(() => lireVues('galerie', champs)).toThrow(/Vue inconnue/);
    expect(() => lireVues('export,export', champs)).toThrow(/en double/);
  });

  it('produit les vues demandées, 16 exemples et un écran sans import inutile', () => {
    const champs = lireChamps('titre:texte,statut:liste(Nouveau|Fait),echeance:date,montant:nombre,client:ref(clients)');
    const vues = lireVues('kanban:statut,calendrier:echeance,indicateurs,export,notification:statut=Fait', champs);
    const f = fichiersMaquette({
      ...BASE,
      champs,
      vues,
      contexte: { base: '2026-11-22', refs: { clients: { prefixe: 'CLI', nombre: 8 } } },
    });
    const page = f['ui/PageContrats.tsx'];
    expect(f['data/schema.ts'].match(/"id": "CTR-0\d\d"/g)).toHaveLength(16);
    for (const attendu of [
      '<Kanban',
      '<CalendrierMois',
      'moisInitial="2026-11-01"',
      '<KpiCard',
      'GraphiqueBarres',
      'creerXlsxVue',
      '<CentreNotifications',
      'notifier(e)',
      'indexerTitres',
      '<time dateTime',
    ])
      expect(page).toContain(attendu);
    expect(page).not.toContain('GraphiqueAnneau');
    expect(f['domain/regles.ts']).toMatch(/export function compterPar[\s\S]*export function sommerPar[\s\S]*export function indexerTitres/);
    expect(f['README.md']).toMatch(/Kanban par `statut`, calendrier sur `echeance`/);
    const simple = fichiersMaquette({ ...BASE, champs: lireChamps('titre:texte,statut:liste(A|B)') });
    expect(simple['ui/PageContrats.tsx']).not.toMatch(/Kanban|CalendrierMois|KpiCard|creerXlsxVue|useMemo|Affichage/);
  });

  it('produit liste, filtre, formulaire, actions et 8 exemples', () => {
    const f = fichiersMaquette({ ...BASE, champs: lireChamps('titre:texte,statut:liste(Brouillon|Signé),montant:nombre') });
    expect(Object.keys(f).sort()).toEqual(
      [
        'README.md',
        'data/actions.ts',
        'data/schema.ts',
        'domain/regles.test.ts',
        'domain/regles.ts',
        'domain/types.ts',
        'events.ts',
        'index.ts',
        'module.ts',
        'ui/PageContrats.tsx',
      ].sort(),
    );
    expect(f['domain/types.ts']).toMatch(/statut: 'Brouillon' \| 'Signé';[\s\S]*VALEURS_STATUT = \['Brouillon', 'Signé'\] as const/);
    expect(f['data/schema.ts'].match(/"id": "CTR-00\d"/g)).toHaveLength(8);
    expect(f['ui/PageContrats.tsx']).toMatch(/filtrer\(elements, choix\)[\s\S]*<Segmented[\s\S]*lignes=\{lignes\}[\s\S]*<Dialog/);
    expect(f['domain/regles.ts']).toMatch(/export function filtrer/);
    // Formateurs déclarés seulement s'ils servent (le typage refuse une constante inutilisée).
    expect(f['ui/PageContrats.tsx']).toMatch(/const FORMAT_NOMBRE/);
    expect(f['ui/PageContrats.tsx']).not.toMatch(/const formaterDate/);
    const dates = fichiersMaquette({ ...BASE, champs: lireChamps('titre:texte,echeance:date') });
    expect(dates['ui/PageContrats.tsx']).toMatch(/const formaterDate/);
    expect(dates['ui/PageContrats.tsx']).not.toMatch(/FORMAT_NOMBRE/);
    expect(dates['ui/PageContrats.tsx']).not.toMatch(/\bTag\b/);
    expect(f['ui/PageContrats.tsx']).toMatch(/Table, Tag, useToast/);
    const sansListe = fichiersMaquette({ ...BASE, champs: lireChamps('titre:texte') });
    expect(sansListe['ui/PageContrats.tsx']).not.toMatch(/Segmented|filtrer/);
  });
});
