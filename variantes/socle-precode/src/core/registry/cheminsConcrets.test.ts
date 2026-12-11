import { describe, expect, it } from 'vitest';
import { cheminsConcrets } from './registre';

describe('adresses concrètes des écrans (contrôles de fin de lot)', () => {
  it('développe les paramètres à valeurs, omet les facultatifs sans valeurs, écarte les obligatoires sans valeurs', () => {
    expect(
      cheminsConcrets([
        { chemin: '/' },
        { chemin: '/accueil' },
        { chemin: '/admin/:onglet?', parametres: { onglet: { valeurs: ['utilisateurs', 'rgpd'], defaut: 'utilisateurs' } } },
        { chemin: '/contrats/:vue?' },
        { chemin: '/contrats/fiche/:id' },
        { chemin: '/accueil' },
      ]),
    ).toEqual(['/', '/accueil', '/admin/utilisateurs', '/admin/rgpd', '/contrats']);
  });
});
