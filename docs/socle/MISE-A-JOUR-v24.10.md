# Mise à jour vers la v24.10 — un « oui » dans le chat, plus rien à faire dans GitHub

Fusionner une demande ou valider une mise à jour du kit demandait une phrase à recopier ou des clics sur GitHub. Dans une application V1, l'agent fait maintenant tout, et vous répondez « oui ».

## Ce qui change

| Situation | Avant | Maintenant, en accord simple |
|---|---|---|
| Récupérer la nouvelle version | Déposer le zip à la main | L'agent la télécharge (`npm run kit:recuperer`) |
| Valider les garde-fous de la mise à jour | Phrase ou fusion sur GitHub | Comparaison fichier par fichier au kit publié (`npm run garde-fous:kit`) |
| Ouvrir une demande de fusion | Phrase ou clic | L'agent l'ouvre (`npm run autorisation:ouvrir`) |
| Fusionner, fermer, annuler | Phrase ou clic | L'agent montre l'action, vous répondez « oui » |
| Garde-fou changé autrement que par le kit | Phrase, terminal ou GitHub | Inchangé |

Fonctionne aussi avec GitHub Copilot.

## Deux modes

| Mode | Par défaut | Preuve de votre accord |
|---|---|---|
| Simple | V1 | Aucune preuve technique : l'agent rapporte votre « oui », le journal le dit |
| Strict | V2 et V3 | Phrase captée avant l'agent, ou clic sur GitHub, comme avant |

Le mode se règle dans `config/accord.json` (`{ "mode": "strict" }`), fichier protégé. Tant qu'un changement de ce fichier n'est pas validé, le mode est strict.

## Ce qui ne change pas

- Pas de fusion sans contrôle « Qualité » vert et complet, sur le commit exact, revérifié juste avant.
- Jamais de push forcé, de secret, de `--no-verify`, ni de déploiement par cette voie.
- Une demande qui change un contrôle n'est fusionnée par l'agent que si chaque fichier sensible est identique à la version publiée du kit, téléchargée à ce moment-là. Le zip posé dans le projet doit lui aussi être identique.

## Limites à connaître

- En mode simple, un agent trompé pourrait agir sans votre accord. Ce qu'il fusionne a passé tous les contrôles et peut s'annuler.
- Qui peut publier sur le dépôt du kit peut changer les contrôles des applications en mode simple : protégez cet accès.
- Si l'application avait personnalisé un garde-fou que le kit change aussi, reprendre la version du kit est accepté sans phrase ; l'agent vous le signale et le commit le garde en trace.
- Annuler une mise à jour du kit se fait encore sur GitHub.

## Autres changements

| Sujet | Changement |
|---|---|
| Phrase dans une session qui ne la capte pas | Les outils le détectent et ne la proposent plus |
| `npm run garde-fous:github` lancé pour une branche | Refusé avec l'explication, au lieu d'un workflow qui échoue |

## À faire à la mise à jour

1. Première fois seulement : l'agent vous demande si vous acceptez cette nouvelle façon de faire. Répondez oui ou non.
2. Ouvrir une nouvelle session ensuite, pour que les nouvelles consignes soient lues.
