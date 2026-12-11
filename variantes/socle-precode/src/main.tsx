import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '@core/app/App';
import { initialiserModeAvantRendu } from '@core/app/ThemeProvider';
import { isoAujourdhui } from '@core/app/shellData';
import { bus } from '@core/events';
import { cheminsConcrets, demarrerModules, installerRegistre } from '@core/registry';
import { creerRegistre } from '@modules/index';
import '@/styles/fonts';
import './index.css';
import './styles/socle.css';

initialiserModeAvantRendu();

const registre = creerRegistre();
installerRegistre(registre);
demarrerModules(registre, { bus, aujourdhui: () => isoAujourdhui() });
// Routes déclarées, lues par les contrôles de fin de lot (accessibilité et captures de chaque écran).
(window as unknown as { __ROUTES__?: string[] }).__ROUTES__ = cheminsConcrets(registre.routes);

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
