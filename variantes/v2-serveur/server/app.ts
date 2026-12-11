import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type Database from 'better-sqlite3';
import { EMPREINTE_LEURRE, verifierMotDePasse } from '../src/core/auth/crypto';
import { normaliserLogin } from '../src/core/domain/normaliser';
import {
  COPIES_COMPTES,
  DOSSIER_COPIES_COMPTES,
  enInstallation,
  estAdmin,
  projetDuChemin,
  contenuSansSession,
  expurgerComptes,
  FICHIER_COMPTES,
  FICHIER_VALIDATIONS,
  FICHIER_PROJETS,
  fusionnerEcritureComptes,
  JOURNAL_COMPTES,
  lignesDe,
  lireComptes,
  nettoyerJournalComptes,
  peutEcrire,
  validationsEnAjoutSeul,
  lectureProjetPermise,
  peutLire,
  type Compte,
} from './droits';
import { Fichiers } from './fichiers';

export interface OptionsApp {
  db: Database.Database;
  /** Dossier de l'application construite (dist/). Absent en test. */
  dossierStatique?: string;
  /** Nom du fichier HTML servi à la racine (champ `appFile` de package.json). */
  fichierApplication?: string;
  /** Durée d'une session (ms). */
  dureeSession?: number;
  horloge?: () => number;
}

const DUREE_SESSION = 12 * 60 * 60 * 1000;
const ECHECS_MAX = 5;
const ATTENTE_MS = 30_000;
const CHEMIN_VALIDE = /^(?!.*(^|\/)\.\.(\/|$))[^\\:*?"<>|]*$/;

/**
 * Serveur du socle précodé (V2) : stocke les fichiers du socle dans SQLite, ouvre les sessions (mot de passe vérifié
 * par le serveur) et applique les droits (`droits.ts`) à chaque lecture et écriture.
 */
export async function construireApp({
  db,
  dossierStatique,
  fichierApplication = 'Application.html',
  dureeSession = DUREE_SESSION,
  horloge = Date.now,
}: OptionsApp): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, bodyLimit: 50 * 1024 * 1024 });
  const fichiers = new Fichiers(db, horloge);
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_req, corps, fait) => fait(null, corps));

  // En-têtes de sécurité sur toutes les réponses (la CSP du fichier livré est dans sa balise <meta>).
  app.addHook('onSend', async (_req, rep) => {
    rep.header('X-Content-Type-Options', 'nosniff');
    rep.header('Referrer-Policy', 'no-referrer');
    rep.header('Cross-Origin-Opener-Policy', 'same-origin');
    rep.header('X-Frame-Options', 'DENY');
    rep.header('Content-Security-Policy', "frame-ancestors 'none'");
    rep.header('Cache-Control', 'no-store');
  });

  // Tentatives de connexion : 5 échecs pour un identifiant depuis une adresse → 30 s d'attente (réponse 429).
  const echecs = new Map<string, { nombre: number; jusqua: number }>();
  const cleTentative = (login: string, ip: string) => `${normaliserLogin(login)}|${ip}`;

  const comptes = () => lireComptes(fichiers.lire(FICHIER_COMPTES)?.contenu.toString('utf8') ?? null);

  /** Compte de la session (en-tête `Authorization: Bearer <jeton>`), relu à chaque requête. */
  function jetonDe(req: FastifyRequest): string {
    const entete = req.headers.authorization ?? '';
    return entete.startsWith('Bearer ') ? entete.slice(7) : '';
  }

  function compteDe(req: FastifyRequest): Compte | null {
    const jeton = jetonDe(req);
    if (!jeton) return null;
    const s = db.prepare('SELECT login, expire FROM sessions WHERE jeton = ?').get(jeton) as { login: string; expire: number } | undefined;
    if (!s || s.expire < horloge()) return null;
    return comptes()?.records.find((c) => c.login === s.login && c.actif) ?? null;
  }

  /**
   * Fichiers techniques du fichier des comptes écrits par un compte non administrateur : la copie avant écriture reçoit
   * la vraie version précédente (le navigateur n'a qu'une version masquée) ; le journal perd les empreintes.
   */
  function contenuTechnique(compte: Compte | null, c: string, contenu: Buffer, installation: boolean): Buffer {
    if (!installation && compte && !estAdmin(compte) && COPIES_COMPTES.test(c)) return fichiers.lire(FICHIER_COMPTES)?.contenu ?? contenu;
    if (JOURNAL_COMPTES.test(c)) return Buffer.from(nettoyerJournalComptes(contenu.toString('utf8')), 'utf8');
    return contenu;
  }

  function chemin(req: FastifyRequest): string {
    const c = String((req.query as { chemin?: string }).chemin ?? '');
    if (!CHEMIN_VALIDE.test(c)) throw Object.assign(new Error('Chemin invalide.'), { statusCode: 400 });
    return c;
  }

  app.get('/api/sante', async () => ({ ok: true, installation: enInstallation(comptes()) }));

  // ───── Sessions ─────
  app.post('/api/session', async (req, rep) => {
    const { login = '', motDePasse = '' } = (req.body ?? {}) as { login?: string; motDePasse?: string };
    const cle = cleTentative(login, req.ip);
    const tentative = echecs.get(cle);
    if (tentative && tentative.jusqua > horloge()) {
      const attente = Math.ceil((tentative.jusqua - horloge()) / 1000);
      return rep
        .code(429)
        .header('Retry-After', String(attente))
        .send({ erreur: `Trop d’essais : réessayez dans ${attente} s.` });
    }
    const compte = comptes()?.records.find((c) => c.login === normaliserLogin(login));
    // Toujours un calcul complet, même pour un identifiant inconnu : le temps de réponse ne révèle pas les comptes.
    const empreinte =
      compte?.actif && compte.hash && compte.sel && compte.iterations
        ? { hash: compte.hash, sel: compte.sel, iterations: compte.iterations }
        : EMPREINTE_LEURRE;
    const correct = await verifierMotDePasse(motDePasse, empreinte);
    if (!correct || !compte || empreinte === EMPREINTE_LEURRE) {
      const nombre = (tentative && tentative.jusqua > 0 && tentative.jusqua <= horloge() ? 0 : (tentative?.nombre ?? 0)) + 1;
      echecs.set(cle, { nombre: nombre >= ECHECS_MAX ? 0 : nombre, jusqua: nombre >= ECHECS_MAX ? horloge() + ATTENTE_MS : 0 });
      return rep.code(401).send({ erreur: 'Identifiant ou mot de passe incorrect.' });
    }
    echecs.delete(cle);
    const jeton = randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO sessions (jeton, login, expire) VALUES (?, ?, ?)').run(jeton, compte.login, horloge() + dureeSession);
    db.prepare('DELETE FROM sessions WHERE expire < ?').run(horloge());
    return { jeton };
  });

  // Installation (aucun compte) : jeton provisoire du poste qui installe ; il devient la session du premier
  // administrateur quand ce poste crée les comptes. Les autres jetons provisoires sont alors supprimés.
  app.post('/api/session/installation', async (_req, rep) => {
    if (!enInstallation(comptes())) return rep.code(409).send({ erreur: 'Application déjà installée.' });
    const jeton = randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO sessions (jeton, login, expire) VALUES (?, ?, ?)').run(jeton, '', horloge() + dureeSession);
    return { jeton };
  });

  app.delete('/api/session', async (req) => {
    const entete = req.headers.authorization ?? '';
    if (entete.startsWith('Bearer ')) db.prepare('DELETE FROM sessions WHERE jeton = ?').run(entete.slice(7));
    return { ok: true };
  });

  app.get('/api/session', async (req) => ({ ouverte: compteDe(req) !== null }));

  // ───── Fichiers ─────
  app.get('/api/fichiers', async (req, rep) => {
    const c = chemin(req);
    const compte = compteDe(req);
    if (!peutLire(compte, c, enInstallation(comptes()))) return rep.code(compte ? 403 : 401).send({ erreur: 'Accès refusé.' });
    const f = fichiers.lire(c);
    if (!f && fichiers.nature(c) === 'dir') return rep.code(409).send({ erreur: 'Dossier.', chemin: c, attendu: 'file' });
    // Fichier absent : 204 (cas courant, pas une erreur ; le navigateur ne le journalise pas comme un échec).
    if (!f) return rep.code(204).send();
    rep.header('x-modifie', String(f.modifie)).type('application/octet-stream');
    if (!compte?.actif && !enInstallation(comptes()) && (c === FICHIER_COMPTES || c === FICHIER_PROJETS)) {
      return Buffer.from(contenuSansSession(c, f.contenu.toString('utf8')), 'utf8');
    }
    return c === FICHIER_COMPTES ? Buffer.from(expurgerComptes(f.contenu.toString('utf8'), compte), 'utf8') : f.contenu;
  });

  app.put('/api/fichiers', async (req, rep) => {
    const c = chemin(req);
    const compte = compteDe(req);
    const installation = enInstallation(comptes());
    let contenu = req.body as Buffer;
    if (!Buffer.isBuffer(contenu)) return rep.code(400).send({ erreur: 'Contenu attendu en octets.' });
    if (c === FICHIER_COMPTES) {
      if (installation) {
        const premier = lireComptes(contenu.toString('utf8'))?.records.find((x) => x.actif && x.roles['*'] === 'admin');
        const jeton = jetonDe(req);
        if (premier && jeton) {
          db.prepare("UPDATE sessions SET login = ? WHERE jeton = ? AND login = ''").run(premier.login, jeton);
          db.prepare("DELETE FROM sessions WHERE login = ''").run();
        }
      }
      const fusion = fusionnerEcritureComptes(compte, comptes(), contenu.toString('utf8'));
      if (fusion === null) return rep.code(403).send({ erreur: 'Modification des comptes refusée.' });
      contenu = Buffer.from(fusion, 'utf8');
    } else {
      if (!peutEcrire(compte, c, installation)) return rep.code(compte ? 403 : 401).send({ erreur: 'Écriture refusée.' });
      // Copies du fichier des comptes : un compte non administrateur ne fait que créer une copie nouvelle (creer-si-absent).
      if (DOSSIER_COPIES_COMPTES.test(c) && !(compte && estAdmin(compte)) && !installation) {
        return rep.code(403).send({ erreur: 'Copies du fichier des comptes : réécriture réservée à un administrateur.' });
      }
      // Validations qualité : un non-administrateur ne fait qu'ajouter des enregistrements.
      if (c === FICHIER_VALIDATIONS && !(compte && estAdmin(compte)) && !installation) {
        if (!validationsEnAjoutSeul(fichiers.lire(c)?.contenu.toString('utf8') ?? null, contenu.toString('utf8')))
          return rep.code(403).send({ erreur: 'Les validations qualité ne peuvent qu’être complétées.' });
      }
      contenu = contenuTechnique(compte, c, contenu, installation);
      // Journal du socle : une session non administratrice ne peut qu'y ajouter des lignes, jamais le réécrire ni le vider.
      const ancien = /(^|\/)_journal\//.test(c) && !(compte && estAdmin(compte)) && !installation ? fichiers.lire(c) : null;
      if (ancien && !contenu.subarray(0, ancien.contenu.length).equals(ancien.contenu)) {
        return rep.code(403).send({ erreur: 'Le journal ne peut qu’être complété.' });
      }
      // Lignes ajoutées : l'auteur est la session elle-même (une ligne au nom d'un autre compte est refusée).
      if (/(^|\/)_journal\//.test(c) && compte && !estAdmin(compte) && !installation) {
        const ajout = contenu.subarray(ancien?.contenu.length ?? 0).toString('utf8');
        if (!lignesDe(ajout, compte.login)) return rep.code(403).send({ erreur: 'Ligne de journal au nom d’un autre compte.' });
      }
    }
    const conflit = fichiers.conflitEcriture(c);
    if (conflit) return rep.code(409).send({ erreur: 'Conflit de nature.', ...conflit });
    fichiers.ecrire(c, contenu);
    return { ok: true };
  });

  app.post('/api/fichiers/creer-si-absent', async (req, rep) => {
    const c = chemin(req);
    const compte = compteDe(req);
    if (!peutEcrire(compte, c, enInstallation(comptes()))) return rep.code(compte ? 403 : 401).send({ erreur: 'Écriture refusée.' });
    const conflit = fichiers.conflitEcriture(c);
    if (conflit) return rep.code(409).send({ erreur: 'Conflit de nature.', ...conflit });
    if (!Buffer.isBuffer(req.body)) return rep.code(400).send({ erreur: 'Contenu attendu en octets.' });
    return { cree: fichiers.creerSiAbsent(c, contenuTechnique(compte, c, req.body, enInstallation(comptes()))) };
  });

  app.delete('/api/fichiers', async (req, rep) => {
    const c = chemin(req);
    const compte = compteDe(req);
    if (!c) return rep.code(400).send({ erreur: 'Chemin vide.' });
    if (
      (c === FICHIER_COMPTES && !(compte && estAdmin(compte))) ||
      (DOSSIER_COPIES_COMPTES.test(c) && !(compte && estAdmin(compte)) && !enInstallation(comptes())) ||
      ((c === FICHIER_VALIDATIONS || FICHIER_VALIDATIONS.startsWith(`${c.replace(/\/+$/, '')}/`)) &&
        !(compte && estAdmin(compte)) &&
        !enInstallation(comptes())) ||
      !peutEcrire(compte, c, enInstallation(comptes()))
    ) {
      return rep.code(compte ? 403 : 401).send({ erreur: 'Suppression refusée.' });
    }
    // Journal du socle : chaque session y ajoute des lignes, seul un administrateur en supprime (durée de conservation, RGPD).
    if (fichiers.contientJournal(c) && !(compte && estAdmin(compte)) && !enInstallation(comptes())) {
      return rep.code(compte ? 403 : 401).send({ erreur: 'Suppression du journal réservée à un administrateur.' });
    }
    fichiers.supprimer(c);
    return { ok: true };
  });

  app.get('/api/dossiers', async (req, rep) => {
    const c = chemin(req);
    const compte = compteDe(req);
    if (!compte && !enInstallation(comptes())) return rep.code(401).send({ erreur: 'Session requise.' });
    // Contenu d'un projet : seulement pour un compte qui peut lire ce projet (comme la lecture des fichiers ; jamais le rôle Qualité).
    const projet = projetDuChemin(`${c.replace(/\/+$/, '')}/`);
    if (compte && projet && !estAdmin(compte) && !lectureProjetPermise(compte, projet))
      return rep.code(403).send({ erreur: 'Accès refusé.' });
    if (fichiers.nature(c) === 'file') return rep.code(409).send({ erreur: 'Fichier.', chemin: c, attendu: 'dir' });
    const entrees = fichiers.lister(c);
    // Dossier des projets : seulement ceux que le compte peut lire (comme `lister` en V3 ; le rôle Qualité n'en voit aucun).
    if (compte && !estAdmin(compte) && c.replace(/\/+$/, '') === 'projets')
      return entrees.filter((e) => lectureProjetPermise(compte, e.name));
    return entrees;
  });

  app.get('/api/existe', async (req, rep) => {
    const c = chemin(req);
    const compte = compteDe(req);
    if (!peutLire(compte, c, enInstallation(comptes()))) return rep.code(compte ? 403 : 401).send({ erreur: 'Accès refusé.' });
    return { existe: fichiers.existe(c) };
  });

  if (dossierStatique && existsSync(dossierStatique)) {
    await app.register(fastifyStatic, { root: resolve(dossierStatique), index: [fichierApplication] });
  }
  return app;
}
