import { useContext, useMemo, useState, type UIEvent } from 'react';
import { Card, Icon, cx, formaterDate, formaterEuros } from '@core/ui';
import { ariaSort, filtrerLignes, sensSuivant, trierLignes, type EtatTri } from '@core/ui/logiqueTableau';
import { ContexteStockageReact } from '../demarrage/contexte';
import { Page } from '../Page';
import { PageIntrouvable } from '../PageIntrouvable';

/**
 * Écran de mesure de la performance (`tests/e2e/perf/performance.perf.spec.ts`) : 2 000 lignes générées, filtre, tri et
 * défilement. Rendu fenêtré (seules les lignes visibles sont dans le DOM) : la mesure porte sur le calcul et le rendu, pas sur
 * un DOM de 2 000 lignes. Hors démonstration et hors développement, l'adresse mène à « Page introuvable ».
 */
const NB_LIGNES = 2000;
const HAUTEUR_LIGNE = 36;
const HAUTEUR_VUE = 432;
const MARGE = 8;
const EQUIPES = ['Nord', 'Sud', 'Ouest'] as const;
const STATUTS = ['En cours', 'À valider', 'Terminé', 'En retard'] as const;

interface LignePerf {
  ref: string;
  libelle: string;
  equipe: string;
  statut: string;
  echeance: string;
  montant: number;
}

/** Données fictives déterministes (générateur congruentiel) : captures et mesures comparables d'un lot à l'autre. */
function genererLignes(): LignePerf[] {
  let graine = 7;
  const hasard = () => (graine = (graine * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: NB_LIGNES }, (_, i) => {
    const jour = 1 + Math.floor(hasard() * 365);
    const date = new Date(Date.UTC(2026, 0, jour)).toISOString().slice(0, 10);
    return {
      ref: `PERF-${String(i + 1).padStart(4, '0')}`,
      libelle: `Lot de mesure ${i + 1}`,
      equipe: EQUIPES[i % 3] ?? 'Nord',
      statut: STATUTS[Math.floor(hasard() * 4)] ?? 'En cours',
      echeance: date,
      montant: Math.round(hasard() * 5_000_000) * 100,
    };
  });
}

const COLONNES: ReadonlyArray<{ cle: keyof LignePerf; entete: string; droite?: boolean }> = [
  { cle: 'ref', entete: 'Référence' },
  { cle: 'libelle', entete: 'Libellé' },
  { cle: 'equipe', entete: 'Équipe' },
  { cle: 'statut', entete: 'Statut' },
  { cle: 'echeance', entete: 'Échéance' },
  { cle: 'montant', entete: 'Montant', droite: true },
];

export function EcranPerformance() {
  const stockage = useContext(ContexteStockageReact);
  if (!import.meta.env.DEV && stockage?.mode !== 'demo') return <PageIntrouvable chemin="/vitrine/performance" />;
  return <Performance />;
}

function Performance() {
  const toutes = useMemo(() => genererLignes(), []);
  const [filtre, setFiltre] = useState('');
  const [tri, setTri] = useState<EtatTri | null>(null);
  const [haut, setHaut] = useState(0);
  const lignes = useMemo(() => {
    const filtrees = filtrerLignes(toutes, filtre, (l) => `${l.ref} ${l.libelle} ${l.equipe} ${l.statut}`);
    return tri ? trierLignes(filtrees, (l) => l[tri.cle as keyof LignePerf], tri.sens) : filtrees;
  }, [toutes, filtre, tri]);
  const debut = Math.max(0, Math.floor(haut / HAUTEUR_LIGNE) - MARGE);
  const fin = Math.min(lignes.length, Math.ceil((haut + HAUTEUR_VUE) / HAUTEUR_LIGNE) + MARGE);
  const visibles = lignes.slice(debut, fin);

  return (
    <Page titre="Mesure de performance" fil="Vitrine · démonstration et développement" data-testid="page-performance">
      <Card sansMarge className="flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <label className="flex min-h-10 flex-[0_1_320px] items-center gap-2 rounded-ctl border border-line-input bg-surface px-3 text-muted">
            <Icon nom="filtre" taille={16} />
            <span className="sr-only">Filtrer les lignes</span>
            <input
              type="search"
              value={filtre}
              onChange={(e) => {
                setFiltre(e.target.value);
                setHaut(0);
              }}
              placeholder="Filtrer (référence, libellé, équipe, statut)"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted"
              data-testid="perf-filtre"
            />
          </label>
          <p className="m-0 ml-auto text-[13px] text-muted tabular-nums" aria-live="polite">
            {filtre.trim() ? (
              <span data-testid="perf-resultat">
                {lignes.length.toLocaleString('fr-FR')} lignes sur {NB_LIGNES.toLocaleString('fr-FR')}
              </span>
            ) : (
              `${NB_LIGNES.toLocaleString('fr-FR')} lignes générées, rendu fenêtré`
            )}
          </p>
        </div>
        <div
          className="overflow-auto"
          style={{ height: HAUTEUR_VUE }}
          onScroll={(e: UIEvent<HTMLDivElement>) => setHaut(e.currentTarget.scrollTop)}
          data-testid="perf-liste"
        >
          <table className="w-full border-collapse text-[13px]" aria-rowcount={lignes.length + 1}>
            <caption className="sr-only">Lignes de mesure, triables par colonne</caption>
            <thead>
              <tr>
                {COLONNES.map((c) => (
                  <th
                    key={c.cle}
                    scope="col"
                    aria-sort={ariaSort(tri, c.cle)}
                    className={cx(
                      'sticky top-0 z-[1] border-b border-line bg-[var(--surface-opaque,var(--surface))] px-3 py-2 text-[12px] font-medium text-muted',
                      c.droite ? 'text-right' : 'text-left',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setTri((t) => sensSuivant(t, c.cle))}
                      className="inline-flex items-center gap-1 rounded hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                      data-testid={`perf-tri-${c.cle}`}
                    >
                      {c.entete}
                      {tri?.cle === c.cle && <Icon nom={tri.sens === 'asc' ? 'chevron-haut' : 'chevron-bas'} taille={14} />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {debut > 0 && <tr aria-hidden="true" style={{ height: debut * HAUTEUR_LIGNE }} />}
              {visibles.map((l, i) => (
                <tr
                  key={l.ref}
                  aria-rowindex={debut + i + 2}
                  className="border-b border-line"
                  style={{ height: HAUTEUR_LIGNE }}
                  data-testid="perf-ligne"
                >
                  <td className="px-3 font-mono text-[12px]">{l.ref}</td>
                  <td className="px-3">{l.libelle}</td>
                  <td className="px-3">{l.equipe}</td>
                  <td className="px-3">{l.statut}</td>
                  <td className="px-3 tabular-nums">{formaterDate(l.echeance)}</td>
                  <td className="px-3 text-right tabular-nums">{formaterEuros(l.montant)}</td>
                </tr>
              ))}
              {fin < lignes.length && <tr aria-hidden="true" style={{ height: (lignes.length - fin) * HAUTEUR_LIGNE }} />}
            </tbody>
          </table>
          {lignes.length === 0 && <p className="m-0 p-6 text-center text-[13px] text-muted">Aucune ligne ne contient « {filtre} ».</p>}
        </div>
      </Card>
    </Page>
  );
}
