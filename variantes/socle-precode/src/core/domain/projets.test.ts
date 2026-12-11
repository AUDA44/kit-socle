import { describe, expect, it } from 'vitest';
import { dossierProjet, normaliserCodeProjet, nouveauProjet, validerSaisieProjet } from './projets';
import { projetSchema } from './schemas';

describe('saisie d’un projet', () => {
  it('normalise le code en majuscules, espaces → tirets', () => {
    expect(normaliserCodeProjet('  demo 2026 ')).toBe('DEMO-2026');
    expect(normaliserCodeProjet('datalab_v2')).toBe('DATALAB_V2');
  });

  it('accepte un code et un nom valides (nettoyés)', () => {
    expect(validerSaisieProjet({ code: 'demo-2026', nom: '  Projet  de  démonstration ' })).toEqual({
      ok: true,
      projet: { code: 'DEMO-2026', nom: 'Projet de démonstration' },
    });
  });

  it.each([
    ['', 'obligatoire'],
    ['A', 'de 2 à'],
    ['X'.repeat(31), 'de 2 à'],
    ['VO/2026', 'ne peut contenir'],
    ['ÉTÉ-2026', 'ne peut contenir'],
    ['-VO', 'ne peut contenir'],
    ['con', 'réservé'],
    ['LPT1', 'réservé'],
  ])('refuse le code « %s »', (code, message) => {
    const r = validerSaisieProjet({ code, nom: 'Projet' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.code).toContain(message);
  });

  it('refuse un code déjà utilisé (sans casse) et un nom vide ou trop long', () => {
    const r = validerSaisieProjet({ code: 'demo-2026', nom: '   ' }, ['DEMO-2026']);
    expect(r).toEqual({
      ok: false,
      erreurs: { code: 'Le projet DEMO-2026 existe déjà.', nom: 'Le nom du projet est obligatoire.' },
    });
    const long = validerSaisieProjet({ code: 'AB', nom: 'n'.repeat(121) });
    expect(long.ok).toBe(false);
  });

  it('crée un projet actif conforme au schéma, dans projets/<CODE>', () => {
    const p = nouveauProjet({ code: 'DEMO-2026', nom: 'Projet de démonstration' });
    expect(p.dossier).toBe(dossierProjet('DEMO-2026'));
    expect(p.dossier).toBe('projets/DEMO-2026');
    expect(p.actif).toBe(true);
    expect(p.options.pentecoteChomee).toBe(true);
    expect(projetSchema.safeParse(p).success).toBe(true);
  });
});
