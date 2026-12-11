/** Décor d'arrière-plan du thème actif (halos du thème Glassy). Fixe, derrière le contenu, ignoré par les lecteurs d'écran. */
export function DecorTheme({ decor }: { decor: 'aucun' | 'halos' }) {
  if (decor !== 'halos') return null;
  return (
    <div className="decor-halos" aria-hidden="true" data-testid="decor-halos">
      <span />
      <span />
      <span />
    </div>
  );
}
