import { useEffect, useRef } from 'react';
import { cx } from './cx';
import { useMotionReduite } from './useMotionReduite';
import { useOngletVisible } from './useOngletVisible';

export type VarianteFond = 'aurore' | 'constellation' | 'grille';

export interface FondAnimeProps {
  variante?: VarianteFond;
  /** Faux : rien n'est rendu ni animé. */
  actif?: boolean;
  className?: string;
  'data-testid'?: string;
}

/** Cadence maximale des variantes animées par script. */
const IMAGES_PAR_SECONDE = 30;

/**
 * Boucle d'images plafonnée (`fps`) : une seule requête d'image en attente, annulée dès que `marche` passe à faux
 * (onglet masqué, mouvement réduit) et au démontage. Aucun minuteur (`setTimeout` / `setInterval`).
 */
function useBoucleImages(marche: boolean, fps: number, image: (dtMs: number) => void): void {
  const courante = useRef(image);
  useEffect(() => {
    courante.current = image;
  });
  useEffect(() => {
    if (!marche) return;
    const intervalle = 1000 / fps;
    let demande = 0;
    let dernier: number | null = null;
    const boucle = (t: number) => {
      demande = requestAnimationFrame(boucle);
      if (dernier === null) {
        dernier = t;
        return;
      }
      const dt = t - dernier;
      if (dt < intervalle - 2) return;
      dernier = t;
      courante.current(Math.min(dt, 100));
    };
    demande = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(demande);
  }, [marche, fps]);
}

/* ------------------------------------------------------------------ aurore (CSS) */

const CSS_AURORE = `
[data-fond-anime="aurore"] .fond-aurore-tache { animation-timing-function: ease-in-out; animation-iteration-count: infinite; animation-direction: alternate; will-change: transform; }
[data-fond-anime="aurore"] .fond-aurore-a { animation-name: fond-aurore-a; animation-duration: 26s; }
[data-fond-anime="aurore"] .fond-aurore-b { animation-name: fond-aurore-b; animation-duration: 34s; }
[data-fond-anime="aurore"] .fond-aurore-c { animation-name: fond-aurore-c; animation-duration: 42s; }
[data-fond-anime="aurore"][data-etat="pause"] .fond-aurore-tache { animation-play-state: paused; }
[data-fond-anime="aurore"][data-etat="fixe"] .fond-aurore-tache { animation: none; }
@keyframes fond-aurore-a { from { transform: translate3d(-8%, -6%, 0) scale(1); } to { transform: translate3d(10%, 8%, 0) scale(1.18); } }
@keyframes fond-aurore-b { from { transform: translate3d(8%, 4%, 0) scale(1.1); } to { transform: translate3d(-10%, -8%, 0) scale(0.95); } }
@keyframes fond-aurore-c { from { transform: translate3d(-4%, 8%, 0) scale(0.95); } to { transform: translate3d(6%, -10%, 1) scale(1.15); } }
@media (prefers-reduced-motion: reduce) { [data-fond-anime="aurore"] .fond-aurore-tache { animation: none; } }
`;

function teinte(variable: string, part: number): string {
  return `radial-gradient(closest-side, color-mix(in srgb, var(${variable}) ${part}%, transparent), transparent)`;
}

function Aurore() {
  return (
    <>
      <style>{CSS_AURORE}</style>
      <div
        className="fond-aurore-tache fond-aurore-a absolute -left-[10%] -top-[20%] h-[70%] w-[60%]"
        style={{ background: teinte('--accent', 30) }}
      />
      <div
        className="fond-aurore-tache fond-aurore-b absolute -right-[10%] top-[10%] h-[65%] w-[55%]"
        style={{ background: teinte('--info', 24) }}
      />
      <div
        className="fond-aurore-tache fond-aurore-c absolute -bottom-[25%] left-[20%] h-[70%] w-[60%]"
        style={{ background: teinte('--positive', 18) }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ constellation (canvas) */

interface Point {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const DISTANCE_LIEN = 140;
const LARGEUR_DEFAUT = 300;
const HAUTEUR_DEFAUT = 150;

function creerPoints(l: number, h: number): Point[] {
  const n = Math.min(60, Math.max(12, Math.round((l * h) / 18000)));
  return Array.from({ length: n }, () => {
    const angle = Math.random() * Math.PI * 2;
    const vitesse = 0.008 + Math.random() * 0.016; // px par ms
    return { x: Math.random() * l, y: Math.random() * h, vx: Math.cos(angle) * vitesse, vy: Math.sin(angle) * vitesse };
  });
}

function dessiner(ctx: CanvasRenderingContext2D, l: number, h: number, points: readonly Point[], couleur: string): void {
  ctx.clearRect(0, 0, l, h);
  ctx.strokeStyle = couleur;
  ctx.fillStyle = couleur;
  ctx.lineWidth = 1;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    if (!a) continue;
    for (let j = i + 1; j < points.length; j++) {
      const b = points[j];
      if (!b) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d >= DISTANCE_LIEN) continue;
      ctx.globalAlpha = 0.4 * (1 - d / DISTANCE_LIEN);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 0.75;
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function Constellation({ marche }: { marche: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const moteur = useRef<{ avancer: (dt: number) => void } | null>(null);

  useEffect(() => {
    const canvas = toile.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let l = LARGEUR_DEFAUT;
    let h = HAUTEUR_DEFAUT;
    let points: Point[] = [];
    let couleur = '#888888';
    let images = 0;

    const lireCouleur = () => {
      couleur = getComputedStyle(canvas).getPropertyValue('--accent').trim() || couleur;
    };
    const ajuster = () => {
      const nl = canvas.clientWidth || LARGEUR_DEFAUT;
      const nh = canvas.clientHeight || HAUTEUR_DEFAUT;
      const echelle = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(nl * echelle);
      canvas.height = Math.round(nh * echelle);
      ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
      if (points.length === 0) points = creerPoints(nl, nh);
      else
        for (const p of points) {
          p.x = (p.x / l) * nl;
          p.y = (p.y / h) * nh;
        }
      l = nl;
      h = nh;
      lireCouleur();
      dessiner(ctx, l, h, points, couleur);
    };
    moteur.current = {
      avancer: (dt) => {
        for (const p of points) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < 0 || p.x > l) p.vx = -p.vx;
          if (p.y < 0 || p.y > h) p.vy = -p.vy;
          p.x = Math.min(l, Math.max(0, p.x));
          p.y = Math.min(h, Math.max(0, p.y));
        }
        if (++images % 60 === 0) lireCouleur();
        dessiner(ctx, l, h, points, couleur);
      },
    };

    ajuster();
    let observateur: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observateur = new ResizeObserver(ajuster);
      observateur.observe(canvas);
    } else window.addEventListener('resize', ajuster);
    return () => {
      moteur.current = null;
      observateur?.disconnect();
      window.removeEventListener('resize', ajuster);
    };
  }, []);

  useBoucleImages(marche, IMAGES_PAR_SECONDE, (dt) => moteur.current?.avancer(dt));
  return <canvas ref={toile} className="absolute inset-0 h-full w-full" />;
}

/* ------------------------------------------------------------------ grille (SVG) */

const LARGEUR_VUE = 160;
const HAUTEUR_VUE = 90;
const NB_LIGNES = 10;
const NB_COLONNES = 16;
const PAS = 8;
const AMPLITUDE = 2.2;

function cheminLigne(i: number, phase: number, horizontale: boolean): string {
  const longueur = horizontale ? LARGEUR_VUE : HAUTEUR_VUE;
  const base = horizontale ? ((i + 0.5) * HAUTEUR_VUE) / NB_LIGNES : ((i + 0.5) * LARGEUR_VUE) / NB_COLONNES;
  let d = '';
  for (let s = 0; s <= longueur; s += PAS) {
    const decalage = AMPLITUDE * Math.sin(s * 0.07 + phase + i * 0.55);
    const x = horizontale ? s : base + decalage;
    const y = horizontale ? base + decalage : s;
    d += `${s === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d;
}

function Grille({ marche }: { marche: boolean }) {
  const chemins = useRef<Array<SVGPathElement | null>>([]);
  const phase = useRef(0);

  useBoucleImages(marche, IMAGES_PAR_SECONDE, (dt) => {
    phase.current += dt * 0.0011;
    chemins.current.forEach((el, k) => {
      if (!el) return;
      const horizontale = k < NB_LIGNES;
      el.setAttribute('d', cheminLigne(horizontale ? k : k - NB_LIGNES, phase.current, horizontale));
    });
  });

  const traits = [
    ...Array.from({ length: NB_LIGNES }, (_, i) => ({ i, horizontale: true })),
    ...Array.from({ length: NB_COLONNES }, (_, i) => ({ i, horizontale: false })),
  ];
  return (
    <svg
      className="absolute inset-0 h-full w-full text-line-strong"
      viewBox={`0 0 ${LARGEUR_VUE} ${HAUTEUR_VUE}`}
      preserveAspectRatio="none"
      focusable="false"
    >
      {traits.map((t, k) => (
        <path
          key={`${t.horizontale ? 'h' : 'v'}${t.i}`}
          ref={(el) => {
            chemins.current[k] = el;
          }}
          d={cheminLigne(t.i, 0, t.horizontale)}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ composant */

/**
 * Fond décoratif animé, à placer dans un conteneur `relative isolate` : il se place en absolu derrière le contenu
 * (`pointer-events: none`). Suspendu onglet masqué, figé si le mouvement est réduit.
 */
export function FondAnime({ variante = 'aurore', actif = true, className, ...reste }: FondAnimeProps) {
  const reduit = useMotionReduite();
  const visible = useOngletVisible();
  if (!actif) return null;
  const etat = reduit ? 'fixe' : visible ? 'anime' : 'pause';
  const marche = etat === 'anime';
  return (
    <div
      aria-hidden="true"
      data-fond-anime={variante}
      data-etat={etat}
      data-testid={reste['data-testid']}
      className={cx('pointer-events-none absolute inset-0 -z-10 overflow-hidden', className)}
    >
      {variante === 'aurore' && <Aurore />}
      {variante === 'constellation' && <Constellation marche={marche} />}
      {variante === 'grille' && <Grille marche={marche} />}
    </div>
  );
}
