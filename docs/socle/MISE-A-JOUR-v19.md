# Passer une application au Kit Socle v19

> Note de mise à jour (procédure générale : `docs/socle/MISE-A-JOUR-KIT.md`, commande `/mettre-a-jour-kit`). Mise à jour garantie depuis la v12.2.

## Ce qui change

| Évolution | Effet dans l'application |
|---|---|
| Paramètres de l'application | Nouveau fichier `src/parametres.ts` : rôles (code, libellé, alias d'import, droits du socle), rôle par défaut, anciens codes de rôle, sections du menu, mot qui désigne un « projet » (ex. « espace »). Il appartient à l'application : aucune mise à jour ne le modifie |
| Socle | Les fichiers du socle lisent ces paramètres : type `Role`, contrôle des comptes, libellés, droits « gérer les données » et « voir l'administration », import de comptes, menu, sélecteur du menu (« Changer d'espace »), onglet de l'administration |
| Démarrage | Un `src/parametres.ts` incohérent (pas de rôle `admin`, section « Accueil » ou « Données » absente, rôle en double…) arrête le démarrage avec un message qui nomme le problème |
| Sélecteur d'options (`Segmented`) | Fond opaque sous l'option active : contraste correct sur les thèmes translucides en mode sombre |

## Ce que fait la migration

Une application qui avait changé ses rôles, ses sections ou le mot « projet » directement dans les fichiers du socle :

1. la migration relit ces valeurs dans les fichiers encore en conflit (versions de l'application) et écrit `src/parametres.ts` avec elles ;
2. elle résout avec la version du kit les conflits de ces fichiers quand seules ces valeurs ou des commentaires différaient ;
3. un fichier qui contenait autre chose (une règle ajoutée, un nom exporté encore utilisé ailleurs) reste à arbitrer.

Fichiers concernés : `src/core/domain/types.ts`, `src/core/domain/schemas.ts`, `src/core/auth/domain/comptes.ts`, `src/core/auth/permissions.ts`, `src/core/registry/types.ts`, `src/core/app/socle.ts`, `src/core/app/Shell.tsx`, `src/modules/admin/module.ts`, `src/modules/admin/domain/importMasse.ts`, `src/modules/admin/ui/Page.tsx`.

## Points d'attention

- **Relire `src/parametres.ts`** après la mise à jour : libellés, alias d'import et drapeaux (`gereLesDonnees`, `voitAdministration`, `sansDroitDeResponsable`) sont déduits des anciens fichiers.
- **Ensuite, ne plus changer les rôles ni les sections dans le socle** : seulement dans `src/parametres.ts`. Les prochaines mises à jour ne poseront plus de conflit sur ces fichiers.
- **V2 et V3** : le serveur (`server/droits.ts`) ou la base (`supabase/migrations/`) lisent toujours les rôles `admin` et `lecteur` ; un rôle ajouté qui doit écrire côté serveur s'y déclare aussi.
- Seuls le sélecteur du menu et l'onglet de l'administration suivent le mot choisi ; les autres textes du socle disent encore « projet ».
