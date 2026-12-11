import MiniSearch from 'minisearch';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { registreActif, type DocumentRecherche as DocumentModule } from '@core/registry';
import { Banner, Dialog, useToast } from '@core/ui';
import { identifiantsDupliques } from '@core/domain/doublons';
import { useLecture } from './lecture';
import { documentsRecherche } from './rechercheAutorisee';
import type { Query } from './router';

type DocumentRecherche = Omit<DocumentModule, 'query'> & { query?: Partial<Query> };

type ResultatRecherche = Pick<DocumentRecherche, 'id' | 'titre' | 'categorie' | 'chemin' | 'query'>;

export interface CommandPaletteProps {
  ouvert: boolean;
  onFermer: () => void;
  onNaviguer: (chemin: string, query?: Partial<Query>) => void;
}

/**
 * Recherche clavier (Ctrl+K) sur les pages, l'annuaire et les objets déclarés par les modules (`recherche` de la
 * définition du module), sans chargement distant ni worker externe.
 */
export function CommandPalette({ ouvert, onFermer, onNaviguer }: CommandPaletteProps) {
  const lecture = useLecture();
  const [recherche, setRecherche] = useState('');
  const [selection, setSelection] = useState(0);
  const champRef = useRef<HTMLInputElement>(null);
  const { afficher, fermer } = useToast();

  const index = useMemo(() => {
    const registre = registreActif();
    // Pages, personnes de l'annuaire et objets des modules, chacun seulement si le rôle peut ouvrir son écran (droit de la
    // route, comme le menu), sans doublon entre l'annuaire et la fiche d'un module qui ouvre la même personne.
    const documents: DocumentRecherche[] = documentsRecherche(lecture, registre);
    const miniSearch = new MiniSearch<DocumentRecherche>({
      fields: ['titre', 'texte', 'categorie'],
      idField: 'id',
    });
    const doublons = identifiantsDupliques(documents, (document) => document.id);
    const ambigus = new Set(doublons);
    const uniques = documents.filter((document) => !ambigus.has(document.id));
    miniSearch.addAll(uniques);
    const parId = new Map(uniques.map((document) => [document.id, document]));
    return { miniSearch, parId, doublons };
  }, [lecture]);

  const doublonsRecherche = index.doublons.join(', ');
  useEffect(() => {
    if (!doublonsRecherche) return;
    const id = afficher({
      ton: 'erreur',
      duree: 0,
      message: `Identifiants en double : ${doublonsRecherche}. Ces objets sont exclus de la recherche. Aucune donnée n’a été supprimée ; faites corriger les références par l’administrateur.`,
    });
    return () => fermer(id);
  }, [doublonsRecherche, afficher, fermer]);

  const resultats = useMemo<ResultatRecherche[]>(() => {
    const terme = recherche.trim();
    if (!terme) return [];
    return index.miniSearch
      .search(terme, { prefix: true, fuzzy: 0.2 })
      .map((resultat) => index.parId.get(String(resultat.id)))
      .filter((element): element is DocumentRecherche => element !== undefined)
      .slice(0, 12);
  }, [index, recherche]);

  // Réinitialisation à chaque ouverture (ajustement pendant le rendu, sans effet en cascade).
  const [ouvertPrecedent, setOuvertPrecedent] = useState(ouvert);
  if (ouvert !== ouvertPrecedent) {
    setOuvertPrecedent(ouvert);
    if (ouvert) {
      setRecherche('');
      setSelection(0);
    }
  }

  useEffect(() => {
    if (ouvert) requestAnimationFrame(() => champRef.current?.focus());
  }, [ouvert]);

  const choisir = (element: ResultatRecherche | undefined) => {
    if (!element) return;
    onFermer();
    onNaviguer(element.chemin, element.query);
  };

  const surTouche = (evenement: KeyboardEvent<HTMLInputElement>) => {
    if (evenement.key === 'ArrowDown' && resultats.length > 0) {
      evenement.preventDefault();
      setSelection((courante) => (courante + 1) % resultats.length);
    } else if (evenement.key === 'ArrowUp' && resultats.length > 0) {
      evenement.preventDefault();
      setSelection((courante) => (courante - 1 + resultats.length) % resultats.length);
    } else if (evenement.key === 'Enter') {
      evenement.preventDefault();
      choisir(resultats[selection]);
    }
  };

  return (
    <Dialog
      ouvert={ouvert}
      onFermer={onFermer}
      titre="Recherche globale"
      description="Pages, personnes et objets des modules."
      largeur={620}
      data-testid="palette-commandes"
    >
      <div className="flex flex-col gap-3">
        {doublonsRecherche && (
          <Banner ton="danger" titre="Certains objets ne peuvent pas être recherchés" data-testid="doublons-recherche">
            Identifiants en double : {doublonsRecherche}. Aucune donnée n’a été supprimée. Faites corriger les références par
            l’administrateur.
          </Banner>
        )}
        <label className="flex min-h-12 items-center gap-3 rounded-ctl border border-line-strong bg-surface px-4 text-ink">
          <span className="sr-only">Rechercher dans le projet</span>
          <input
            ref={champRef}
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={resultats.length > 0}
            aria-controls="resultats-palette"
            aria-activedescendant={resultats[selection] ? `option-palette-${resultats[selection]?.id.replaceAll(':', '-')}` : undefined}
            value={recherche}
            onChange={(evenement) => {
              setRecherche(evenement.target.value);
              setSelection(0);
            }}
            placeholder="Rechercher une page, une personne, un objet…"
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
            onKeyDown={surTouche}
            data-autofocus=""
            data-testid="champ-palette-commandes"
          />
          <kbd className="rounded border border-line-strong px-1.5 py-0.5 text-[11px] text-muted">Échap</kbd>
        </label>
        {recherche.trim() && resultats.length === 0 && (
          <p className="m-0 px-2 py-4 text-center text-[13px] text-muted">Aucun résultat pour « {recherche.trim()} ».</p>
        )}
        {resultats.length > 0 && (
          <ul
            id="resultats-palette"
            role="listbox"
            aria-label="Résultats de la recherche"
            className="m-0 max-h-[min(55vh,440px)] list-none overflow-y-auto p-0"
          >
            {resultats.map((resultat, indexResultat) => (
              <li key={resultat.id} role="presentation">
                <button
                  type="button"
                  id={`option-palette-${resultat.id.replaceAll(':', '-')}`}
                  role="option"
                  aria-selected={selection === indexResultat}
                  onClick={() => choisir(resultat)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                    selection === indexResultat ? 'bg-accent-soft text-accent-soft-ink' : 'text-ink'
                  }`}
                  data-testid={`resultat-palette-${resultat.id}`}
                >
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{resultat.titre}</span>
                  <span className="rounded-full bg-surface-hover px-2 py-1 text-[11px] text-muted">{resultat.categorie}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!recherche.trim() && <p className="m-0 px-2 py-4 text-center text-[13px] text-muted">Saisissez un mot-clé pour commencer.</p>}
      </div>
    </Dialog>
  );
}
