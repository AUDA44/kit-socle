import { useEffect } from 'react';
import { useTheme } from '@core/app/ThemeProvider';
import { recordsDe, useApp } from '@core/store';
import { apparenceDepuisDocuments } from '../domain/apparence';

/**
 * Applique l'apparence enregistrée par l'administrateur dès que les données sont chargées ou qu'un autre poste la
 * modifie, et la garde sur ce poste pour le prochain affichage (pas de flash au démarrage). Ne rend rien.
 */
export function SynchroApparence(): null {
  const documents = useApp((etat) => recordsDe(etat, 'parametres'));
  const { definirApparence } = useTheme();
  useEffect(() => {
    if (documents.length > 0) definirApparence(apparenceDepuisDocuments(documents));
  }, [documents, definirApparence]);
  return null;
}
