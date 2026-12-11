import { useEffect, useLayoutEffect, useRef } from 'react';

export type ActionRaccourci = 'recherche' | 'palette' | 'gantt' | 'kanban' | 'presentation' | 'echap' | 'annuler' | 'retablir';

export interface ToucheClavier {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey?: boolean;
}

/** Vrai si la cible reçoit une saisie de texte (les raccourcis à une lettre y sont ignorés). */
export function estChampSaisie(cible: EventTarget | null): boolean {
  if (!(cible instanceof HTMLElement)) return false;
  if (cible.isContentEditable) return true;
  const balise = cible.tagName;
  if (balise === 'TEXTAREA' || balise === 'SELECT') return true;
  if (balise !== 'INPUT') return false;
  const type = (cible as HTMLInputElement).type;
  return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(type);
}

/**
 * Raccourcis globaux : `/` recherche locale, Ctrl+K palette, `G` Gantt, `K` Kanban des tâches,
 * `P` mode présentation, Échap fermer / quitter, Ctrl+Z annuler, Ctrl+Y (ou Ctrl+Maj+Z) rétablir.
 * Dans un champ de saisie, Ctrl+Z / Ctrl+Y gardent leur effet natif sur le texte.
 */
export function actionPourTouche(e: ToucheClavier, dansChamp: boolean): ActionRaccourci | null {
  if (e.key === 'Escape') return 'echap';
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') return 'palette';
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !dansChamp) {
    const touche = e.key.toLowerCase();
    if (touche === 'z') return e.shiftKey ? 'retablir' : 'annuler';
    if (touche === 'y') return 'retablir';
  }
  if (e.ctrlKey || e.metaKey || e.altKey || dansChamp) return null;
  switch (e.key) {
    case '/':
      return 'recherche';
    case 'g':
    case 'G':
      return 'gantt';
    case 'k':
    case 'K':
      return 'kanban';
    case 'p':
    case 'P':
      return 'presentation';
    default:
      return null;
  }
}

/** Branche les raccourcis globaux ; ignorés quand une fenêtre modale est ouverte (elle gère Échap). */
export function useRaccourcisGlobaux(gestionnaire: (action: ActionRaccourci) => void): void {
  const ref = useRef(gestionnaire);
  useLayoutEffect(() => {
    ref.current = gestionnaire;
  });
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const action = actionPourTouche(e, estChampSaisie(e.target));
      if (!action) return;
      if (action !== 'echap') e.preventDefault();
      ref.current(action);
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, []);
}
