import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { cx } from './cx';
import { Icon } from './Icon';
import { useMotionReduite } from './useMotionReduite';

export interface EtapeAssistant {
  cle: string;
  titre: string;
  description?: string;
  contenu: ReactNode;
  /** Renvoie un message d'erreur pour empêcher d'avancer, ou `null` / `undefined` si l'étape est valide. */
  valider?: () => string | null | undefined;
}

export interface AssistantProps {
  /** Libellé accessible de l'assistant. */
  libelle: string;
  etapes: readonly EtapeAssistant[];
  /** Appelé quand la dernière étape est validée. */
  onTerminer: () => void;
  onAnnuler?: () => void;
  libelleTerminer?: string;
  etapeInitiale?: number;
  onEtapeChange?: (index: number) => void;
  className?: string;
  'data-testid'?: string;
}

/**
 * Assistant en plusieurs étapes. Les étapes déjà visitées restent montées (masquées) : revenir en arrière ne perd aucune saisie.
 * Le focus passe sur le titre de l'étape à chaque changement ; une étape invalide affiche son message et bloque la suite.
 */
export function Assistant({
  libelle,
  etapes,
  onTerminer,
  onAnnuler,
  libelleTerminer = 'Terminer',
  etapeInitiale = 0,
  onEtapeChange,
  className,
  ...reste
}: AssistantProps) {
  const id = useId();
  const reduit = useMotionReduite();
  const debut = Math.min(Math.max(0, etapeInitiale), Math.max(0, etapes.length - 1));
  const [courant, setCourant] = useState(debut);
  const [plusLoin, setPlusLoin] = useState(debut);
  const [erreur, setErreur] = useState<string | null>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  const precedent = useRef(courant);

  useEffect(() => {
    if (precedent.current !== courant) {
      precedent.current = courant;
      titre.current?.focus();
    }
  }, [courant]);

  const etape = etapes[courant];
  if (!etape) return null;
  const derniere = courant === etapes.length - 1;
  const idErreur = `${id}-erreur`;

  const aller = (index: number) => {
    setErreur(null);
    setCourant(index);
    setPlusLoin((p) => Math.max(p, index));
    onEtapeChange?.(index);
  };

  const suivant = () => {
    const message = etape.valider?.();
    if (message) {
      setErreur(message);
      return;
    }
    if (derniere) {
      setErreur(null);
      onTerminer();
      return;
    }
    aller(courant + 1);
  };

  return (
    <section aria-label={libelle} className={cx('flex flex-col gap-5', className)} data-testid={reste['data-testid']}>
      <ol aria-label="Étapes" className="m-0 flex list-none flex-wrap items-center gap-x-2 gap-y-2 p-0">
        {etapes.map((e, i) => {
          const faite = i < courant;
          const active = i === courant;
          const pastille = (
            <>
              <span
                aria-hidden="true"
                className={cx(
                  'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-medium',
                  active && 'border-accent bg-accent text-accent-ink',
                  faite && 'border-accent-soft-line bg-accent-soft text-accent-soft-ink',
                  !active && !faite && 'border-line-strong bg-surface text-muted',
                )}
              >
                {faite ? <Icon nom="coche" taille={13} epaisseur={2.4} /> : i + 1}
              </span>
              <span className={cx('text-[13px]', active ? 'font-medium text-ink' : 'text-muted')}>{e.titre}</span>
              {faite && <span className="sr-only">(terminée)</span>}
            </>
          );
          return (
            <li key={e.cle} aria-current={active ? 'step' : undefined} className="flex items-center gap-2">
              {faite ? (
                <button
                  type="button"
                  onClick={() => aller(i)}
                  className="inline-flex items-center gap-2 rounded-ctl bg-transparent p-1 hover:bg-surface-hover"
                >
                  {pastille}
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 p-1">{pastille}</span>
              )}
              {i < etapes.length - 1 && (
                <span aria-hidden="true" className={cx('h-px w-6 sm:w-10', faite ? 'bg-accent' : 'bg-line-strong')} />
              )}
            </li>
          );
        })}
      </ol>

      <div>
        <p className="m-0 text-[12px] text-muted">
          Étape {courant + 1} sur {etapes.length}
        </p>
        <h2
          ref={titre}
          id={`${id}-titre`}
          tabIndex={-1}
          className="m-0 mt-0.5 rounded-sm text-[18px] font-semibold focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-focus"
        >
          {etape.titre}
        </h2>
        {etape.description && <p className="m-0 mt-1 text-[13px] text-muted">{etape.description}</p>}
      </div>

      {etapes.map(
        (e, i) =>
          i <= plusLoin && (
            <div
              key={e.cle}
              role="group"
              aria-labelledby={`${id}-titre`}
              hidden={i !== courant}
              className={cx(i === courant && !reduit && 'animate-fondu')}
              data-etape={e.cle}
            >
              {e.contenu}
            </div>
          ),
      )}

      {erreur && (
        <p id={idErreur} role="alert" className="m-0 rounded-ctl border border-danger-line bg-danger-bg px-3 py-2 text-[13px] text-danger">
          {erreur}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {onAnnuler && (
          <Button variante="fantome" onClick={onAnnuler}>
            Annuler
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button disabled={courant === 0} onClick={() => aller(courant - 1)}>
            Précédent
          </Button>
          <Button variante="primaire" onClick={suivant} aria-describedby={erreur ? idErreur : undefined}>
            {derniere ? libelleTerminer : 'Suivant'}
          </Button>
        </div>
      </div>
    </section>
  );
}
