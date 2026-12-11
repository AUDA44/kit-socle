import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Onglets } from './Onglets';

afterEach(cleanup);

function Exemple() {
  const [actif, setActif] = useState<'a' | 'b' | 'c'>('a');
  return (
    <Onglets
      libelle="Fiche"
      actif={actif}
      onChange={setActif}
      onglets={[
        { id: 'a', libelle: 'Fiche', contenu: <p>Contenu A</p> },
        { id: 'b', libelle: 'Opportunités', compteur: 3, contenu: <p>Contenu B</p> },
        { id: 'c', libelle: 'Historique', contenu: <p>Contenu C</p> },
      ]}
    />
  );
}

describe('Onglets', () => {
  it('affiche le panneau actif, relié à son onglet, et le compteur', () => {
    render(<Exemple />);
    const onglet = screen.getByRole('tab', { name: 'Fiche' });
    expect(onglet.getAttribute('aria-selected')).toBe('true');
    const panneau = screen.getByRole('tabpanel');
    expect(panneau.getAttribute('aria-labelledby')).toBe(onglet.id);
    expect(panneau.textContent).toBe('Contenu A');
    expect(screen.getByRole('tab', { name: 'Opportunités 3' })).toBeTruthy();
  });

  it('change d’onglet au clic et aux flèches (Début, Fin, bouclage)', () => {
    render(<Exemple />);
    fireEvent.click(screen.getByRole('tab', { name: /Opportunités/ }));
    expect(screen.getByRole('tabpanel').textContent).toBe('Contenu B');
    fireEvent.keyDown(screen.getByRole('tab', { name: /Opportunités/ }), { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Contenu C');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Historique' }));
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Historique' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Contenu A');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Fiche' }), { key: 'End' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Contenu C');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Historique' }), { key: 'Home' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Contenu A');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Fiche' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tabpanel').textContent).toBe('Contenu C');
  });
});
