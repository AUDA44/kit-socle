import { useState } from 'react';
import { messageErreur, useDepot } from '@core/app/DepotProvider';
import { navigate } from '@core/app/router';
import { usePeut, useSession } from '@core/auth/ui/contexte';
import { normaliser } from '@core/domain/normaliser';
import { recordsDe, useApp } from '@core/store';
import { Banner, Button, Card, CardTitle, Dialog, Drawer, useToast } from '@core/ui';
import { LIBELLES_ROLES } from '@core/auth/domain/comptes';
import { profilPourProjet } from '../domain/profils';
import { appliquerRattachements, proposerRattachement, type RattachementConfirme } from '../domain/rattachements';
import { AjouterEnMasse } from './AjouterEnMasse';
import { NOM_APPLICATION } from '@core/app/marque';

const CHAMP = 'min-h-10 max-w-full rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink';

export function AnnuaireRattachements() {
  const session = useSession();
  const depot = useDepot()?.depot;
  const autorise = usePeut('admin.utilisateurs');
  const toast = useToast();
  const personnes = useApp((etat) => recordsDe(etat, 'personnes'));
  const utilisateurs = useApp((etat) => recordsDe(etat, 'users'));
  const [recherche, setRecherche] = useState('');
  const [choix, setChoix] = useState<Record<string, RattachementConfirme>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [acces, setAcces] = useState<readonly string[] | null>(null);
  const [accesOccupe, setAccesOccupe] = useState(false);
  const [apercu, setApercu] = useState(false);
  const code = session.projet.code;
  const comptes = utilisateurs.filter((compte) => compte.roles[code] || compte.roles['*']).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const disponibles = personnes.filter(
    (personne) => !utilisateurs.some((compte) => profilPourProjet(compte, code, personnes).personneId === personne.id),
  );
  const demandes = Object.values(choix);
  const personnesAffichees = personnes
    .filter((personne) =>
      normaliser(`${personne.prenom} ${personne.nom} ${personne.email ?? ''} ${personne.entite ?? ''}`).includes(normaliser(recherche)),
    )
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

  function selectionner(compte: (typeof comptes)[number], personneId: string) {
    setErreur(null);
    setChoix((avant) => {
      const apres = { ...avant };
      if (personneId) apres[compte.login] = { compte, personneId };
      else delete apres[compte.login];
      return apres;
    });
  }

  function preparerSuggestions() {
    const suggestions: Record<string, RattachementConfirme> = {};
    for (const compte of comptes) {
      const proposition = proposerRattachement(compte, code, personnes);
      if (proposition.personne && disponibles.some((personne) => personne.id === proposition.personne?.id)) {
        suggestions[compte.login] = { compte, personneId: proposition.personne.id };
      }
    }
    setChoix(suggestions);
    setErreur(null);
    toast.afficher({ message: 'Propositions préparées, sans écriture. Vérifiez les choix puis confirmez.', ton: 'info' });
  }

  async function confirmer() {
    if (!autorise || !depot || demandes.length === 0) return;
    setEnCours(true);
    setErreur(null);
    try {
      const annuaire = await depot.load('personnes', { recharger: true });
      if (JSON.stringify(annuaire.records) !== JSON.stringify(personnes)) {
        throw new Error('L’annuaire a changé. Vérifiez à nouveau les propositions avant de confirmer.');
      }
      await depot.mutate(
        'users',
        (fichier) => {
          const acteur = fichier.records.find((c) => c.login === session.utilisateur.login && c.actif);
          if (!acteur || (acteur.roles[code] ?? acteur.roles['*']) !== 'admin') {
            throw new Error('Un administrateur actif du projet doit confirmer les rattachements.');
          }
          return { ...fichier, records: appliquerRattachements(fichier.records, code, annuaire.records, demandes) };
        },
        { motif: `Rattachements à l’annuaire du projet ${code}` },
      );
      setChoix({});
      setSelection([]);
      setApercu(false);
      toast.afficher({ message: `${demandes.length} rattachement(s) enregistré(s). Les rôles restent inchangés.`, ton: 'succes' });
    } catch (e) {
      const message = e instanceof Error ? e.message : messageErreur(e);
      setErreur(message);
      toast.afficher({ message, ton: 'erreur', duree: 0 });
    } finally {
      setEnCours(false);
    }
  }

  if (!autorise)
    return (
      <Banner ton="info" titre="Rattachement réservé aux administrateurs">
        Demandez à un administrateur de rattacher votre compte à l’annuaire du projet.
      </Banner>
    );

  return (
    <div className="flex min-w-0 flex-col gap-4" data-testid="annuaire-rattachements">
      <Card className="flex flex-col gap-3">
        <CardTitle titre={`Annuaire et rattachements · ${code}`} />
        <p className="m-0 text-[13px] text-muted">
          L’annuaire est enregistré dans personnes.json du projet. Il provient des feuilles Annuaire ou Personnes, des personnes intégrées
          depuis Assigné à, Émetteur et Intervenants lors des imports, ou de créations dans {NOM_APPLICATION}. Importer une personne ne crée
          pas de compte et ne lui donne aucun droit.
        </p>
        <p className="m-0 text-[13px] text-muted">
          Les comptes Lecteur peuvent être rattachés eux aussi : leur rôle reste en lecture seule. Un administrateur effectue les
          rattachements ici, immédiatement après l’import ou plus tard. Pour modifier un rôle ou un lien existant, ouvrez la fiche dans
          Utilisateurs.
        </p>
        <Button className="self-start" onClick={() => navigate('/import')}>
          Importer ou compléter l’annuaire
        </Button>
      </Card>
      <Card className="flex min-w-0 flex-col gap-3">
        <CardTitle titre={`Personnes de l’annuaire (${personnes.length})`} />
        <p className="m-0 text-[13px] text-muted">
          Une personne représente l’intervenant du projet ; son compte lui donne accès à {NOM_APPLICATION}. Créez ou rattachez un accès ici,
          sans recréer la personne.
        </p>
        <label className="flex flex-col gap-1 text-[13px]">
          Rechercher une personne
          <input className={CHAMP} value={recherche} onChange={(event) => setRecherche(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() =>
              setSelection(
                personnesAffichees
                  .filter((p) => !utilisateurs.some((c) => profilPourProjet(c, code, personnes).personneId === p.id))
                  .map((p) => p.id),
              )
            }
            data-testid="selectionner-annuaire"
          >
            Sélectionner les personnes sans compte affichées
          </Button>
          <Button disabled={!selection.length} onClick={() => setAcces(selection)} data-testid="acces-selection-annuaire">
            Créer ou rattacher les accès ({selection.length})
          </Button>
          <Button disabled={!demandes.length} onClick={() => setApercu(true)} data-testid="apercu-rattachements-personnes">
            Vérifier les rattachements ({demandes.length})
          </Button>
        </div>
        {erreur && (
          <Banner ton="danger" titre="Rattachement refusé">
            {erreur}
          </Banner>
        )}
        {!personnesAffichees.length ? (
          <p>Aucune personne à afficher. Importez une feuille Annuaire ou Personnes pour compléter l’annuaire.</p>
        ) : (
          <div className="max-h-[55vh] overflow-auto">
            <table className="w-full border-collapse text-left text-[13px]" data-testid="annuaire-personnes">
              <thead>
                <tr>
                  {['Sélection', 'Personne', 'E-mail', 'Entité / société', `Accès ${NOM_APPLICATION}`, 'Actions'].map((t) => (
                    <th key={t} className="p-2">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {personnesAffichees.map((personne) => {
                  const lies = utilisateurs.filter((c) => profilPourProjet(c, code, personnes).personneId === personne.id);
                  const candidats = comptes.filter((c) => !profilPourProjet(c, code, personnes).personneId);
                  const suggestions = candidats.filter((c) => proposerRattachement(c, code, personnes).personne?.id === personne.id);
                  const choisi = demandes.find((d) => d.personneId === personne.id)?.compte.login ?? '';
                  const nom = `${personne.prenom} ${personne.nom}`;
                  return (
                    <tr key={personne.id} className="border-t border-line" data-testid={`annuaire-${personne.id}`}>
                      <td className="p-2">
                        <input
                          type="checkbox"
                          aria-label={`Sélectionner ${nom}`}
                          checked={selection.includes(personne.id)}
                          disabled={!!lies.length}
                          onChange={(e) => {
                            const coche = e.target.checked;
                            setSelection((avant) => (coche ? [...avant, personne.id] : avant.filter((id) => id !== personne.id)));
                          }}
                        />
                      </td>
                      <td className="p-2">
                        {nom}
                        <span className="block text-[11px] text-muted">{personne.id}</span>
                      </td>
                      <td className="p-2">{personne.email ?? '—'}</td>
                      <td className="p-2">{[personne.entite, personne.societe].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="p-2">
                        {lies.length
                          ? lies.map((c) => (
                              <span className="block" key={c.login}>
                                {c.login} ·{' '}
                                {!c.actif
                                  ? 'Compte désactivé'
                                  : (c.roles[code] ?? c.roles['*'])
                                    ? `Compte lié · ${LIBELLES_ROLES[c.roles[code] ?? c.roles['*']!]}`
                                    : 'Sans accès à ce projet'}
                              </span>
                            ))
                          : 'Sans compte lié'}
                        {!lies.length && suggestions.length > 0 && (
                          <span className="block text-muted">
                            Correspondance à confirmer : {suggestions.map((c) => c.login).join(', ')}
                          </span>
                        )}
                      </td>
                      <td className="p-2">
                        {lies.length ? (
                          lies.map((c) => (
                            <Button key={c.login} taille="sm" onClick={() => navigate('/admin/utilisateurs', { login: c.login })}>
                              Modifier les droits · {c.login}
                            </Button>
                          ))
                        ) : (
                          <div className="flex flex-col gap-2">
                            <label className="flex flex-col gap-1">
                              Compte existant pour {nom}
                              <select
                                className={CHAMP}
                                value={choisi}
                                onChange={(e) => {
                                  const compte = candidats.find((c) => c.login === e.target.value);
                                  setChoix((avant) => {
                                    const apres = Object.fromEntries(Object.entries(avant).filter(([, d]) => d.personneId !== personne.id));
                                    if (compte) apres[compte.login] = { compte, personneId: personne.id };
                                    return apres;
                                  });
                                }}
                              >
                                <option value="">Choisir un compte…</option>
                                {candidats.map((c) => (
                                  <option key={c.login} value={c.login}>
                                    {c.nom} · {c.login}
                                    {suggestions.includes(c) ? ' · proposé' : ''}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <Button taille="sm" onClick={() => setAcces([personne.id])}>
                              Créer ou rattacher un accès…
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Drawer
        ouvert={!!acces}
        titre={`Créer ou rattacher les accès ${NOM_APPLICATION}`}
        largeur={1100}
        onFermer={() => {
          if (!accesOccupe) {
            setAcces(null);
            setSelection([]);
          }
        }}
      >
        {acces && (
          <AjouterEnMasse
            key={acces.join(',')}
            personnesSelectionnees={acces}
            onOccupation={setAccesOccupe}
            onFermer={() => {
              setAcces(null);
              setSelection([]);
            }}
          />
        )}
      </Drawer>
      <Dialog
        ouvert={apercu}
        onFermer={() => {
          if (!enCours) setApercu(false);
        }}
        titre="Confirmer les rattachements"
        description="Les rôles, mots de passe et autres projets restent inchangés."
        actions={
          <>
            <Button disabled={enCours} onClick={() => setApercu(false)}>
              Annuler
            </Button>
            <Button disabled={enCours} onClick={() => void confirmer()} data-testid="confirmer-liens-annuaire">
              Confirmer les liens
            </Button>
          </>
        }
      >
        {demandes.map((d) => (
          <p key={d.compte.login}>
            {d.compte.nom} · {d.compte.login} → {personnes.find((p) => p.id === d.personneId)?.prenom}{' '}
            {personnes.find((p) => p.id === d.personneId)?.nom}
          </p>
        ))}
        {erreur && (
          <Banner ton="danger" titre="Rattachement refusé">
            {erreur}
          </Banner>
        )}
      </Dialog>
      <Card className="flex min-w-0 flex-col gap-3">
        <CardTitle titre="Rattacher les comptes existants" />
        <p className="m-0 text-[13px] text-muted">
          Les suggestions par e-mail ou nom/alias unique ne sont jamais enregistrées automatiquement. Les liens existants sont conservés.
          Une personne ne peut être choisie pour plusieurs comptes dans ce parcours.
        </p>
        {erreur && (
          <Banner ton="danger" titre="Les rattachements n’ont pas été enregistrés">
            {erreur}
          </Banner>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={preparerSuggestions} disabled={enCours || personnes.length === 0} data-testid="preparer-rattachements">
            Préparer les suggestions
          </Button>
          <Button
            variante="primaire"
            onClick={() => void confirmer()}
            disabled={enCours || !depot || demandes.length === 0}
            data-testid="confirmer-rattachements"
          >
            {enCours ? 'Enregistrement…' : `Confirmer ${demandes.length} rattachement(s)`}
          </Button>
          <Button
            onClick={() => {
              setChoix({});
              setErreur(null);
            }}
            disabled={enCours || demandes.length === 0}
          >
            Annuler les choix
          </Button>
        </div>
        {comptes.length === 0 ? (
          <p>Aucun compte n’a accès à ce projet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr>
                  <th className="p-2">Compte / rôle</th>
                  <th className="p-2">Correspondance</th>
                  <th className="p-2">Personne à confirmer</th>
                </tr>
              </thead>
              <tbody>
                {comptes.map((compte) => {
                  const profil = profilPourProjet(compte, code, personnes);
                  const liee = personnes.find((personne) => personne.id === profil.personneId);
                  const proposition = proposerRattachement(compte, code, personnes);
                  const role = compte.roles[code] ?? compte.roles['*'];
                  return (
                    <tr key={compte.login} className="border-t border-line" data-testid={`rattachement-${compte.login}`}>
                      <td className="p-2">
                        <button
                          type="button"
                          className="text-link underline"
                          onClick={() => navigate('/admin/utilisateurs', { login: compte.login })}
                        >
                          {compte.nom}
                        </button>
                        <span className="block text-[12px] text-muted">
                          {compte.login} · {role ? LIBELLES_ROLES[role] : 'Sans accès'}
                          {!compte.actif && ' · Désactivé'}
                        </span>
                      </td>
                      <td className="p-2">
                        {liee ? (
                          `Lié à ${liee.prenom} ${liee.nom}`
                        ) : (
                          <>
                            {proposition.message}
                            {proposition.personne && (
                              <span className="block">
                                {proposition.personne.prenom} {proposition.personne.nom} · {proposition.personne.email ?? 'Sans e-mail'}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="p-2">
                        {liee ? (
                          'Lien conservé'
                        ) : (
                          <select
                            aria-label={`Personne pour ${compte.login}`}
                            className={CHAMP}
                            value={choix[compte.login]?.personneId ?? ''}
                            disabled={enCours}
                            onChange={(event) => selectionner(compte, event.target.value)}
                          >
                            <option value="">Aucun choix</option>
                            {disponibles.map((personne) => (
                              <option key={personne.id} value={personne.id}>
                                {personne.prenom} {personne.nom} · {personne.email ?? personne.id}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
