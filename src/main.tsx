import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '@core/app/App';
import { appliquerApparence, lireApparenceEnCache, lireModeUtilisateur, systemeEnSombre } from '@core/themes';
import { modules } from '@modules/index';
import '@/styles/fonts';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

// Dernière apparence connue appliquée AVANT le premier affichage (pas de flash) ; la tâche S12 la relit
// ensuite depuis le dépôt (paramètres « apparence » choisis par l'administrateur).
// Les thèmes dynamiques (heure du jour) sont réévalués chaque minute par la coquille (tâche S16).
const { decor } = appliquerApparence(document.documentElement, lireApparenceEnCache(), lireModeUtilisateur(), systemeEnSombre());

// main.tsx est le seul endroit (avec src/modules/index.ts) qui relie le socle aux modules.
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App modules={modules} decor={decor} />
  </React.StrictMode>,
);
