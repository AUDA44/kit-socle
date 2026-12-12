import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { cx } from './cx';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import {
  compterNonLues,
  formaterDateNotification,
  libelleCloche,
  libellePastille,
  regrouperNotifications,
  type NotificationCentre,
} from './logiqueNotifications';

export type { NotificationCentre } from './logiqueNotifications';

export interface CentreNotificationsProps {
  notifications: readonly NotificationCentre[];
  /** Une notification est ouverte : à toi de la marquer lue. */
  onLue: (id: string) => void;
  onToutLu: () => void;
  /** Appelé à l'ouverture d'une notification (clic) ; le panneau se ferme. */
  onOuvrir?: (notification: NotificationCentre) => void;
  libelle?: string;
  /** Côté d'ancrage du panneau sous la cloche. */
  alignement?: 'debut' | 'fin';
  className?: string;
  'data-testid'?: string;
}

const FOCUS =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

/**
 * Cloche avec pastille des non lues et panneau de notifications (dialogue non modal) : « À traiter » puis « Déjà lues ».
 * Aucun stockage : les données et les actions viennent de l'appelant. Échap, clic extérieur ou sortie du focus ferment
 * le panneau ; le focus est rendu à la cloche après Échap.
 */
export function CentreNotifications({
  notifications,
  onLue,
  onToutLu,
  onOuvrir,
  libelle = 'Notifications',
  alignement = 'fin',
  className,
  ...reste
}: CentreNotificationsProps) {
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const [annonce, setAnnonce] = useState('');
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  /** Position du panneau, calculée à l'ouverture depuis la cloche : il est rendu dans `document.body` (couche flottante). */
  const [position, setPosition] = useState<CSSProperties>({});
  const dedans = (n: Node | null) => n !== null && (!!racine.current?.contains(n) || !!panneau.current?.contains(n));

  const { aTraiter, dejaLues } = useMemo(() => regrouperNotifications(notifications), [notifications]);
  const nonLues = compterNonLues(notifications);

  useEffect(() => {
    if (ouvert) panneau.current?.focus();
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert) return;
    const surClic = (e: MouseEvent) => {
      if (!dedans(e.target as Node)) setOuvert(false);
    };
    const surTouche = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setOuvert(false);
      bouton.current?.focus();
    };
    document.addEventListener('mousedown', surClic);
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('mousedown', surClic);
      document.removeEventListener('keydown', surTouche);
    };
  }, [ouvert]);

  const ouvrir = (n: NotificationCentre) => {
    if (!n.lue) onLue(n.id);
    onOuvrir?.(n);
    if (n.lien || onOuvrir) setOuvert(false);
  };

  const toutLu = () => {
    onToutLu();
    setAnnonce('Toutes les notifications ont été marquées comme lues');
  };

  const element = (n: NotificationCentre): ReactNode => {
    const contenu = (
      <>
        <span
          aria-hidden="true"
          className={cx('mt-1.5 h-2 w-2 flex-none rounded-full', n.lue ? 'bg-transparent' : 'bg-accent')}
          data-testid={n.lue ? undefined : 'notification-point'}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cx('text-[14px] text-ink', !n.lue && 'font-semibold')}>{n.titre}</span>
          {n.texte && <span className="text-[13px] text-muted">{n.texte}</span>}
          <time dateTime={n.date} className="text-[12px] text-ink-3">
            {formaterDateNotification(n.date)}
          </time>
        </span>
      </>
    );
    const classes = cx('flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left no-underline', FOCUS, 'hover:bg-surface-hover');
    if (n.lien) {
      return (
        <a href={n.lien} onClick={() => ouvrir(n)} className={classes}>
          {contenu}
        </a>
      );
    }
    if (n.lue && !onOuvrir) return <div className={cx(classes, 'hover:bg-transparent')}>{contenu}</div>;
    return (
      <button type="button" onClick={() => ouvrir(n)} className={classes}>
        {contenu}
      </button>
    );
  };

  const groupe = (cle: string, titre: string, liste: readonly NotificationCentre[]) =>
    liste.length > 0 && (
      <section aria-labelledby={`${id}-${cle}`} data-testid={`notifications-${cle}`}>
        <h3 id={`${id}-${cle}`} className="m-0 px-3 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-wide text-muted">
          {titre} ({liste.length})
        </h3>
        <ul className="m-0 list-none p-0">
          {liste.map((n) => (
            <li key={n.id}>{element(n)}</li>
          ))}
        </ul>
      </section>
    );

  return (
    <div ref={racine} className={cx('relative inline-block', className)}>
      <button
        ref={bouton}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        aria-controls={ouvert ? `${id}-panneau` : undefined}
        aria-label={libelleCloche(nonLues)}
        data-testid={reste['data-testid'] ?? 'notifications-bouton'}
        onClick={() => {
          const r = bouton.current?.getBoundingClientRect();
          if (r)
            setPosition(
              alignement === 'fin'
                ? { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) }
                : // Panneau aligné sur la cloche, mais jamais hors de l'écran (cloche à droite de l'en-tête mobile).
                  { top: r.bottom + 8, left: Math.max(8, Math.min(r.left, window.innerWidth - Math.min(352, window.innerWidth - 32) - 8)) },
            );
          setOuvert((o) => !o);
        }}
        className={cx(
          'relative inline-flex h-10 w-10 items-center justify-center rounded-ctl border border-line-strong bg-surface text-ink-2 hover:bg-surface-hover',
          FOCUS,
        )}
      >
        <Icon nom="cloche" taille={18} epaisseur={2} />
        {nonLues > 0 && (
          <span
            aria-hidden="true"
            data-testid="notifications-pastille"
            className="absolute -right-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-danger-solid px-1 text-[11px] font-semibold leading-[18px] text-accent-ink"
          >
            {libellePastille(nonLues)}
          </span>
        )}
      </button>
      <div role="status" aria-live="polite" className="sr-only">
        {annonce}
      </div>
      {ouvert &&
        createPortal(
          <div
            ref={panneau}
            style={position}
            id={`${id}-panneau`}
            role="dialog"
            aria-label={libelle}
            tabIndex={-1}
            data-testid="notifications-panneau"
            onBlur={(e) => {
              const suivant = e.relatedTarget as Node | null;
              if (suivant && !dedans(suivant)) setOuvert(false);
            }}
            className={cx(
              'surface surface-flottante fixed z-50 flex max-h-[28rem] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-line shadow-pop focus:outline-none',
            )}
          >
            <header className="flex items-center gap-2 border-b border-line px-3 py-2">
              <h2 className="m-0 flex-1 text-[15px] font-semibold">{libelle}</h2>
              <Button taille="sm" variante="fantome" disabled={nonLues === 0} onClick={toutLu} data-testid="notifications-tout-lu">
                Tout marquer comme lu
              </Button>
            </header>
            <div className="flex-1 overflow-y-auto p-1">
              {notifications.length === 0 ? (
                <EmptyState titre="Aucune notification" icone="cloche" className="py-8">
                  Vous êtes à jour.
                </EmptyState>
              ) : (
                <>
                  {groupe('a-traiter', 'À traiter', aTraiter)}
                  {groupe('deja-lues', 'Déjà lues', dejaLues)}
                  {aTraiter.length === 0 && <p className="m-0 px-3 py-2 text-[13px] text-muted">Rien à traiter.</p>}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
