# Mise à jour vers la v24.5 — consommer les minutes GitHub au bon moment

Retour du terrain : en décembre, la CI d'une application a consommé environ 550 minutes du forfait GitHub, dont près des deux tiers en échecs renvoyés sans correction. Un passage complet (`check:lot`) coûte environ 30 minutes. La v24.5 ne retire aucun contrôle : elle évite seulement les passages inutiles.

| Changement | Effet |
|---|---|
| Demande de fusion `garde-fous/…` : seul `garde-fous --strict` tourne | 1 minute au lieu de 30 par validation par GitHub. Le code entier est contrôlé à l'envoi qui suit la fusion |
| Dependabot mensuel et groupé (mineures, majeures, actions) | Au plus 3 demandes par mois au lieu d'une par paquet. Les alertes de sécurité restent signalées par GitHub dès leur publication |
| Skill `tests-et-preuves`, section 7 : « Échec de la CI : comprendre avant de renvoyer » | Lire la cause (`gh run view --log-failed`, artefact « qualite »), corriger, reproduire en local, renvoyer une seule fois ; captures reprises de l'artefact en une fois ; garde-fous en attente : faire valider avant de renvoyer |
| Validation dans le chat : si le hook ne répond pas | Session reliée au dépôt en cours de conversation : les hooks ne sont pas chargés. L'agent le dit et propose la voie GitHub, ou une nouvelle session ouverte sur le dépôt |

## À faire à la mise à jour (v24.5)

1. Valider les garde-fous (le workflow « Qualité », la configuration Dependabot et le skill changent) : par GitHub ou dans le chat, comme en v24.4.
2. Rien d'autre : les demandes Dependabot hebdomadaires déjà ouvertes restent ; les suivantes arrivent une fois par mois.
