# Sécurité

## Signaler une faille

Merci de ne pas ouvrir d'issue publique pour une faille de sécurité.

Passez par l'onglet **Security › Report a vulnerability** du dépôt (signalement privé GitHub). Décrivez ce que vous avez trouvé, la version du kit (fichier `kit.json` du zip) et, si possible, comment reproduire le problème.

Vous aurez une première réponse sous 7 jours. Une fois la correction publiée dans une nouvelle version, le signalement est rendu public, avec votre nom si vous le souhaitez.

## Versions suivies

Seule la dernière version publiée reçoit les corrections. Pour une application déjà construite, la mise à jour passe par `npm run kit:mettre-a-jour` (voir `docs/socle/MISE-A-JOUR-KIT.md`).

## Ce que le kit contrôle déjà

À chaque livraison, le kit passe `npm audit` (aucune faille critique ou élevée acceptée), la relecture de sécurité et les tests de droits des trois variantes. Les limites connues de chaque variante sont listées dans son `docs/socle/STOCKAGE_SECURITE.md`.

## Reporting a vulnerability (English)

Please do not open a public issue. Use **Security › Report a vulnerability** on this repository. You will get a first answer within 7 days.
