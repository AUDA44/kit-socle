import { useContext, useState, type ReactNode } from 'react';
import { Button, Icon, Kbd, PageHeader } from '@core/ui';
import { useShell } from './contexte';
import { ContexteStockageReact } from './demarrage/contexte';
import { useTheme } from './ThemeProvider';
import { parseHash, formatHash, ROUTE_PAR_DEFAUT, useRoute } from './router';

export interface PageProps {
  titre: ReactNode;
  /** Actions propres à l'écran, affichées après la recherche et le bouton Présentation. */
  actions?: ReactNode;
  /** Remplace le fil par défaut (projet · date). */
  fil?: ReactNode;
  pleinePage?: boolean;
  condensable?: boolean;
  children?: ReactNode;
  'data-testid'?: string;
}

/** Rappel du mode démonstration sur chaque écran : les données sont fictives et rien n’est enregistré. */
function MentionDemo() {
  const stockage = useContext(ContexteStockageReact);
  if (stockage?.mode !== 'demo') return null;
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full border border-accent-soft-line bg-accent-soft px-2.5 text-[12px] font-medium leading-5 text-accent-soft-ink"
      data-testid="mention-demo"
    >
      Démonstration · données fictives, rien n’est enregistré
      <button
        type="button"
        onClick={stockage.quitterDemo}
        className="underline underline-offset-2 hover:no-underline"
        data-testid="quitter-demo-mention"
      >
        Quitter
      </button>
    </span>
  );
}

/** Gabarit commun des écrans : en-tête (fil, titre, recherche, présentation, actions) puis contenu. */
export function Page({ titre, actions, fil, pleinePage = false, condensable = false, children, ...reste }: PageProps) {
  const { fil: filShell, presentation, basculerPresentation, refRecherche } = useShell();
  const { theme, basculerTheme, modeImpose } = useTheme();
  const prochainTheme = theme === 'sombre' ? 'clair' : 'sombre';
  const libellePresentation = presentation ? 'Quitter la présentation' : pleinePage ? 'Pleine page' : 'Présentation';
  const [compact, setCompact] = useState(false);
  const { emplacement } = useRoute();
  const retour = parseHash(emplacement.query.retourDashboard ?? '');
  const retourDashboard = retour.chemin === ROUTE_PAR_DEFAUT ? formatHash(retour.chemin, retour.query) : null;
  return (
    <div className={compact ? 'page-condensee flex flex-col gap-2' : 'flex flex-col gap-5'} data-testid={reste['data-testid']}>
      <PageHeader
        fil={fil ?? filShell}
        mention={<MentionDemo />}
        titre={titre}
        actions={
          <>
            {!compact && (
              <label
                className="flex min-h-10 min-w-[12rem] items-center gap-2 rounded-ctl border border-line-strong bg-surface px-3 text-muted"
                data-masquer-presentation=""
                data-recherche-entete=""
              >
                <Icon nom="recherche" taille={16} epaisseur={2} />
                <span className="sr-only">Rechercher</span>
                <input
                  ref={refRecherche}
                  type="search"
                  placeholder="Rechercher…"
                  className="w-0 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted"
                  data-testid="recherche-globale"
                />
                {/* Raccourci clavier masqué sur écran tactile sans souris (téléphone, tablette) : il n'y sert à rien. */}
                <span className="contents [@media(hover:none)]:hidden">
                  <Kbd>Ctrl K</Kbd>
                </span>
              </label>
            )}
            {!modeImpose && (
              <Button
                icone={theme === 'sombre' ? 'soleil' : 'lune'}
                iconeSeule
                onClick={basculerTheme}
                aria-label={`Passer au thème ${prochainTheme}`}
                title={`Passer au thème ${prochainTheme}`}
                data-testid="bascule-theme"
              />
            )}
            <Button
              icone="presentation"
              iconeSeule
              onClick={basculerPresentation}
              aria-pressed={presentation}
              aria-label={libellePresentation}
              title={pleinePage ? 'Afficher en pleine page (P), Échap pour quitter' : 'Mode présentation (P)'}
              data-testid="bouton-presentation"
            >
              <span className="sr-only">{libellePresentation}</span>
            </Button>
            {!compact && (
              <div className="contents" data-masquer-presentation="">
                {actions}
              </div>
            )}
            {condensable && (
              <Button
                taille="sm"
                onClick={() => setCompact((courant) => !courant)}
                aria-label={compact ? 'Développer l’en-tête' : 'Condenser l’en-tête'}
                title={compact ? 'Développer l’en-tête' : 'Condenser l’en-tête'}
                aria-expanded={!compact}
                data-testid="condenser-entete"
                data-masquer-presentation=""
              >
                <Icon nom={compact ? 'chevron-bas' : 'chevron-gauche'} taille={16} />
              </Button>
            )}
          </>
        }
      />
      {retourDashboard && (
        <a
          href={retourDashboard}
          className="self-start rounded-ctl px-2 py-1 text-[13px] font-medium hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          data-testid="retour-dashboard"
        >
          ← Retour au tableau de bord
        </a>
      )}
      {children}
    </div>
  );
}
