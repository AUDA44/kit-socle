---
agent: Expert
description: Cloner l'application : la même pour une autre équipe, ou une base pour une nouvelle application.
---

Clone cette application, sans toucher à l'original.

Précision éventuelle : le texte saisi après la commande

1. Lis `docs/socle/CLONER-APPLICATION.md`.
2. Demande, en une question à choix : **A** la même application pour une autre équipe (tous les modules) · **B** une base pour une nouvelle application (modules à garder, liste tirée de `src/modules/index.ts`, `admin` toujours gardé). Puis le nom du clone et son dossier (par défaut : à côté de l'application, nom en minuscules avec des tirets).
3. Prérequis : `npm run garde-fous` vert et dépôt commité ; sinon dis-le et arrête-toi.
4. Lance `npm run kit:cloner -- <dossier> "<Nom>"` (cas B : `--modules a,b`). Si l'outil refuse (module gardé qui dépend d'un module retiré, dossier non vide), explique et propose une correction.
5. Compte rendu court à partir de `plan/CLONE.md` du clone : ce qui a été copié, retiré et remis à zéro, résultat des contrôles, et les étapes suivantes : créer un dépôt **vide** sur GitHub, `git remote add origin <adresse>`, `git push -u origin main` ; renseigner les contacts RGPD. Cas B : le clone commence par la tâche R00 (recadrage) dans une nouvelle conversation ouverte sur le clone.
6. Ne modifie rien dans l'application d'origine et ne lance aucune commande sur GitHub sans demande explicite.
