import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CentreNotifications, type NotificationCentre } from './CentreNotifications';

afterEach(cleanup);

const NOTIFS: NotificationCentre[] = [
  { id: 'n1', titre: 'Ticket assigné', texte: 'TCK-12 vous est confié', date: '2026-11-20', lue: false, lien: '#/tickets/12' },
  { id: 'n2', titre: 'Échéance proche', date: '2026-11-19', lue: false },
  { id: 'n3', titre: 'Export terminé', date: '2026-11-10', lue: true },
  { id: 'n4', titre: 'Nouveau commentaire', date: '2026-11-21', lue: false },
];

function monter(notifications: NotificationCentre[] = NOTIFS, extra: Partial<Parameters<typeof CentreNotifications>[0]> = {}) {
  const onLue = vi.fn();
  const onToutLu = vi.fn();
  render(<CentreNotifications notifications={notifications} onLue={onLue} onToutLu={onToutLu} {...extra} />);
  return { onLue, onToutLu, cloche: screen.getByRole('button', { name: /notification/i }) };
}

describe('CentreNotifications', () => {
  it('affiche la pastille et un nom accessible avec le nombre de non lues', () => {
    const { cloche } = monter();
    expect(cloche.getAttribute('aria-label')).toBe('3 notifications non lues');
    expect(screen.getByTestId('notifications-pastille').textContent).toBe('3');
    expect(cloche.getAttribute('aria-haspopup')).toBe('dialog');
    expect(cloche.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sans non lue : pas de pastille', () => {
    monter(NOTIFS.map((n) => ({ ...n, lue: true })));
    expect(screen.queryByTestId('notifications-pastille')).toBeNull();
    expect(screen.getByRole('button', { name: 'Notifications, aucune non lue' })).toBeTruthy();
  });

  it('ouvre un dialogue non modal, regroupe « À traiter » puis « Déjà lues », plus récentes d’abord', () => {
    const { cloche } = monter();
    fireEvent.click(cloche);
    const dialogue = screen.getByRole('dialog', { name: 'Notifications' });
    expect(dialogue.getAttribute('aria-modal')).toBeNull();
    expect(cloche.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(dialogue);
    const titres = within(dialogue)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(titres).toEqual(['À traiter (3)', 'Déjà lues (1)']);
    const aTraiter = within(screen.getByTestId('notifications-a-traiter')).getAllByRole('listitem');
    expect(aTraiter.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Nouveau commentaire'),
      expect.stringContaining('Ticket assigné'),
      expect.stringContaining('Échéance proche'),
    ]);
    expect(within(screen.getByTestId('notifications-deja-lues')).getByText('Export terminé')).toBeTruthy();
    expect(screen.getByText('TCK-12 vous est confié')).toBeTruthy();
  });

  it('marque une notification lue au clic (bouton) sans stockage interne', () => {
    const { cloche, onLue } = monter();
    fireEvent.click(cloche);
    fireEvent.click(screen.getByRole('button', { name: /Échéance proche/ }));
    expect(onLue).toHaveBeenCalledWith('n2');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByTestId('notifications-pastille').textContent).toBe('3');
  });

  it('une notification avec lien est un lien : clic = lue + onOuvrir + fermeture', () => {
    const onOuvrir = vi.fn();
    const { cloche, onLue } = monter(NOTIFS, { onOuvrir });
    fireEvent.click(cloche);
    const lien = screen.getByRole('link', { name: /Ticket assigné/ });
    expect(lien.getAttribute('href')).toBe('#/tickets/12');
    fireEvent.click(lien);
    expect(onLue).toHaveBeenCalledWith('n1');
    expect(onOuvrir).toHaveBeenCalledWith(NOTIFS[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ne rappelle pas onLue pour une notification déjà lue', () => {
    const onOuvrir = vi.fn();
    const { cloche, onLue } = monter(NOTIFS, { onOuvrir });
    fireEvent.click(cloche);
    fireEvent.click(screen.getByRole('button', { name: /Export terminé/ }));
    expect(onLue).not.toHaveBeenCalled();
    expect(onOuvrir).toHaveBeenCalledWith(NOTIFS[2]);
  });

  it('« Tout marquer comme lu » appelle onToutLu et annonce ; désactivé sans non lue', () => {
    const { cloche, onToutLu } = monter();
    fireEvent.click(cloche);
    fireEvent.click(screen.getByRole('button', { name: 'Tout marquer comme lu' }));
    expect(onToutLu).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toContain('Toutes les notifications ont été marquées comme lues');
    cleanup();
    const { cloche: c2 } = monter(NOTIFS.map((n) => ({ ...n, lue: true })));
    fireEvent.click(c2);
    expect((screen.getByRole('button', { name: 'Tout marquer comme lu' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Rien à traiter.')).toBeTruthy();
  });

  it('Échap ferme et rend le focus à la cloche', () => {
    const { cloche } = monter();
    fireEvent.click(cloche);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(cloche);
  });

  it('un clic extérieur ferme ; un clic dans le panneau non', () => {
    const { cloche } = monter();
    fireEvent.click(cloche);
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('quand le focus sort du panneau, il se ferme', () => {
    const { cloche } = monter();
    fireEvent.click(cloche);
    const dehors = document.createElement('button');
    document.body.appendChild(dehors);
    fireEvent.blur(screen.getByRole('dialog'), { relatedTarget: dehors });
    expect(screen.queryByRole('dialog')).toBeNull();
    dehors.remove();
  });

  it('affiche un état vide', () => {
    const { cloche } = monter([]);
    fireEvent.click(cloche);
    expect(screen.getByText('Aucune notification')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tout marquer/ })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Tout marquer comme lu' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
