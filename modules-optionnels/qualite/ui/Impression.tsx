import { createPortal } from 'react-dom';
import { empreinte, formaterNombre, formaterTaille, noteCarbone, VOLUMES_DEFAUT } from '../domain/empreinte';
import {
  aTraiter,
  compter,
  definitionDomaine,
  estPerime,
  formaterTaux,
  LIBELLES_ETAT_RGAA,
  LIBELLES_FIABILITE,
  LIBELLES_NIVEAU,
  LIBELLES_STATUT,
  niveau,
  scoreDomaine,
  DOMAINES,
  type RapportIntegre,
} from '../domain/rapport';

/** Classe posée sur <body> pendant l'impression : seule la vue d'impression du rapport est alors imprimée. */
export const CLASSE_IMPRESSION = 'impression-qualite';

const formaterDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

/* Mise en page A4 indépendante du thème : fond blanc, couleur sobre (statuts, radar, filets aux couleurs d'accent),
   statuts toujours écrits en toutes lettres (lisible imprimé en noir et blanc ; information jamais portée par la seule couleur). */
const COULEURS = {
  accent: '#E35F00', // filets, radar (contraste 3,6:1 sur blanc pour un élément graphique)
  accentPale: '#FFF2E6',
  ok: { texte: '#1B6E3C', fond: '#E7F4EC' },
  ameliorer: { texte: '#8A4B00', fond: '#FFF1DB' },
  nonconforme: { texte: '#B00020', fond: '#FDECEE' },
  grille: '#D4D4D4',
} as const;
const COULEUR_NIVEAU = { bon: COULEURS.ok, surveiller: COULEURS.ameliorer, corriger: COULEURS.nonconforme } as const;

/** Texte sûr dans une chaîne CSS (content: "…"). */
const chaineCss = (t: string) => `"${t.replace(/["\\\n]/g, ' ')}"`;

const styles = (pied: string) => `
.qualite-impression { display: none; }
@media print {
  @page {
    size: A4;
    margin: 14mm 14mm 16mm;
    @bottom-left { content: ${chaineCss(pied)}; font: 8pt 'IBM Plex Sans', 'Segoe UI', Arial, sans-serif; color: #555; }
    @bottom-right { content: "Page " counter(page) " / " counter(pages); font: 8pt 'IBM Plex Sans', 'Segoe UI', Arial, sans-serif; color: #555; }
  }
  body.${CLASSE_IMPRESSION} > :not(.qualite-impression) { display: none !important; }
  body.${CLASSE_IMPRESSION} { background: #fff !important; margin: 0 !important; padding: 0 !important; min-width: 0 !important; }
  body.${CLASSE_IMPRESSION} .qualite-impression {
    display: block; width: auto; max-width: 100%; color: #111; background: #fff;
    font: 9.5pt/1.45 'IBM Plex Sans', 'Segoe UI', system-ui, Arial, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .qualite-impression *, .qualite-impression *::before, .qualite-impression *::after { box-sizing: border-box; }
  .qualite-impression h1 { font-size: 17pt; font-weight: 600; margin: 0 0 1.5mm; }
  .qualite-impression h1 span { color: ${COULEURS.accent}; }
  .qualite-impression h2 { font-size: 12pt; font-weight: 600; margin: 6mm 0 2.5mm; padding-bottom: 1mm; border-bottom: 1.5pt solid ${COULEURS.accent}; break-after: avoid; }
  .qualite-impression h3 { font-size: 10.5pt; font-weight: 600; margin: 4mm 0 1mm; break-after: avoid; }
  .qualite-impression p { margin: 0 0 2mm; }
  .qualite-impression .qi-meta { color: #555; font-size: 8.5pt; }
  .qualite-impression .qi-alerte { border: 1pt solid ${COULEURS.nonconforme.texte}; border-left-width: 3pt; background: ${COULEURS.nonconforme.fond}; color: ${COULEURS.nonconforme.texte}; padding: 2mm 3mm; margin: 3mm 0; }
  .qualite-impression table { width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
  .qualite-impression th, .qualite-impression td { border-bottom: 0.6pt solid ${COULEURS.grille}; padding: 1.3mm 1.8mm; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  .qualite-impression th { background: ${COULEURS.accentPale}; font-weight: 600; font-size: 8.5pt; border-bottom: 1pt solid ${COULEURS.accent}; overflow-wrap: normal; }
  .qualite-impression td.n, .qualite-impression th.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .qualite-impression .qi-court { white-space: nowrap; width: 1%; }
  .qualite-impression tr { break-inside: avoid; }
  .qualite-impression .qi-pastille { display: inline-block; white-space: nowrap; padding: 0.2mm 1.6mm; border-radius: 2mm; font-size: 8.5pt; font-weight: 600; }
  .qualite-impression .ok .qi-pastille, .qualite-impression .qi-pastille.ok, .qualite-impression .qi-pastille.bon { color: ${COULEURS.ok.texte}; background: ${COULEURS.ok.fond}; }
  .qualite-impression .qi-pastille.ameliorer, .qualite-impression .qi-pastille.surveiller { color: ${COULEURS.ameliorer.texte}; background: ${COULEURS.ameliorer.fond}; }
  .qualite-impression .qi-pastille.nonconforme, .qualite-impression .qi-pastille.corriger { color: ${COULEURS.nonconforme.texte}; background: ${COULEURS.nonconforme.fond}; }
  .qualite-impression .qi-chiffres { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3mm; margin: 2mm 0 3mm; }
  .qualite-impression .qi-chiffres div { border: 0.6pt solid ${COULEURS.grille}; border-left: 3pt solid ${COULEURS.grille}; padding: 2mm 3mm; font-size: 8.5pt; color: #333; }
  .qualite-impression .qi-chiffres b { display: block; font-size: 16pt; line-height: 1.2; color: #111; }
  .qualite-impression .qi-chiffres .nonconforme { border-left-color: ${COULEURS.nonconforme.texte}; }
  .qualite-impression .qi-chiffres .nonconforme b { color: ${COULEURS.nonconforme.texte}; }
  .qualite-impression .qi-chiffres .ameliorer { border-left-color: #D98A00; }
  .qualite-impression .qi-chiffres .ameliorer b { color: ${COULEURS.ameliorer.texte}; }
  .qualite-impression .qi-chiffres .ok { border-left-color: ${COULEURS.ok.texte}; }
  .qualite-impression .qi-chiffres .ok b { color: ${COULEURS.ok.texte}; }
  .qualite-impression .qi-chiffres .humain { border-left-color: ${COULEURS.accent}; }
  .qualite-impression .qi-synthese { break-inside: avoid; }
  .qualite-impression .qi-radar { display: block; width: 128mm; height: 72mm; margin: 1mm auto 2mm; }
  .qualite-impression .qi-domaine { break-inside: avoid-page; }
  .qualite-impression .qi-domaine table { table-layout: fixed; }
  .qualite-impression .qi-domaine th:nth-child(1) { width: 30%; }
  .qualite-impression .qi-domaine th:nth-child(2) { width: 17%; }
  .qualite-impression .qi-domaine th:nth-child(3) { width: 14%; }
  .qualite-impression .nonconforme { font-weight: 700; }
  .qualite-impression footer { margin-top: 6mm; padding-top: 2mm; border-top: 0.6pt solid ${COULEURS.grille}; font-size: 8pt; color: #555; }
}`;

/** Ouvre la fenêtre d'impression du navigateur sur la vue A4 du rapport (« Enregistrer en PDF » comme destination). */
export function exporterPdf(fenetre: Window = window) {
  const corps = fenetre.document.body;
  corps.classList.add(CLASSE_IMPRESSION);
  const retirer = () => {
    corps.classList.remove(CLASSE_IMPRESSION);
    fenetre.removeEventListener('afterprint', retirer);
  };
  fenetre.addEventListener('afterprint', retirer);
  try {
    fenetre.print();
  } catch (erreur) {
    // Impression impossible (cadre sans fenêtres modales, par exemple) : ne pas laisser l'écran masqué à l'impression suivante.
    retirer();
    throw erreur;
  }
}

/** Date du jour, heure locale (et non UTC : une impression à 0 h 30 porte la bonne date). */
const aujourdhui = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/** Radar statique (sans animation) : polygone aux couleurs d'accent, scores colorés par niveau et écrits en clair. */
function RadarImpression({ rapport }: { rapport: RapportIntegre }) {
  const C = 150;
  const R = 104;
  const pt = (i: number, v: number, r = R) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / DOMAINES.length;
    return [C + Math.cos(a) * ((r * v) / 100), C + Math.sin(a) * ((r * v) / 100)] as const;
  };
  const poly = (vals: readonly number[]) =>
    vals
      .map((v, i) =>
        pt(i, v)
          .map((n) => n.toFixed(1))
          .join(','),
      )
      .join(' ');
  const scores = DOMAINES.map((def) => {
    const d = rapport.domaines.find((x) => x.id === def.id);
    return d ? scoreDomaine(d) : 0;
  });
  return (
    <svg
      className="qi-radar"
      viewBox="-125 10 550 280"
      role="img"
      aria-label={`Radar des scores : ${DOMAINES.map((d, i) => `${d.nom} ${scores[i]}`).join(', ')}`}
      data-testid="qualite-impression-radar"
    >
      {[100, 75, 50, 25].map((g) => (
        <polygon key={g} points={poly(DOMAINES.map(() => g))} fill="none" stroke={COULEURS.grille} strokeWidth={0.8} />
      ))}
      {DOMAINES.map((def, i) => {
        const [x, y] = pt(i, 100);
        return <line key={def.id} x1={C} y1={C} x2={x} y2={y} stroke={COULEURS.grille} strokeWidth={0.8} />;
      })}
      <polygon
        points={poly(scores)}
        fill={COULEURS.accent}
        fillOpacity={0.16}
        stroke={COULEURS.accent}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {scores.map((v, i) => {
        const [x, y] = pt(i, v);
        return <circle key={DOMAINES[i]!.id} cx={x} cy={y} r={3.6} fill={COULEUR_NIVEAU[niveau(v)].texte} stroke="#fff" strokeWidth={1} />;
      })}
      {DOMAINES.map((def, i) => {
        const [x, y] = pt(i, 100, R + 14);
        const ancre = Math.abs(x - C) < 6 ? 'middle' : x > C ? 'start' : 'end';
        return (
          <text key={def.id} x={x} y={y} fontSize={14} textAnchor={ancre} dominantBaseline="middle" fill="#111">
            {def.nom}{' '}
            <tspan fontWeight={700} fill={COULEUR_NIVEAU[niveau(scores[i]!)].texte}>
              {scores[i]}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

/** Contenu imprimé : synthèse, radar, scores, priorités, contrôles par domaine, empreinte et audit RGAA. */
export function ContenuImpression({ rapport }: { rapport: RapportIntegre }) {
  const comptes = compter(rapport);
  const aFaire = aTraiter(rapport);
  const perime = estPerime(rapport);
  const s = rapport.sobriete;
  const e = s ? empreinte(s.poidsOuvertureOctets, VOLUMES_DEFAUT) : null;
  const r = rapport.rgaa;
  return (
    <article lang="fr" data-testid="qualite-impression-contenu">
      <h1>
        Rapport qualité <span>—</span> {rapport.application}
      </h1>
      <p className="qi-meta">
        Variante {rapport.variante} · mesures du {formaterDate(rapport.date)} · version mesurée {rapport.commit} · version livrée{' '}
        {rapport.versionLivree} · {rapport.origine === 'manuel' ? 'rapport lancé à la main' : 'contrôle de fin de lot'} · imprimé le{' '}
        {aujourdhui()}
      </p>
      {perime && (
        <p className="qi-alerte">
          Mesures périmées : elles ne portent pas exactement sur la version livrée. Relancer le contrôle de fin de lot puis livrer.
        </p>
      )}

      <h2>Synthèse</h2>
      <div className="qi-chiffres">
        <div className="nonconforme">
          <b>{comptes.nonconforme}</b>non conformes
        </div>
        <div className="ameliorer">
          <b>{comptes.ameliorer}</b>à améliorer
        </div>
        <div className="ok">
          <b>{comptes.ok}</b>sans écart
        </div>
        <div className="humain">
          <b>{comptes.aConfirmer}</b>à confirmer par un humain
        </div>
      </div>
      <div className="qi-synthese">
        <RadarImpression rapport={rapport} />
        <table>
          <thead>
            <tr>
              <th scope="col">Domaine</th>
              <th scope="col" className="n">
                Score
              </th>
              <th scope="col">Niveau</th>
              <th scope="col" className="n">
                Non conformes
              </th>
              <th scope="col" className="n">
                À améliorer
              </th>
              <th scope="col" className="n">
                Sans écart
              </th>
            </tr>
          </thead>
          <tbody>
            {DOMAINES.map((def) => {
              const d = rapport.domaines.find((x) => x.id === def.id);
              if (!d) return null;
              const sc = scoreDomaine(d);
              const n = (st: string) => d.controles.filter((c) => c.statut === st).length;
              return (
                <tr key={def.id}>
                  <td>{def.nom}</td>
                  <td className="n">{sc}/100</td>
                  <td className="qi-court">
                    <span className={`qi-pastille ${niveau(sc)}`}>{LIBELLES_NIVEAU[niveau(sc)]}</span>
                  </td>
                  <td className="n">{n('nonconforme')}</td>
                  <td className="n">{n('ameliorer')}</td>
                  <td className="n">{n('ok')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>À faire en priorité</h2>
      {aFaire.length === 0 ? (
        <p>Aucun écart à traiter.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Contrôle</th>
              <th scope="col">Domaine</th>
              <th scope="col" className="qi-court">
                Statut
              </th>
              <th scope="col">À faire</th>
              <th scope="col" className="qi-court">
                Effort
              </th>
            </tr>
          </thead>
          <tbody>
            {aFaire.map(({ controle: c, domaine }) => (
              <tr key={`${domaine}-${c.id}`}>
                <td>{c.nom}</td>
                <td className="qi-court">{definitionDomaine(domaine).nom}</td>
                <td className="qi-court">
                  <span className={`qi-pastille ${c.statut}`}>{LIBELLES_STATUT[c.statut]}</span>
                </td>
                <td>{c.preconisation ?? c.detail}</td>
                <td className="qi-court">{c.effort ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Audit d’accessibilité (RGAA)</h2>
      {r ? (
        <>
          <p>
            {r.referentiel} : <b>{LIBELLES_ETAT_RGAA[r.etat]}</b>, taux de conformité {formaterTaux(r.taux)}
            {r.aTester ? ' (provisoire)' : ''} · {r.total - r.aTester} critères évalués sur {r.total} ({r.conformes} conformes,{' '}
            {r.nonConformes} non conformes, {r.nonApplicables} non applicables, {r.aTester} à tester). Statuts saisis par l’auditeur.
          </p>
          {r.nonConformites.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Critère</th>
                  <th scope="col">Intitulé</th>
                  <th scope="col">Commentaire</th>
                </tr>
              </thead>
              <tbody>
                {r.nonConformites.map((n) => (
                  <tr key={n.numero}>
                    <td>{n.numero}</td>
                    <td>{n.titre}</td>
                    <td>{n.commentaire || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : (
        <p>Audit RGAA non suivi dans ce rapport (kit antérieur à la version 15).</p>
      )}

      <h2>Empreinte carbone estimée</h2>
      {s && e ? (
        <p>
          Ouverture de l’application : {formaterTaille(s.poidsOuvertureOctets)} (lettre {noteCarbone(s.poidsOuvertureOctets)}), soit{' '}
          {formaterNombre(e.gParOuverture, 2)} g CO₂e par ouverture et {formaterNombre(e.kgParAn, 1)} kg CO₂e par an pour{' '}
          {VOLUMES_DEFAUT.utilisateurs} utilisateurs, {VOLUMES_DEFAUT.ouverturesParJour} ouvertures par jour et {VOLUMES_DEFAUT.joursParAn}{' '}
          jours par an. Modèle Sustainable Web Design v4, électricité France (ADEME). Ordre de grandeur.
        </p>
      ) : (
        <p>Poids de l’application non mesuré.</p>
      )}

      <h2>Contrôles par domaine</h2>
      {DOMAINES.map((def) => {
        const d = rapport.domaines.find((x) => x.id === def.id);
        if (!d) return null;
        return (
          <section key={def.id} className="qi-domaine">
            <h3>
              {def.nom} — {scoreDomaine(d)}/100
            </h3>
            <p className="qi-meta">{d.limite}</p>
            <table>
              <thead>
                <tr>
                  <th scope="col">Contrôle</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Fiabilité</th>
                  <th scope="col">Constat</th>
                </tr>
              </thead>
              <tbody>
                {d.controles.map((c) => (
                  <tr key={c.id}>
                    <td>{c.nom}</td>
                    <td className="qi-court">
                      <span className={`qi-pastille ${c.statut}`}>{LIBELLES_STATUT[c.statut]}</span>
                    </td>
                    <td className="qi-court">{LIBELLES_FIABILITE[c.fiabilite]}</td>
                    <td>{c.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      <footer>
        Score : sans écart = 1, à améliorer = ½, non conforme = 0. Fiabilité : vérifié (test exécuté), heuristique (détecté, à confirmer),
        déclaratif (renseigné par l’équipe), indicatif (estimation). Aide à la décision, ni certification ni audit officiel.
      </footer>
    </article>
  );
}

/** Vue d'impression rendue directement sous <body>, masquée à l'écran. */
export function VueImpression({ rapport }: { rapport: RapportIntegre }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="qualite-impression" data-testid="qualite-impression">
      <style>{styles(`${rapport.application} · rapport qualité · version ${rapport.versionLivree}`)}</style>
      <ContenuImpression rapport={rapport} />
    </div>,
    document.body,
  );
}
