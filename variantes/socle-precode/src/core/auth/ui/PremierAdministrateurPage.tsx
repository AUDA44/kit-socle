import { useState, type FormEvent } from 'react';
import { EcranAccueil } from '@core/app/EcranAccueil';
import { Banner, Button, Champ } from '@core/ui';
import {
  erreursPremierAdministrateur,
  LONGUEUR_MIN_MOT_DE_PASSE,
  normaliserLogin,
  type ErreursPremierAdministrateur,
  type SaisiePremierAdministrateur,
} from '../domain/comptes';
import { NOM_APPLICATION } from '@core/app/marque';
import { SOURCE_DISTANTE } from '@core/app/demarrage/acces';

export interface PremierAdministrateurPageProps {
  dossier: string;
  onCreer: (saisie: SaisiePremierAdministrateur) => Promise<void>;
  onChangerDossier: () => void;
}

/** Premier lancement sur un dossier sans compte : création de l'administrateur (SECURITY_BACKUP §Comptes). */
export function PremierAdministrateurPage({ dossier, onCreer, onChangerDossier }: PremierAdministrateurPageProps) {
  const [saisie, setSaisie] = useState<SaisiePremierAdministrateur>({ nom: '', login: '', motDePasse: '', confirmation: '' });
  const [erreurs, setErreurs] = useState<ErreursPremierAdministrateur>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const champ = (cle: keyof SaisiePremierAdministrateur) => (e: { target: { value: string } }) =>
    setSaisie((s) => ({ ...s, [cle]: e.target.value }));

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const trouvees = erreursPremierAdministrateur(saisie);
    setErreurs(trouvees);
    setErreur(null);
    if (Object.keys(trouvees).length > 0) return;
    setOccupe(true);
    try {
      await onCreer({ ...saisie, login: normaliserLogin(saisie.login), nom: saisie.nom.trim() });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err));
      setOccupe(false);
    }
  };

  return (
    <EcranAccueil
      titre="Premier administrateur"
      sousTitre={SOURCE_DISTANTE ?? `Dossier : ${dossier}`}
      data-testid="page-premier-administrateur"
    >
      <p className="m-0 text-[14px] leading-relaxed text-ink-2">
        Aucun compte n’existe encore dans ce dossier. Créez le compte administrateur : il pourra ensuite créer les comptes de l’équipe et
        leur attribuer un rôle par projet.
      </p>
      <p className="m-0 text-[13px] leading-relaxed text-muted">
        Un second compte administrateur de secours, admin.reel, sera créé en même temps. Son mot de passe temporaire aléatoire sera affiché
        une seule fois : conservez-le avant d’accéder à {NOM_APPLICATION}.
      </p>
      <form className="flex flex-col gap-[18px]" onSubmit={(e) => void soumettre(e)} noValidate>
        <Champ
          libelle="Nom"
          placeholder="Prénom Nom"
          autoComplete="name"
          value={saisie.nom}
          onChange={champ('nom')}
          erreur={erreurs.nom}
          data-testid="champ-admin-nom"
        />
        <Champ
          libelle="Identifiant"
          placeholder="prenom.nom"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={saisie.login}
          onChange={champ('login')}
          onBlur={() => setSaisie((s) => ({ ...s, login: normaliserLogin(s.login) }))}
          erreur={erreurs.login}
          data-testid="champ-admin-identifiant"
        />
        <Champ
          libelle="Mot de passe"
          type="password"
          autoComplete="new-password"
          value={saisie.motDePasse}
          onChange={champ('motDePasse')}
          erreur={erreurs.motDePasse}
          aide={`${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins, avec au moins une lettre et un chiffre.`}
          data-testid="champ-admin-mot-de-passe"
        />
        <Champ
          libelle="Confirmer le mot de passe"
          type="password"
          autoComplete="new-password"
          value={saisie.confirmation}
          onChange={champ('confirmation')}
          erreur={erreurs.confirmation}
          data-testid="champ-admin-confirmation"
        />
        {erreur && (
          <Banner ton="danger" titre="Compte non créé" data-testid="erreur-premier-administrateur">
            {erreur}
          </Banner>
        )}
        <Button type="submit" variante="primaire" className="w-full" disabled={occupe} data-testid="creer-administrateur">
          {occupe ? 'Création du compte…' : 'Créer le compte administrateur'}
        </Button>
      </form>
      {SOURCE_DISTANTE ? null : (
        <Button variante="fantome" className="w-full" onClick={onChangerDossier} disabled={occupe}>
          Choisir un autre dossier
        </Button>
      )}
    </EcranAccueil>
  );
}
