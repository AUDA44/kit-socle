import { useState } from 'react';
import { Page } from '@core/app/Page';
import { Banner, Button, Card, CardTitle, EmptyState, Onglets, Tag, cx } from '@core/ui';
import { chargerRapport } from '../data/charger';
import {
  aTraiter,
  compter,
  definitionDomaine,
  estPerime,
  LIBELLES_NIVEAU,
  niveau,
  scoreDomaine,
  DOMAINES,
  type Fiabilite,
  type IdDomaine,
  type Niveau,
  type RapportIntegre,
} from '../domain/rapport';
import { AuditRgaa } from './AuditRgaa';
import { Empreinte } from './Empreinte';
import { exporterPdf, VueImpression } from './Impression';
import { Radar } from './Radar';
import { OngletValidation } from './Validation';
import {
  BadgeFiabilite,
  CLASSES_STATUT,
  ICONE_COCHE_CERCLE,
  ICONE_INFO,
  ICONE_PERSONNE,
  PastilleDomaine,
  RondStatut,
  TagDomaine,
  Trace,
} from './commun';

const TITRE = 'Qualité de l’application';
const TON_NIVEAU = { bon: 'succes', surveiller: 'avertissement', corriger: 'danger' } as const satisfies Record<Niveau, string>;
const ICONE_NON_CONFORME = 'M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9L7.9 2zM12 8v4M12 16h.01';
const ICONE_A_AMELIORER = 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01';

/** `2026-11-20` → `20/11/2026` (texte inchangé s'il n'a pas cette forme). */
export function formaterDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function Pastille({ ton, chemin }: { ton: string; chemin: string }) {
  return (
    <span className={cx('flex h-[42px] w-[42px] flex-none items-center justify-center rounded-full', ton)} aria-hidden="true">
      <Trace chemin={chemin} taille={20} />
    </span>
  );
}

function ChiffreCle({
  valeur,
  libelle,
  ton,
  chemin,
  ordre,
}: {
  valeur: number;
  libelle: string;
  ton: string;
  chemin: string;
  ordre: number;
}) {
  return (
    <Card ordre={ordre} className="flex items-center gap-3 px-4 py-3.5" data-testid="chiffre-cle">
      <Pastille ton={ton} chemin={chemin} />
      <div className="flex min-w-0 flex-col">
        <span className="text-[26px] font-bold leading-tight tabular-nums">{valeur}</span>
        <span className="text-[13px] text-ink-3">{libelle}</span>
      </div>
    </Card>
  );
}

function domaineLePlusFaible(rapport: RapportIntegre): IdDomaine {
  let choix: IdDomaine = DOMAINES[0]!.id;
  let min = Infinity;
  for (const def of DOMAINES) {
    const d = rapport.domaines.find((x) => x.id === def.id);
    const s = d ? scoreDomaine(d) : 100;
    if (s < min) {
      min = s;
      choix = def.id;
    }
  }
  return choix;
}

export function MessageRapportAbsent() {
  return (
    <Card data-testid="qualite-vide">
      <EmptyState titre="Pas encore de mesure" icone="cible">
        Pas encore de mesure : le rapport apparaît après le prochain contrôle de fin de lot puis la livraison (<code>npm run deployer</code>
        ).
      </EmptyState>
    </Card>
  );
}

function BandeauPerime({ rapport }: { rapport: RapportIntegre }) {
  const autreVersion = rapport.versionLivree !== rapport.commit;
  return (
    <Banner ton="verrou" titre="Mesures périmées" data-testid="qualite-perime">
      {rapport.origine === 'manuel'
        ? 'Rapport produit hors d’un contrôle de fin de lot : rien n’y est prouvé. Relancer npm run check:lot puis npm run deployer.'
        : rapport.commit === 'inconnu' || rapport.versionLivree === 'inconnu'
          ? 'Version inconnue (projet sans git) : impossible de vérifier que les mesures portent sur la version livrée.'
          : autreVersion
            ? `Les mesures datent de la version ${rapport.commit} ; l’application livrée est la version ${rapport.versionLivree}.`
            : `Les mesures ou la livraison portent sur des modifications non enregistrées de la version ${rapport.commit}.`}
    </Banner>
  );
}

const LIBELLE_LEGENDE: Record<Fiabilite, string> = {
  verifie: 'test exécuté',
  heuristique: 'détecté, à confirmer',
  declaratif: 'renseigné au cadrage',
  indicatif: 'estimation',
};

function Legende() {
  return (
    <footer className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-[12px] text-ink-3">
      {(Object.keys(LIBELLE_LEGENDE) as Fiabilite[]).map((f) => (
        <span key={f} className="inline-flex items-center gap-1.5">
          <BadgeFiabilite fiabilite={f} />
          {LIBELLE_LEGENDE[f]}
        </span>
      ))}
      <span className="ml-auto max-w-xl">
        Score : sans écart = 1, à améliorer = ½, non conforme = 0. Aide à la décision, ni certification ni audit officiel.
      </span>
    </footer>
  );
}

/** Contenu de l'écran pour un rapport donné (sans le gabarit de page), testable seul. */
export function ContenuQualite({ rapport }: { rapport: RapportIntegre | null }) {
  const [onglet, setOnglet] = useState<'rapport' | 'validation'>('rapport');
  return (
    <Onglets
      libelle="Qualité"
      actif={onglet}
      onChange={setOnglet}
      data-testid="onglets-qualite"
      onglets={[
        {
          id: 'rapport',
          libelle: 'Tests automatiques',
          contenu: rapport === null ? <MessageRapportAbsent /> : <Rapport rapport={rapport} />,
        },
        { id: 'validation', libelle: 'Validation et score', contenu: <OngletValidation rapport={rapport} /> },
      ]}
    />
  );
}

function Rapport({ rapport }: { rapport: RapportIntegre }) {
  const [choisi, setChoisi] = useState<IdDomaine>(() => domaineLePlusFaible(rapport));
  const [survol, setSurvol] = useState<IdDomaine | null>(null);
  const comptes = compter(rapport);
  const aFaire = aTraiter(rapport);
  const priorites = aFaire.slice(0, 4);
  const domaine = rapport.domaines.find((d) => d.id === choisi) ?? rapport.domaines[0]!;
  const score = scoreDomaine(domaine);
  const nv = niveau(score);
  const perime = estPerime(rapport);

  return (
    // Contenu tiré du rapport réécrit à chaque construction (version, date, mesures, mesure précédente) : masqué dans les
    // captures de référence, qui ne peuvent pas être stables ; accessibilité, clavier et sobriété restent contrôlés.
    <div className="flex flex-col gap-5" data-testid="page-qualite-contenu" data-capture-masque="">
      {perime && <BandeauPerime rapport={rapport} />}

      <section aria-label="Chiffres clés" className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-3">
        <ChiffreCle
          ordre={0}
          valeur={comptes.nonconforme}
          libelle="non conformes"
          ton={CLASSES_STATUT.nonconforme}
          chemin={ICONE_NON_CONFORME}
        />
        <ChiffreCle ordre={1} valeur={comptes.ameliorer} libelle="à améliorer" ton={CLASSES_STATUT.ameliorer} chemin={ICONE_A_AMELIORER} />
        <ChiffreCle ordre={2} valeur={comptes.ok} libelle="sans écart" ton={CLASSES_STATUT.ok} chemin={ICONE_COCHE_CERCLE} />
        <ChiffreCle
          ordre={3}
          valeur={comptes.aConfirmer}
          libelle="à confirmer par un humain"
          ton="bg-rec-campagne-bg text-rec-campagne"
          chemin={ICONE_PERSONNE}
        />
      </section>

      <section className="grid grid-cols-1 items-stretch gap-4 2xl:grid-cols-[minmax(0,2fr)_minmax(min(300px,100%),1fr)]">
        <Card as="section" aria-label="Profil de qualité par domaine" ordre={4} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[15px] font-semibold">Profil de qualité par domaine</h2>
            <div className="flex items-center gap-3.5 text-[12px] text-ink-3">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="box-border h-3 w-3 rounded border-2 border-accent bg-accent-soft" />
                Mesure actuelle
              </span>
              {rapport.precedent && (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-muted" />
                  Mesure précédente
                </span>
              )}
            </div>
          </div>
          <p className="m-0 text-[13px] text-muted">Survolez un domaine pour son résumé, cliquez pour ses contrôles.</p>
          <Radar rapport={rapport} choisi={choisi} survol={survol} onChoisir={setChoisi} onSurvol={setSurvol} />
        </Card>

        <Card as="section" aria-label="À faire en priorité" ordre={5} className="flex flex-col gap-1" data-testid="priorites">
          <CardTitle titre="À faire en priorité" droite={<span>{`${priorites.length} sur ${aFaire.length}`}</span>} />
          {priorites.length === 0 && (
            <p className="mb-0 mt-3 text-[13px] text-muted">Aucun écart à traiter : tous les contrôles sont sans écart.</p>
          )}
          <ul className="m-0 mt-1.5 flex list-none flex-col p-0">
            {priorites.map(({ controle, domaine: id }) => (
              <li key={`${id}-${controle.id}`} className="flex items-start gap-3 border-t border-line-soft py-3.5" data-testid="priorite">
                <RondStatut statut={controle.statut} taille={34} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="text-[14px] font-semibold">{controle.nom}</div>
                  <div className="text-[13px] leading-snug">{controle.preconisation ?? controle.detail}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <TagDomaine id={id} />
                    <BadgeFiabilite fiabilite={controle.fiabilite} />
                    {controle.effort && <span className="text-[12px] text-ink-3">effort {controle.effort}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <Card
        as="section"
        aria-label="Contrôles du domaine choisi"
        ordre={6}
        className="flex flex-col gap-3.5"
        data-testid="controles-domaine"
      >
        <div className="flex flex-wrap items-center gap-3">
          <PastilleDomaine id={choisi} taille={38} />
          <h2 className="m-0 text-[15px] font-semibold">{definitionDomaine(choisi).nom}</h2>
          <span className="text-[22px] font-bold tabular-nums">
            {score}
            <span className="text-[12px] font-medium text-ink-3">/100</span>
          </span>
          <Tag ton={TON_NIVEAU[nv]}>{LIBELLES_NIVEAU[nv]}</Tag>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[13px] text-ink-3">
            <Trace chemin={ICONE_INFO} taille={16} />
            {domaine.limite}
          </span>
        </div>
        {domaine.controles.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun contrôle dans ce domaine.</p>
        ) : (
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-2.5 p-0">
            {domaine.controles.map((c) => (
              <li
                key={c.id}
                className="flex items-start gap-3 rounded-[14px] bg-surface-2 px-4 py-3.5"
                data-testid="controle"
                data-statut={c.statut}
              >
                <RondStatut statut={c.statut} />
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[14px] font-semibold">{c.nom}</span>
                    <BadgeFiabilite fiabilite={c.fiabilite} />
                  </div>
                  <div className="text-[13px] leading-snug text-ink-3">{c.detail}</div>
                  {c.statut !== 'ok' && c.preconisation && (
                    <div className="text-[13px] leading-snug">
                      <b className="font-semibold">À faire :</b> {c.preconisation}
                      {c.effort ? ` (effort ${c.effort})` : ''}
                    </div>
                  )}
                  {c.statut !== 'ok' && c.ou && <div className="break-words font-mono text-[12px] text-muted">{c.ou}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section className="grid grid-cols-1 items-stretch gap-4 2xl:grid-cols-2">
        <AuditRgaa bilan={rapport.rgaa} />
        <Empreinte sobriete={rapport.sobriete} />
      </section>

      <Legende />
    </div>
  );
}

function filDe(rapport: RapportIntegre | null) {
  if (rapport === null) return 'Mesures de qualité de l’application';
  const perime = estPerime(rapport);
  return (
    <span className="inline-flex flex-wrap items-center gap-2" data-testid="qualite-fil" data-capture-masque="">
      <Tag ton={perime ? 'avertissement' : 'succes'} data-testid="qualite-etat">
        {perime ? 'Périmé' : 'À jour'}
      </Tag>
      <span>
        {rapport.application} · {rapport.variante} · {formaterDate(rapport.date)} · version {rapport.commit} · {compter(rapport).total}{' '}
        contrôles
      </span>
    </span>
  );
}

/** Écran « Qualité » : rapport intégré à la livraison (absent en développement). */
export function PageQualite({ rapport = chargerRapport() }: { rapport?: RapportIntegre | null }) {
  return (
    <Page
      titre={TITRE}
      fil={filDe(rapport)}
      actions={
        rapport ? (
          <Button variante="secondaire" icone="export" onClick={() => exporterPdf()} data-testid="qualite-exporter-pdf">
            Exporter en PDF
          </Button>
        ) : undefined
      }
      data-testid="page-qualite"
    >
      <ContenuQualite rapport={rapport} />
      {rapport && <VueImpression rapport={rapport} />}
    </Page>
  );
}
