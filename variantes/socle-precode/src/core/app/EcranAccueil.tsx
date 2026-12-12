import type { ReactNode } from 'react';
import { useTheme } from './ThemeProvider';
import { Icon } from '@core/ui';
import { ACCROCHE_APPLICATION, NOM_APPLICATION, SOUS_TITRE_APPLICATION } from '@core/app/marque';
import { SOURCE_DISTANTE } from '@core/app/demarrage/acces';

/** Atouts affichés selon la variante d'hébergement (V1 : aucune source distante ; V2 : serveur ; V3 : Supabase). */
const ATOUTS_VARIANTE: Readonly<Record<string, readonly string[]>> = {
  V1: [
    'Aucun serveur : l’application s’ouvre depuis le dossier partagé.',
    'Données en fichiers JSON lisibles, sauvegardées avant chaque écriture.',
  ],
  Serveur: ['Données sur le serveur de l’entreprise, droits vérifiés à chaque requête.', 'Base sauvegardée chaque jour.'],
  Supabase: ['Données dans Supabase, droits vérifiés par la base elle-même.', 'Accessible avec un compte, où que vous soyez.'],
};
const ATOUTS = [
  ...(SOURCE_DISTANTE === null
    ? ATOUTS_VARIANTE.V1!
    : SOURCE_DISTANTE === 'Supabase'
      ? ATOUTS_VARIANTE.Supabase!
      : ATOUTS_VARIANTE.Serveur!),
  'Import et export de vos fichiers Excel.',
];

export interface EcranAccueilProps {
  titre: ReactNode;
  sousTitre?: ReactNode;
  children: ReactNode;
  'data-testid'?: string;
}

/** Mise en page hors coquille (maquette Connexion.dc.html) : panneau de marque à gauche, contenu à droite. */
export function EcranAccueil({ titre, sousTitre, children, ...reste }: EcranAccueilProps) {
  const { theme, basculerTheme, modeImpose } = useTheme();
  return (
    <div className="flex min-h-screen flex-wrap bg-bg" data-testid={reste['data-testid']}>
      <section className="relative flex flex-[1_1_480px] flex-col justify-center gap-7 overflow-hidden bg-side p-6 text-side-ink sm:p-14">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-[20px] font-bold text-accent-ink"
          >
            {NOM_APPLICATION.charAt(0)}
          </div>
          <div className="flex flex-col">
            <span className="text-[20px] font-semibold text-side-ink-strong">{NOM_APPLICATION}</span>
            <span className="text-[13px] text-side-sub">{SOUS_TITRE_APPLICATION}</span>
          </div>
        </div>
        <p className="m-0 max-w-[460px] text-[clamp(24px,8vw,34px)] font-semibold leading-tight tracking-[-0.02em] text-side-ink-strong [overflow-wrap:anywhere]">
          {ACCROCHE_APPLICATION}
        </p>
        <ul className="m-0 flex max-w-[440px] list-none flex-col gap-3.5 p-0 text-[14px]">
          {ATOUTS.map((a) => (
            <li key={a} className="flex gap-2.5">
              <span aria-hidden="true" className="mt-1.5 h-2 w-2 flex-none rounded-full bg-side-ok" />
              {a}
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="absolute -right-10 bottom-10 flex flex-col gap-2.5 opacity-55">
          <div className="h-4 w-[220px] rounded-md bg-st-encours" />
          <div className="ml-[60px] h-4 w-[150px] rounded-md bg-st-termine" />
          <div className="ml-[30px] h-4 w-[190px] rounded-md bg-st-avenir" />
          <div className="ml-[110px] h-4 w-[120px] rounded-md bg-st-planifie" />
        </div>
      </section>

      <section className="flex flex-[1_1_480px] items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-[400px] animate-rise flex-col gap-[18px]">
          <div className="flex items-start gap-3">
            <div className="flex flex-1 flex-col gap-1.5">
              <h1 className="m-0 text-[24px] font-semibold" data-testid="titre-accueil">
                {titre}
              </h1>
              {sousTitre && <span className="text-muted">{sousTitre}</span>}
            </div>
            {!modeImpose && (
              <button
                type="button"
                onClick={basculerTheme}
                aria-label={theme === 'sombre' ? 'Passer au thème clair' : 'Passer au thème sombre'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-ctl text-muted hover:bg-surface-hover hover:text-ink"
                data-testid="bascule-theme"
              >
                <Icon nom={theme === 'sombre' ? 'soleil' : 'lune'} taille={18} />
              </button>
            )}
          </div>
          {children}
        </div>
      </section>
    </div>
  );
}
