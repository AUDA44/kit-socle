import { EcranAccueil } from '@core/app/EcranAccueil';
import { Banner, Button, Card } from '@core/ui';
import { NOM_APPLICATION } from '@core/app/marque';

export interface CompteSecoursPageProps {
  login: string;
  motDePasseTemporaire: string;
  onContinuer: () => void;
}

/** Affiche une seule fois les identifiants temporaires du compte de secours nouvellement créé. */
export function CompteSecoursPage({ login, motDePasseTemporaire, onContinuer }: CompteSecoursPageProps) {
  return (
    <EcranAccueil titre="Compte administrateur de secours" sousTitre="À conserver avant de continuer" data-testid="page-compte-secours">
      <Banner ton="info" titre="Un compte de secours a été créé">
        Ce compte peut rétablir l’accès administrateur si le compte principal devient indisponible. Son mot de passe temporaire ne sera pas
        réaffiché ; conservez-le dans un gestionnaire sécurisé et transmettez-le uniquement à la personne désignée. Il devra être remplacé à
        la première connexion.
      </Banner>
      <Card ordre={1} className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-muted">Identifiant</p>
        <p className="m-0 break-all font-mono text-[16px] text-ink" data-testid="identifiant-compte-secours">
          {login}
        </p>
        <p className="m-0 text-[13px] text-muted">Mot de passe temporaire — affiché une seule fois</p>
        <p
          className="m-0 break-all rounded-lg border border-line bg-surface-2 p-3 font-mono text-[18px] font-semibold text-ink"
          data-testid="mot-de-passe-compte-secours"
        >
          {motDePasseTemporaire}
        </p>
      </Card>
      <Button variante="primaire" className="w-full" onClick={onContinuer} data-testid="continuer-apres-compte-secours">
        J’ai noté le mot de passe, accéder à {NOM_APPLICATION}
      </Button>
    </EcranAccueil>
  );
}
