import { useState } from 'react';
import { EcranAccueil } from '@core/app/EcranAccueil';
import { Page } from '@core/app/Page';
import { cheminParDefaut, formatHash } from '@core/app/router';
import { Banner, Button, Card, classesBouton, EmptyState } from '@core/ui';
import type { FichierComptes } from '../session';
import { NOM_APPLICATION } from '@core/app/marque';

export interface FichierComptesInvalideProps {
  fichier: string;
  cle: FichierComptes;
  erreur: string;
  onRestaurer: () => Promise<void>;
  onChangerDossier: () => void;
}

/** `users.json` ou `projets.json` illisible : on ne l'écrase jamais, on propose la dernière copie valide. */
export function FichierComptesInvalide({ fichier, erreur, onRestaurer, onChangerDossier }: FichierComptesInvalideProps) {
  const [occupe, setOccupe] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  const restaurer = async () => {
    setOccupe(true);
    setEchec(null);
    try {
      await onRestaurer();
    } catch (e) {
      setEchec(e instanceof Error ? e.message : String(e));
      setOccupe(false);
    }
  };
  return (
    <EcranAccueil titre="Fichier illisible" sousTitre={fichier} data-testid="page-comptes-invalides">
      <Banner ton="danger" titre={`Le fichier ${fichier} ne peut pas être lu`}>
        {erreur} Il n’a pas été modifié. La connexion reprendra une fois la dernière copie valide restaurée (le fichier actuel est conservé
        parmi les copies).
      </Banner>
      {echec && (
        <Banner ton="danger" titre="Restauration impossible" data-testid="erreur-restauration-comptes">
          {echec}
        </Banner>
      )}
      <Button variante="primaire" className="w-full" onClick={() => void restaurer()} disabled={occupe} data-testid="restaurer-comptes">
        {occupe ? 'Restauration…' : 'Restaurer la dernière copie valide'}
      </Button>
      <Button variante="fantome" className="w-full" onClick={onChangerDossier} disabled={occupe}>
        Choisir un autre dossier
      </Button>
    </EcranAccueil>
  );
}

export interface AucunProjetProps {
  nom: string;
  onDeconnecter: () => void;
}

/** Compte connecté sans aucun projet actif accessible. */
export function AucunProjet({ nom, onDeconnecter }: AucunProjetProps) {
  return (
    <EcranAccueil titre="Aucun projet" sousTitre={nom} data-testid="page-aucun-projet">
      <Banner ton="info" titre="Aucun projet ne vous est encore ouvert">
        Demandez à un administrateur de {NOM_APPLICATION} de vous attribuer un rôle sur un projet actif.
      </Banner>
      <Button variante="secondaire" icone="deconnexion" className="w-full" onClick={onDeconnecter} data-testid="deconnexion">
        Se déconnecter
      </Button>
    </EcranAccueil>
  );
}

/** Route interdite au rôle courant (lien direct ou favori) : affichée dans la coquille. */
export function AccesRefuse() {
  return (
    <Page titre="Accès refusé" data-testid="page-acces-refuse">
      <Card ordre={1}>
        <EmptyState
          titre="Votre rôle ne donne pas accès à cet écran"
          icone="verrou"
          action={
            <a href={formatHash(cheminParDefaut())} className={classesBouton('primaire')}>
              Revenir au tableau de bord
            </a>
          }
        >
          Demandez à un administrateur de {NOM_APPLICATION} si vous avez besoin de cet écran sur ce projet.
        </EmptyState>
      </Card>
    </Page>
  );
}
