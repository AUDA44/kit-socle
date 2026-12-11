import {
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { ChampProps } from './Champ';
import { cx } from './cx';
import { Icon } from './Icon';
import { ajouterMois, aujourdhuiLocal, deplacerFocus, grilleMois, libelleJour, libelleMois, NOMS_JOURS } from './logiqueCalendrier';
import { analyserSaisie, estDateReelle, isoDeSaisie, isoVersTexte, masquerSaisie, messagePlage, messageSaisie } from './logiqueSaisieDate';
import { useModal } from './useModal';

export interface ChampDateProps extends Omit<ChampProps, 'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max'> {
  /** Date ISO `AAAA-MM-JJ` ; `''` = vide. */
  valeur: string;
  /** Date ISO de la saisie ; `''` tant qu'elle est vide, incomplète ou inexistante. */
  onChange: (valeur: string) => void;
  /** Bornes ISO `AAAA-MM-JJ`. */
  min?: string;
  max?: string;
  'data-testid'?: string;
}

/**
 * Texte affiché et date ISO émise. Le texte suit la valeur reçue quand elle change de l'extérieur ; une saisie en cours n'est
 * jamais écrasée par l'écho de sa propre valeur.
 */
function useSaisieDate(valeur: string, onChange: (iso: string) => void) {
  const [texte, setTexte] = useState(() => isoVersTexte(valeur));
  const [suivie, setSuivie] = useState(valeur);
  const [quitte, setQuitte] = useState(false);
  // Frappe au milieu du texte : le curseur reste après le même nombre de chiffres une fois le masque appliqué.
  const curseur = useRef<{ champ: HTMLInputElement; chiffres: number } | null>(null);
  useLayoutEffect(() => {
    const c = curseur.current;
    if (!c) return;
    curseur.current = null;
    let i = 0;
    for (let n = 0; i < c.champ.value.length && n < c.chiffres; i += 1) if (/\d/.test(c.champ.value[i] ?? '')) n += 1;
    c.champ.setSelectionRange(i, i);
  });
  if (valeur !== suivie) {
    setSuivie(valeur);
    setTexte(isoVersTexte(valeur));
    setQuitte(false);
  }
  const emettre = (nouveau: string) => {
    setTexte(nouveau);
    const iso = isoDeSaisie(nouveau);
    if (iso !== suivie) {
      setSuivie(iso);
      onChange(iso);
    }
  };
  return {
    texte,
    erreur: messageSaisie(texte, quitte),
    saisir: (e: ChangeEvent<HTMLInputElement>) => {
      const champ = e.target;
      const position = champ.selectionStart ?? champ.value.length;
      if (position < champ.value.length) curseur.current = { champ, chiffres: champ.value.slice(0, position).replace(/\D/g, '').length };
      setQuitte(false);
      emettre(masquerSaisie(e.target.value));
    },
    quitter: () => {
      setQuitte(true);
      const a = analyserSaisie(texte);
      if (a.etat === 'valide') setTexte(isoVersTexte(a.iso));
    },
    choisir: (iso: string) => {
      setQuitte(false);
      emettre(isoVersTexte(iso));
    },
  };
}

interface CalendrierChoixProps {
  valeur: string;
  min?: string | undefined;
  max?: string | undefined;
  onChoisir: (iso: string) => void;
  onFermer: () => void;
  /** Bouton qui ouvre le calendrier : un clic dessus ne compte pas comme un clic à l'extérieur. */
  declencheur: RefObject<HTMLButtonElement>;
  flottant: boolean;
  testId?: string | undefined;
}

/** Jour de départ : la valeur, sinon aujourd'hui, ramené dans les bornes. */
function jourDeDepart(valeur: string, min?: string, max?: string): string {
  let jour = estDateReelle(valeur) ? valeur : aujourdhuiLocal();
  if (min && estDateReelle(min) && jour < min) jour = min;
  if (max && estDateReelle(max) && jour > max) jour = max;
  return jour;
}

/**
 * Calendrier en fenêtre (modèle « date picker dialog » de l'APG) : flèches (jour, semaine), Début/Fin (semaine), Page
 * précédente/suivante (mois), Entrée ou Espace choisit, Échap ferme ; le focus revient au bouton du champ.
 */
function CalendrierChoix({ valeur, min, max, onChoisir, onFermer, declencheur, flottant, testId }: CalendrierChoixProps) {
  const panneau = useRef<HTMLDivElement>(null);
  const idTitre = useId();
  const [focus, setFocus] = useState(() => jourDeDepart(valeur, min, max));
  const semaines = useMemo(() => grilleMois(focus), [focus]);
  const horsBornes = (iso: string) => (min !== undefined && iso < min) || (max !== undefined && iso > max);
  useModal(panneau, true, onFermer);

  useEffect(() => {
    panneau.current?.querySelector<HTMLElement>('[data-jour-focus="true"]')?.focus();
  }, [focus]);

  useEffect(() => {
    const surClic = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (!panneau.current?.contains(cible) && !declencheur.current?.contains(cible)) onFermer();
    };
    document.addEventListener('mousedown', surClic);
    return () => document.removeEventListener('mousedown', surClic);
  }, [onFermer, declencheur]);

  const surTouche = (e: KeyboardEvent<HTMLTableCellElement>, iso: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!horsBornes(iso)) onChoisir(iso);
      return;
    }
    const cible = deplacerFocus(iso, e.key);
    if (cible) {
      e.preventDefault();
      setFocus(cible);
    }
  };

  const bouton =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus';

  return (
    <div
      ref={panneau}
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitre}
      className={cx(
        'surface surface-flottante z-40 flex w-[18.5rem] flex-col gap-2 rounded-xl border border-line p-3 text-[13px] font-normal text-ink shadow-pop',
        flottant ? 'absolute left-0 top-full mt-1 max-w-[calc(100vw-2rem)]' : 'mt-1 max-w-full',
      )}
      data-testid={testId ? `${testId}-calendrier-panneau` : 'calendrier-panneau'}
    >
      <div className="flex items-center gap-1">
        <button type="button" className={bouton} aria-label="Mois précédent" onClick={() => setFocus(ajouterMois(focus, -1))}>
          <Icon nom="chevron-gauche" taille={16} />
        </button>
        <h2 id={idTitre} aria-live="polite" className="m-0 flex-1 text-center text-[14px] font-semibold first-letter:uppercase">
          {libelleMois(focus)}
        </h2>
        <button type="button" className={bouton} aria-label="Mois suivant" onClick={() => setFocus(ajouterMois(focus, 1))}>
          <Icon nom="chevron-droite" taille={16} />
        </button>
      </div>
      <table role="grid" aria-labelledby={idTitre} className="w-full border-collapse text-center text-[13px]">
        <thead>
          <tr>
            {NOMS_JOURS.map((nom) => (
              <th key={nom} scope="col" abbr={nom} className="pb-1 text-[11px] font-medium capitalize text-muted">
                {nom.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semaines.map((s) => (
            <tr key={s.lundi}>
              {s.jours.map((j) => {
                const choisi = j.date === valeur;
                const desactive = horsBornes(j.date);
                return (
                  <td
                    key={j.date}
                    tabIndex={j.date === focus ? 0 : -1}
                    aria-selected={choisi}
                    aria-disabled={desactive || undefined}
                    aria-label={libelleJour(j.date)}
                    data-jour-focus={j.date === focus}
                    data-date={j.date}
                    onClick={() => !desactive && onChoisir(j.date)}
                    onKeyDown={(e) => surTouche(e, j.date)}
                    className={cx(
                      'h-8 cursor-pointer rounded-lg tabular-nums outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
                      choisi ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-surface-hover',
                      !choisi && (j.dansMois ? 'text-ink' : 'text-muted'),
                      desactive && 'cursor-not-allowed line-through opacity-50',
                    )}
                  >
                    {j.jour}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 text-[11px] text-muted">Flèches : jour et semaine · Pages : mois · Entrée : choisir · Échap : fermer</p>
    </div>
  );
}

interface SaisieDateProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'type'
> {
  valeur: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  /** Classes du champ texte (style du conteneur : `ChampDate` ou barre de filtres). */
  classeChamp: string;
  /** Calendrier au-dessus du contenu (barre de filtres) plutôt que dans le flux, sous le champ. */
  flottant?: boolean;
  /** Ajoutée à la description du champ (`aria-describedby`). */
  description?: string | undefined;
  enErreur?: boolean;
  /** Rendu sous la saisie (message d'erreur, aide) avec le texte d'erreur de saisie. */
  apres?: (erreurSaisie: string | undefined) => ReactNode;
  'data-testid'?: string;
}

/** Saisie `jj/mm/aaaa` et bouton du calendrier, partagés par `ChampDate` et `ChampDateCompact`. */
const SaisieDate = forwardRef<HTMLInputElement, SaisieDateProps>(function SaisieDate(
  {
    valeur,
    onChange,
    min,
    max,
    classeChamp,
    flottant = false,
    description,
    enErreur,
    apres,
    disabled,
    readOnly,
    onBlur,
    onKeyDown,
    ...reste
  },
  ref,
) {
  const saisie = useSaisieDate(valeur, onChange);
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const idFormat = useId();
  const testId = reste['data-testid'];
  const erreurSaisie = saisie.erreur;
  return (
    <>
      <div className={cx('relative', flottant && 'inline-flex')}>
        <input
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="jj/mm/aaaa"
          value={saisie.texte}
          onChange={saisie.saisir}
          onBlur={(e) => {
            saisie.quitter();
            onBlur?.(e);
          }}
          onKeyDown={(e) => {
            if (e.altKey && e.key === 'ArrowDown' && !disabled && !readOnly) {
              e.preventDefault();
              setOuvert(true);
            }
            onKeyDown?.(e);
          }}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={enErreur || erreurSaisie ? true : undefined}
          aria-describedby={[description, idFormat].filter(Boolean).join(' ')}
          className={classeChamp}
          {...reste}
        />
        <span id={idFormat} className="sr-only">
          Format jj/mm/aaaa ; Alt + flèche bas ouvre le calendrier.
        </span>
        <button
          ref={bouton}
          type="button"
          onClick={() => setOuvert((o) => !o)}
          disabled={disabled || readOnly}
          aria-label="Choisir la date dans le calendrier"
          aria-haspopup="dialog"
          aria-expanded={ouvert}
          title="Choisir dans le calendrier"
          className={cx(
            'absolute right-1 top-1/2 inline-flex -translate-y-1/2 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-hover hover:text-ink disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus',
            flottant ? 'h-7 w-7' : 'h-9 w-9',
          )}
          data-testid={testId ? `${testId}-calendrier` : undefined}
        >
          <Icon nom="calendrier" taille={flottant ? 15 : 18} />
        </button>
        {ouvert && flottant && (
          <CalendrierChoix
            valeur={valeur}
            min={min}
            max={max}
            onChoisir={(iso) => {
              saisie.choisir(iso);
              setOuvert(false);
            }}
            onFermer={() => setOuvert(false)}
            declencheur={bouton}
            flottant
            testId={testId}
          />
        )}
      </div>
      {ouvert && !flottant && (
        <CalendrierChoix
          valeur={valeur}
          min={min}
          max={max}
          onChoisir={(iso) => {
            saisie.choisir(iso);
            setOuvert(false);
          }}
          onFermer={() => setOuvert(false)}
          declencheur={bouton}
          flottant={false}
          testId={testId}
        />
      )}
      {apres?.(erreurSaisie)}
    </>
  );
});

/**
 * Champ date du socle : saisie `jj/mm/aaaa` quelle que soit la langue du navigateur (masque, date collée en ISO acceptée),
 * calendrier au clavier, validation au fil de la saisie (date inexistante, bornes min/max), erreur sous le champ. La valeur
 * échangée reste ISO `AAAA-MM-JJ`.
 */
export const ChampDate = forwardRef<HTMLInputElement, ChampDateProps>(function ChampDate(
  { valeur, onChange, min, max, erreur, libelle, aide, className, ...reste },
  ref,
) {
  const id = useId();
  const idErreur = `${id}-erreur`;
  const idAide = aide ? `${id}-aide` : undefined;
  const plage = messagePlage(valeur, min, max);
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium">
        {libelle}
      </label>
      <SaisieDate
        ref={ref}
        id={id}
        valeur={valeur}
        onChange={onChange}
        min={min}
        max={max}
        enErreur={Boolean(erreur ?? plage)}
        description={[idErreur, idAide].filter(Boolean).join(' ')}
        classeChamp={cx(
          'min-h-11 w-full rounded-[10px] border bg-surface py-0 pl-3.5 pr-12 text-[14px] tabular-nums text-ink placeholder:text-muted',
          'focus:border-focus focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-focus',
          'read-only:bg-surface-2 disabled:opacity-60',
        )}
        apres={(erreurSaisie) => {
          const message = erreurSaisie ?? erreur ?? plage;
          return (
            <>
              {message && (
                <span
                  id={idErreur}
                  className="text-[12px] text-danger"
                  data-testid={reste['data-testid'] ? `${reste['data-testid']}-erreur` : undefined}
                >
                  {message}
                </span>
              )}
              {aide && (
                <span id={idAide} className="text-[12px] text-muted">
                  {aide}
                </span>
              )}
            </>
          );
        }}
        {...reste}
      />
    </div>
  );
});

export interface ChampDateCompactProps extends Omit<SaisieDateProps, 'classeChamp' | 'apres' | 'enErreur' | 'description'> {
  'aria-label': string;
  /** Classes du champ texte (défaut : champ discret des barres de filtres). */
  classeChamp?: string;
}

/**
 * Variante sans libellé visible (barre de filtres, formulaires denses) : même saisie et même calendrier, qui s'ouvre
 * au-dessus du contenu. Une saisie incomplète ou inexistante est signalée par le contour et le texte d'aide du champ.
 */
export const ChampDateCompact = forwardRef<HTMLInputElement, ChampDateCompactProps>(function ChampDateCompact(
  { classeChamp, ...reste },
  ref,
) {
  return (
    <SaisieDate
      ref={ref}
      flottant
      apres={(erreur) =>
        erreur ? (
          <span role="status" className="sr-only">
            {erreur}
          </span>
        ) : null
      }
      classeChamp={
        classeChamp ??
        'w-[7.5rem] min-w-0 rounded-md bg-transparent py-0.5 pl-1 pr-8 text-ink tabular-nums outline-none placeholder:text-muted aria-[invalid=true]:text-danger aria-[invalid=true]:underline aria-[invalid=true]:decoration-wavy'
      }
      {...reste}
    />
  );
});
