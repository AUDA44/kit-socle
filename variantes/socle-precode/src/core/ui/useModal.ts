import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const FOCALISABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const modalesActives: symbol[] = [];

/**
 * Comportement modal : focus initial dans le panneau, Tab confiné, Échap ferme,
 * focus rendu à l'élément d'origine à la fermeture.
 */
export function useModal(
  ref: RefObject<HTMLElement>,
  ouvert: boolean,
  onFermer: () => void,
  /** `panneau` : le focus initial va au panneau lui-même (fiche en lecture), sauf élément marqué `data-autofocus`. */
  focusInitial: 'premier' | 'panneau' = 'premier',
): void {
  const fermer = useRef(onFermer);
  useLayoutEffect(() => {
    fermer.current = onFermer;
  });

  useEffect(() => {
    if (!ouvert) return;
    const identifiant = Symbol();
    modalesActives.push(identifiant);
    const origine = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panneau = ref.current;
    const visibles = () =>
      Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCALISABLES) ?? []).filter(
        (element) =>
          !element.matches(':disabled') && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden',
      );
    const premier = panneau?.querySelector<HTMLElement>('[data-autofocus]') ?? (focusInitial === 'panneau' ? null : visibles()[0]);
    (premier ?? panneau)?.focus();

    const surTouche = (e: KeyboardEvent) => {
      if (modalesActives[modalesActives.length - 1] !== identifiant) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        fermer.current();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const elements = visibles();
      const debut = elements[0];
      const fin = elements[elements.length - 1];
      if (!debut || !fin) {
        e.preventDefault();
        return;
      }
      // Focus sur le panneau lui-même (fiche en lecture, `panneau`) : Tab va au premier élément, Maj+Tab au dernier,
      // jamais hors de la fenêtre.
      if (document.activeElement instanceof HTMLElement && !elements.includes(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? fin : debut).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === debut) {
        e.preventDefault();
        fin.focus();
      } else if (!e.shiftKey && document.activeElement === fin) {
        e.preventDefault();
        debut.focus();
      }
    };
    document.addEventListener('keydown', surTouche, true);
    return () => {
      document.removeEventListener('keydown', surTouche, true);
      modalesActives.splice(modalesActives.indexOf(identifiant), 1);
      origine?.focus();
    };
  }, [ouvert, ref, focusInitial]);
}
