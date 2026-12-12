import { Card, Tag } from '@core/ui';
import { formaterTaux, LIBELLES_ETAT_RGAA, type BilanRgaa } from '../domain/rapport';
import { Trace } from './commun';

const ICONE_ACCESSIBILITE = 'M12 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM5 8.5l7 1.5 7-1.5M12 10v4.5l-3 6M12 14.5l3 6';
const TON_ETAT = { 'en-cours': 'info', totalement: 'succes', partiellement: 'avertissement', 'non-conforme': 'danger' } as const;

/** Segment de la barre d'avancement (largeur en % des 106 critères). */
function Segment({ n, total, classe, libelle }: { n: number; total: number; classe: string; libelle: string }) {
  if (!n) return null;
  return <span className={classe} style={{ width: `${(100 * n) / total}%` }} title={`${n} ${libelle}`} />;
}

/** Avancement et taux de l'audit RGAA 4.1.2 saisi par l'auditeur (déclaratif). */
export function AuditRgaa({ bilan }: { bilan: BilanRgaa | null | undefined }) {
  if (!bilan) {
    return (
      <Card as="section" aria-label="Audit RGAA" data-testid="audit-rgaa">
        <h2 className="m-0 text-[15px] font-semibold">Audit RGAA</h2>
        <p className="mb-0 mt-3 text-[13px] text-muted">
          Grille des 106 critères disponible à partir de la version 15 du kit (<code>npm run conformite</code>).
        </p>
      </Card>
    );
  }
  const evalues = bilan.total - bilan.aTester;
  return (
    <Card as="section" aria-label="Audit RGAA" className="flex flex-col gap-4" data-testid="audit-rgaa">
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-accent-soft text-accent-soft-ink"
          aria-hidden="true"
        >
          <Trace chemin={ICONE_ACCESSIBILITE} />
        </span>
        <h2 className="m-0 text-[15px] font-semibold">Audit {bilan.referentiel}</h2>
        <Tag ton={TON_ETAT[bilan.etat]} className="ml-auto" data-testid="rgaa-etat">
          {LIBELLES_ETAT_RGAA[bilan.etat]}
        </Tag>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[32px] font-bold leading-tight tabular-nums" data-testid="rgaa-taux">
            {formaterTaux(bilan.taux)}
          </span>
          <span className="text-[13px] text-ink-3">taux de conformité{bilan.aTester ? ' provisoire' : ''}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-[32px] font-bold leading-tight tabular-nums" data-testid="rgaa-avancement">
            {evalues}
            <span className="text-[15px] font-medium text-ink-3"> / {bilan.total}</span>
          </span>
          <span className="text-[13px] text-ink-3">critères évalués</span>
        </div>
      </div>
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-surface-2"
        role="img"
        aria-label={`${bilan.conformes} conformes, ${bilan.nonConformes} non conformes, ${bilan.nonApplicables} non applicables, ${bilan.aTester} à tester`}
      >
        <Segment n={bilan.conformes} total={bilan.total} classe="bg-success" libelle="conformes" />
        <Segment n={bilan.nonConformes} total={bilan.total} classe="bg-danger" libelle="non conformes" />
        <Segment n={bilan.nonApplicables} total={bilan.total} classe="bg-muted" libelle="non applicables" />
      </div>
      <p className="m-0 text-[12px] text-ink-3">
        {bilan.conformes} conformes · {bilan.nonConformes} non conformes · {bilan.nonApplicables} non applicables · {bilan.aTester} à
        tester. Statuts saisis dans <code>docs/conformite/RGAA-AUDIT.json</code> (déclaratif).
      </p>
      {bilan.nonConformites.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="rgaa-non-conformites">
          {bilan.nonConformites.slice(0, 5).map((n) => (
            <li key={n.numero} className="text-[13px] leading-snug">
              <b className="font-semibold tabular-nums">{n.numero}</b> {n.titre}
              {n.commentaire && <span className="text-ink-3"> — {n.commentaire}</span>}
            </li>
          ))}
          {bilan.nonConformites.length > 5 && (
            <li className="text-[12px] text-ink-3">et {bilan.nonConformites.length - 5} autre(s), détail dans l’export PDF.</li>
          )}
        </ul>
      )}
    </Card>
  );
}
