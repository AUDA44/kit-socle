#!/bin/sh
# Script du serveur (Linux), lancé par npm run deployer (mode ssh) ou à la main :
#   sh serveur.sh mettre-a-jour <racine> <version>   installe <racine>/arrivee/<version> à la place de <racine>/application
#   sh serveur.sh retour <racine>                     remet la version précédente (<racine>/versions/)
# Installation des dépendances : $INSTALLATION si défini, sinon « npm ci --omit=dev ».
# Redémarrage : $REDEMARRAGE si défini, sinon « sudo systemctl restart $SERVICE » (SERVICE=application par défaut).
# Les données (<racine>/donnees) ne sont jamais touchées ; le serveur les sauvegarde à chaque démarrage.
set -eu
ACTION="${1:?action manquante (mettre-a-jour | retour)}"
RACINE="${2:?racine manquante}"
SERVICE="${SERVICE:-application}"
GARDEES="${VERSIONS_CONSERVEES:-5}"
cd "$RACINE"
mkdir -p versions donnees arrivee

redemarrer() {
  if [ -n "${REDEMARRAGE:-}" ]; then sh -c "$REDEMARRAGE"; else sudo -n systemctl restart "$SERVICE"; fi
}

case "$ACTION" in
  mettre-a-jour)
    VERSION="${3:?version manquante}"
    [ -d "arrivee/$VERSION" ] || { echo "arrivee/$VERSION introuvable" >&2; exit 1; }
    ( cd "arrivee/$VERSION" && sh -c "${INSTALLATION:-npm ci --omit=dev --no-audit --no-fund}" ) || { echo "Installation des dépendances impossible : rien n'a été remplacé." >&2; exit 1; }
    ANCIENNE=""
    if [ -d application ]; then ANCIENNE="versions/$(date +%Y%m%d-%H%M%S)-remplacee"; mv application "$ANCIENNE"; fi
    mv "arrivee/$VERSION" application
    if ! redemarrer; then
      echo "Redémarrage impossible : remise de la version précédente." >&2
      if [ -n "$ANCIENNE" ]; then rm -rf application; mv "$ANCIENNE" application; redemarrer || true; fi
      exit 1
    fi
    # Versions précédentes : seules les $GARDEES plus récentes sont gardées.
    ls -1 versions | sort | head -n "-$GARDEES" | while read -r v; do rm -rf "versions/$v"; done
    echo "Version $VERSION installée."
    ;;
  retour)
    PRECEDENTE="$(ls -1 versions | grep -- '-remplacee$' | sort | tail -n 1)"
    [ -n "$PRECEDENTE" ] || { echo "Aucune version précédente dans $RACINE/versions." >&2; exit 1; }
    mv application "versions/$(date +%Y%m%d-%H%M%S)-retiree"
    mv "versions/$PRECEDENTE" application
    redemarrer
    echo "Version précédente ($PRECEDENTE) remise en service."
    ;;
  *) echo "Action inconnue : $ACTION" >&2; exit 1 ;;
esac
