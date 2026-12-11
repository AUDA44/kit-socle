import { describe, expect, it } from 'vitest';
import { CRITERES } from './criteres';
import { declarationRgesn, type LigneDeclaration } from './declarationRgesn';

const rgesn = CRITERES.filter((c) => c.famille === 'rgesn');
const ligne = (numero: string, etat: LigneDeclaration['etat'], justification = ''): LigneDeclaration => ({
  critere: rgesn.find((c) => c.numero === numero)!,
  etat,
  reponse: {
    id: 'VQ-001',
    type: 'validation',
    critere: `rgesn-${numero}`,
    ecran: null,
    reponse: etat === 'na' ? 'na' : etat === 'non' ? 'non' : 'oui',
    justification,
    preuve: '',
    par: 'x',
    le: '2026-12-01',
  },
});

describe('brouillon de déclaration RGESN', () => {
  it('suit le plan du modèle de l’Arcep et calcule le score sur les critères applicables', () => {
    const lignes = [
      ligne('1.3', 'declare', 'Camille, cheffe de projet <b>'),
      ligne('4.2', 'non'),
      ligne('5.3', 'na', 'Aucune vidéo'),
      { critere: rgesn.find((c) => c.numero === '6.1')!, etat: 'prouve' as const },
      { critere: rgesn.find((c) => c.numero === '8.1')!, etat: 'non-evalue' as const },
    ];
    const d = declarationRgesn('Suivi | Contrats', '2026-12-03', lignes);
    expect(d).toContain('**Critères validés** (2) : 1.3, 6.1.');
    expect(d).toContain('**Critères non validés** (2) : 4.2, 8.1.');
    expect(d).toContain('**Critères non applicables** (1) : 5.3.');
    expect(d).toContain('50 % (2 critères satisfaits sur 4 applicables');
    expect(d).toContain('celle-ci est le choix du kit');
    expect(d).toContain('Camille, cheffe de projet &lt;b&gt;');
    expect(d).toContain('Suivi \\| Contrats');
    for (const f of ['Stratégie', 'Spécifications', 'Architecture', 'Contenus', 'Frontend', 'Backend', 'Hébergement', 'Algorithmie'])
      expect(d).toContain(f);
  });
  it('sans critère applicable : score non calculable, référent à compléter', () => {
    const d = declarationRgesn('X', '2026-12-03', []);
    expect(d).toContain('non calculable');
    expect(d).toContain('à compléter (critère 1.3 non validé)');
  });
});
