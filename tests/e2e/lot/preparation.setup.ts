import { rmSync } from 'node:fs';
import { test } from '@playwright/test';

// Mesures de ce lot seulement : un test sauté ne doit pas laisser lire un ancien résultat. Fait ici, une fois, et non dans
// chaque fichier de test : avec plusieurs processus (v24.7), l'un effacerait les mesures déjà écrites par l'autre.
// `npm run captures:maj` ne passe pas par ici (--no-deps) : il ne mesure rien et ne doit rien effacer.
test('Préparation : anciennes mesures du lot effacées', () => {
  for (const f of ['accessibilite', 'clavier.json', 'mobile.json', 'sobriete.json'])
    rmSync(`reports/${f}`, { recursive: true, force: true });
});
