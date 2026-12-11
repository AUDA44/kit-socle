import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

afterEach(cleanup);

describe('PageHeader', () => {
  it('titre et actions dans une même rangée (conteneur `.entete-page`), titre complet en info-bulle', () => {
    render(
      <PageHeader fil="DEMO-2026 · lundi 19 octobre" titre="Équipe et compétences" actions={<button type="button">Absences</button>} />,
    );
    const entete = screen.getByTestId('page-header');
    expect(entete.className).toContain('entete-page');
    const titre = screen.getByTestId('page-title');
    expect(titre.className).toContain('truncate');
    expect(titre.getAttribute('title')).toBe('Équipe et compétences');
    const actions = screen.getByTestId('page-actions');
    expect(actions.className).toBe('entete-page__actions');
    expect(actions.parentElement).toBe(titre.parentElement?.parentElement);
    expect(screen.getByRole('button', { name: 'Absences' }).parentElement).toBe(actions);
  });

  it('sans action : pas de groupe d’actions vide', () => {
    render(<PageHeader fil="fil" titre={<span>Titre riche</span>} />);
    expect(screen.queryByTestId('page-actions')).toBeNull();
    expect(screen.getByTestId('page-title').getAttribute('title')).toBeNull();
  });
});
