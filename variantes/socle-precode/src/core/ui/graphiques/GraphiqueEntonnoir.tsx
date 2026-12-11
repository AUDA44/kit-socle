import type { MouseEventHandler } from 'react';
import { Cell, Funnel, FunnelChart, LabelList, Tooltip } from 'recharts';
import { useMotionReduite } from '../useMotionReduite';
import { useSeriesMasquees, type PropsGraphiqueCommunes } from './commun';
import { CadreGraphique, InfoBulle, LegendeCliquable } from './CadreGraphique';
import { couleurSerie, formaterNombre, formaterPourcentage } from './theme';

export interface EtapeEntonnoir {
  libelle: string;
  valeur: number;
  couleur?: string;
}

export interface GraphiqueEntonnoirProps extends PropsGraphiqueCommunes {
  etapes: readonly EtapeEntonnoir[];
}

/** Entonnoir de conversion : l'info-bulle donne la part de la première étape et de l'étape précédente. */
export function GraphiqueEntonnoir({
  etapes,
  titre,
  titreMasque,
  hauteur = 280,
  taille,
  messageVide,
  unite,
  formatValeur,
  onSelection,
  className,
  ...reste
}: GraphiqueEntonnoirProps) {
  const reduit = useMotionReduite();
  const { masquees, basculer } = useSeriesMasquees();
  const valides = etapes
    .map((e, i) => ({ ...e, couleur: e.couleur ?? couleurSerie(i) }))
    .filter((e) => Number.isFinite(e.valeur) && e.valeur >= 0);
  const visibles = valides
    .filter((e) => !masquees.has(e.libelle))
    .map((e, i, tout) => ({
      ...e,
      partTotale: tout[0]!.valeur > 0 ? (e.valeur / tout[0]!.valeur) * 100 : 0,
      partPrecedente: i > 0 && tout[i - 1]!.valeur > 0 ? (e.valeur / tout[i - 1]!.valeur) * 100 : null,
    }));
  const format = (v: number) => (formatValeur ? formatValeur(v) : formaterNombre(v, unite));
  const surClic = (_: unknown, index: number) => {
    const e = visibles[index];
    if (e && onSelection) onSelection({ categorie: e.libelle, valeur: e.valeur });
  };
  const premiere = valides[0]?.valeur ?? 0;

  return (
    <CadreGraphique
      titre={titre}
      titreMasque={titreMasque}
      vide={valides.length === 0}
      messageVide={messageVide}
      hauteur={hauteur}
      taille={taille}
      className={className}
      data-testid={reste['data-testid']}
      legende={
        <LegendeCliquable
          elements={valides.map((e) => ({ cle: e.libelle, libelle: e.libelle, couleur: e.couleur }))}
          masquees={masquees}
          onBasculer={basculer}
        />
      }
      tableau={{
        entetes: ['Étape', 'Valeur', 'Part de la première étape'],
        lignes: valides.map((e) => [e.libelle, format(e.valeur), premiere > 0 ? formaterPourcentage((e.valeur / premiere) * 100) : '—']),
      }}
    >
      <FunnelChart margin={{ top: 8, right: 130, bottom: 8, left: 8 }}>
        <Tooltip
          content={
            <InfoBulle
              unite={unite}
              formatValeur={formatValeur}
              detail={(e) => {
                const p = e.payload as { partTotale?: number; partPrecedente?: number | null } | undefined;
                if (!p || p.partTotale === undefined) return undefined;
                return p.partPrecedente != null
                  ? `${formaterPourcentage(p.partTotale)} · ${formaterPourcentage(p.partPrecedente)} de l'étape précédente`
                  : formaterPourcentage(p.partTotale);
              }}
            />
          }
        />
        <Funnel
          data={visibles}
          dataKey="valeur"
          nameKey="libelle"
          isAnimationActive={!reduit}
          style={onSelection ? { cursor: 'pointer' } : undefined}
          // Recharts appelle le gestionnaire avec (donnée, rang, événement), que ses types ne décrivent pas.
          onClick={surClic as unknown as MouseEventHandler<SVGPathElement>}
        >
          {visibles.map((e) => (
            <Cell key={e.libelle} fill={e.couleur} stroke="var(--surface)" />
          ))}
          <LabelList position="right" dataKey="libelle" fill="var(--ink)" stroke="none" fontSize={12} formatter={(nom: string) => nom} />
        </Funnel>
      </FunnelChart>
    </CadreGraphique>
  );
}
