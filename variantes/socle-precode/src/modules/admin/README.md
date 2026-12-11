# Module admin — administration

Utilisateurs, projets, données (copies, instantanés, listes du projet dans l'éditeur JSON). Les fichiers `projets.json` et `_admin/users.json` appartiennent au socle. Les comptes conservent un profil par projet (rattachement à l'annuaire et e-mail) ; la gestion des rôles permet plusieurs administrateurs et protège le dernier administrateur actif de chaque projet concerné.

La fiche et la création utilisent un Drawer, avec enregistrement en pied fixe. La recherche et les cases de sélection alimentent `ActionsComptes` : préparation fraîche, aperçu des rôles/projets, confirmation, contrôle des versions puis écriture unique des comptes. `domain/gestionUtilisateurs.ts` protège le compte connecté, les administrateurs indispensables et les accès aux autres projets ; `data/gestionUtilisateurs.ts` sauvegarde et révoque les jetons lors des changements de droits. La suppression retire le compte mais pas ses contributions ; le dépôt interdit de recréer un login présent en suppression au journal global pour éviter la reprise d’une ancienne identité.

La purge exclut l’annuaire des collections métier par défaut et propose deux options explicites. Le plan distingue suppression des comptes exclusifs et retrait d’accès courant des comptes multiprojets ; tous les administrateurs sont conservés. Une purge partielle protège les personnes encore référencées. Aperçu et relecture protègent contre un plan périmé ; la procédure multi-fichiers reste non transactionnelle et signale un échec partiel avec sauvegarde. Les copies des comptes dans `_admin/_backups` ne font pas partie des instantanés projet.

L’onglet **Annuaire et rattachements** affiche les personnes du projet et propose de rattacher les comptes existants, y compris Lecteur, après un import ou ultérieurement. Les suggestions par e-mail ou nom/alias unique restent à confirmer ; les ambiguïtés demandent un choix manuel. Le lot est relu sous verrou, refuse les comptes modifiés et les doublons, conserve les liens existants et ne change ni rôles ni secrets. Les rattachements existants se modifient dans la fiche Utilisateurs.

La liste des personnes est la première surface d’action : états d’accès, sélection groupée, compte existant par ligne et aperçu confirmé, accès direct aux droits. `AjouterEnMasse` peut s’ouvrir dans cet onglet pour créer ou rattacher les accès choisis sans changer d’écran. `proposerComptesPersonne` recherche d’abord les comptes existants, y compris d’autres projets ; les ambiguïtés exigent un arbitrage. Le compte retenu garde ses droits et secrets, l’accès manquant est Lecteur. Les événements des cases sont lus avant la mise à jour React pour éviter la page blanche à la sélection.

L’écran Utilisateurs propose aussi l’ajout en masse depuis l’annuaire actif, un modèle XLSX/CSV ou un tableau collé. Le domaine `domain/importMasse.ts` parse et valide les lignes sans effet de bord ; `data/importMasse.ts` vérifie les versions, sauvegarde chaque projet concerné, crée les personnes via le socle annuaire puis applique les comptes via le dépôt global. Les mots de passe temporaires sont hachés avant écriture et ne sont remis qu’en téléchargement explicite. Contrat et reprise : [docs/socle/EXCEL.md](../../../docs/socle/EXCEL.md).

Le rôle des nouveaux accès est choisi avant la sélection issue de l’annuaire et peut être corrigé par ligne dans l’aperçu de toutes les sources. Les comptes réutilisés conservent leurs rôles sans changement explicite. Le journal global alimente les identifiants réservés dès la préparation ; l’allocation automatique évite les logins supprimés, et le dépôt garde son contrôle sous verrou. Les erreurs d’aperçu périmé et d’écriture partielle héritent de `ErreurStockage` pour ne pas perdre leur message métier dans l’UI ; le contexte est rechargé avant une reprise.

| | |
|---|---|
| Déclaration | `module.ts` (`MODULE_ADMIN`), exportée par `index.ts` |
| Routes | `admin` (`/admin/:onglet?`, onglets `utilisateurs`, `annuaire`, `projets`, `donnees`, `apparence`) |
| Collections possédées | aucune (collections `projets` et `users` du socle) |
| Événements publiés | aucun pour l’instant |
| Droits déclarés | `admin.utilisateurs`, `admin.projets`, `admin.editeur-json`, `listes.consulter`, `listes.modifier` (`donnees.verrous` et `donnees.restaurer` sont déclarés par le socle : les bandeaux du dépôt les utilisent) |

Organisation et règles : voir [docs/socle/ARCHITECTURE.md](../../../docs/socle/ARCHITECTURE.md), et le générateur `npm run nouveau-module` (squelette conforme d’un module).
