import { useEffect, useRef, useState, type FormEvent } from 'react';
import { EcranAccueil } from '@core/app/EcranAccueil';
import type { Role } from '@core/domain/types';
import { Banner, Button, Champ, Icon } from '@core/ui';
import { LIBELLES_ROLES } from '../domain/comptes';
import { messageAttente } from '../domain/tentatives';
import { NOM_APPLICATION } from '@core/app/marque';
import { SOURCE_DISTANTE } from '@core/app/demarrage/acces';
import { MentionInformation } from '@core/conformite/ui/MentionInformation';

export type ResultatConnexion = { ok: true } | { ok: false; message: string; bloqueJusqua: number | null };

export interface CompteDemoAffiche {
  login: string;
  nom: string;
  role: Role;
}

export interface ConnexionPageProps {
  /** Nom du projet affiché sous le titre (premier projet actif), `null` si aucun. */
  projet: string | null;
  /** Nom du dossier de l’application ouvert. */
  dossier: string;
  onChangerDossier: () => void;
  onConnecter: (login: string, motDePasse: string, resterConnecte: boolean) => Promise<ResultatConnexion>;
  /** Attente en cours après 5 échecs (instant de fin, ms). */
  bloqueJusqua: number | null;
  /** Démonstration : comptes proposés et reconnexion directe en « Admin Démo ». */
  demo?: {
    comptes: readonly CompteDemoAffiche[];
    motDePasse: string;
    motDePasseAdmin: string;
    onReconnecter: () => void;
  };
  horloge?: () => number;
}

/** Écran de connexion (hors coquille), d'après Connexion.dc.html. */
export function ConnexionPage({
  projet,
  dossier,
  onChangerDossier,
  onConnecter,
  bloqueJusqua: bloqueInitial,
  demo,
  horloge = Date.now,
}: ConnexionPageProps) {
  const [login, setLogin] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [rester, setRester] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [bloqueJusqua, setBloqueJusqua] = useState<number | null>(bloqueInitial);
  const [maintenant, setMaintenant] = useState(horloge);
  const [aide, setAide] = useState(false);
  const refMotDePasse = useRef<HTMLInputElement>(null);

  const restant = bloqueJusqua === null ? 0 : Math.max(0, bloqueJusqua - maintenant);
  const bloque = restant > 0;

  useEffect(() => {
    if (bloqueJusqua === null) return;
    const minuterie = setInterval(() => {
      const t = horloge();
      setMaintenant(t);
      if (t >= bloqueJusqua) {
        setBloqueJusqua(null);
        setErreur(null);
      }
    }, 250);
    return () => clearInterval(minuterie);
  }, [bloqueJusqua, horloge]);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (occupe || bloque) return;
    if (!login.trim() || !motDePasse) {
      setErreur('Saisissez votre identifiant et votre mot de passe.');
      return;
    }
    setOccupe(true);
    setErreur(null);
    try {
      const r = await onConnecter(login, motDePasse, rester);
      if (!r.ok) {
        setErreur(r.message);
        setMotDePasse('');
        setBloqueJusqua(r.bloqueJusqua);
        setMaintenant(horloge());
        refMotDePasse.current?.focus();
      }
    } finally {
      setOccupe(false);
    }
  };

  return (
    <EcranAccueil titre="Connexion" sousTitre={projet ? `Projet : ${projet}` : undefined} data-testid="page-connexion">
      <form className="flex flex-col gap-[18px]" onSubmit={(e) => void soumettre(e)} noValidate>
        {demo ? (
          <Banner
            ton="demo"
            titre="Démonstration : un compte par rôle"
            data-testid="comptes-demo"
            actions={
              <Button taille="sm" variante="primaire" onClick={demo.onReconnecter} data-testid="reconnecter-admin-demo">
                Se reconnecter en Admin Démo
              </Button>
            }
          >
            <span className="mt-1 flex flex-col gap-0.5">
              {demo.comptes.map((c) => (
                <span key={c.login}>
                  <span className="font-mono">{c.login}</span> · {LIBELLES_ROLES[c.role]}
                </span>
              ))}
              <span>
                Mot de passe des autres comptes : <span className="font-mono">{demo.motDePasse}</span>
              </span>
              <span>
                Mot de passe de <span className="font-mono">admin.demo</span> : <span className="font-mono">{demo.motDePasseAdmin}</span>
              </span>
            </span>
          </Banner>
        ) : SOURCE_DISTANTE ? null : (
          <div
            className="flex items-center gap-2.5 rounded-xl border border-success-line bg-success-bg p-3 text-[13px] text-success"
            data-testid="dossier-autorise"
          >
            <Icon nom="dossier" taille={18} epaisseur={2} />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="font-semibold">Dossier de données autorisé</b>
              <span className="truncate font-mono text-[12px]">{dossier}</span>
            </span>
            <Button taille="sm" onClick={onChangerDossier} data-testid="changer-dossier">
              Changer
            </Button>
          </div>
        )}
        <Champ
          libelle="Identifiant"
          placeholder="prenom.nom"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          data-testid="champ-identifiant"
        />
        <Champ
          ref={refMotDePasse}
          libelle="Mot de passe"
          type="password"
          placeholder="Votre mot de passe"
          autoComplete="current-password"
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          data-testid="champ-mot-de-passe"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-[18px] w-[18px] accent-accent"
              checked={rester}
              onChange={(e) => setRester(e.target.checked)}
              data-testid="rester-connecte"
            />
            Rester connecté 72 h
          </label>
          <button
            type="button"
            className="text-accent underline-offset-2 hover:underline"
            aria-expanded={aide}
            onClick={() => setAide((a) => !a)}
            data-testid="mot-de-passe-oublie"
          >
            Mot de passe oublié ?
          </button>
        </div>
        {!demo && (
          <p className="-mt-3 m-0 text-[12px] leading-relaxed text-muted" data-testid="aide-rester-connecte">
            Me reconnecter automatiquement sur ce poste pendant 72 h à partir de la connexion, sans prolongation automatique. Ne cochez pas
            cette case sur un poste partagé. Le navigateur peut demander à nouveau l’accès au dossier.
          </p>
        )}
        {aide && (
          <Banner ton="info" titre="Mot de passe oublié" data-testid="aide-mot-de-passe">
            Demandez à un administrateur de {NOM_APPLICATION} de réinitialiser votre mot de passe : il vous communiquera un mot de passe
            temporaire, à changer à la connexion suivante.
          </Banner>
        )}
        {(erreur || bloque) && (
          <Banner ton="danger" titre={bloque ? messageAttente(restant) : (erreur ?? '')} data-testid="erreur-connexion" />
        )}
        <Button type="submit" variante="primaire" className="w-full" disabled={occupe || bloque} data-testid="bouton-connexion">
          {occupe ? 'Vérification…' : 'Se connecter'}
        </Button>
        <p className="m-0 text-[12px] leading-relaxed text-muted">
          Les mots de passe sont stockés hachés (PBKDF2) dans <span className="font-mono">_admin/users.json</span>. L’accès aux données
          reste contrôlé par les droits du dossier partagé. Navigateurs : Edge ou Chrome.
        </p>
        <MentionInformation />
      </form>
    </EcranAccueil>
  );
}
