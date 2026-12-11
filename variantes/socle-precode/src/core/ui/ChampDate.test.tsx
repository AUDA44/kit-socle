import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChampDate, ChampDateCompact } from './ChampDate';
import { analyserSaisie, isoDeSaisie, masquerSaisie, messageSaisie } from './logiqueSaisieDate';

afterEach(cleanup);

function Test({ depart = '2026-11-21', min = '2026-01-01', max = '2028-12-31' }: { depart?: string; min?: string; max?: string }) {
  const [v, setV] = useState(depart);
  return (
    <>
      <ChampDate libelle="Échéance" valeur={v} onChange={setV} min={min} max={max} data-testid="champ" />
      <output data-testid="valeur">{v}</output>
    </>
  );
}

const valeur = () => screen.getByTestId('valeur').textContent;
const champ = () => screen.getByLabelText('Échéance') as HTMLInputElement;
const saisir = (texte: string) => fireEvent.change(champ(), { target: { value: texte } });

describe('Saisie de date jj/mm/aaaa (logique)', () => {
  it('masque : barres ajoutées après le jour et le mois, ISO collée convertie, autres caractères ignorés', () => {
    expect(masquerSaisie('2')).toBe('2');
    expect(masquerSaisie('211')).toBe('21/1');
    expect(masquerSaisie('21112026')).toBe('21/11/2026');
    expect(masquerSaisie('21/11/20267')).toBe('21/11/2026');
    expect(masquerSaisie('2026-11-21')).toBe('21/11/2026');
    expect(masquerSaisie('1.5.2026')).toBe('1/5/2026');
    expect(masquerSaisie('a1b')).toBe('1');
    expect(masquerSaisie('21/')).toBe('21/');
  });

  it('analyse : valide, inexistante (31/02, 29/02 hors année bissextile), incomplète, vide', () => {
    expect(analyserSaisie('21/11/2026')).toEqual({ etat: 'valide', iso: '2026-11-21' });
    expect(analyserSaisie('1/5/2026')).toEqual({ etat: 'valide', iso: '2026-05-01' });
    expect(analyserSaisie('29/02/2028')).toEqual({ etat: 'valide', iso: '2028-02-29' });
    expect(analyserSaisie('29/02/2027')).toEqual({ etat: 'inexistante' });
    expect(analyserSaisie('31/02/2026')).toEqual({ etat: 'inexistante' });
    expect(analyserSaisie('21/11/1999')).toEqual({ etat: 'valide', iso: '1999-11-21' });
    expect(analyserSaisie('21/11/0999')).toEqual({ etat: 'inexistante' });
    expect(analyserSaisie('21/11')).toEqual({ etat: 'incomplete' });
    expect(analyserSaisie('  ')).toEqual({ etat: 'vide' });
    expect(isoDeSaisie('31/02/2026')).toBe('');
  });

  it('messages : date inexistante tout de suite, saisie incomplète seulement en quittant le champ', () => {
    expect(messageSaisie('31/02/2026', false)).toBe('La date « 31/02/2026 » n’existe pas.');
    expect(messageSaisie('21/11/1999', false)).toBeUndefined();
    expect(messageSaisie('21/11/0999', false)).toBe('Saisissez une année à quatre chiffres (ex. 21/11/2026).');
    expect(messageSaisie('21/11', false)).toBeUndefined();
    expect(messageSaisie('21/11', true)).toBe('Saisissez la date au format jj/mm/aaaa (ex. 21/11/2026).');
    expect(messageSaisie('', true)).toBeUndefined();
  });
});

describe('ChampDate', () => {
  it('affiche la date ISO en jj/mm/aaaa dans un champ texte libellé, sans erreur', () => {
    render(<Test />);
    expect(champ().type).toBe('text');
    expect(champ().value).toBe('21/11/2026');
    expect(champ().placeholder).toBe('jj/mm/aaaa');
    expect(champ().getAttribute('aria-invalid')).toBeNull();
  });

  it('saisie valide : la valeur échangée reste ISO', () => {
    render(<Test />);
    saisir('05122026');
    expect(champ().value).toBe('05/12/2026');
    expect(valeur()).toBe('2026-12-05');
    saisir('2027-01-15');
    expect(champ().value).toBe('15/01/2027');
    expect(valeur()).toBe('2027-01-15');
  });

  it('saisie invalide : message sous le champ, valeur vidée (jamais une autre date que celle affichée)', () => {
    render(<Test />);
    saisir('31/02/2026');
    expect(champ().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByTestId('champ-erreur').textContent).toBe('La date « 31/02/2026 » n’existe pas.');
    expect(valeur()).toBe('');
    expect(champ().value).toBe('31/02/2026');
  });

  it('29 février : accepté une année bissextile, refusé sinon', () => {
    render(<Test />);
    saisir('29/02/2028');
    expect(valeur()).toBe('2028-02-29');
    expect(champ().getAttribute('aria-invalid')).toBeNull();
    saisir('29/02/2027');
    expect(valeur()).toBe('');
    expect(screen.getByTestId('champ-erreur').textContent).toContain('n’existe pas');
  });

  it('saisie incomplète : signalée en quittant le champ ; date courte complétée (1/5/2026 → 01/05/2026)', () => {
    render(<Test />);
    saisir('21/11');
    expect(screen.queryByTestId('champ-erreur')).toBeNull();
    fireEvent.blur(champ());
    expect(screen.getByTestId('champ-erreur').textContent).toContain('jj/mm/aaaa');
    saisir('1/5/2026');
    fireEvent.blur(champ());
    expect(champ().value).toBe('01/05/2026');
    expect(valeur()).toBe('2026-05-01');
  });

  it('valide min et max au fil de la saisie', () => {
    render(<Test min="2026-11-01" max="2026-12-31" />);
    saisir('15/10/2026');
    expect(champ().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('La date doit être le 01/11/2026 ou après.')).toBeTruthy();
    saisir('02/01/2027');
    expect(screen.getByText('La date doit être le 31/12/2026 ou avant.')).toBeTruthy();
    saisir('01/12/2026');
    expect(champ().getAttribute('aria-invalid')).toBeNull();
  });

  it('suit une valeur changée de l’extérieur', () => {
    function Externe() {
      const [v, setV] = useState('2026-11-21');
      return (
        <>
          <ChampDate libelle="Échéance" valeur={v} onChange={setV} />
          <button type="button" onClick={() => setV('2026-03-04')}>
            Changer
          </button>
        </>
      );
    }
    render(<Externe />);
    fireEvent.click(screen.getByText('Changer'));
    expect(champ().value).toBe('04/03/2026');
  });

  it('calendrier au clavier : Alt + flèche bas ouvre, flèches et pages déplacent, Entrée choisit, Échap ferme', () => {
    render(<Test />);
    fireEvent.keyDown(champ(), { key: 'ArrowDown', altKey: true });
    const panneau = screen.getByRole('dialog');
    expect(within(panneau).getByRole('heading').textContent).toBe('novembre 2026');
    const focus = () => document.activeElement as HTMLElement;
    expect(focus().getAttribute('data-date')).toBe('2026-11-21');
    expect(focus().getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(focus(), { key: 'ArrowRight' });
    expect(focus().getAttribute('data-date')).toBe('2026-11-22');
    fireEvent.keyDown(focus(), { key: 'ArrowDown' });
    expect(focus().getAttribute('data-date')).toBe('2026-11-29');
    fireEvent.keyDown(focus(), { key: 'PageDown' });
    expect(focus().getAttribute('data-date')).toBe('2026-12-29');
    expect(within(screen.getByRole('dialog')).getByRole('heading').textContent).toBe('décembre 2026');
    fireEvent.keyDown(focus(), { key: 'Enter' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(champ().value).toBe('29/12/2026');
    expect(valeur()).toBe('2026-12-29');

    fireEvent.click(screen.getByTestId('champ-calendrier'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(valeur()).toBe('2026-12-29');
  });

  it('calendrier : jours hors bornes non choisissables', () => {
    render(<Test min="2026-11-10" max="2026-11-25" />);
    fireEvent.click(screen.getByTestId('champ-calendrier'));
    const neuf = screen.getByRole('dialog').querySelector<HTMLElement>('[data-date="2026-11-09"]');
    expect(neuf?.getAttribute('aria-disabled')).toBe('true');
    if (neuf) fireEvent.click(neuf);
    expect(valeur()).toBe('2026-11-21');
    const dix = screen.getByRole('dialog').querySelector<HTMLElement>('[data-date="2026-11-10"]');
    if (dix) fireEvent.click(dix);
    expect(valeur()).toBe('2026-11-10');
  });

  it('variante compacte : libellé accessible, même saisie', () => {
    function Compact() {
      const [v, setV] = useState('');
      return (
        <>
          <ChampDateCompact aria-label="Date de début" valeur={v} onChange={setV} />
          <output data-testid="valeur">{v}</output>
        </>
      );
    }
    render(<Compact />);
    const c = screen.getByLabelText('Date de début') as HTMLInputElement;
    fireEvent.change(c, { target: { value: '01012027' } });
    expect(c.value).toBe('01/01/2027');
    expect(valeur()).toBe('2027-01-01');
  });
});
