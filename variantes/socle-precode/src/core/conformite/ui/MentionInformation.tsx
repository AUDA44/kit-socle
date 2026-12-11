import { CONFORMITE, type ConfigConformite } from '../config';

/**
 * Mention d'information RGPD (articles 13 et 14) affichée sous le formulaire de connexion : pourquoi les données
 * sont traitées, lesquelles, combien de temps, et qui contacter. Rien n'est affiché si l'application ne traite
 * aucune donnée personnelle (`personnes: "aucune"` dans src/conformite.json).
 */
export function MentionInformation({ config = CONFORMITE }: { config?: ConfigConformite }) {
  const { donneesPersonnelles: d, conservation, contacts } = config;
  if (d.personnes === 'aucune') return null;
  return (
    <details className="text-[12px] leading-relaxed text-muted" data-testid="mention-information">
      <summary className="cursor-pointer rounded underline underline-offset-2 hover:text-ink">Vos données personnelles</summary>
      <div className="mt-2 flex flex-col gap-1.5">
        <p>
          <strong className="font-medium text-ink">Pourquoi :</strong> {d.finalite}. Base légale : {d.baseLegale}.
        </p>
        <p>
          <strong className="font-medium text-ink">Quelles données :</strong> {d.categories.join(' ; ')}.
        </p>
        <p>
          <strong className="font-medium text-ink">Combien de temps :</strong> journal des actions {conservation.journalMois} mois ; compte
          désactivé signalé à l’administrateur pour suppression après {conservation.comptesInactifsMois} mois sans connexion.
        </p>
        <p>
          <strong className="font-medium text-ink">Vos droits :</strong> accès, rectification, effacement et opposition auprès de{' '}
          {contacts.responsableTraitement} ; délégué à la protection des données : {contacts.dpo}. Vous pouvez aussi saisir la CNIL.
        </p>
      </div>
    </details>
  );
}
