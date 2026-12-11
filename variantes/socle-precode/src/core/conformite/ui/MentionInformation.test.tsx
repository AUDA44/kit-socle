import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CONFORMITE } from '../config';
import { MentionInformation } from './MentionInformation';

afterEach(cleanup);

describe('mention d’information RGPD', () => {
  it('affiche finalité, données, durées et contacts', () => {
    render(<MentionInformation />);
    const mention = screen.getByTestId('mention-information');
    expect(mention.textContent).toContain(CONFORMITE.donneesPersonnelles.finalite);
    expect(mention.textContent).toContain(`journal des actions ${CONFORMITE.conservation.journalMois} mois`);
    expect(mention.textContent).toContain(CONFORMITE.contacts.dpo);
    expect(mention.textContent).toContain('CNIL');
  });

  it('rien quand l’application ne traite aucune donnée personnelle', () => {
    const { container } = render(
      <MentionInformation config={{ ...CONFORMITE, donneesPersonnelles: { ...CONFORMITE.donneesPersonnelles, personnes: 'aucune' } }} />,
    );
    expect(container.innerHTML).toBe('');
  });
});
