#!/bin/bash
# Pare-feu sortant du conteneur de l'agent : tout est refusé sauf les services nécessaires au travail.
# Actif seulement si ACTIVER_PARE_FEU=1 (sinon : isolation des fichiers seulement, réseau inchangé).
set -euo pipefail

if [ "${ACTIVER_PARE_FEU:-0}" != "1" ]; then
  echo "[pare-feu] Désactivé : le conteneur isole vos fichiers, pas le réseau (ACTIVER_PARE_FEU=1 pour l'activer)."
  exit 0
fi

# Services autorisés. À ajuster si votre entreprise impose d'autres adresses (voir docs/socle/ISOLATION.md).
DOMAINES=(
  # Paquets npm et navigateurs de test
  registry.npmjs.org
  cdn.playwright.dev playwright.download.prss.microsoft.com
  # GitHub Copilot
  api.githubcopilot.com api.individual.githubcopilot.com api.business.githubcopilot.com api.enterprise.githubcopilot.com
  copilot-proxy.githubusercontent.com origin-tracker.githubusercontent.com copilot-telemetry.githubusercontent.com
  # Claude Code
  api.anthropic.com statsig.anthropic.com
  # VS Code (serveur distant et extensions)
  update.code.visualstudio.com marketplace.visualstudio.com vscode.download.prss.microsoft.com
)

iptables -F OUTPUT
ipset destroy autorises 2>/dev/null || true
ipset create autorises hash:net

iptables -A OUTPUT -o lo -j ACCEPT
iptables -A OUTPUT -p udp --dport 53 -j ACCEPT
iptables -A OUTPUT -p tcp --dport 53 -j ACCEPT
iptables -A OUTPUT -m state --state ESTABLISHED,RELATED -j ACCEPT

# Plages d'adresses publiées par GitHub (site, API, git).
if META=$(curl -fsS --max-time 15 https://api.github.com/meta); then
  echo "$META" | jq -r '(.web + .api + .git)[]' | grep -v ':' | while read -r plage; do ipset add autorises "$plage" -exist; done
else
  echo "[pare-feu] Plages GitHub indisponibles : seuls les domaines listés seront autorisés." >&2
fi

for domaine in "${DOMAINES[@]}"; do
  for ip in $(dig +short A "$domaine" | grep -E '^[0-9.]+$' || true); do ipset add autorises "$ip" -exist; done
done

# Proxy de l'entreprise (hôte:port), s'il est imposé.
if [ -n "${PROXY_AUTORISE:-}" ]; then
  hote="${PROXY_AUTORISE%:*}"
  for ip in $(dig +short A "$hote" | grep -E '^[0-9.]+$' || echo "$hote"); do ipset add autorises "$ip" -exist; done
fi

# Réseau de l'hôte Docker (communication avec VS Code).
passerelle=$(ip route | awk '/default/ {print $3; exit}')
[ -n "$passerelle" ] && ipset add autorises "$passerelle" -exist

iptables -A OUTPUT -m set --match-set autorises dst -j ACCEPT
iptables -P OUTPUT DROP
ip6tables -P OUTPUT DROP 2>/dev/null || true

# Vérification : un site quelconque doit être injoignable, GitHub joignable.
if curl -fsS --max-time 5 https://example.com >/dev/null 2>&1; then
  echo "[pare-feu] ERREUR : example.com reste joignable, le pare-feu n'est pas effectif." >&2
  exit 1
fi
curl -fsS --max-time 10 https://api.github.com/zen >/dev/null && echo "[pare-feu] Actif : seuls npm, GitHub, Copilot, Claude et VS Code sont joignables."
