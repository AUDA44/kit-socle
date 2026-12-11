import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Assistant, type EtapeAssistant } from './Assistant';

afterEach(cleanup);

function Exemple({ onTerminer }: { onTerminer: () => void }) {
  const [nom, setNom] = useState('');
  const etapes: EtapeAssistant[] = [
    {
      cle: 'identite',
      titre: 'Identité',
      contenu: <input aria-label="Nom" value={nom} onChange={(e) => setNom(e.target.value)} />,
      valider: () => (nom.trim() === '' ? 'Le nom est obligatoire.' : null),
    },
    { cle: 'libre', titre: 'Saisie libre', contenu: <input aria-label="Note" defaultValue="" /> },
    { cle: 'fin', titre: 'Récapitulatif', contenu: <p>Tout est prêt.</p> },
  ];
  return <Assistant libelle="Création" etapes={etapes} onTerminer={onTerminer} />;
}

describe('Assistant', () => {
  it("marque l'étape courante avec aria-current=step et donne le focus au titre", () => {
    render(<Exemple onTerminer={vi.fn()} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]?.getAttribute('aria-current')).toBe('step');
    expect(items[1]?.hasAttribute('aria-current')).toBe(false);
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getAllByRole('listitem')[1]?.getAttribute('aria-current')).toBe('step');
    const titre = screen.getByRole('heading', { name: 'Saisie libre' });
    expect(document.activeElement).toBe(titre);
  });

  it('la validation bloque la progression et annonce le message', () => {
    render(<Exemple onTerminer={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getByRole('alert').textContent).toBe('Le nom est obligatoire.');
    expect(screen.getByRole('heading', { name: 'Identité' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('le retour arrière ne perd aucune saisie', () => {
    render(<Exemple onTerminer={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'brouillon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Précédent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Précédent' }));
    expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('Alice');
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect((screen.getByLabelText('Note') as HTMLInputElement).value).toBe('brouillon');
  });

  it('« Précédent » est inactif à la première étape ; une étape faite est atteignable depuis l’indicateur', () => {
    render(<Exemple onTerminer={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Précédent' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: /Identité/ }));
    expect(screen.getByRole('heading', { name: 'Identité' })).toBeTruthy();
  });

  it('termine à la dernière étape', () => {
    const terminer = vi.fn();
    render(<Exemple onTerminer={terminer} />);
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(terminer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(terminer).toHaveBeenCalledTimes(1);
  });
});
