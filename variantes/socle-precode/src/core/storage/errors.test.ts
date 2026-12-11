import { describe, expect, it } from 'vitest';
import { NOM_APPLICATION } from '@core/app/marque';
import {
  analyserJson,
  ConflitVersionError,
  dureeLisible,
  ErreurStockage,
  FichierInvalideError,
  ligneDePosition,
  ligneErreurJson,
  PermissionRefuseeError,
  TypeEntreeError,
  VerrouOccupeError,
} from './errors';

describe('erreurs de stockage', () => {
  it('durées lisibles', () => {
    expect(dureeLisible(-5)).toBe('0 s');
    expect(dureeLisible(35_000)).toBe('35 s');
    expect(dureeLisible(4 * 60_000)).toBe('4 min');
    expect(dureeLisible(120 * 60_000)).toBe('2 h');
    expect(dureeLisible(125 * 60_000)).toBe('2 h 05');
  });

  it('verrou occupé : qui et depuis quand', () => {
    const maintenant = Date.parse('2026-10-19T10:04:00Z');
    const e = new VerrouOccupeError('clients.json', 'Hugo M.', '2026-10-19T10:00:00Z', maintenant);
    expect(e.message).toBe('clients.json est verrouillé par Hugo M. depuis 4 min. Réessayez dans quelques secondes.');
    expect(e).toBeInstanceOf(ErreurStockage);
    expect(e.name).toBe('VerrouOccupeError');
    expect(new VerrouOccupeError('a.json', 'X', 'pas une date').message).toBe(
      'a.json est verrouillé par X. Réessayez dans quelques secondes.',
    );
  });

  it('fichier invalide : ligne et nombre de problèmes', () => {
    const e = new FichierInvalideError('tickets.json', ['« ANO-031 » › statut : texte attendu', 'autre'], 12);
    expect(e.message).toContain('tickets.json est illisible (ligne 12) : « ANO-031 » › statut : texte attendu');
    expect(e.message).toContain('(et 1 autre(s) problème(s))');
    expect(e.message).toContain('n’a pas été modifié');
  });

  it('conflit de version, permission refusée, type d’entrée', () => {
    expect(new ConflitVersionError('tickets.json', 4, 5).message).toContain('version 5 au lieu de 4');
    expect(new PermissionRefuseeError().message).toContain(`Accès refusé au dossier ${NOM_APPLICATION}`);
    expect(new PermissionRefuseeError('a.json').message).toContain('Accès refusé à a.json');
    expect(new TypeEntreeError('d', 'file').message).toBe('« d » est un dossier alors qu’un fichier est attendu.');
    expect(new TypeEntreeError('f', 'dir').message).toBe('« f » est un fichier alors qu’un dossier est attendu.');
  });

  it('numéro de ligne d’une erreur JSON', () => {
    expect(ligneDePosition('a\nb\nc', 4)).toBe(3);
    expect(ligneErreurJson('', new SyntaxError('Unexpected token } in JSON at position 3'))).toBe(1);
    expect(ligneErreurJson('{\n\n x', new SyntaxError('Unexpected token x in JSON at position 4'))).toBe(3);
    expect(ligneErreurJson('', new SyntaxError("Expected ',' (line 7 column 2)"))).toBe(7);
    expect(ligneErreurJson('{\n', new SyntaxError('Unexpected end of JSON input'))).toBe(2);
    expect(
      ligneErreurJson('{\n  "a": 1,\n  "b": ,\n}', new SyntaxError('Unexpected token \',\', ..."1,\n  "b": ,\n}" is not valid JSON')),
    ).toBe(3);
    expect(ligneErreurJson('{"a": b}', new SyntaxError('Unexpected token \'b\', "{"a": b}" is not valid JSON'))).toBe(1);
    expect(ligneErreurJson('', 'rien')).toBeNull();
  });

  it('analyserJson lève FichierInvalideError avec la ligne', () => {
    expect(analyserJson('{"a": 1}', 'a.json')).toEqual({ a: 1 });
    const texte = '{\n  "a": 1,\n  "b": ,\n}';
    try {
      analyserJson(texte, 'tickets.json');
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(FichierInvalideError);
      expect((e as FichierInvalideError).ligne).toBe(3);
      expect((e as FichierInvalideError).fichier).toBe('tickets.json');
    }
  });
});
