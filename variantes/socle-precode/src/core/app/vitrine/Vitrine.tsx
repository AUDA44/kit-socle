/**
 * Vitrine de la bibliothèque d'interface (S11) : chaque composant, avec des données fictives, dans le thème et le mode
 * choisis en haut de page. Référence des modules et support des passes de design et de relecture.
 * Disponible seulement en développement (`npm run dev`, puis `#/vitrine`) : jamais dans le fichier livré.
 */
import { useState, type ReactNode } from 'react';
import { useTheme } from '@core/app/ThemeProvider';
import { themesProposables } from '@core/themes';
import {
  Assistant,
  Button,
  CalendrierMois,
  CentreNotifications,
  Card,
  CardTitle,
  ChampDate,
  ChampDateCompact,
  ZoneTexte,
  ChampNombre,
  Curseur,
  EmptyState,
  FondAnime,
  Gantt,
  FeuilleTemps,
  GrilleCharge,
  Historique,
  Interrupteur,
  Kanban,
  KpiCard,
  ListeAlertes,
  Meteo,
  Onglets,
  MenuActions,
  MultiSelection,
  Segmented,
  Selection,
  Squelette,
  TableauPagine,
  Tag,
  useToast,
  type ColonneTableauPagine,
  type LigneGantt,
  type LigneGrilleCharge,
  type ColonneGrilleCharge,
  type JourFeuilleTemps,
  type LigneFeuilleTemps,
  type NiveauCaseCharge,
  type NotificationCentre,
  type VarianteFond,
} from '@core/ui';
import {
  CarteChaleur,
  GraphiqueAnneau,
  GraphiqueBarres,
  GraphiqueBurndown,
  GraphiqueCourbe,
  GraphiqueEntonnoir,
  GraphiqueJauge,
  GraphiqueRadar,
  Sparkline,
} from '@core/ui/graphiques';

interface Materiel {
  etiquette: string;
  type: string;
  etat: string;
  prets: number;
}

const TYPES = ['PC', 'Écran', 'Badge', 'Autre'];
const ETATS = ['Disponible', 'Prêté', 'En panne'];
const MATERIELS: Materiel[] = Array.from({ length: 137 }, (_, i) => ({
  etiquette: `MAT-${String(i + 1).padStart(3, '0')}`,
  type: TYPES[i % TYPES.length] ?? 'Autre',
  etat: ETATS[(i * 7) % ETATS.length] ?? 'Disponible',
  prets: (i * 13) % 17,
}));

const COLONNES: ReadonlyArray<ColonneTableauPagine<Materiel>> = [
  { cle: 'etiquette', entete: 'Étiquette', rendu: (m) => m.etiquette, mono: true, triable: true, valeurTri: (m) => m.etiquette },
  { cle: 'type', entete: 'Type', rendu: (m) => m.type, triable: true, valeurTri: (m) => m.type },
  { cle: 'etat', entete: 'État', rendu: (m) => <Tag ton={m.etat === 'En panne' ? 'bloquant' : 'neutre'}>{m.etat}</Tag> },
  { cle: 'prets', entete: 'Prêts', rendu: (m) => m.prets, alignement: 'droite', triable: true, valeurTri: (m) => m.prets },
];

const SEMAINES = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'].map((s, i) => ({ semaine: s, prets: 12 + i * 3, retours: 10 + i * 2 }));
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];
const CRENEAUX = ['Matin', 'Midi', 'Après-midi'];

/** Grille de charge fictive : 2 équipes, 16 semaines, les cinq niveaux, des hachures (proposé) et des absences. */
const COLONNES_GRILLE: readonly ColonneGrilleCharge[] = Array.from({ length: 16 }, (_, i) => ({
  id: `S${45 + i}`,
  libelle: `S${45 + i}`,
  info: `Semaine ${45 + i}`,
  courante: i === 2,
  marque: i === 7,
}));
const NIVEAUX_GRILLE: readonly NiveauCaseCharge[] = ['sous_charge', 'normale', 'normale', 'surcharge', 'normale', 'absent', 'indisponible'];
const LIGNES_GRILLE: readonly LigneGrilleCharge[] = ['Ana', 'Bruno', 'Chloé', 'David', 'Emma'].map((nom, i) => ({
  id: `vg${i}`,
  libelle: nom,
  titre: nom,
  groupe: i < 3 ? 'atelier' : 'logistique',
  cases: new Map(
    COLONNES_GRILLE.map((c, j) => {
      const niveau = NIVEAUX_GRILLE[(i * 3 + j) % NIVEAUX_GRILLE.length]!;
      const texte = niveau === 'absent' ? 'Absent' : `${(i + j) % 6} j`;
      return [
        c.id,
        {
          texte,
          detail: niveau === 'absent' ? undefined : 'sur 4 j',
          niveau,
          proposee: (i + j) % 5 === 0,
          absence: (i + j) % 9 === 0 ? 'validee' : null,
          libelle: `${nom}, ${c.info} : ${texte}`,
        },
      ];
    }),
  ),
}));

/** Feuille de temps fictive : un férié, un jour non travaillé, une demi-journée d'absence, une ligne en lecture seule. */
const JOURS_FEUILLE: readonly JourFeuilleTemps[] = [
  { id: 'j1', libelle: 'Lun.', detail: '21/12', nom: 'lundi 21 décembre', max: 1, motif: 'Congés l’après-midi' },
  { id: 'j2', libelle: 'Mar.', detail: '22/12', nom: 'mardi 22 décembre', max: 2 },
  { id: 'j3', libelle: 'Mer.', detail: '23/12', nom: 'mercredi 23 décembre', max: 0, motif: 'Jour non travaillé' },
  { id: 'j4', libelle: 'Jeu.', detail: '24/12', nom: 'jeudi 24 décembre', max: 2 },
  { id: 'j5', libelle: 'Ven.', detail: '25/12', nom: 'vendredi 25 décembre', max: 0, motif: 'Jour férié (Noël)' },
];
const LIGNES_FEUILLE: readonly LigneFeuilleTemps[] = [
  {
    id: 'a',
    titre: 'Inventaire de l’atelier',
    libelle: 'Inventaire de l’atelier',
    ton: 'chart-1',
    valeurs: [1, 2, 0, 1, 0],
    modifiable: true,
  },
  {
    id: 'b',
    titre: 'Déménagement',
    libelle: 'Déménagement',
    ton: 'chart-2',
    valeurs: [0, 0, 0, 1, 0],
    modifiable: false,
    motif: 'Projet en pause',
  },
  { id: 'c', titre: 'Autre activité', libelle: 'Autre activité', valeurs: [0, 0, 0, 0, 0], modifiable: true },
];

/** Planning fictif (Gantt) : deux groupes, des barres avec avancement, une annulée, des jalons dans les trois états. */
const GROUPES_GANTT = [
  { id: 'atelier', libelle: 'Atelier', ton: 'chart-1' as const },
  { id: 'logistique', libelle: 'Logistique', ton: 'chart-2' as const },
];
const LIGNES_GANTT: readonly LigneGantt[] = [
  {
    id: 'g1',
    groupe: 'atelier',
    libelle: 'Renouvellement des PC',
    titre: 'Renouvellement des PC',
    barres: [
      {
        id: 'g1b',
        debut: '2026-09-01',
        fin: '2027-01-29',
        libelle: 'Renouvellement des PC, du 01/09/2026 au 29/01/2027, 60 %',
        ton: 'chart-1',
        avancement: 0.6,
      },
    ],
    jalons: [
      { id: 'g1j1', date: '2026-10-15', libelle: 'Lot 1 livré le 14/10/2026', etat: 'atteint' },
      { id: 'g1j2', date: '2026-11-13', libelle: 'Lot 2 prévu le 13/11/2026, en retard', etat: 'en_retard' },
      { id: 'g1j3', date: '2027-01-15', libelle: 'Lot 3 prévu le 15/01/2027', etat: 'a_venir' },
    ],
  },
  {
    id: 'g2',
    groupe: 'atelier',
    libelle: 'Écrans des salles de réunion',
    titre: 'Écrans des salles de réunion',
    barres: [
      {
        id: 'g2b',
        debut: '2026-12-01',
        fin: '2027-03-31',
        libelle: 'Écrans des salles de réunion, du 01/12/2026 au 31/03/2027',
        ton: 'chart-1',
      },
    ],
  },
  {
    id: 'g3',
    groupe: 'logistique',
    libelle: 'Inventaire annuel',
    titre: 'Inventaire annuel',
    barres: [
      {
        id: 'g3b',
        debut: '2026-11-02',
        fin: '2026-12-18',
        libelle: 'Inventaire annuel, du 02/11/2026 au 18/12/2026, 30 %',
        ton: 'chart-2',
        avancement: 0.3,
      },
    ],
  },
  {
    id: 'g4',
    groupe: 'logistique',
    libelle: 'Déménagement du stock (annulé)',
    titre: 'Déménagement du stock',
    barres: [
      { id: 'g4b', debut: '2026-10-01', fin: '2027-02-26', libelle: 'Déménagement du stock, annulé', ton: 'chart-2', pointille: true },
    ],
  },
];

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <Card>
      <CardTitle titre={titre} />
      <div className="mt-3 flex flex-col gap-4">{children}</div>
    </Card>
  );
}

export function Vitrine() {
  const { apparence, definirApparence, definirMode, theme } = useTheme();
  const toast = useToast();
  const [type, setType] = useState<string>('');
  const [types, setTypes] = useState<string[]>(['PC']);
  const [actif, setActif] = useState(true);
  const [seuil, setSeuil] = useState(40);
  const [onglet, setOnglet] = useState<'synthese' | 'equipe' | 'journal'>('synthese');
  const [quantite, setQuantite] = useState<number | null>(3);
  const [date, setDate] = useState('');
  const [fond, setFond] = useState<VarianteFond>('aurore');
  const [chargement, setChargement] = useState(false);
  const [succes, setSucces] = useState(false);
  const [cartes, setCartes] = useState(() => MATERIELS.slice(0, 8));
  const [notifications, setNotifications] = useState<NotificationCentre[]>([
    { id: 'n1', titre: 'MAT-012 en retard', texte: 'Retour prévu le 19/11.', date: '2026-11-21T08:05:00', lue: false },
    { id: 'n2', titre: 'Nouveau prêt', texte: 'MAT-031 prêté à la Finance.', date: '2026-11-20T09:12:00', lue: false },
    { id: 'n3', titre: 'Import terminé', date: '2026-11-19T17:00:00', lue: true },
  ]);

  return (
    <div className="flex flex-col gap-4" data-testid="page-vitrine">
      <Section titre="Thème et mode">
        <div className="flex flex-wrap items-end gap-4">
          <Selection
            libelle="Thème (aperçu pour vous seulement)"
            options={themesProposables().map((t) => ({ valeur: t.id, libelle: t.nom }))}
            valeur={apparence.theme}
            onChange={(t) => t && definirApparence({ ...apparence, theme: t }, { memoriser: false })}
          />
          <Segmented
            libelle="Mode"
            options={[
              { valeur: 'clair', libelle: 'Clair' },
              { valeur: 'sombre', libelle: 'Sombre' },
            ]}
            valeur={theme}
            onChange={definirMode}
          />
        </div>
      </Section>

      <Section titre="Boutons et actions">
        <div className="flex flex-wrap items-center gap-2">
          <Button variante="primaire">Primaire</Button>
          <Button>Secondaire</Button>
          <Button variante="fantome">Fantôme</Button>
          <Button variante="danger">Danger</Button>
          <Button icone="plus" iconeSeule aria-label="Ajouter" />
          <Button disabled>Désactivé</Button>
          <Button
            variante="primaire"
            chargement={chargement}
            succes={succes}
            onClick={() => {
              setChargement(true);
              setSucces(false);
              window.setTimeout(() => {
                setChargement(false);
                setSucces(true);
              }, 1200);
            }}
          >
            Enregistrer
          </Button>
          <MenuActions
            actions={[
              { id: 'dupliquer', libelle: 'Dupliquer', onSelect: () => toast.afficher({ message: 'Dupliqué.' }) },
              { id: 'exporter', libelle: 'Exporter', onSelect: () => toast.afficher({ message: 'Exporté.' }) },
              {
                id: 'supprimer',
                libelle: 'Supprimer',
                danger: true,
                onSelect: () => toast.afficher({ message: 'Supprimé.', ton: 'erreur' }),
              },
            ]}
          />
          <Button
            onClick={() =>
              toast.afficher({ message: 'Matériel MAT-012 supprimé.', action: { libelle: 'Annuler', onClick: () => undefined } })
            }
          >
            Toast avec « Annuler »
          </Button>
        </div>
      </Section>

      <Section titre="Saisie">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <Selection
            libelle="Type de matériel"
            optionVide="Choisir…"
            options={TYPES.map((t) => ({ valeur: t, libelle: t }))}
            valeur={type}
            onChange={setType}
            aide="Liste fermée."
          />
          <MultiSelection
            libelle="Types suivis"
            options={TYPES.map((t) => ({ valeur: t, libelle: t }))}
            valeur={types}
            onChange={setTypes}
          />
          <ChampNombre libelle="Quantité" valeur={quantite} onChange={setQuantite} min={1} max={10} />
          <ChampDate
            libelle="Retour prévu"
            valeur={date}
            onChange={setDate}
            min="2026-01-01"
            aide="Saisie jj/mm/aaaa ou calendrier (Alt + flèche bas)."
          />
          <span className="flex items-center gap-2 text-[13px] text-muted">
            <span aria-hidden="true">Variante compacte (barre de filtres)</span>
            <ChampDateCompact aria-label="Date, variante compacte" valeur={date} onChange={setDate} />
          </span>
          <ZoneTexte libelle="Commentaire" aide="Plusieurs lignes ; même apparence que les champs." rows={3} />
          <Interrupteur libelle="Alerte de retard" actif={actif} onChange={setActif} aide="Prévenir le gestionnaire." />
          <Curseur libelle="Seuil d’alerte" valeur={seuil} onChange={setSeuil} min={0} max={100} unite="%" />
        </div>
      </Section>

      <Section titre="Indicateurs">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          <KpiCard libelle="Prêts en cours" valeur={42} serie={[30, 34, 31, 38, 40, 42]} tendance={{ texte: '+5 %', ton: 'succes' }} />
          <KpiCard libelle="En retard" valeur={7} serie={[3, 4, 6, 5, 8, 7]} tendance={{ texte: '+2', ton: 'bloquant' }} />
          <KpiCard libelle="Disponibles" valeur={88} complement="/ 137" />
        </div>
        <Sparkline valeurs={[3, 5, 4, 8, 6, 9, 7]} libelle="Tendance des prêts sur 7 jours" />
      </Section>

      <Section titre="Graphiques">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <GraphiqueCourbe
            titre="Prêts et retours par semaine"
            donnees={SEMAINES}
            cleX="semaine"
            series={[
              { cle: 'prets', libelle: 'Prêts' },
              { cle: 'retours', libelle: 'Retours', trait: 'pointille' },
            ]}
          />
          <GraphiqueBarres
            titre="Prêts par semaine (empilés)"
            donnees={SEMAINES}
            cleX="semaine"
            empile
            series={[
              { cle: 'prets', libelle: 'Prêts' },
              { cle: 'retours', libelle: 'Retours' },
            ]}
          />
          <GraphiqueAnneau
            titre="Parc par état"
            parts={ETATS.map((e) => ({ libelle: e, valeur: MATERIELS.filter((m) => m.etat === e).length }))}
          />
          <GraphiqueJauge titre="Taux de disponibilité" valeur={64} />
          <GraphiqueEntonnoir
            titre="Demandes de prêt"
            etapes={[
              { libelle: 'Demandées', valeur: 120 },
              { libelle: 'Validées', valeur: 96 },
              { libelle: 'Prêtées', valeur: 88 },
              { libelle: 'Rendues', valeur: 80 },
            ]}
          />
          <GraphiqueBurndown
            titre="Retours attendus"
            points={[
              { libelle: 'J1', reel: 20, ideal: 20 },
              { libelle: 'J2', reel: 17, ideal: 15 },
              { libelle: 'J3', reel: 12, ideal: 10 },
              { libelle: 'J4', reel: null, ideal: 5 },
              { libelle: 'J5', reel: null, ideal: 0 },
            ]}
          />
          <GraphiqueRadar
            titre="Qualité par domaine"
            donnees={['Sécurité', 'RGPD', 'Accessibilité', 'Sobriété', 'Robustesse'].map((d, i) => ({ domaine: d, score: 60 + i * 8 }))}
            cleAxe="domaine"
            series={[{ cle: 'score', libelle: 'Score' }]}
            max={100}
          />
          <CarteChaleur
            titre="Prêts par jour et créneau"
            lignes={JOURS}
            colonnes={CRENEAUX}
            cellules={JOURS.flatMap((j, i) => CRENEAUX.map((c, k) => ({ ligne: j, colonne: c, valeur: (i * 3 + k * 5) % 9 })))}
          />
        </div>
      </Section>

      <Section titre="Données">
        <TableauPagine
          legende="Parc de matériel"
          colonnes={COLONNES}
          lignes={MATERIELS}
          cleLigne={(m) => m.etiquette}
          recherchable
          texteLigne={(m) => `${m.etiquette} ${m.type} ${m.etat}`}
          selectionnable
          premiereColonneFigee
        />
      </Section>

      <Section titre="Historique d’une fiche">
        <Historique
          evenements={[
            { date: '2026-11-20T09:12:00', auteur: 'Gestionnaire', action: 'Prêt à Alex Martin (Finance)' },
            { date: '2026-11-20T17:40:00', auteur: 'Gestionnaire', action: 'Retour prévu repoussé au 27/11' },
            { date: '2026-11-21T08:05:00', auteur: 'Système', action: 'Alerte de retard envoyée' },
          ]}
        />
      </Section>

      <Section titre="Kanban (glisser-déposer ou clavier)">
        <Kanban
          libelle="Matériel par état"
          colonnes={ETATS.map((e) => ({ id: e, titre: e, limite: e === 'En panne' ? 2 : undefined }))}
          cartes={cartes}
          colonneDe={(m) => m.etat}
          cleCarte={(m) => m.etiquette}
          libelleCarte={(m) => `${m.etiquette} (${m.type})`}
          rendreCarte={(m) => (
            <span className="text-[13px]">
              <b className="font-mono">{m.etiquette}</b> · {m.type}
            </span>
          )}
          onDeplacer={(m, vers) => setCartes((cs) => cs.map((c) => (c.etiquette === m.etiquette ? { ...c, etat: vers } : c)))}
          peutDeplacer={(m, vers) =>
            m.type === 'Badge' && vers === 'En panne' ? 'Un badge ne se déclare pas en panne : désactivez-le.' : null
          }
        />
      </Section>

      <Section titre="Gantt (planning, clavier)">
        <Gantt
          libelle="Planning du parc"
          titreLignes="Chantier"
          groupes={GROUPES_GANTT}
          lignes={LIGNES_GANTT}
          aujourdhui="2026-11-21"
          onActiver={(ligne) => toast.afficher({ message: `Ouvrir « ${ligne.libelle} »`, ton: 'info' })}
        />
      </Section>

      <Section titre="Grille de charge (personne × semaine, clavier)">
        <GrilleCharge
          libelle="Charge de l’équipe"
          titreLignes="5 personnes"
          groupes={GROUPES_GANTT}
          lignes={LIGNES_GRILLE}
          colonnes={COLONNES_GRILLE}
          onActiver={(ligne, colonne) => toast.afficher({ message: `Ouvrir ${ligne.libelle}, ${colonne.libelle}`, ton: 'info' })}
        />
      </Section>

      <Section titre="Feuille de temps (demi-journées, clavier)">
        <FeuilleVitrine />
      </Section>

      <Section titre="Onglets, météo et alertes">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <Onglets
            libelle="Fiche du matériel"
            actif={onglet}
            onChange={setOnglet}
            onglets={[
              { id: 'synthese', libelle: 'Synthèse', contenu: <p className="text-[14px] text-ink-2">Portable prêté à la Finance.</p> },
              {
                id: 'equipe',
                libelle: 'Emprunteurs',
                compteur: 3,
                contenu: <p className="text-[14px] text-ink-2">3 emprunteurs cette année.</p>,
              },
              { id: 'journal', libelle: 'Journal', compteur: 5, contenu: <p className="text-[14px] text-ink-2">5 événements.</p> },
            ]}
          />
          <div className="flex flex-wrap items-start gap-2">
            <Meteo niveau="vert" />
            <Meteo niveau="orange" motif="retour dans 2 jours" />
            <Meteo niveau="rouge" motif="retard de 3 jours" />
            <Meteo niveau="aucun" />
          </div>
          <ListeAlertes
            className="lg:col-span-2"
            libelle="À traiter"
            categories={[
              { id: 'retards', libelle: 'Retards' },
              { id: 'stock', libelle: 'Stock' },
            ]}
            alertes={[
              { id: 'a1', gravite: 'critique', categorie: 'retards', titre: 'MAT-012 en retard', detail: 'Retour prévu le 19/11' },
              { id: 'a2', gravite: 'attention', categorie: 'stock', titre: 'Plus que 2 écrans disponibles' },
              { id: 'a3', gravite: 'info', categorie: 'retards', titre: 'MAT-031 à rendre demain' },
            ]}
          />
        </div>
      </Section>

      <Section titre="Calendrier et notifications">
        <div className="flex justify-end">
          <CentreNotifications
            notifications={notifications}
            onLue={(id) => setNotifications((ns) => ns.map((n) => (n.id === id ? { ...n, lue: true } : n)))}
            onToutLu={() => setNotifications((ns) => ns.map((n) => ({ ...n, lue: true })))}
          />
        </div>
        <CalendrierMois
          aujourdhui="2026-11-21"
          evenements={[
            { id: 'e1', date: '2026-11-18', dateFin: '2026-11-20', libelle: 'Prêt MAT-012' },
            { id: 'e2', date: '2026-11-24', libelle: 'Retour MAT-031' },
            { id: 'e3', date: '2026-11-24', libelle: 'Inventaire' },
          ]}
        />
      </Section>

      <Section titre="Assistant">
        <Assistant
          libelle="Nouveau prêt"
          etapes={[
            { cle: 'materiel', titre: 'Matériel', contenu: <p className="m-0">Choisir le matériel disponible.</p> },
            { cle: 'emprunteur', titre: 'Emprunteur', contenu: <p className="m-0">Nom et service de l’emprunteur.</p> },
            { cle: 'dates', titre: 'Dates', contenu: <p className="m-0">Date de prêt et retour prévu.</p> },
          ]}
          onTerminer={() => toast.afficher({ message: 'Prêt enregistré.', ton: 'succes' })}
        />
      </Section>

      <Section titre="Retours et états">
        <Squelette variante="tableau" lignes={3} colonnes={4} libelle="Chargement du parc" />
        <EmptyState titre="Aucun prêt en retard">Tout le matériel prêté est dans les délais.</EmptyState>
      </Section>

      <Section titre="Fonds animés (connexion, accueil, états vides, présentation)">
        <Segmented
          libelle="Fond"
          options={[
            { valeur: 'aurore', libelle: 'Aurore' },
            { valeur: 'constellation', libelle: 'Constellation' },
            { valeur: 'grille', libelle: 'Grille' },
          ]}
          valeur={fond}
          onChange={setFond}
        />
        <div className="relative isolate h-48 overflow-hidden rounded-ctl border border-line">
          <FondAnime variante={fond} />
          <p className="m-0 p-4 text-[14px] text-ink">Contenu posé sur le fond.</p>
        </div>
      </Section>
    </div>
  );
}

/** Feuille de temps de la vitrine : saisie par demi-journée, totaux recalculés, plafond du jour dit en texte. */
function FeuilleVitrine() {
  const [lignes, setLignes] = useState(LIGNES_FEUILLE);
  const totaux = [0, 1, 2, 3, 4].map((i) => lignes.reduce((s, l) => s + (l.valeurs[i] ?? 0), 0));
  return (
    <FeuilleTemps
      libelle="Feuille de temps de l’équipe"
      jours={JOURS_FEUILLE}
      lignes={lignes}
      capacite={5}
      erreursJours={totaux.map((t, i) =>
        t > (JOURS_FEUILLE[i]?.max ?? 2) ? `${JOURS_FEUILLE[i]?.libelle ?? ''} : plus que le jour ne permet.` : null,
      )}
      colonneFin={{
        titre: 'Reste à faire',
        rendu: (l) => (l.modifiable ? <span className="font-mono text-[13px]">12 j</span> : <span className="text-muted">—</span>),
      }}
      onChanger={(id, jour, valeur) =>
        setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, valeurs: l.valeurs.map((v, i) => (i === jour ? valeur : v)) } : l)))
      }
    />
  );
}
