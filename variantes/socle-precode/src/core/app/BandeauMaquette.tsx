import { Banner } from '@core/ui';

/** Rappel affiché sur chaque écran tant que l'application est une maquette (cadrage express). */
export function BandeauMaquette() {
  return (
    <Banner ton="info" titre="Maquette" data-testid="bandeau-maquette">
      Écrans et données de démonstration : les règles métier ne sont pas encore codées. Dites ce qui convient et ce qui manque ; la
      construction partira de cette maquette.
    </Banner>
  );
}
