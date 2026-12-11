/**
 * Formats de nombre des exports Excel. Un code de format s'écrit toujours avec les séparateurs anglais
 * (virgule des milliers, point décimal) : Excel et LibreOffice les affichent ensuite selon la langue du poste
 * (en français : `12 500,50 €`). Écrit « à la française » (`# ##0,00`), le code serait lu « sans décimale ».
 */
export const FORMAT_EUROS_EXCEL = '#,##0.00 "€"';
export const FORMAT_DATE_EXCEL = 'dd/mm/yyyy';
