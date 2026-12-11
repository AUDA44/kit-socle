import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ListeAlertes } from './ListeAlertes';
import { compterParCategorie, trierAlertes, type AlerteListe } from './logiqueAlertes';

type Cat = 'charge' | 'derive';
const ALERTES: AlerteListe<Cat>[] = [
  { id: 'a', gravite: 'info', categorie: 'charge', titre: 'Congé à valider', date: '2026-12-01' },
  { id: 'b', gravite: 'critique', categorie: 'derive', titre: 'Projet B en dérive', date: '2026-11-30' },
  { id: 'c', gravite: 'critique', categorie: 'charge', titre: 'Surcharge de Léa', date: '2026-12-02' },
  { id: 'd', gravite: 'attention', categorie: 'derive', titre: 'Jalon en retard' },
];
const CATS = [
  { id: 'charge' as const, libelle: 'Surcharges' },
  { id: 'derive' as const, libelle: 'Dérives' },
];

afterEach(cleanup);

describe('ListeAlertes', () => {
  it('logique : tri par gravité puis date récente ; comptage par catégorie', () => {
    expect(trierAlertes(ALERTES).map((a) => a.id)).toEqual(['c', 'b', 'd', 'a']);
    expect(compterParCategorie(ALERTES, ['charge', 'derive'])).toEqual({ tous: 4, charge: 2, derive: 2 });
  });

  it('onglets avec compteurs, filtre, gravité lue par les lecteurs d’écran, ouverture', () => {
    const ouvrir = vi.fn();
    render(<ListeAlertes alertes={ALERTES} categories={CATS} libelle="Alertes" onOuvrir={ouvrir} />);
    const liste = screen.getByRole('list', { name: 'Alertes' });
    expect(within(liste).getAllByRole('listitem')[0]?.textContent).toContain('Critique : Surcharge de Léa');
    fireEvent.click(screen.getByRole('tab', { name: /Dérives/ }));
    expect(within(screen.getByRole('list', { name: 'Alertes' })).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Projet B en dérive/ }));
    expect(ouvrir).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('état vide et limite « Afficher N de plus »', () => {
    const { rerender } = render(<ListeAlertes alertes={[]} categories={CATS} libelle="Alertes" />);
    expect(screen.getByText('Aucune alerte dans cette catégorie.')).toBeTruthy();
    rerender(<ListeAlertes alertes={ALERTES} categories={CATS} libelle="Alertes" limite={2} />);
    expect(within(screen.getByRole('list', { name: 'Alertes' })).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Afficher 2 de plus' }));
    const lignes = within(screen.getByRole('list', { name: 'Alertes' })).getAllByRole('listitem');
    expect(lignes).toHaveLength(4);
    // Le bouton disparu, le focus va à la première ligne ajoutée.
    expect(lignes[2]!.contains(document.activeElement)).toBe(true);
  });
});
