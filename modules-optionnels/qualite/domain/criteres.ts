/**
 * Critères à valider à la main (v21) : ce qu'aucun test automatique ne peut prouver seul.
 * Chaque critère cite sa référence, dit comment le vérifier, sa durée de validité et le domaine du radar qu'il nourrit.
 * Un critère « couvert par » des contrôles automatiques ne se déclare pas : seul le test compte.
 *
 * Sources : RGAA 4.1.2 (DINUM, Licence Ouverte 2.0, grille dans `domain/rgaa.json`) ; RGESN 2024 (Arcep, Arcom, ADEME) :
 * intitulés résumés par le kit, texte officiel sur le site de l'Arcep ; OWASP ASVS 5.0.0 niveau 1 (CC BY-SA 4.0) : intitulés
 * résumés en français par le kit, texte officiel sur le dépôt OWASP ; RGPD et recommandations de la CNIL.
 */
import rgaa from './rgaa.json';
import type { IdDomaine } from './rapport';

export type IdFamille = 'rgaa' | 'a11y' | 'rgesn' | 'rgpd' | 'asvs' | 'relecture' | 'exploitation' | 'charte-orange';

export interface CritereManuel {
  /** Identifiant stable : `<famille>-<numéro>` (« rgaa-1.1 », « rgesn-4.2 »). */
  id: string;
  famille: IdFamille;
  numero: string;
  titre: string;
  /** Texte de référence, au plus près de ce qui est vérifié. */
  reference: string;
  /** Comment le vérifier. */
  consigne: string;
  domaine: IdDomaine;
  /** Durée de validité d'une réponse, en mois. */
  validiteMois: number;
  /** `ecran` : la réponse se donne pour chaque écran de l'échantillon (RGAA). */
  grain: 'application' | 'ecran';
  /** Contrôles automatiques du rapport qui le prouvent entièrement : il ne se déclare pas. */
  couvertPar?: readonly string[];
  /** Règles axe-core qui en vérifient une partie seulement (aide à l'audit, jamais une preuve). */
  reglesAxe?: readonly string[];
  /** Critères de succès WCAG 2.1 correspondants (table du RGAA 4.1.2). */
  wcag?: readonly string[];
}

export interface DefinitionFamille {
  id: IdFamille;
  nom: string;
  reference: string;
  lien: string;
  validiteMois: number;
}

export const FAMILLES: readonly DefinitionFamille[] = [
  {
    id: 'rgaa',
    nom: 'Accessibilité (RGAA)',
    reference: 'RGAA 4.1.2 (correspondance WCAG 2.1, celle du référentiel)',
    lien: 'https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/',
    validiteMois: 12,
  },
  {
    id: 'a11y',
    nom: 'Accessibilité (essais)',
    reference: 'Essais avec technologies d’assistance (méthode RGAA)',
    lien: 'https://accessibilite.numerique.gouv.fr/methode/environnement-de-test/',
    validiteMois: 12,
  },
  {
    id: 'rgesn',
    nom: 'Écoconception (RGESN)',
    reference: 'RGESN 2024 (78 critères, 9 familles)',
    lien: 'https://www.arcep.fr/la-regulation/grands-dossiers-thematiques-transverses/lempreinte-environnementale-du-numerique/referentiel-general-de-lecoconception-des-services-numeriques.html',
    validiteMois: 12,
  },
  {
    id: 'rgpd',
    nom: 'Données personnelles (RGPD)',
    reference: 'RGPD et recommandations de la CNIL',
    lien: 'https://www.cnil.fr/fr/rgpd-par-ou-commencer',
    validiteMois: 6,
  },
  {
    id: 'asvs',
    nom: 'Sécurité (ASVS)',
    reference: 'OWASP ASVS 5.0.0, niveau 1 (70 exigences ; texte officiel sous licence CC BY-SA 4.0)',
    lien: 'https://github.com/OWASP/ASVS/tree/master/5.0',
    validiteMois: 12,
  },
  {
    id: 'relecture',
    nom: 'Relecture',
    reference: 'Inspirée d’ISO/IEC 20246',
    lien: 'https://www.iso.org/standard/67407.html',
    validiteMois: 3,
  },
  {
    id: 'exploitation',
    nom: 'Exploitation',
    reference: 'Pratique du kit',
    lien: '',
    validiteMois: 6,
  },
  {
    id: 'charte-orange',
    nom: 'Charte Orange',
    reference: 'Documents internes d’Orange (à fournir)',
    lien: '',
    validiteMois: 12,
  },
];

export function definitionFamille(id: IdFamille): DefinitionFamille {
  return FAMILLES.find((f) => f.id === id)!;
}

interface LigneRgaa {
  numero: string;
  theme: string;
  titre: string;
  wcag: string[];
  reglesAxe: string[];
}

const CONSIGNE_RGAA =
  'Appliquer les tests du critère (méthode RGAA) sur l’écran, au clavier et avec un lecteur d’écran (NVDA ou VoiceOver). Les règles automatiques citées ne vérifient qu’une partie du critère.';

const CRITERES_RGAA: CritereManuel[] = (rgaa.criteres as LigneRgaa[]).map((c) => ({
  id: `rgaa-${c.numero}`,
  famille: 'rgaa',
  numero: c.numero,
  titre: c.titre,
  reference: `RGAA 4.1.2, critère ${c.numero} (${c.theme})${c.wcag.length ? ` ; WCAG 2.1 ${c.wcag.join(', ')}` : ''}`,
  consigne: CONSIGNE_RGAA,
  domaine: 'accessibilite',
  validiteMois: 12,
  grain: 'ecran',
  ...(c.reglesAxe.length ? { reglesAxe: c.reglesAxe } : {}),
  wcag: c.wcag,
}));

/** RGESN 2024 : numéro, intitulé résumé par le kit, contrôles qui le prouvent. */
const LIGNES_RGESN: readonly [string, string, string[]?][] = [
  ['1.1', 'L’utilité du service a été évaluée au regard de ses impacts environnementaux'],
  ['1.2', 'Les utilisateurs cibles, leurs besoins métiers et leurs attentes réelles sont définis'],
  ['1.3', 'Un référent en écoconception numérique est désigné'],
  ['1.4', 'La démarche d’écoconception est revue régulièrement'],
  ['1.5', 'Le service s’est fixé des objectifs de réduction de ses impacts'],
  ['1.6', 'La collecte de données est limitée au nécessaire'],
  ['1.7', 'Le niveau de chiffrement est adapté au besoin'],
  ['1.8', 'Le service fait des efforts d’ouverture du code (open source)'],
  ['1.9', 'Les technologies standard et interopérables sont privilégiées'],
  ['1.10', 'Les API pour interagir avec le matériel sont documentées et ouvertes'],
  ['2.1', 'Les profils de matériel utilisables sont définis'],
  ['2.2', 'Le service reste utilisable sur d’anciens terminaux'],
  ['2.3', 'Le service reste utilisable en bas débit ou hors connexion'],
  ['2.4', 'Le service reste utilisable sur d’anciennes versions de systèmes et de navigateurs'],
  ['2.5', 'Le service s’adapte aux différents types d’écrans'],
  ['2.6', 'Des revues de conception et de code tiennent compte de la sobriété'],
  ['2.7', 'Une stratégie de maintenance et de fin de vie est définie'],
  ['2.8', 'Les fournisseurs sont engagés dans une réduction de leurs impacts'],
  ['2.9', 'L’impact des composants d’interface prêts à l’emploi est pris en compte'],
  ['2.10', 'L’impact des services tiers est pris en compte lors de leur choix'],
  ['3.1', 'L’architecture et les composants sont choisis pour réduire leurs impacts'],
  ['3.2', 'Les ressources sont adaptées à la consommation réelle du service'],
  ['3.3', 'Le service peut suivre l’évolution des protocoles'],
  ['3.4', 'Des correctifs sont fournis pendant toute la durée de vie prévue'],
  ['3.5', 'Les correctifs s’installent indépendamment des évolutions'],
  ['3.6', 'Les mises à jour sont incrémentielles'],
  ['3.7', 'Les environnements de développement, de recette et de test sont sollicités avec mesure'],
  ['4.1', 'Aucune animation, vidéo ou son ne se lance tout seul'],
  ['4.2', 'Le service n’utilise pas de défilement infini'],
  ['4.3', 'Le parcours de chaque fonction principale est optimisé'],
  ['4.4', 'L’utilisateur décide d’activer les services tiers', ['tiers']],
  ['4.5', 'Les composants natifs sont privilégiés'],
  ['4.6', 'Les contenus multimédias portent tous une information'],
  ['4.7', 'Le choix entre texte, image, audio et vidéo est sobre'],
  ['4.8', 'Le nombre de polices téléchargées est limité'],
  ['4.9', 'Les requêtes au serveur sont limitées pendant la saisie'],
  ['4.10', 'Le format attendu est indiqué à la saisie, sans requête inutile'],
  ['4.11', 'Le poids et le format d’un fichier sont annoncés avant son transfert'],
  ['4.12', 'Les actions à fort impact environnemental sont signalées'],
  ['4.13', 'Les notifications sont limitées et peuvent être désactivées'],
  ['4.14', 'Le service n’utilise aucun procédé manipulatoire'],
  ['4.15', 'L’utilisateur dispose d’un moyen de suivre ses usages et leurs impacts'],
  ['5.1', 'Le format des images est adapté'],
  ['5.2', 'La compression des images est adaptée'],
  ['5.3', 'La définition des vidéos est adaptée'],
  ['5.4', 'La compression des vidéos est efficace et adaptée'],
  ['5.5', 'Un mode « écoute seule » est proposé pour les vidéos'],
  ['5.6', 'La compression audio est adaptée'],
  ['5.7', 'Le format des documents est adapté'],
  ['5.8', 'Les contenus obsolètes sont archivés ou supprimés selon une règle'],
  ['6.1', 'Chaque écran a un poids et un nombre de requêtes maximum', ['dom', 'requetes', 'poids']],
  ['6.2', 'Les contenus maîtrisés sont mis en cache'],
  ['6.3', 'Les ressources transférées sont compressées'],
  ['6.4', 'Les images sont affichées à la taille utile'],
  ['6.5', 'Aucune ressource inutilisée n’est chargée'],
  ['6.6', 'Les capteurs du terminal ne sont utilisés qu’au besoin'],
  ['6.7', 'Les ressources statiques sont servies depuis le même domaine'],
  ['7.1', 'Les données les plus utilisées sont mises en cache côté serveur'],
  ['7.2', 'Les durées de conservation des données sont définies'],
  ['7.3', 'L’utilisateur est informé des traitements en arrière-plan'],
  ['7.4', 'Un éventuel mécanisme de consensus consomme peu de ressources'],
  ['8.1', 'L’hébergeur est engagé dans la réduction de son empreinte'],
  ['8.2', 'L’hébergeur gère durablement ses équipements'],
  ['8.3', 'L’efficacité énergétique du centre de données (PUE) est optimisée'],
  ['8.4', 'La consommation d’eau du centre de données (WUE) est optimisée'],
  ['8.5', 'L’électricité est d’origine connue et majoritairement renouvelable'],
  ['8.6', 'La localisation de l’hébergement est cohérente et peu impactante'],
  ['8.7', 'La chaleur des serveurs est valorisée'],
  ['8.8', 'Les données « chaudes » et « froides » sont hébergées séparément'],
  ['8.9', 'Les données ne sont dupliquées que si nécessaire'],
  ['8.10', 'Les calculs et transferts différables tiennent compte des contraintes externes'],
  ['9.1', 'La nécessité d’un entraînement de modèle a été interrogée'],
  ['9.2', 'La complexité de l’apprentissage est proportionnée à l’usage'],
  ['9.3', 'Des mécanismes limitent la quantité d’entraînement'],
  ['9.4', 'Les données d’apprentissage sont limitées au nécessaire'],
  ['9.5', 'La fréquence de réentraînement est optimisée'],
  ['9.6', 'Les modèles sont compressés'],
  ['9.7', 'La stratégie d’inférence est optimisée'],
];

const FAMILLES_RGESN: Record<string, string> = {
  '1': 'Stratégie',
  '2': 'Spécifications',
  '3': 'Architecture',
  '4': 'Expérience et interface',
  '5': 'Contenus',
  '6': 'Frontend',
  '7': 'Backend',
  '8': 'Hébergement',
  '9': 'Algorithmie',
};

const CRITERES_RGESN: CritereManuel[] = LIGNES_RGESN.map(([numero, titre, couvertPar]) => ({
  id: `rgesn-${numero}`,
  famille: 'rgesn',
  numero,
  titre,
  reference: `RGESN 2024, critère ${numero} (${FAMILLES_RGESN[numero.split('.')[0]!]})`,
  consigne:
    'Vérifier avec l’équipe projet à l’aide de la fiche du critère dans le référentiel officiel. « Non applicable » si le service n’est pas concerné (par exemple aucune vidéo, aucun modèle d’IA), avec la raison.',
  domaine: 'sobriete',
  validiteMois: 12,
  grain: 'application',
  ...(couvertPar ? { couvertPar } : {}),
}));

/** OWASP ASVS 5.0.0, niveau 1 : numéro, intitulé résumé en français par le kit (texte officiel : CC BY-SA 4.0, OWASP). */
const LIGNES_ASVS: readonly [string, string][] = [
  ['1.2.1', 'Les sorties (HTML, XML, CSS, en-têtes HTTP) sont encodées selon leur contexte'],
  ['1.2.2', 'Les adresses construites avec des données externes sont encodées ; seuls les protocoles sûrs sont permis'],
  ['1.2.3', 'Le JavaScript et le JSON construits dynamiquement sont échappés'],
  ['1.2.4', 'Les requêtes en base sont paramétrées (aucune injection SQL ou NoSQL)'],
  ['1.2.5', 'Aucune injection de commande système possible'],
  ['1.3.1', 'Le HTML saisi en texte riche est nettoyé par une bibliothèque reconnue'],
  ['1.3.2', "Pas d'eval() ni de code dynamique ; sinon, toute saisie est nettoyée avant exécution"],
  ['1.5.1', 'Les lecteurs XML refusent les entités externes (XXE)'],
  ['2.1.1', 'La documentation fixe les règles de validation des données saisies'],
  ['2.2.1', 'Les saisies sont validées selon les attentes métier (liste, format, bornes)'],
  ['2.2.2', 'La validation de confiance se fait côté serveur, pas seulement dans le navigateur'],
  ['2.3.1', 'Les parcours métier se font dans l’ordre prévu, sans étape sautée'],
  ['3.2.1', "Le navigateur n'affiche pas une réponse hors contexte (Sec-Fetch-*, CSP sandbox, pièce jointe)"],
  ['3.2.2', 'Le texte s’affiche comme du texte (textContent), jamais interprété comme du HTML'],
  ['3.3.1', 'Les cookies portent l’attribut Secure et un préfixe __Host- ou __Secure-'],
  ['3.4.1', "L'en-tête HSTS figure sur toutes les réponses, avec une durée d'au moins un an"],
  ['3.4.2', "L'origine CORS autorisée est fixe ou vérifiée sur une liste ; avec « * », aucune donnée sensible"],
  ['3.5.1', "Sans requête préalable CORS, les requêtes sensibles doivent prouver venir de l'appli (anti-CSRF)"],
  ['3.5.2', 'Une fonction sensible protégée par le contrôle CORS ne peut pas être appelée sans lui'],
  ['3.5.3', 'Actions sensibles en POST, PUT, PATCH ou DELETE (pas GET, HEAD, OPTIONS), ou contrôle Sec-Fetch-* strict'],
  ['4.1.1', 'Chaque réponse annonce un type de contenu exact, avec son encodage'],
  ['4.4.1', 'Les WebSockets passent par TLS (WSS)'],
  ['5.2.1', 'La taille des fichiers acceptés est limitée'],
  ['5.2.2', 'L’extension et le contenu des fichiers reçus (y compris dans une archive) sont vérifiés'],
  ['5.3.1', 'Un fichier déposé n’est jamais exécuté par le serveur'],
  ['5.3.2', 'Les chemins de fichiers ne reprennent pas un nom saisi sans contrôle strict'],
  ['6.1.1', 'La documentation décrit les protections contre les essais de mots de passe en masse'],
  ['6.2.1', 'Les mots de passe font au moins 8 caractères (15 recommandés)'],
  ['6.2.2', 'L’utilisateur peut changer son mot de passe'],
  ['6.2.3', 'Le changement de mot de passe demande l’ancien et le nouveau'],
  ['6.2.4', 'Les mots de passe sont refusés s’ils figurent parmi les 3 000 plus courants'],
  ['6.2.5', 'Aucune règle de composition imposée (majuscules, chiffres, signes)'],
  ['6.2.6', 'Les champs de mot de passe sont masqués (type=password)'],
  ['6.2.7', 'Le collage et les gestionnaires de mots de passe sont permis'],
  ['6.2.8', 'Le mot de passe est vérifié tel que saisi, sans troncature ni changement de casse'],
  ['6.3.1', 'Les protections contre les essais en masse sont en place, comme documenté'],
  ['6.3.2', 'Aucun compte par défaut (root, admin, sa) actif'],
  ['6.4.1', 'Mots de passe initiaux aléatoires et conformes, expirant vite ou au 1er usage, jamais gardés tels quels'],
  ['6.4.2', 'Pas d’indice de mot de passe ni de question secrète'],
  ['7.2.1', 'Les jetons de session sont vérifiés par un service de confiance (serveur)'],
  ['7.2.2', 'Les jetons de session sont générés dynamiquement, jamais des clés fixes'],
  ['7.2.3', 'Les jetons de référence sont uniques, aléatoires (générateur sûr) et d’au moins 128 bits'],
  ['7.2.4', 'Un nouveau jeton est créé à chaque connexion ; l’ancien est clos'],
  ['7.4.1', 'Une session terminée (déconnexion, expiration) ne peut plus servir'],
  ['7.4.2', 'Toutes les sessions d’un compte désactivé ou supprimé sont fermées'],
  ['8.1.1', 'La documentation fixe les règles d’accès par fonction et par donnée'],
  ['8.2.1', 'L’accès aux fonctions est réservé aux droits explicites'],
  ['8.2.2', 'L’accès à chaque donnée est réservé aux droits explicites (pas d’accès direct par identifiant)'],
  ['8.3.1', 'Les droits sont vérifiés côté serveur, pas seulement dans le navigateur'],
  ['9.1.1', 'Les jetons autoportés (JWT) sont vérifiés par leur signature'],
  ['9.1.2', "Seuls les algorithmes d'une liste autorisée servent aux jetons autoportés (jamais « none »)"],
  ['9.1.3', 'Les clés de vérification des jetons viennent de sources de confiance préconfigurées'],
  ['9.2.1', 'La période de validité d’un jeton (nbf, exp) est vérifiée'],
  ['10.4.1', 'Le serveur d’autorisation vérifie les adresses de retour sur une liste exacte'],
  ['10.4.2', 'Un code d’autorisation ne sert qu’une fois'],
  ['10.4.3', 'Un code d’autorisation vit au plus 10 minutes'],
  ['10.4.4', 'Chaque client n’utilise que les flux dont il a besoin (ni implicite ni mot de passe)'],
  ['10.4.5', 'Le rejeu des jetons de rafraîchissement est empêché pour les clients publics'],
  ['11.3.1', 'Aucun mode de chiffrement faible (ECB) ni remplissage faible'],
  ['11.3.2', 'Seuls des chiffrements approuvés (AES-GCM, par exemple) sont utilisés'],
  ['11.4.1', 'Seules des fonctions de hachage approuvées sont utilisées (jamais MD5)'],
  ['12.1.1', 'Seules les versions récentes de TLS (1.2, 1.3) sont actives'],
  ['12.2.1', 'TLS sert à toutes les connexions vers les services HTTP exposés, sans repli en clair'],
  ['12.2.2', 'Les services exposés ont des certificats TLS publics reconnus'],
  ['13.4.1', 'Le déploiement ne contient ni ne sert les dossiers .git ou .svn'],
  ['14.2.1', 'Aucune donnée sensible dans l’adresse ou ses paramètres'],
  ['14.3.1', 'Les données de la session sont effacées du navigateur à sa fin'],
  ['15.1.1', 'La documentation fixe les délais de correction des composants vulnérables'],
  ['15.2.1', 'Aucun composant ne dépasse ces délais de correction'],
  ['15.3.1', 'Seuls les champs nécessaires d’un objet sont renvoyés'],
];

const CHAPITRES_ASVS: Record<string, string> = {
  '1': 'Encodage et nettoyage',
  '2': 'Validation et logique métier',
  '3': 'Sécurité du navigateur',
  '4': 'API et services web',
  '5': 'Fichiers',
  '6': 'Authentification',
  '7': 'Sessions',
  '8': 'Autorisations',
  '9': 'Jetons autoportés',
  '10': 'OAuth et OIDC',
  '11': 'Cryptographie',
  '12': 'Communications sécurisées',
  '13': 'Configuration',
  '14': 'Protection des données',
  '15': 'Code et architecture',
};

const CRITERES_ASVS: CritereManuel[] = LIGNES_ASVS.map(([numero, titre]) => ({
  id: `asvs-${numero}`,
  famille: 'asvs',
  numero,
  titre,
  reference: `OWASP ASVS 5.0.0, exigence v5.0.0-${numero}, niveau 1 (${CHAPITRES_ASVS[numero.split('.')[0]!]})`,
  consigne:
    'Vérifier l’exigence sur l’application livrée et son hébergement (code, configuration, essai). « Non applicable » si la fonction n’existe pas (pas d’OAuth, pas de dépôt de fichiers, pas de jeton JWT…), avec la raison.',
  domaine: 'securite',
  validiteMois: 12,
  grain: 'application',
}));

const appli = (
  famille: IdFamille,
  numero: string,
  titre: string,
  reference: string,
  consigne: string,
  domaine: IdDomaine,
): CritereManuel => ({
  id: `${famille}-${numero}`,
  famille,
  numero,
  titre,
  reference,
  consigne,
  domaine,
  validiteMois: definitionFamille(famille).validiteMois,
  grain: 'application',
});

const CRITERES_AUTRES: CritereManuel[] = [
  appli(
    'rgpd',
    '1',
    'Le registre des traitements est complet et à jour',
    'RGPD art. 30',
    'Relire docs/conformite/REGISTRE.md avec le responsable de traitement : finalités, catégories de données, destinataires, durées.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '2',
    'Les durées de conservation sont décidées et écrites',
    'RGPD art. 5.1.e',
    'Chaque catégorie de données a une durée validée par le responsable de traitement.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '3',
    'La purge des données expirées a été lancée',
    'RGPD art. 5.1.e',
    'Lancer la purge depuis l’administration et joindre la date et le nombre d’éléments supprimés.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '4',
    'Les personnes concernées sont informées',
    'RGPD art. 13',
    'La mention d’information est accessible depuis l’application et à jour.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '5',
    'Les droits des personnes peuvent être exercés',
    'RGPD art. 15 à 21',
    'Un contact et une procédure existent pour l’accès, la rectification et l’effacement ; un essai a été fait.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '6',
    'Les sous-traitants sont identifiés et liés par contrat',
    'RGPD art. 28',
    'Hébergeur et prestataires listés, avec une clause de protection des données.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '7',
    'La procédure en cas de violation de données est connue',
    'RGPD art. 33 et 34',
    'Qui prévenir, sous 72 heures, et où noter l’incident.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '8',
    'Le délégué à la protection des données a été consulté',
    'RGPD art. 37 à 39',
    'Avis du DPO joint, ou raison de son absence.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '9',
    'La sécurité des données est adaptée aux risques',
    'RGPD art. 32',
    'Accès par rôle, sauvegardes, journal : vérifier qu’ils correspondent à la sensibilité des données.',
    'rgpd',
  ),
  appli(
    'rgpd',
    '10',
    'Une analyse d’impact a été faite si elle est requise',
    'RGPD art. 35 ; liste de la CNIL',
    'Vérifier sur la liste de la CNIL si une AIPD est obligatoire ; sinon « Non applicable » avec la raison.',
    'rgpd',
  ),
  appli(
    'a11y',
    'lecteur',
    'Les parcours principaux ont été faits au lecteur d’écran',
    'RGAA 4.1.2, environnement de test (NVDA ou JAWS avec Firefox, VoiceOver avec Safari)',
    'Faire chaque parcours principal (connexion, liste, fiche, saisie, enregistrement) au lecteur d’écran ; joindre le compte rendu (lecteur, navigateur, écrans, problèmes trouvés).',
    'accessibilite',
  ),
  appli(
    'relecture',
    '1',
    'Le dernier lot a été relu par une autre personne que son auteur',
    'Inspirée d’ISO/IEC 20246',
    'Relecture du diff du lot, constats notés et corrigés ; joindre la fiche de relecture.',
    'code',
  ),
  appli(
    'exploitation',
    '1',
    'Une sauvegarde a été restaurée pour de vrai',
    'Pratique du kit',
    'Restaurer une copie dans un dossier d’essai et vérifier que les données s’ouvrent.',
    'robustesse',
  ),
  appli(
    'exploitation',
    '2',
    'Les comptes actifs ont été revus',
    'OWASP Top 10 2021 A01 (revue des accès)',
    'Désactiver les comptes des personnes parties.',
    'securite',
  ),
  appli(
    'exploitation',
    '3',
    'Les rôles par projet ont été revus',
    'OWASP Top 10 2021 A01 (moindre privilège)',
    'Chaque personne a le rôle le plus faible qui lui suffit.',
    'securite',
  ),
  appli(
    'exploitation',
    '4',
    'Un plan de reprise est écrit',
    'Pratique du kit',
    'Qui fait quoi si le dossier ou le serveur devient indisponible, et en combien de temps.',
    'robustesse',
  ),
  appli(
    'charte-orange',
    '1',
    'Les exigences internes d’Orange sont vérifiées',
    'Documents internes d’Orange',
    'Seulement si la charte Orange a été choisie au cadrage : vérifier sur les documents fournis par Orange. Sinon « Non applicable ».',
    'compatibilite',
  ),
];

/** Tous les critères manuels, dans l’ordre d’affichage. */
export const CRITERES: readonly CritereManuel[] = [...CRITERES_RGAA, ...CRITERES_RGESN, ...CRITERES_ASVS, ...CRITERES_AUTRES];

export function critere(id: string): CritereManuel | undefined {
  return CRITERES.find((c) => c.id === id);
}
