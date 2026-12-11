# Image de l'agent isolé : Node 22, outils du pare-feu, dépendances système de Chromium pour Playwright.
FROM mcr.microsoft.com/devcontainers/javascript-node:1-22-bookworm

RUN apt-get update \
  && apt-get install -y --no-install-recommends iptables ipset dnsutils jq \
  && rm -rf /var/lib/apt/lists/*

# Dépendances système de Chromium (la version de Playwright est celle de package.json).
RUN npx -y playwright@1.48.2 install-deps chromium && rm -rf /var/lib/apt/lists/*

# Pare-feu : seul script exécutable en administrateur par l'utilisateur « node ».
COPY pare-feu.sh /usr/local/bin/pare-feu.sh
RUN chmod 755 /usr/local/bin/pare-feu.sh \
  && echo "node ALL=(root) NOPASSWD: /usr/local/bin/pare-feu.sh" > /etc/sudoers.d/pare-feu \
  && chmod 0440 /etc/sudoers.d/pare-feu
