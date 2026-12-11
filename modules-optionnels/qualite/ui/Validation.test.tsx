import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import exemple from '../data/exemple.json';
import type { RapportIntegre } from '../domain/rapport';
import { ContenuQualite } from './PageQualite';
import { idEcran, OngletValidation } from './Validation';

afterEach(cleanup);

const rapport = (): RapportIntegre => structuredClone(exemple) as unknown as RapportIntegre;

describe('OngletValidation', () => {
  it('sans aucune validation : score détaillé, auto-évaluation, critères RGAA non évalués', () => {
    render(<OngletValidation rapport={null} />);
    expect(screen.getByTestId('score-phrase').textContent).toBe('0 %, dont 0 % prouvés et 0 % déclarés');
    expect(screen.getByTestId('qualificatif').textContent).toBe('Auto-évaluation (aucun audit externe valable)');
    expect(screen.queryByTestId('alerte-declaratif')).toBeNull();
    expect(screen.getAllByTestId('critere')).toHaveLength(106);
    expect(screen.getAllByTestId('critere').every((c) => c.getAttribute('data-etat') === 'non-evalue')).toBe(true);
    expect(screen.getByTestId('echantillon').textContent).toMatch(/aucun n’est prouvé par eux/);
  });

  it('sans droit de valider : la fiche d’un critère se lit sans formulaire ni import', () => {
    render(<OngletValidation rapport={null} />);
    expect(screen.queryByTestId('importer-validations')).toBeNull();
    fireEvent.click(within(screen.getAllByTestId('critere')[0]!).getByRole('button'));
    const fiche = screen.getByTestId('fiche-critere');
    expect(within(fiche).getByText(/RGAA 4.1.2, critère 1.1/)).toBeTruthy();
    expect(within(fiche).queryByTestId('formulaire-reponse')).toBeNull();
  });

  it('un critère prouvé par les tests le dit et ne se déclare pas', () => {
    render(<OngletValidation rapport={rapport()} />);
    fireEvent.click(screen.getByTestId('famille-rgesn'));
    fireEvent.change(screen.getByLabelText('Afficher'), { target: { value: 'tous' } });
    const ligne = screen.getAllByTestId('critere').find((c) => c.textContent?.startsWith('6.1'))!;
    fireEvent.click(within(ligne).getByRole('button'));
    expect(screen.getByTestId('couvert-par').textContent).toMatch(/ne se déclare pas/);
  });

  it('les deux onglets de l’écran Qualité', () => {
    render(<ContenuQualite rapport={null} />);
    expect(screen.getByRole('tab', { name: 'Tests automatiques' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Validation et score' }));
    expect(screen.getByTestId('validation-qualite')).toBeTruthy();
  });

  it('identifiant d’écran tiré de son nom', () => {
    expect(idEcran('Liste des contrats')).toBe('liste-des-contrats');
    expect(idEcran('Fiche « Élément »')).toBe('fiche-element');
    expect(idEcran('!!!')).toBe('ecran');
  });
});
