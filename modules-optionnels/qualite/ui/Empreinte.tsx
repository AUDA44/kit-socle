import { useState } from 'react';
import { Card, CardTitle, Tag, cx } from '@core/ui';
import {
  empreinte,
  formaterNombre,
  formaterTaille,
  noteCarbone,
  NOTES_CARBONE,
  volumeSaisi,
  VOLUMES_DEFAUT,
  type NoteCarbone,
} from '../domain/empreinte';
import type { RapportQualite } from '../domain/rapport';
import { Trace } from './commun';

const ICONE_FEUILLE = 'M11 20A7 7 0 0 1 4 13c0-6 5-9 16-9 0 11-3 16-9 16zM4 20c4-4 7-6 11-8';

/** Classes de chaque lettre : fond pâle (lettre non repérée) et fond plein (ouverture). */
const TON_NOTE: Record<NoteCarbone, { pale: string; plein: string; contour: string }> = {
  'A+': { pale: 'bg-success-bg text-success', plein: 'bg-success text-surface', contour: 'border-success' },
  A: { pale: 'bg-success-bg text-success', plein: 'bg-success text-surface', contour: 'border-success' },
  B: { pale: 'bg-success-bg text-success', plein: 'bg-success text-surface', contour: 'border-success' },
  C: { pale: 'bg-warning-bg text-warning', plein: 'bg-warning text-surface', contour: 'border-warning' },
  D: { pale: 'bg-warning-bg text-warning', plein: 'bg-warning text-surface', contour: 'border-warning' },
  E: { pale: 'bg-sev-majeur-bg text-sev-majeur', plein: 'bg-sev-majeur text-surface', contour: 'border-sev-majeur' },
  F: { pale: 'bg-danger-bg text-danger', plein: 'bg-danger text-surface', contour: 'border-danger' },
};

function Chiffre({ valeur, unite, libelle, ton }: { valeur: string; unite: string; libelle: string; ton?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className={cx('text-[32px] font-bold leading-tight tabular-nums', ton)}>
        {valeur} {unite}
      </span>
      <span className="text-[13px] text-ink-3">{libelle}</span>
    </div>
  );
}

function ChampVolume({ libelle, valeur, onChange }: { libelle: string; valeur: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px]">
      {libelle}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 rounded-ctl border border-line-input bg-field px-3 text-[15px] text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
      />
    </label>
  );
}

/** Empreinte carbone estimée : les volumes d'usage sont modifiables (état local, rien n'est enregistré). */
export function Empreinte({ sobriete }: { sobriete: RapportQualite['sobriete'] }) {
  const [utilisateurs, setUtilisateurs] = useState(String(VOLUMES_DEFAUT.utilisateurs));
  const [parJour, setParJour] = useState(String(VOLUMES_DEFAUT.ouverturesParJour));
  const [jours, setJours] = useState(String(VOLUMES_DEFAUT.joursParAn));

  if (sobriete === null) {
    return (
      <Card as="section" aria-label="Empreinte carbone estimée" data-testid="empreinte">
        <CardTitle titre="Empreinte carbone estimée" />
        <p className="mb-0 mt-3 text-[13px] text-muted">
          Poids de l’application non mesuré : l’estimation sera disponible après le prochain contrôle de fin de lot.
        </p>
      </Card>
    );
  }

  const e = empreinte(sobriete.poidsOuvertureOctets, {
    utilisateurs: volumeSaisi(utilisateurs),
    ouverturesParJour: volumeSaisi(parJour),
    joursParAn: volumeSaisi(jours),
  });
  const noteOuverture = noteCarbone(sobriete.poidsOuvertureOctets);
  const noteEcran = noteCarbone(sobriete.ajoutMaxOctets);
  const poidsOuverture = formaterTaille(sobriete.poidsOuvertureOctets);
  const ajout = formaterTaille(sobriete.ajoutMaxOctets);

  return (
    <Card as="section" aria-label="Empreinte carbone estimée" className="flex flex-col gap-4" data-testid="empreinte">
      <div className="flex items-center gap-2.5">
        <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-success-bg text-success" aria-hidden="true">
          <Trace chemin={ICONE_FEUILLE} />
        </span>
        <h2 className="m-0 text-[15px] font-semibold">Empreinte carbone estimée</h2>
        <Tag ton="info" className="ml-auto">
          Indicatif
        </Tag>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-3">
        <Chiffre
          valeur={formaterNombre(e.gParOuverture, 2)}
          unite="g"
          libelle="CO₂e par ouverture"
          ton={noteOuverture === 'F' || noteOuverture === 'E' ? 'text-danger' : 'text-success'}
        />
        <Chiffre valeur={formaterNombre(e.kgParAn, 1)} unite="kg" libelle="CO₂e par an" />
        <Chiffre valeur={formaterNombre(e.kwhParAn, 1)} unite="kWh" libelle="énergie par an" />
      </div>

      <div className="flex flex-col gap-2">
        <ol className="m-0 grid list-none grid-cols-7 gap-1.5 p-0" aria-label="Échelle de lettres du poids de page">
          {NOTES_CARBONE.map((lettre) => {
            const ouverture = lettre === noteOuverture;
            const ecran = lettre === noteEcran;
            return (
              <li
                key={lettre}
                data-testid={`echelle-${lettre}`}
                className={cx(
                  'box-border flex h-10 items-center justify-center rounded-ctl text-[15px] font-bold',
                  ouverture ? TON_NOTE[lettre].plein : TON_NOTE[lettre].pale,
                  ecran && cx('border-[2.5px]', TON_NOTE[lettre].contour),
                  ouverture && ecran && 'border-surface ring-2 ring-success',
                )}
              >
                {lettre}
                {ouverture && <span className="sr-only"> : ouverture de l’application</span>}
                {ecran && <span className="sr-only"> : changement d’écran</span>}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={cx('h-3 w-3 rounded-[3px]', TON_NOTE[noteOuverture].plein)} />
            Ouverture de l’application ({poidsOuverture}) : {noteOuverture}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={cx('box-border h-3 w-3 rounded-[3px] border-2', TON_NOTE[noteEcran].contour)} />
            Changement d’écran ({ajout} ajouté) : {noteEcran}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-2.5">
        <ChampVolume libelle="Utilisateurs" valeur={utilisateurs} onChange={setUtilisateurs} />
        <ChampVolume libelle="Ouvertures par jour" valeur={parJour} onChange={setParJour} />
        <ChampVolume libelle="Jours par an" valeur={jours} onChange={setJours} />
      </div>

      <p className="m-0 text-[12px] leading-relaxed text-muted">
        {poidsOuverture} par ouverture (mesuré le jour du contrôle) × modèle Sustainable Web Design v4 × électricité France (ADEME, 52
        g/kWh) et fabrication des équipements (moyenne mondiale, 494 g/kWh, {formaterNombre(100 * e.partFabrication, 0)} % de l’empreinte).
        Lettres : échelle Digital Carbon Rating (par poids de page), conçue pour le web, qui pénalise un fichier chargé une seule fois.
        Ordre de grandeur, calcul sans bibliothèque ni licence.
      </p>
    </Card>
  );
}
