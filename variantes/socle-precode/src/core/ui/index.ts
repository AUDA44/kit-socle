export { Avatar, AvatarStack, couleurAvatar, initiales } from './Avatar';
export { Banner, type TonBanner } from './Banner';
export { Button, classesBouton, type VarianteBouton } from './Button';
export { Card, CardTitle, classesCarte, delaiCascade } from './Card';
export { Champ, type ChampProps } from './Champ';
export { Chip } from './Chip';
export { cx } from './cx';
export { Dialog } from './Dialog';
export { Drawer } from './Drawer';
export { EmptyState } from './EmptyState';
export { FilterBar, FiltreListe, SeparateurFiltres, type FiltreListeProps } from './FilterBar';
export { Icon, NOMS_ICONES, type NomIcone } from './Icon';
export { Kbd } from './Kbd';
export { KpiCard } from './KpiCard';
export { PageHeader } from './PageHeader';
export { ProgressBar, type SegmentProgression } from './ProgressBar';
export { Ring } from './Ring';
export { RepereJalon } from './RepereJalon';
export { Segmented, type OptionSegmented } from './Segmented';
export { Table, TexteSouple, type ColonneTable, type TexteSoupleProps } from './Table';
export { Tag, type TonTag } from './Tag';
export { ToastProvider, useToast, type OptionsToast } from './Toast';
export { Assistant, type AssistantProps, type EtapeAssistant } from './Assistant';
export { ChampDate, ChampDateCompact, type ChampDateCompactProps, type ChampDateProps } from './ChampDate';
export { ChampNombre, type ChampNombreProps } from './ChampNombre';
export { Curseur, type CurseurProps } from './Curseur';
export { FondAnime, type FondAnimeProps, type VarianteFond } from './FondAnime';
export { Historique, type EvenementHistorique, type HistoriqueProps } from './Historique';
export { Interrupteur, type InterrupteurProps } from './Interrupteur';
export { MenuActions, type ActionMenu, type MenuActionsProps } from './MenuActions';
export { MultiSelection, type MultiSelectionProps, type OptionMultiSelection } from './MultiSelection';
export { Selection, type OptionSelection, type SelectionProps } from './Selection';
export { Squelette, type SqueletteProps, type VarianteSquelette } from './Squelette';
export { TableauPagine, type ColonneTableauPagine, type TableauPagineProps } from './TableauPagine';
export { useOngletVisible } from './useOngletVisible';
export { CalendrierMois, type CalendrierMoisProps, type EvenementCalendrier, type TonEvenement } from './CalendrierMois';
export { CentreNotifications, type CentreNotificationsProps, type NotificationCentre } from './CentreNotifications';
export { Kanban, type ColonneKanban, type KanbanProps } from './Kanban';
// Graphiques (Recharts) : importer depuis '@core/ui/graphiques', pour que le poids ne soit payé que par les écrans qui en ont.
// v18 : composants issus d'une application construite avec le kit (plannings, saisie de temps, fiches à onglets).
export { ZoneTexte, type ZoneTexteProps } from './ZoneTexte';
export { formaterDate, formaterEuros, formaterPourcent } from './format';
export { Onglets, type Onglet, type OngletsProps } from './Onglets';
export {
  Gantt,
  type BarreGantt,
  type EchelleGantt,
  type ElementGantt,
  type EtatJalonGantt,
  type GanttProps,
  type GroupeGantt,
  type JalonGantt,
  type LigneGantt,
  type TonGantt,
} from './Gantt';
export {
  GrilleCharge,
  type CaseGrilleCharge,
  type ColonneGrilleCharge,
  type GrilleChargeProps,
  type GroupeGrilleCharge,
  type LigneGrilleCharge,
  type NiveauCaseCharge,
  type PositionCase,
} from './GrilleCharge';
export {
  FeuilleTemps,
  formaterDemiJours,
  type ColonneFinFeuilleTemps,
  type FeuilleTempsProps,
  type JourFeuilleTemps,
  type LigneFeuilleTemps,
} from './FeuilleTemps';
export { IconeMeteo, LIBELLES_METEO, Meteo, ordreMeteo, TONS_METEO, type MeteoProps, type NiveauMeteo } from './Meteo';
export { ListeAlertes, type ListeAlertesProps } from './ListeAlertes';
export { compterParCategorie, LIBELLES_GRAVITE, trierAlertes, type AlerteListe, type GraviteAlerte } from './logiqueAlertes';
