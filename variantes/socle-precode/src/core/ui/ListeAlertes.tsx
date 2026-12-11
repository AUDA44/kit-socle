import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';
import { EmptyState } from './EmptyState';
import { Icon, type NomIcone } from './Icon';
import { compterParCategorie, LIBELLES_GRAVITE, trierAlertes, type AlerteListe, type GraviteAlerte } from './logiqueAlertes';
import { Onglets } from './Onglets';

const STYLE: Readonly<Record<GraviteAlerte, { icone: NomIcone; classe: string }>> = {
  critique: { icone: 'alerte', classe: 'bg-danger-bg text-danger' },
  attention: { icone: 'alerte', classe: 'bg-warning-bg text-warning' },
  info: { icone: 'info', classe: 'bg-info-bg text-info' },
};

export interface ListeAlertesProps<C extends string> {
  alertes: readonly AlerteListe<C>[];
  /** Onglets de filtre ; « Tout » est ajouté en tête. */
  categories: readonly { id: C; libelle: string }[];
  /** Nom accessible des onglets et de la liste. */
  libelle: string;
  /** Contrôlé si donné, avec `onCategorie`. */
  categorie?: C | 'tous';
  onCategorie?: (c: C | 'tous') => void;
  onOuvrir?: (alerte: AlerteListe<C>) => void;
  libelleTous?: string;
  vide?: ReactNode;
  /** Nombre de lignes affichées avant « Afficher N de plus ». */
  limite?: number;
  className?: string;
  'data-testid'?: string;
}

/** Liste d'alertes triée par gravité, avec onglets par catégorie et compteurs. */
export function ListeAlertes<C extends string>({
  alertes,
  categories,
  libelle,
  categorie,
  onCategorie,
  onOuvrir,
  libelleTous = 'Tout',
  vide,
  limite,
  className,
  ...reste
}: ListeAlertesProps<C>) {
  const [interne, setInterne] = useState<C | 'tous'>('tous');
  const [toutes, setToutes] = useState(false);
  const refListe = useRef<HTMLUListElement>(null);
  // Après « Afficher N de plus », le focus va à la première ligne ajoutée (le bouton disparaît).
  const focusApres = useRef<number | null>(null);
  useEffect(() => {
    if (focusApres.current === null) return;
    refListe.current?.querySelectorAll('li')[focusApres.current]?.querySelector<HTMLElement>('a, button, [tabindex]')?.focus();
    focusApres.current = null;
  });
  const actif = categorie ?? interne;
  const choisir = (c: C | 'tous') => {
    setToutes(false);
    if (categorie === undefined) setInterne(c);
    onCategorie?.(c);
  };
  const compte = compterParCategorie(
    alertes,
    categories.map((c) => c.id),
  );
  const filtrees = trierAlertes(actif === 'tous' ? alertes : alertes.filter((a) => a.categorie === actif));
  const visibles = limite && !toutes ? filtrees.slice(0, limite) : filtrees;
  const liste = filtrees.length ? (
    <ul aria-label={libelle} ref={refListe} className="divide-y divide-line">
      {visibles.map((a) => {
        const s = STYLE[a.gravite];
        const corps = (
          <>
            <span className={cx('inline-flex h-8 w-8 flex-none items-center justify-center rounded-lg', s.classe)}>
              <Icon nom={s.icone} taille={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="sr-only">{LIBELLES_GRAVITE[a.gravite]} : </span>
              <span className="block font-medium text-ink">{a.titre}</span>
              {a.detail ? <span className="block text-sm text-muted">{a.detail}</span> : null}
            </span>
          </>
        );
        const classe = 'flex w-full items-start gap-3 px-4 py-3 text-left';
        const interactif =
          'hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';
        return (
          <li key={a.id} data-gravite={a.gravite}>
            {a.lien ? (
              <a href={a.lien} className={cx(classe, interactif)}>
                {corps}
              </a>
            ) : onOuvrir ? (
              <button type="button" onClick={() => onOuvrir(a)} className={cx(classe, interactif)}>
                {corps}
              </button>
            ) : (
              <div className={classe} tabIndex={-1}>
                {corps}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  ) : (
    (vide ?? <EmptyState titre="Aucune alerte dans cette catégorie." icone="coche" />)
  );
  const reliquat = filtrees.length - visibles.length;
  const bloc = (
    <>
      {liste}
      {reliquat > 0 ? (
        <button
          type="button"
          className="w-full px-4 py-2 text-sm text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
          onClick={() => {
            focusApres.current = visibles.length;
            setToutes(true);
          }}
        >
          Afficher {reliquat} de plus
        </button>
      ) : null}
    </>
  );
  return (
    <div className={className} data-testid={reste['data-testid']}>
      <Onglets
        libelle={libelle}
        actif={actif}
        onChange={choisir}
        onglets={[
          { id: 'tous' as C | 'tous', libelle: libelleTous, compteur: compte.tous, contenu: actif === 'tous' ? bloc : null },
          ...categories.map((c) => ({
            id: c.id as C | 'tous',
            libelle: c.libelle,
            compteur: compte[c.id],
            contenu: actif === c.id ? bloc : null,
          })),
        ]}
      />
    </div>
  );
}
