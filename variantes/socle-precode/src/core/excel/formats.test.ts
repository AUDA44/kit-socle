import { describe, expect, it } from 'vitest';
import { FORMAT_DATE_EXCEL, FORMAT_EUROS_EXCEL } from './formats';

describe('Formats des exports Excel', () => {
  it('euros : séparateurs anglais du code de format, deux décimales (affiché 12 500,50 € en français)', () => {
    expect(FORMAT_EUROS_EXCEL).toBe('#,##0.00 "€"');
    expect(FORMAT_EUROS_EXCEL).toMatch(/0\.00/);
  });
  it('dates : jour/mois/année', () => {
    expect(FORMAT_DATE_EXCEL).toBe('dd/mm/yyyy');
  });
});
