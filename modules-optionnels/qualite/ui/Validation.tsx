/**
 * Onglet « Validation » de l'écran Qualité (v21) : critères à valider à la main, score honnête, échantillon d'écrans
 * RGAA, audit externe, export et import du fichier des validations.
 */
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useSessionOptionnelle } from '@core/auth/ui/contexte';
import { recordsDe, selectionnerAujourdhui, useApp } from '@core/store';
import { Banner, Button, Card, Champ, Dialog, Drawer, Segmented, Selection, Tag, ZoneTexte } from '@core/ui';
import { aImporter, ajouter, importer } from '../data/actions';
import { enregistrementQualiteSchema } from '../data/schema';
import { declarationRgesn } from '../domain/declarationRgesn';
import { CRITERES, definitionFamille, FAMILLES, type CritereManuel, type IdFamille } from '../domain/criteres';
import { definitionDomaine, estPerime, type RapportIntegre } from '../domain/rapport';
import {
  bilanQualite,
  dernieresReponses,
  echantillonCourant,
  etatCritere,
  LIBELLES_ETAT,
  peutValiderQualite,
  phraseScore,
  problemeReponse,
  qualificatif,
  SEUIL_DECLARE,
  SEUIL_NON_APPLICABLE,
  type EnregistrementQualite,
  type Etat,
  type Reponse,
  type ValidationCritere,
} from '../domain/validation';

const TON_ETAT: Record<Etat, 'succes' | 'info' | 'neutre' | 'danger' | 'avertissement'> = {
  prouve: 'succes',
  declare: 'info',
  na: 'neutre',
  non: 'danger',
  echec: 'danger',
  expire: 'avertissement',
  'non-evalue': 'neutre',
};

type FiltreEtat = 'tous' | 'a-traiter' | Etat;
const A_TRAITER: readonly Etat[] = ['non', 'echec', 'expire', 'non-evalue'];

/** Fichier d'échange des validations (export, import, `docs/conformite/VALIDATIONS.json`). */
export interface FichierValidations {
  format: 1;
  exporteLe: string;
  enregistrements: EnregistrementQualite[];
}

function telecharger(nom: string, contenu: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

/** `2026-11-20` → `20/11/2026`. */
const formaterDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

const pct = (x: number) => `${String(Math.round(x))} %`;

export function OngletValidation({ rapport }: { rapport: RapportIntegre | null }) {
  const session = useSessionOptionnelle();
  const enregistrements = useApp((e) => recordsDe(e, 'validationsQualite'));
  const aujourdhui = useApp(selectionnerAujourdhui);
  const peutValider = peutValiderQualite(session?.utilisateur);
  const auteur = session ? session.utilisateur.nom || session.utilisateur.login : 'inconnu';
  const auto = useMemo(() => ({ rapport, prouvant: rapport !== null && !estPerime(rapport) }), [rapport]);
  const bilan = useMemo(() => bilanQualite(enregistrements, auto, aujourdhui), [enregistrements, auto, aujourdhui]);
  const reponses = useMemo(() => dernieresReponses(enregistrements, aujourdhui), [enregistrements, aujourdhui]);
  const ecrans = useMemo(() => echantillonCourant(enregistrements), [enregistrements]);
  const [famille, setFamille] = useState<IdFamille>('rgaa');
  const [filtre, setFiltre] = useState<FiltreEtat>('a-traiter');
  const [ouvert, setOuvert] = useState<CritereManuel | null>(null);
  const [dialogue, setDialogue] = useState<'echantillon' | 'audit' | null>(null);
  const [message, setMessage] = useState<{ ton: 'succes' | 'danger'; texte: string } | null>(null);
  const fichier = useRef<HTMLInputElement>(null);

  const criteres = CRITERES.filter((c) => c.famille === famille);
  const etats = new Map(criteres.map((c) => [c.id, etatCritere(c, reponses, ecrans, auto, aujourdhui)]));
  const visibles = criteres.filter((c) => {
    const e = etats.get(c.id)!;
    return filtre === 'tous' || (filtre === 'a-traiter' ? A_TRAITER.includes(e) : e === filtre);
  });
  const bilanFamille = bilan.familles.find((f) => f.famille === famille);

  const brouillonRgesn = () => {
    const lignes = CRITERES.filter((c) => c.famille === 'rgesn').map((c) => ({
      critere: c,
      etat: etatCritere(c, reponses, ecrans, auto, aujourdhui),
      reponse: reponses.get(`${c.id}|`),
    }));
    const md = declarationRgesn(rapport?.application ?? 'l’application', aujourdhui, lignes);
    telecharger('DECLARATION-ECOCONCEPTION.md', md, 'text/markdown');
  };
  const exporter = () => {
    const contenu: FichierValidations = { format: 1, exporteLe: aujourdhui, enregistrements: [...enregistrements] };
    telecharger('VALIDATIONS.json', `${JSON.stringify(contenu, null, 2)}\n`);
  };
  const surFichier = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const lu = JSON.parse(await f.text()) as Partial<FichierValidations>;
      if (lu.format !== 1 || !Array.isArray(lu.enregistrements)) throw new Error('format');
      const valides: EnregistrementQualite[] = [];
      for (const x of lu.enregistrements) {
        const r = enregistrementQualiteSchema.safeParse(x);
        if (!r.success) throw new Error('enregistrement');
        if ((r.data.type === 'audit-externe' ? r.data.date : r.data.le) > aujourdhui) throw new Error('date');
        valides.push(r.data);
      }
      const n = aImporter(enregistrements, valides).length ? await importer(valides) : 0;
      setMessage({ ton: 'succes', texte: `${n} enregistrement${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''}.` });
    } catch {
      setMessage({
        ton: 'danger',
        texte: 'Fichier refusé : attendu un fichier VALIDATIONS.json exporté depuis cet écran, sans date dans le futur.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="validation-qualite">
      <Card as="section" aria-label="Score qualité" className="flex flex-col gap-3" data-testid="score-global">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="text-[34px] font-bold leading-tight tabular-nums" data-testid="score-valeur">
            {pct(bilan.score)}
          </span>
          <span className="text-[14px]" data-testid="score-phrase">
            {phraseScore(bilan)}
          </span>
          <Tag ton={bilan.auditExterne ? 'succes' : 'neutre'} className="ml-auto" data-testid="qualificatif">
            {qualificatif(bilan.auditExterne)}
          </Tag>
        </div>
        <p className="m-0 text-[13px] text-ink-3">
          Moyenne des 8 domaines (un domaine non évalué compte 0). « Prouvé » : vérifié par un test sur la version livrée. « Déclaré » :
          validé à la main, avec nom, date et preuve. « Non prouvé » : contrôle automatique non vérifiable (détecté, renseigné au cadrage ou
          mesure périmée). Un critère non évalué, expiré, en échec ou répondu « Non » compte 0.
        </p>
        {bilan.surtoutDeclaratif && (
          <Banner ton="verrou" titre="Score surtout déclaratif" data-testid="alerte-declaratif">
            {`Plus de ${SEUIL_DECLARE} % du score repose sur des déclarations : il vaut moins qu’un score prouvé.`}
          </Banner>
        )}
        {bilan.beaucoupNonApplicable && (
          <Banner ton="verrou" titre="Beaucoup de « Non applicable »" data-testid="alerte-non-applicable">
            {`${String(Math.round(bilan.partNonApplicable))} % des critères manuels sont « Non applicable » (seuil ${SEUIL_NON_APPLICABLE} %) : vérifiez leurs justifications.`}
          </Banner>
        )}
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(170px,100%),1fr))] gap-2 p-0">
          {bilan.domaines.map((d) => (
            <li key={d.domaine} className="flex flex-col rounded-[12px] bg-surface-2 px-3 py-2" data-testid="score-domaine">
              <span className="text-[13px] font-semibold">{definitionDomaine(d.domaine).nom}</span>
              <span className="text-[13px] tabular-nums">{d.sources ? `${pct(d.score)} · ${pct(d.prouve)} prouvé` : 'non évalué'}</span>
            </li>
          ))}
        </ul>
      </Card>

      {message && (
        <Banner ton={message.ton} titre={message.ton === 'succes' ? 'Import terminé' : 'Import refusé'}>
          {message.texte}
        </Banner>
      )}

      <Card as="section" aria-label="Critères à valider" className="flex flex-col gap-3" data-testid="criteres">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            libelle="Famille de critères"
            valeur={famille}
            onChange={(v) => setFamille(v)}
            options={FAMILLES.map((f) => ({ valeur: f.id, libelle: f.nom, testId: `famille-${f.id}` }))}
          />
          <div className="ml-auto flex flex-wrap gap-2">
            {famille === 'rgesn' && (
              <Button variante="secondaire" icone="export" onClick={brouillonRgesn} data-testid="brouillon-rgesn">
                Brouillon de déclaration
              </Button>
            )}
            <Button variante="secondaire" icone="export" onClick={exporter} data-testid="exporter-validations">
              Exporter
            </Button>
            {peutValider && (
              <>
                <Button variante="secondaire" icone="import" onClick={() => fichier.current?.click()} data-testid="importer-validations">
                  Importer
                </Button>
                <input ref={fichier} type="file" accept="application/json,.json" hidden onChange={(e) => void surFichier(e)} />
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Selection
            libelle="Afficher"
            valeur={filtre}
            onChange={(v) => setFiltre(v || 'tous')}
            options={[
              { valeur: 'a-traiter', libelle: 'À traiter' },
              { valeur: 'tous', libelle: 'Tous' },
              ...(Object.keys(LIBELLES_ETAT) as Etat[]).map((e) => ({ valeur: e, libelle: LIBELLES_ETAT[e] })),
            ]}
          />
          {bilanFamille && (
            <span className="text-[13px] text-ink-3" data-testid="bilan-famille">
              {`${definitionFamille(famille).reference} · ${pct(bilanFamille.score)} sur ${bilanFamille.applicables} critères applicables`}
            </span>
          )}
        </div>
        {famille === 'rgaa' && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]" data-testid="echantillon">
            <span>
              {ecrans.length
                ? `Échantillon : ${ecrans.map((e) => e.nom).join(', ')}.`
                : 'Aucun écran dans l’échantillon : la grille RGAA se remplit écran par écran.'}
            </span>
            <span className="text-ink-3">
              {`Taux RGAA ${bilan.rgaa.taux === null ? '—' : `${String(bilan.rgaa.taux).replace('.', ',')} %`}${bilan.rgaa.aTester ? ` (provisoire, ${bilan.rgaa.aTester} critères à tester)` : ''}. Les tests automatiques ne vérifient qu’une partie de ${CRITERES.filter((c) => c.reglesAxe?.length).length} critères sur 106 : aucun n’est prouvé par eux.`}
            </span>
            {peutValider && (
              <Button variante="fantome" taille="sm" onClick={() => setDialogue('echantillon')} data-testid="modifier-echantillon">
                Modifier l’échantillon
              </Button>
            )}
            {peutValider && (
              <Button variante="fantome" taille="sm" onClick={() => setDialogue('audit')} data-testid="saisir-audit">
                Saisir un audit externe
              </Button>
            )}
          </div>
        )}
        {visibles.length === 0 ? (
          <p className="m-0 text-[13px] text-muted">Aucun critère dans ce filtre.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {visibles.map((c) => {
              const e = etats.get(c.id)!;
              return (
                <li key={c.id} className="border-t border-line-soft" data-testid="critere" data-etat={e}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 bg-transparent px-1 py-2.5 text-left hover:bg-surface-hover"
                    onClick={() => setOuvert(c)}
                  >
                    <span className="w-12 flex-none font-mono text-[12px] text-ink-3">{c.numero}</span>
                    <span className="min-w-0 flex-1 text-[14px]">{c.titre}</span>
                    <Tag ton={TON_ETAT[e]}>{LIBELLES_ETAT[e]}</Tag>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {ouvert && (
        <FicheCritere
          critere={ouvert}
          etat={etats.get(ouvert.id) ?? 'non-evalue'}
          historique={enregistrements.filter((x): x is ValidationCritere => x.type === 'validation' && x.critere === ouvert.id)}
          ecrans={ecrans}
          peutValider={peutValider}
          auteur={auteur}
          aujourdhui={aujourdhui}
          onFermer={() => setOuvert(null)}
        />
      )}
      {dialogue === 'echantillon' && (
        <DialogueEchantillon ecrans={ecrans} auteur={auteur} aujourdhui={aujourdhui} onFermer={() => setDialogue(null)} />
      )}
      {dialogue === 'audit' && <DialogueAudit auteur={auteur} aujourdhui={aujourdhui} onFermer={() => setDialogue(null)} />}
    </div>
  );
}

function FicheCritere({
  critere: c,
  etat,
  historique,
  ecrans,
  peutValider,
  auteur,
  aujourdhui,
  onFermer,
}: {
  critere: CritereManuel;
  etat: Etat;
  historique: readonly ValidationCritere[];
  ecrans: readonly { id: string; nom: string }[];
  peutValider: boolean;
  auteur: string;
  aujourdhui: string;
  onFermer: () => void;
}) {
  const [reponse, setReponse] = useState<Reponse>('oui');
  const [ecran, setEcran] = useState(ecrans[0]?.id ?? '');
  // L'échantillon peut changer pendant que la fiche est ouverte : jamais de réponse sur un écran retiré.
  const ecranValide = ecrans.some((e) => e.id === ecran) ? ecran : (ecrans[0]?.id ?? '');
  const [justification, setJustification] = useState('');
  const [preuve, setPreuve] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const saisissable = peutValider && !c.couvertPar?.length && (c.grain === 'application' || ecrans.length > 0);

  const enregistrer = async () => {
    const probleme = problemeReponse({ reponse, justification, preuve }, c);
    if (probleme) return setErreur(probleme);
    setEnvoi(true);
    try {
      await ajouter({
        type: 'validation',
        critere: c.id,
        ecran: c.grain === 'ecran' ? ecranValide : null,
        reponse,
        justification: justification.trim(),
        preuve: preuve.trim(),
        par: auteur,
        le: aujourdhui,
      });
      setJustification('');
      setPreuve('');
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Drawer
      ouvert
      onFermer={onFermer}
      surtitre={`${definitionFamille(c.famille).nom} · ${c.numero}`}
      titre={c.titre}
      focusInitial="panneau"
      data-testid="fiche-critere"
    >
      <div className="flex flex-col gap-4 text-[14px]">
        <div className="flex flex-wrap items-center gap-2">
          <Tag ton={TON_ETAT[etat]} data-testid="fiche-etat">
            {LIBELLES_ETAT[etat]}
          </Tag>
          <span className="text-[13px] text-ink-3">{`Valable ${c.validiteMois} mois · domaine ${definitionDomaine(c.domaine).nom}`}</span>
        </div>
        <section>
          <h3 className="m-0 text-[13px] font-semibold">Référence</h3>
          <p className="m-0">{c.reference}</p>
        </section>
        <section>
          <h3 className="m-0 text-[13px] font-semibold">Comment le vérifier</h3>
          <p className="m-0">{c.consigne}</p>
          {c.reglesAxe?.length ? (
            <p className="m-0 mt-1 text-[13px] text-ink-3">{`Vérifié en partie par les règles automatiques : ${c.reglesAxe.join(', ')}.`}</p>
          ) : null}
          {c.couvertPar?.length ? (
            <p className="m-0 mt-1 text-[13px] text-ink-3" data-testid="couvert-par">
              {`Prouvé par les contrôles automatiques (${c.couvertPar.join(', ')}) : il ne se déclare pas.`}
            </p>
          ) : null}
        </section>

        {saisissable && (
          <section className="flex flex-col gap-3" aria-label="Nouvelle réponse" data-testid="formulaire-reponse">
            {c.grain === 'ecran' && (
              <Selection
                libelle="Écran"
                valeur={ecranValide}
                onChange={(v) => setEcran(v)}
                options={ecrans.map((e) => ({ valeur: e.id, libelle: e.nom }))}
              />
            )}
            <Segmented
              libelle="Réponse"
              valeur={reponse}
              onChange={(v) => setReponse(v)}
              options={[
                { valeur: 'oui', libelle: 'Oui', testId: 'reponse-oui' },
                { valeur: 'non', libelle: 'Non', testId: 'reponse-non' },
                { valeur: 'na', libelle: 'Non applicable', testId: 'reponse-na' },
              ]}
            />
            <Champ
              libelle={reponse === 'oui' ? 'Preuve (obligatoire)' : 'Preuve'}
              aide="Lien vers une capture, un rapport ou un ticket."
              value={preuve}
              onChange={(e) => setPreuve(e.target.value)}
              data-testid="champ-preuve"
            />
            <ZoneTexte
              libelle={reponse === 'na' ? 'Justification (obligatoire)' : 'Justification'}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              rows={3}
              data-testid="champ-justification"
            />
            {erreur && (
              <p className="m-0 text-[13px] text-danger" role="alert" data-testid="erreur-reponse">
                {erreur}
              </p>
            )}
            <div>
              <Button variante="primaire" onClick={() => void enregistrer()} disabled={envoi} data-testid="enregistrer-reponse">
                Enregistrer la réponse
              </Button>
            </div>
          </section>
        )}
        {peutValider && c.grain === 'ecran' && ecrans.length === 0 && (
          <p className="m-0 text-[13px] text-ink-3">Ajoutez d’abord les écrans de l’échantillon.</p>
        )}

        <section>
          <h3 className="m-0 text-[13px] font-semibold">Historique</h3>
          {historique.length === 0 ? (
            <p className="m-0 text-[13px] text-muted">Aucune réponse.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="historique-critere">
              {[...historique].reverse().map((h) => (
                <li key={h.id} className="rounded-[10px] bg-surface-2 px-3 py-2 text-[13px]">
                  <b>{h.reponse === 'oui' ? 'Oui' : h.reponse === 'non' ? 'Non' : 'Non applicable'}</b>
                  {h.ecran ? ` · ${ecrans.find((e) => e.id === h.ecran)?.nom ?? h.ecran}` : ''}
                  {` · ${h.par}, le ${formaterDate(h.le)}`}
                  {h.justification && <div>{h.justification}</div>}
                  {h.preuve && <div className="break-words text-ink-3">{`Preuve : ${h.preuve}`}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Drawer>
  );
}

/** Identifiant d'écran tiré de son nom (« Liste des contrats » → « liste-des-contrats »). */
export function idEcran(nom: string): string {
  return (
    nom
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'ecran'
  );
}

function DialogueEchantillon({
  ecrans,
  auteur,
  aujourdhui,
  onFermer,
}: {
  ecrans: readonly { id: string; nom: string }[];
  auteur: string;
  aujourdhui: string;
  onFermer: () => void;
}) {
  const [texte, setTexte] = useState(ecrans.map((e) => e.nom).join('\n'));
  const [erreur, setErreur] = useState<string | null>(null);
  const valider = async () => {
    const noms = [
      ...new Set(
        texte
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
      ),
    ];
    if (noms.length === 0) return setErreur('Indiquez au moins un écran.');
    // Un écran déjà présent garde son identifiant : ses réponses restent attachées.
    const pris = new Set<string>();
    const liste = noms.map((nom) => {
      const base = ecrans.find((e) => e.nom === nom)?.id ?? idEcran(nom);
      let id = base;
      for (let i = 2; pris.has(id); i += 1) id = `${base}-${i}`;
      pris.add(id);
      return { id, nom };
    });
    try {
      await ajouter({ type: 'echantillon', ecrans: liste, par: auteur, le: aujourdhui });
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  };
  return (
    <Dialog
      ouvert
      onFermer={onFermer}
      titre="Échantillon d’écrans audités"
      description="Un écran par ligne : les écrans représentatifs (accueil, liste, fiche, formulaire, administration…)."
      actions={
        <>
          <Button variante="secondaire" onClick={onFermer}>
            Annuler
          </Button>
          <Button variante="primaire" onClick={() => void valider()} data-testid="valider-echantillon">
            Enregistrer
          </Button>
        </>
      }
      data-testid="dialogue-echantillon"
    >
      <ZoneTexte libelle="Écrans" value={texte} onChange={(e) => setTexte(e.target.value)} rows={6} erreur={erreur ?? undefined} />
    </Dialog>
  );
}

function DialogueAudit({ auteur, aujourdhui, onFermer }: { auteur: string; aujourdhui: string; onFermer: () => void }) {
  const [organisme, setOrganisme] = useState('');
  const [date, setDate] = useState(aujourdhui);
  const [taux, setTaux] = useState('');
  const [lien, setLien] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const valider = async () => {
    const t = Number(taux.replace(',', '.'));
    if (!organisme.trim() || !lien.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > aujourdhui || !(t >= 0 && t <= 100))
      return setErreur('Organisme, date passée (AAAA-MM-JJ), taux entre 0 et 100 et lien vers le rapport sont obligatoires.');
    try {
      await ajouter({
        type: 'audit-externe',
        referentiel: 'RGAA 4.1.2',
        organisme: organisme.trim(),
        date,
        taux: t,
        lien: lien.trim(),
        par: auteur,
        le: aujourdhui,
      });
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  };
  return (
    <Dialog
      ouvert
      onFermer={onFermer}
      titre="Audit externe RGAA"
      description="Seul un audit externe permet d’afficher un taux de conformité officiel. Il reste valable 3 ans."
      actions={
        <>
          <Button variante="secondaire" onClick={onFermer}>
            Annuler
          </Button>
          <Button variante="primaire" onClick={() => void valider()} data-testid="valider-audit">
            Enregistrer
          </Button>
        </>
      }
      data-testid="dialogue-audit"
    >
      <div className="flex flex-col gap-3">
        <Champ libelle="Organisme" value={organisme} onChange={(e) => setOrganisme(e.target.value)} />
        <Champ libelle="Date de l’audit (AAAA-MM-JJ)" value={date} onChange={(e) => setDate(e.target.value)} />
        <Champ libelle="Taux de conformité (%)" inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} />
        <Champ libelle="Lien vers le rapport" value={lien} onChange={(e) => setLien(e.target.value)} />
        {erreur && (
          <p className="m-0 text-[13px] text-danger" role="alert">
            {erreur}
          </p>
        )}
      </div>
    </Dialog>
  );
}
