---
name: conformite
description: Conformité réglementaire et RSE d'une application construite avec ce kit (RGPD, accessibilité RGAA, écoconception RGESN, sobriété mesurée, fiche RSE). À utiliser au cadrage (questions D6 et D7, src/conformite.json, package.json « sobriete »), dès qu'une tâche ajoute ou modifie une donnée sur des personnes (champ, import, export, commentaire libre) ou un écran, pendant la relecture de lot (axes G9 et G13) et en finition avant la mise en service.
---

# Conformité — RGPD, accessibilité, écoconception

Le kit rend la conformité **démontrable** : une configuration décidée au cadrage (`src/conformite.json`), des fonctions prêtes dans l'application, des documents générés (`npm run conformite` → `docs/conformite/`) et des contrôles en fin de lot. L'agent prépare ; **le DPO et le référent accessibilité valident**. Ne jamais présenter un document généré comme validé, ni une application comme « conforme RGAA » sans audit humain.

## 1. Au cadrage (D6)

Remplir `src/conformite.json` à partir des réponses :

| Champ | Règle |
|---|---|
| `donneesPersonnelles.personnes` | `collaborateurs`, `externes` ou les deux. Le socle a toujours des comptes nominatifs : `aucune` n'est juste que si les comptes sont anonymes (rare, à justifier dans `docs/DECISIONS.md`) |
| `categories` | Une ligne par famille de données réellement stockées (d'après `docs/DATA_MODEL.md`), en mots simples |
| `finalite` | Reprendre l'objectif B1 : pourquoi ces données sont traitées |
| `baseLegale` | Outil interne : intérêt légitime (par défaut) ; obligation légale ou contrat si le métier l'impose |
| `donneesSensibles` | `false` par défaut. Santé, opinions, origine, religion, syndicat, vie sexuelle, biométrie, infractions : **à éviter**. Si `true`, analyse d'impact (AIPD) obligatoire avec le DPO avant la mise en service |
| `conservation` | Journal 24 mois, comptes désactivés 12 mois, sauf règle de l'entreprise |
| `contacts` | Responsable du traitement, DPO, référent accessibilité ; inconnus → « à confirmer » |

Puis `npm run conformite`. Un « à confirmer » ne bloque pas la construction, il bloque la finition (`--strict`).

## 2. Pendant la construction : chaque donnée sur une personne

Pour tout champ, import ou export qui concerne une personne :

1. **Nécessaire ?** Le champ sert-il la finalité ? Sinon, ne pas le créer (minimisation).
2. **Déclaré ?** Sa famille figure dans `categories` ; sinon l'ajouter et relancer `npm run conformite`.
3. **Sensible ?** Jamais de motif médical, d'opinion ou d'origine dans un champ ou un commentaire libre ; si le métier l'exige, s'arrêter et demander (décision + AIPD).
4. **Droit d'accès** : si une collection du module rattache des objets à une personne, déclarer `donneesPersonne` dans `module.ts` (ex. `async ({ personneId, lire }) => (await lire<Ticket>('tickets.json')).filter((t) => t.assigneId === personneId)`) avec un test : l'export de la personne les inclut. Le socle (`src/core`) ne s'en charge pas à la place du module.
5. **Exposition** : un rôle ne voit et n'exporte que ce que la matrice de droits lui ouvre (skill `relecture-securite`).
6. **Aucune donnée réelle** dans le dépôt, les tests ou les captures.

Fonctions déjà prêtes (ne pas les recoder) :

| Besoin | Où |
|---|---|
| Information des personnes | Mention « Vos données personnelles » sous le formulaire de connexion (`src/core/conformite/ui/MentionInformation.tsx`) |
| Durée de conservation du journal | Administration › Données personnelles › « Supprimer le journal ancien » (`src/core/conformite/conservation.ts` ; V3 : `0002_conformite.sql`). Seul un administrateur supprime un fichier de journal (V2 : serveur ; V3 : base) |
| Comptes désactivés anciens | Même onglet, liste à supprimer |
| Droit d'accès et portabilité | Même onglet, « Exporter (JSON) » (`exportPersonne.ts`) : sans empreintes de mot de passe ; ses actions sur d'autres objets sans leur contenu (article 15-4) ; export partiel signalé si des droits manquent. Onglet réservé à un administrateur de tous les projets |
| Effacement | Suppression du compte et de la fiche d'annuaire ; le journal suit la durée de conservation |

## 3. Accessibilité (RGAA)

Contrôles automatiques à chaque fin de lot : axe-core WCAG 2.2 A et AA sur les écrans déclarés par les modules (onglets compris) en deux thèmes, l'accueil dans les thèmes principaux (dans tous en finition, sur GitHub ou quand un thème change), et les états ouverts (palette, fenêtre, formulaire en erreur) ; navigation au clavier (`tests/e2e/lot/clavier.lot.spec.ts` : lien d'évitement en premier, focus visible d'au moins 3:1, aucun piège, aucun tabindex positif, couleurs forcées). Ils couvrent une partie seulement du RGAA. Pour tout écran nouveau ou modifié :

- composants du socle (déjà accessibles) plutôt que des éléments faits main ;
- information jamais donnée par la couleur seule (statut = libellé + couleur) ;
- titres hiérarchisés, libellé visible sur chaque champ, erreurs expliquées en texte près du champ ;
- écrans hors coquille (connexion, démarrage) : non couverts par les tests automatiques, à vérifier à la main ;
- audit RGAA 4.1.2 (v15) : `config/rgaa-4.1.2.json` contient les 106 critères officiels et leurs tests (DINUM, Licence Ouverte 2.0, fichier protégé). Le statut de chaque critère se saisit dans `docs/conformite/RGAA-AUDIT.json` (`conforme`, `non-conforme`, `non-applicable`, `a-tester`, avec un commentaire), créé « à tester » par `npm run conformite` et jamais écrasé ; périmètre, auditeur et date dans le même fichier. `npm run conformite` en déduit la grille `GRILLE-RGAA.md` (bilan, taux, 106 critères) et l'état de la déclaration d'accessibilité (taux = conformes / (conformes + non conformes), état totalement / partiellement / non conforme dès que plus rien n'est « à tester ») ;
- l'agent peut pré-remplir les critères qu'il a vérifiés (`non-applicable` quand le contenu n'existe pas, par exemple aucun média), toujours avec un commentaire qui dit comment ; il ne marque jamais `conforme` un critère qui exige un jugement humain ou un lecteur d'écran (pertinence d'une alternative, ordre de lecture, restitution) : ces critères restent « à tester » pour l'auditeur ;
- en finition : faire passer la grille avec un lecteur d'écran (NVDA ou VoiceOver), sur un échantillon d'écrans représentatif, et compléter `RGAA-AUDIT.json` ; `npm run conformite` met alors la déclaration à jour.

## 4. Écoconception (RGESN)

Respecter ce que le kit garantit (`docs/conformite/RGESN.md`) : pas de dépendance lourde sans décision (budget de poids), aucun service tiers, pas de média lourd, listes longues paginées ou virtualisées, données purgées selon la durée de conservation.

Sobriété mesurée (choix D7) : à chaque fin de lot, `tests/e2e/lot/sobriete.lot.spec.ts` ouvre chaque écran cache vide et mesure les trois indicateurs de la méthode EcoIndex (éléments du DOM sans l'intérieur des SVG, requêtes, poids chargé), comparés à `package.json` « sobriete » (`domMax`, `requetesMax`, `poidsMo`) ; rapport dans `reports/sobriete.json`. Un dépassement fait échouer `check:lot` : alléger l'écran (pagination, liste virtualisée, moins d'imbrication, image plus légère) ; relever un budget est une demande de garde-fou (`plan/GARDE-FOUS.md`) justifiée dans `docs/DECISIONS.md`, jamais un contournement. La note EcoIndex (A à G) n'est pas calculée par le kit (méthode sous licence non commerciale) : ne pas en annoncer une sans analyse sur ecoindex.fr ou avec GreenIT-Analysis.

Mode sobre : `MODE_SOBRE_PAR_DEFAUT` (`src/core/themes/sobriete.ts`) doit correspondre à `package.json` « sobriete.mode » ; `npm run conformite` refuse un désaccord.

## 4 ter. Rapport qualité

`check:lot` se termine par `node tools/rapport-qualite.mjs` : `reports/qualite.json` rassemble, en 8 domaines (sécurité, RGPD, accessibilité, sobriété, compatibilité, dépendances, robustesse, qualité du code), les preuves du contrôle qui vient de réussir, avec pour chaque contrôle un statut, une fiabilité (vérifié, heuristique, déclaratif, indicatif) et, s'il n'est pas « ok », une préconisation. Si D8 = B, le module `qualite` (installé par `npm run module-optionnel -- qualite`) l'affiche dans Administration › Qualité ; `npm run build` y intègre le dernier rapport et `npm run deployer` reconstruit après les contrôles. Ne jamais modifier le module installé ni le rapport intégré (`data/rapport.genere.json`, ignoré par git) : `npm run garde-fous` compare le module à sa source protégée. L'empreinte carbone de l'écran est un ordre de grandeur (modèle Sustainable Web Design v4, facteurs ADEME et moyenne mondiale) ; la lettre suit l'échelle Digital Carbon Rating, jamais la méthode EcoIndex. Le rapport porte aussi le bilan de l'audit RGAA (`rgaa` : avancement, taux, non-conformités ; contrôle « Audit RGAA 4.1.2 », déclaratif). L'écran propose « Exporter en PDF » : mise en page A4 imprimée par le navigateur (« Enregistrer au format PDF »), sans bibliothèque ; ne pas ajouter de bibliothèque PDF sans décision (budget, verrou).

## 4 bis. Fiche RSE

`docs/conformite/FICHE-RSE.md` est réécrite par `npm run conformite` et à chaque `check:lot` (après les mesures) : RGPD, accessibilité, écoconception, sobriété mesurée par écran, hébergement selon la variante, répartition des tâches entre agent Constructeur (Sonnet) et agent Expert (Opus) et modèle D02. La committer avec le lot. Elle se lit telle quelle par un responsable RSE ou un DPO ; ne jamais la modifier à la main.

## 5. Relecture de lot (G9, G13) et finition

| Contrôle | Commande ou preuve |
|---|---|
| Documents à jour | `npm run conformite -- --verifier` (aussi dans `check:lot`, qui réécrit aussi la fiche RSE) |
| Sobriété des écrans | Sortie de `npm run e2e:lot` (« [sobriete] … ») et `reports/sobriete.json` |
| Plus rien « à confirmer » | `npm run conformite -- --strict` (dans `check:finition`) |
| Clavier et contraste | Sortie de `npm run e2e:lot` |
| Données nouvelles déclarées et exportées | Diff du lot comparé à `categories` et à `exportPersonne.ts` |

Constat type : « G13 · majeur · le champ `telephone` ajouté à `personnes` n'est ni déclaré dans `categories` ni nécessaire à la finalité · `src/modules/…/schema.ts:42` · supprimer le champ ou le déclarer et relancer `npm run conformite` ».
