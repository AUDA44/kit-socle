import { useEffect, useState } from 'react';
import { cx, Tag, type TonTag } from '@core/ui';
import { useMotionReduite } from '@core/ui/useMotionReduite';
import {
  definitionDomaine,
  DOMAINES,
  LIBELLES_NIVEAU,
  niveau,
  pointPrincipal,
  repartition,
  scoreDomaine,
  tendance,
  type IdDomaine,
  type Niveau,
  type RapportQualite,
} from '../domain/rapport';
import { COULEUR_DOMAINE, PastilleDomaine } from './commun';

// Géométrie du radar : repère SVG de 760 × 500, centre (380, 250), rayon 140, étiquettes à 186.
const L = 760;
const H = 500;
const CX = 380;
const CY = 250;
const R = 140;
const RL = 186;

const TON_NIVEAU: Record<Niveau, TonTag> = { bon: 'succes', surveiller: 'avertissement', corriger: 'danger' };
const COULEUR_NIVEAU: Record<Niveau, string> = { bon: 'var(--success)', surveiller: 'var(--warning)', corriger: 'var(--danger)' };

function point(i: number, valeur: number, rayon = R): [number, number] {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / DOMAINES.length;
  const r = (rayon * valeur) / 100;
  return [CX + Math.cos(angle) * r, CY + Math.sin(angle) * r];
}

function polygone(valeurs: readonly number[]): string {
  return valeurs
    .map((v, i) => point(i, v))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
}

export function libelleTendance(ecart: number | null): string | null {
  if (ecart === null) return null;
  if (ecart === 0) return '= stable';
  return ecart > 0 ? `▲ +${ecart}` : `▼ ${ecart}`;
}

export interface RadarProps {
  rapport: RapportQualite;
  choisi: IdDomaine;
  survol: IdDomaine | null;
  onChoisir: (id: IdDomaine) => void;
  onSurvol: (id: IdDomaine | null) => void;
}

export function Radar({ rapport, choisi, survol, onChoisir, onSurvol }: RadarProps) {
  const reduit = useMotionReduite();
  const [paru, setParu] = useState(false);
  // Mouvement réduit : le radar est tout de suite à sa taille ; sinon il se déploie après le premier affichage.
  const deploye = reduit || paru;
  useEffect(() => {
    const minuteur = window.setTimeout(() => setParu(true), 30);
    return () => window.clearTimeout(minuteur);
  }, []);
  // Échap ferme le détail sans quitter l'étiquette (WCAG 1.4.13).
  useEffect(() => {
    if (survol === null) return;
    const fermer = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSurvol(null);
    };
    document.addEventListener('keydown', fermer);
    return () => document.removeEventListener('keydown', fermer);
  }, [survol, onSurvol]);

  const lignes = DOMAINES.map((def, i) => {
    const domaine = rapport.domaines.find((d) => d.id === def.id)!;
    const score = scoreDomaine(domaine);
    return { def, domaine, score, niveau: niveau(score), i };
  });
  const avant = DOMAINES.map((d) => rapport.precedent?.scores[d.id]);
  const avantComplet = avant.every((v): v is number => v !== undefined);

  return (
    <div className="overflow-x-auto">
      <div className="relative mx-auto w-full min-w-[600px] max-w-[760px]" style={{ aspectRatio: `${L} / ${H}` }} data-testid="radar">
        <svg viewBox={`0 0 ${L} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
          {[100, 75, 50, 25].map((g, k) => (
            <polygon
              key={g}
              points={polygone(DOMAINES.map(() => g))}
              fill={k % 2 === 0 ? 'var(--surface-2)' : 'var(--surface)'}
              stroke="var(--line)"
              strokeWidth={1}
            />
          ))}
          {lignes.map(({ def, i }) => {
            const [x, y] = point(i, 100);
            const chaud = survol === def.id;
            return (
              <line
                key={def.id}
                x1={CX}
                y1={CY}
                x2={x}
                y2={y}
                stroke={chaud ? COULEUR_DOMAINE[def.ton] : 'var(--line)'}
                strokeWidth={chaud ? 2 : 1}
              />
            );
          })}
          <text x={CX + 5} y={CY - R / 2 - 4} fontSize={11} fill="var(--muted)">
            50
          </text>
          <text x={CX + 5} y={CY - R - 4} fontSize={11} fill="var(--muted)">
            100
          </text>
          <g
            data-testid="radar-forme"
            style={{
              transformOrigin: `${CX}px ${CY}px`,
              transform: deploye ? 'none' : 'scale(0.55)',
              opacity: deploye ? 1 : 0,
              transition: reduit ? 'none' : 'transform 700ms var(--ease-out), opacity 500ms var(--ease-out)',
            }}
          >
            {avantComplet && (
              <polygon
                points={polygone(avant as number[])}
                fill="none"
                stroke="var(--muted)"
                strokeWidth={1.6}
                strokeDasharray="5 4"
                strokeLinejoin="round"
              />
            )}
            <polygon
              points={polygone(lignes.map((l) => l.score))}
              fill="var(--accent)"
              fillOpacity={0.16}
              stroke="var(--accent)"
              strokeWidth={2.6}
              strokeLinejoin="round"
            />
            {lignes.map(({ def, score, niveau: n, i }) => {
              const [x, y] = point(i, score);
              const grand = survol === def.id || choisi === def.id;
              return (
                <circle
                  key={def.id}
                  cx={x}
                  cy={y}
                  r={grand ? 9 : 6}
                  fill={COULEUR_NIVEAU[n]}
                  stroke="var(--surface)"
                  strokeWidth={3}
                  style={{ transition: reduit ? 'none' : 'r 180ms var(--ease-out)' }}
                />
              );
            })}
          </g>
        </svg>

        {lignes.map(({ def, score, niveau: n, i }) => {
          const [lx, ly] = point(i, 100, RL);
          const dx = lx - CX;
          const dy = ly - CY;
          const transformation =
            Math.abs(dx) < 10
              ? dy < 0
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0)'
              : dx > 0
                ? 'translate(0, -50%)'
                : 'translate(-100%, -50%)';
          const actif = choisi === def.id;
          const couleur = COULEUR_DOMAINE[def.ton];
          return (
            <button
              key={def.id}
              type="button"
              aria-pressed={actif}
              aria-label={`${def.nom}, ${score} sur 100, ${LIBELLES_NIVEAU[n]}`}
              aria-describedby={survol === def.id ? 'radar-detail' : undefined}
              onClick={() => onChoisir(def.id)}
              onMouseEnter={() => onSurvol(def.id)}
              onMouseLeave={() => onSurvol(null)}
              onFocus={() => onSurvol(def.id)}
              onBlur={() => onSurvol(null)}
              data-testid={`radar-domaine-${def.id}`}
              className={cx(
                'absolute flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-[14px] border bg-surface p-1.5 pr-3 text-left text-ink',
                'transition-shadow duration-150 hover:shadow-pop motion-reduce:transition-none',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                actif ? 'border-transparent' : 'border-line',
              )}
              style={{
                left: `${((100 * lx) / L).toFixed(2)}%`,
                top: `${((100 * ly) / H).toFixed(2)}%`,
                transform: transformation,
                zIndex: survol === def.id ? 3 : 2,
                boxShadow: actif ? `0 0 0 2px ${couleur}` : undefined,
              }}
            >
              <PastilleDomaine id={def.id} />
              <span className="flex flex-col items-start leading-tight">
                <span className="whitespace-nowrap text-[13px] font-semibold">{def.nom}</span>
                <span
                  className={cx(
                    'inline-flex items-center gap-1.5 text-[13px] font-bold',
                    n === 'bon' ? 'text-success' : n === 'surveiller' ? 'text-warning' : 'text-danger',
                  )}
                >
                  <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: COULEUR_NIVEAU[n] }} />
                  {score}
                </span>
              </span>
            </button>
          );
        })}

        {survol !== null && <DetailDomaine rapport={rapport} id={survol} reduit={reduit} />}
      </div>
    </div>
  );
}

/** Bloc de détail (survol et focus) : non bloquant, il ne capte jamais la souris. */
function DetailDomaine({ rapport, id, reduit }: { rapport: RapportQualite; id: IdDomaine; reduit: boolean }) {
  const def = definitionDomaine(id);
  const domaine = rapport.domaines.find((d) => d.id === id);
  if (!domaine) return null;
  const i = DOMAINES.findIndex((d) => d.id === id);
  const score = scoreDomaine(domaine);
  const n = niveau(score);
  const { nonconforme, ameliorer, ok } = repartition(domaine);
  const point1 = pointPrincipal(domaine);
  const ecart = libelleTendance(tendance(rapport, id));
  const [lx, ly] = point(i, 100, RL);
  const dx = lx - CX;
  const dy = ly - CY;
  const gauche = (100 * lx) / L;
  const haut = (100 * ly) / H;
  let place: { left: string; top: string; transform: string };
  if (Math.abs(dx) < 10) {
    place =
      dy < 0
        ? { left: `${gauche}%`, top: `calc(${haut}% + 12px)`, transform: 'translate(-50%, 0)' }
        : { left: `${gauche}%`, top: `calc(${haut}% - 12px)`, transform: 'translate(-50%, -100%)' };
  } else {
    place =
      dx > 0
        ? { left: `calc(${gauche}% - 16px)`, top: `${haut}%`, transform: 'translate(-100%, -50%)' }
        : { left: `calc(${gauche}% + 16px)`, top: `${haut}%`, transform: 'translate(0, -50%)' };
  }
  return (
    <div id="radar-detail" role="tooltip" className="pointer-events-none absolute z-[5]" style={place} data-testid="radar-detail">
      <div
        className={cx(
          'flex w-[268px] flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3.5 text-ink shadow-pop',
          !reduit && 'animate-fondu',
        )}
        style={!reduit ? { animationDuration: '180ms' } : undefined}
      >
        <div className="flex items-center gap-2.5">
          <PastilleDomaine id={id} />
          <span className="text-[15px] font-bold">{def.nom}</span>
          <span className="ml-auto text-[22px] font-bold tabular-nums">{score}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Tag ton={TON_NIVEAU[n]}>{LIBELLES_NIVEAU[n]}</Tag>
          {ecart && <span className="text-[12px] font-bold text-ink-3">{ecart} depuis la mesure précédente</span>}
        </div>
        <div className="flex h-2 gap-[3px]" aria-hidden="true">
          {nonconforme > 0 && <span className="rounded bg-danger" style={{ flex: `${nonconforme} 1 0` }} />}
          {ameliorer > 0 && <span className="rounded bg-warning" style={{ flex: `${ameliorer} 1 0` }} />}
          {ok > 0 && <span className="rounded bg-success" style={{ flex: `${ok} 1 0` }} />}
        </div>
        <div className="flex justify-between gap-2 text-[12px] text-ink-3">
          <span>{nonconforme} à corriger</span>
          <span>{ameliorer} à améliorer</span>
          <span>{ok} sans écart</span>
        </div>
        <div className="border-t border-line-soft pt-2 text-[13px] leading-snug">
          {point1 ? `${point1.nom} : ${point1.detail}` : 'Aucun écart relevé sur ce domaine.'}
        </div>
        <div className="text-[12px] font-semibold text-link">Cliquer pour voir les contrôles</div>
      </div>
    </div>
  );
}
