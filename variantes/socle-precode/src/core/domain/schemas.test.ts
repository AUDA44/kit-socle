import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  cheminLisible,
  cheminZod,
  collectionSchema,
  dateOuHorodatageSchema,
  erreursFr,
  estDateIso,
  estHorodatage,
  formaterErreurs,
  manifesteInstantaneSchema,
  utilisateurSchema,
  valeurJsonSchema,
  valider,
} from './schemas';

// Outils de validation du socle : dates, messages d'erreur en français, chemins lisibles (Z01, mutation testing).

const messages = (schema: z.ZodType<unknown, unknown>, donnees: unknown, fichier?: string): string[] => {
  const r = valider(schema, donnees, fichier);
  return r.ok ? [] : r.erreurs;
};

describe('estDateIso', () => {
  it('accepte une date calendaire réelle, y compris le 29 février bissextile', () => {
    expect(estDateIso('2026-11-22')).toBe(true);
    expect(estDateIso('2024-02-29')).toBe(true);
    expect(estDateIso('2026-01-01')).toBe(true);
    expect(estDateIso('2026-12-31')).toBe(true);
  });
  it('refuse une date impossible ou mal formée', () => {
    for (const v of [
      '2026-02-29',
      '2026-02-30',
      '2026-13-01',
      '2026-00-10',
      '2026-04-31',
      '2026-05-00',
      '2026-5-01',
      '22/11/2026',
      '2026-11-22T10:00',
      ' 2026-11-22',
      '',
    ])
      expect(estDateIso(v), v).toBe(false);
  });
});

describe('estHorodatage', () => {
  it('accepte un horodatage ISO avec fuseau (Z ou décalage), secondes et fractions facultatives', () => {
    for (const v of ['2026-10-19T21:10:00.000Z', '2026-10-19T21:10Z', '2026-10-19T21:10:05+02:00', '2026-10-19T21:10:05.123456789-05:30'])
      expect(estHorodatage(v), v).toBe(true);
  });
  it('refuse sans fuseau, date impossible, heure impossible ou texte autour', () => {
    for (const v of [
      '2026-10-19T21:10:00',
      '2026-02-30T10:00:00Z',
      '2026-10-19T25:10:00Z',
      'x2026-10-19T21:10:00Z',
      '2026-10-19T21:10:00Zx',
      '2026-10-19',
    ])
      expect(estHorodatage(v), v).toBe(false);
  });
  it('date ou horodatage : les deux formes, rien d’autre', () => {
    expect(dateOuHorodatageSchema.safeParse('2026-11-22').success).toBe(true);
    expect(dateOuHorodatageSchema.safeParse('2026-11-22T08:00:00Z').success).toBe(true);
    expect(messages(dateOuHorodatageSchema, '22/11/2026')).toEqual(['date (AAAA-MM-JJ) ou horodatage ISO attendu']);
  });
});

describe('erreursFr (messages en français)', () => {
  it('champ manquant, types attendus et trouvés', () => {
    const s = z.object({ a: z.string(), b: z.number(), c: z.boolean(), d: z.array(z.string()), e: z.object({}) });
    expect(messages(s, { b: 'x', c: null, d: {}, e: [], a: undefined })).toEqual([
      'a : champ obligatoire manquant',
      'b : nombre attendu, texte trouvé',
      'c : booléen (true / false) attendu, null trouvé',
      'd : liste attendu, objet trouvé',
      'e : objet attendu, liste trouvé',
    ]);
    expect(messages(z.number(), Number.NaN)).toEqual(['nombre attendu, NaN trouvé']);
    expect(messages(z.string(), new Date(0))).toEqual(['texte attendu, date trouvé']);
    expect(messages(z.string(), 3)).toEqual(['texte attendu, nombre trouvé']);
    expect(messages(z.number().int(), 'x')).toEqual(['nombre attendu, texte trouvé']);
  });
  it('valeurs attendues (une ou plusieurs)', () => {
    expect(messages(z.literal('oui'), 'non')).toEqual(['valeur « oui » attendue']);
    expect(messages(z.enum(['a', 'b']), 'c')).toEqual(['valeur « c » non autorisée (valeurs possibles : a, b)']);
  });
  it('bornes basses et hautes : texte, liste, nombre inclusif ou strict', () => {
    expect(messages(z.string().min(1), '')).toEqual(['ne doit pas être vide']);
    expect(messages(z.array(z.string()).min(2), ['x'])).toEqual(['au moins 2 élément(s) attendu(s)']);
    expect(messages(z.number().min(3), 2)).toEqual(['doit être supérieur ou égal à 3']);
    expect(messages(z.number().gt(3), 3)).toEqual(['doit être strictement supérieur à 3']);
    expect(messages(z.string().max(2), 'abc')).toEqual(['2 caractères au plus']);
    expect(messages(z.array(z.string()).max(1), ['x', 'y'])).toEqual(['1 élément(s) au plus']);
    expect(messages(z.number().max(3), 4)).toEqual(['doit être inférieur ou égal à 3']);
    expect(messages(z.number().lt(3), 3)).toEqual(['doit être strictement inférieur à 3']);
  });
  it('format, union et règle personnalisée', () => {
    expect(messages(z.string().regex(/^a$/), 'b')).toEqual(['format de texte invalide']);
    expect(messages(z.string().regex(/^a$/, { message: 'un « a » attendu' }), 'b')).toEqual(['un « a » attendu']);
    expect(messages(z.union([z.string(), z.number()]), true)).toEqual(['valeur invalide']);
    expect(
      messages(
        z.string().refine(() => false, { message: 'refusé' }),
        'x',
      ),
    ).toEqual(['refusé']);
    expect(
      messages(
        z.string().refine(() => false),
        'x',
      ),
    ).toEqual(['valeur invalide']);
    // Règle personnalisée sur une valeur absente : son propre message, pas « champ obligatoire manquant ».
    expect(
      messages(
        z.unknown().refine(() => false, { message: 'perso' }),
        undefined,
      ),
    ).toEqual(['perso']);
  });
  it('code non traduit → message par défaut de Zod', () => {
    const issue = { code: 'not_multiple_of', input: 3, divisor: 2, path: [], message: '' } as unknown as Parameters<typeof erreursFr>[0];
    expect(erreursFr(issue)).toBeUndefined();
  });
});

describe('chemins lisibles et formatage', () => {
  const donnees = { records: [{ ref: 'CMD-001' }, { code: '', id: 'x_1' }, { login: 'admin.demo' }, {}, 'texte'] };
  it('cheminZod retire les clés symboles', () => {
    expect(cheminZod(['records', Symbol('s'), 0, 'a'])).toEqual(['records', 0, 'a']);
  });
  it('objet d’une collection désigné par sa référence, son code, son identifiant ou son login, sinon par son rang', () => {
    expect(cheminLisible(['records', 0, 'titre'], donnees)).toBe('« CMD-001 » › titre');
    expect(cheminLisible(['records', 1, 'nom'], donnees)).toBe('« x_1 » › nom');
    expect(cheminLisible(['records', 2], donnees)).toBe('« admin.demo »');
    expect(cheminLisible(['records', 3, 'parcours', 1, 'motif'], donnees)).toBe('objet n° 4 › parcours › n° 2 › motif');
    expect(cheminLisible(['records', 4], donnees)).toBe('objet n° 5');
    expect(cheminLisible(['records', 0], { records: 'pas une liste' })).toBe('objet n° 1');
    expect(cheminLisible(['records', 0], null)).toBe('objet n° 1');
    // Un nombre en 2e position hors de `records` reste un rang ; un rang en 1re position aussi.
    expect(cheminLisible(['liste', 0], donnees)).toBe('liste › n° 1');
    expect(cheminLisible([0, 'a'], donnees)).toBe('n° 1 › a');
    expect(cheminLisible([], donnees)).toBe('');
  });
  it('formaterErreurs : fichier et chemin en préfixe, l’un ou l’autre ou aucun', () => {
    const schema = collectionSchema(z.object({ ref: z.string(), montant: z.number() }), 'commandes');
    const fichier = {
      collection: 'commandes',
      schema: 1,
      version: 0,
      updatedAt: '2026-11-22T08:00:00.000Z',
      updatedBy: 'x',
      records: [{ ref: 'CMD-001', montant: 'cher' }],
    };
    expect(messages(schema, fichier, 'commandes.json')).toEqual(['commandes.json — « CMD-001 » › montant : nombre attendu, texte trouvé']);
    expect(messages(schema, fichier)).toEqual(['« CMD-001 » › montant : nombre attendu, texte trouvé']);
    expect(messages(z.string(), 1, 'a.json')).toEqual(['a.json : texte attendu, nombre trouvé']);
    expect(messages(z.string(), 1)).toEqual(['texte attendu, nombre trouvé']);
    expect(messages(schema, { ...fichier, collection: 'clients', records: [] })).toEqual(['collection : « commandes » attendu']);
    const r = z.string().safeParse(1, { error: erreursFr });
    expect(r.success ? [] : formaterErreurs(r.error, 1, '')).toEqual(['texte attendu, nombre trouvé']);
  });
  it('valider renvoie les données validées (valeurs par défaut appliquées)', () => {
    const schema = collectionSchema(z.object({ ref: z.string() }));
    const ok = valider(schema, {
      collection: 'x',
      schema: 1,
      version: 2,
      updatedAt: '2026-11-22T08:00:00.000Z',
      updatedBy: 'u',
      records: [{ ref: 'A' }],
    });
    expect(ok).toMatchObject({ ok: true, donnees: { collection: 'x', version: 2, records: [{ ref: 'A' }] } });
    expect(messages(schema, { collection: '', schema: 0, version: -1, updatedAt: '2026-11-22', updatedBy: 'u', records: [] })).toEqual([
      'collection : ne doit pas être vide',
      'schema : doit être supérieur ou égal à 1',
      'version : doit être supérieur ou égal à 0',
      'updatedAt : horodatage ISO attendu (ex. 2026-10-19T21:10:00.000Z)',
    ]);
  });
});

describe('schémas techniques', () => {
  const utilisateur = {
    login: 'claire.dubois',
    personneId: null,
    nom: 'Claire Dubois',
    actif: true,
    hash: 'h',
    sel: 's',
    iterations: 1,
    doitChangerMotDePasse: false,
    roles: { 'DEMO-2026': 'gestionnaire' },
  };
  it('utilisateur : login en minuscules sans espace, e-mail valide ou null, rôle connu', () => {
    expect(utilisateurSchema.safeParse(utilisateur).success).toBe(true);
    expect(messages(utilisateurSchema, { ...utilisateur, login: 'Claire' })).toEqual([
      'login : identifiant en minuscules, sans espace autour',
    ]);
    expect(messages(utilisateurSchema, { ...utilisateur, login: ' claire' })).toEqual([
      'login : identifiant en minuscules, sans espace autour',
    ]);
    const profil = (email: string | null) => ({
      ...utilisateur,
      profilsProjet: { 'DEMO-2026': { personneId: null, email, typeRecette: null, departement: null } },
    });
    expect(utilisateurSchema.safeParse(profil('claire@exemple.fr')).success).toBe(true);
    expect(utilisateurSchema.safeParse(profil(null)).success).toBe(true);
    expect(messages(utilisateurSchema, profil('claire@exemple'))).toEqual(['profilsProjet › DEMO-2026 › email : adresse e-mail invalide']);
    expect(messages(utilisateurSchema, profil('claire exemple@x.fr'))).toEqual([
      'profilsProjet › DEMO-2026 › email : adresse e-mail invalide',
    ]);
    expect(messages(utilisateurSchema, { ...utilisateur, roles: { 'DEMO-2026': 'chef' } })[0]).toMatch(
      /^roles › DEMO-2026 : valeur « chef » non autorisée/,
    );
    const valide = valider(utilisateurSchema, utilisateur);
    expect(valide.ok && valide.donnees.derniereConnexion).toBeNull();
  });
  it('valeur JSON : null accepté, absence refusée', () => {
    expect(valeurJsonSchema.safeParse(null).success).toBe(true);
    expect(valeurJsonSchema.safeParse({ a: 1 }).success).toBe(true);
    expect(valeurJsonSchema.safeParse([1]).success).toBe(true);
    expect(valeurJsonSchema.safeParse(undefined).success).toBe(false);
  });
  it('manifeste d’instantané : empreinte SHA-256 hexadécimale', () => {
    const m = (sha256: string) => ({
      date: '2026-11-22T08:00:00.000Z',
      motif: 'manuel',
      user: 'u',
      fichiers: [{ nom: 'a.json', octets: 1, sha256, records: 0 }],
    });
    expect(manifesteInstantaneSchema.safeParse(m('a'.repeat(64))).success).toBe(true);
    expect(messages(manifesteInstantaneSchema, m('A'.repeat(64)))).toEqual([
      'fichiers › n° 1 › sha256 : empreinte SHA-256 hexadécimale attendue',
    ]);
  });
});
