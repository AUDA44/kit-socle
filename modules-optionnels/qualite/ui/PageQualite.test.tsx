import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import exemple from '../data/exemple.json';
import type { RapportIntegre } from '../domain/rapport';
import { CLASSE_IMPRESSION, ContenuImpression, exporterPdf, VueImpression } from './Impression';
import { ContenuQualite, formaterDate } from './PageQualite';

afterEach(cleanup);

const rapport = (): RapportIntegre => structuredClone(exemple) as unknown as RapportIntegre;

describe('ContenuQualite', () => {
  it('affiche les chiffres clés, le radar, les priorités, les contrôles et l’empreinte', () => {
    render(<ContenuQualite rapport={rapport()} />);
    const chiffres = screen.getAllByTestId('chiffre-cle').map((c) => c.textContent);
    expect(chiffres).toEqual(['3non conformes', '7à améliorer', '27sans écart', '5à confirmer par un humain']);
    expect(screen.getAllByRole('button', { name: /sur 100/ })).toHaveLength(8);
    expect(screen.getAllByTestId('priorite')).toHaveLength(4);
    expect(screen.getByText('4 sur 10')).toBeTruthy();
    expect(screen.getByText('Empreinte carbone estimée')).toBeTruthy();
    expect(screen.getByText(/0,25/)).toBeTruthy();
    expect(screen.queryByTestId('qualite-perime')).toBeNull();
    expect(screen.queryByText(/Ce poste/)).toBeNull();
  });

  it('masque dans les captures de référence le contenu tiré du rapport, réécrit à chaque construction', () => {
    render(<ContenuQualite rapport={rapport()} />);
    expect(screen.getByTestId('page-qualite-contenu').hasAttribute('data-capture-masque')).toBe(true);
  });

  it('choisit par défaut le domaine au plus faible score', () => {
    render(<ContenuQualite rapport={rapport()} />);
    const choisi = screen.getByRole('button', { name: /^RGPD, 58 sur 100/ });
    expect(choisi.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
    expect(within(screen.getByTestId('controles-domaine')).getByRole('heading', { name: 'RGPD' })).toBeTruthy();
  });

  it('décrit chaque domaine dans le libellé de son bouton', () => {
    render(<ContenuQualite rapport={rapport()} />);
    expect(screen.getByRole('button', { name: 'Dépendances, 100 sur 100, Bon' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sécurité, 83 sur 100, À surveiller' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'RGPD, 58 sur 100, À corriger' })).toBeTruthy();
  });

  it('montre le détail au focus d’une étiquette et le retire quand le focus la quitte', () => {
    render(<ContenuQualite rapport={rapport()} />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    const bouton = screen.getByRole('button', { name: /^Robustesse/ });
    act(() => bouton.focus());
    const info = screen.getByRole('tooltip');
    expect(info.className).toContain('pointer-events-none');
    expect(within(info).getByText('Robustesse')).toBeTruthy();
    expect(within(info).getByText('À surveiller')).toBeTruthy();
    expect(within(info).getByText(/1 à corriger/)).toBeTruthy();
    expect(within(info).getByText(/Restauration de sauvegarde : Échoue/)).toBeTruthy();
    expect(within(info).getByText('Cliquer pour voir les contrôles')).toBeTruthy();
    expect(within(info).getByText(/depuis la mesure précédente/)).toBeTruthy();
    expect(bouton.getAttribute('aria-describedby')).toBe(info.id);
    act(() => bouton.blur());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('montre le détail au survol, et le ferme avec Échap', () => {
    render(<ContenuQualite rapport={rapport()} />);
    const bouton = screen.getByRole('button', { name: /^Dépendances/ });
    fireEvent.mouseEnter(bouton);
    expect(within(screen.getByRole('tooltip')).getByText('Aucun écart relevé sur ce domaine.')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.mouseEnter(bouton);
    fireEvent.mouseLeave(bouton);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('affiche les contrôles du domaine cliqué', () => {
    render(<ContenuQualite rapport={rapport()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Sobriété/ }));
    expect(screen.getByRole('button', { name: /^Sobriété/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^RGPD/ }).getAttribute('aria-pressed')).toBe('false');
    const section = screen.getByTestId('controles-domaine');
    expect(within(section).getByRole('heading', { name: 'Sobriété' })).toBeTruthy();
    expect(within(section).getAllByTestId('controle')).toHaveLength(4);
    expect(within(section).getByText('Éléments par écran')).toBeTruthy();
    expect(within(section).getByText('Note EcoIndex : extension GreenIT-Analysis.')).toBeTruthy();
    expect(within(section).getByText(/Retirer les polices et icônes inutilisées/)).toBeTruthy();
  });

  it('recalcule l’empreinte quand on change un volume', () => {
    render(<ContenuQualite rapport={rapport()} />);
    const champ = screen.getByLabelText('Utilisateurs') as HTMLInputElement;
    expect(champ.value).toBe('5');
    expect(screen.getByText('2,7 kg')).toBeTruthy();
    fireEvent.change(champ, { target: { value: '10' } });
    expect(screen.getByText('5,4 kg')).toBeTruthy();
    fireEvent.change(champ, { target: { value: '' } });
    expect(screen.getByText('0,5 kg')).toBeTruthy();
  });

  it('repère l’ouverture (F) et le changement d’écran (A+) sur l’échelle de lettres', () => {
    render(<ContenuQualite rapport={rapport()} />);
    expect(screen.getByTestId('echelle-F').textContent).toContain('ouverture de l’application');
    expect(screen.getByTestId('echelle-A+').textContent).toContain('changement d’écran');
    expect(screen.getByText(/Ouverture de l’application \(3,77 Mo\) : F/)).toBeTruthy();
    expect(screen.getByText(/Changement d’écran \(0 Ko ajouté\) : A\+/)).toBeTruthy();
  });

  it('indique quand le poids n’est pas mesuré', () => {
    const r = rapport();
    r.sobriete = null;
    render(<ContenuQualite rapport={r} />);
    expect(screen.getByText(/Poids de l’application non mesuré/)).toBeTruthy();
  });

  it('n’affiche pas la mesure précédente quand elle manque', () => {
    const r = rapport();
    r.precedent = null;
    render(<ContenuQualite rapport={r} />);
    expect(screen.queryByText('Mesure précédente')).toBeNull();
    act(() => screen.getByRole('button', { name: /^RGPD/ }).focus());
    expect(within(screen.getByRole('tooltip')).queryByText(/depuis la mesure précédente/)).toBeNull();
  });

  it('indique l’absence de priorité quand tout est sans écart', () => {
    const r = rapport();
    for (const d of r.domaines) for (const c of d.controles) c.statut = 'ok';
    render(<ContenuQualite rapport={r} />);
    expect(screen.getByText(/Aucun écart à traiter/)).toBeTruthy();
  });

  it('prévient quand le rapport est périmé : autre version livrée', () => {
    const r = rapport();
    r.versionLivree = 'b7e41f0';
    render(<ContenuQualite rapport={r} />);
    expect(screen.getByTestId('qualite-perime').textContent).toContain(
      'Les mesures datent de la version 4aac9c8 ; l’application livrée est la version b7e41f0.',
    );
  });

  it('prévient quand la livraison porte des modifications non enregistrées', () => {
    const r = rapport();
    r.livreAvecModifs = true;
    render(<ContenuQualite rapport={r} />);
    expect(screen.getByTestId('qualite-perime').textContent).toContain('modifications non enregistrées');
  });

  it('affiche un état vide utile quand il n’y a pas de rapport', () => {
    render(<ContenuQualite rapport={null} />);
    const vide = screen.getByTestId('qualite-vide');
    expect(vide.textContent).toContain(
      'Pas encore de mesure : le rapport apparaît après le prochain contrôle de fin de lot puis la livraison (npm run deployer)',
    );
    expect(screen.queryByRole('button', { name: /sur 100/ })).toBeNull();
  });
});

describe('formaterDate', () => {
  it('met la date à la française et laisse le reste', () => {
    expect(formaterDate('2026-11-20')).toBe('20/11/2026');
    expect(formaterDate('2026-11-20T08:00:00Z')).toBe('20/11/2026');
    expect(formaterDate('hier')).toBe('hier');
  });
});

const nonConformites = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    numero: `3.${i + 1}`,
    titre: `Critère d’essai ${i + 1}`,
    commentaire: i === 0 ? 'Texte gris trop clair' : '',
  }));

describe('Audit RGAA (v15)', () => {
  it('affiche l’état, le taux provisoire et l’avancement', () => {
    render(<ContenuQualite rapport={rapport()} />);
    expect(screen.getByTestId('rgaa-etat').textContent).toBe('Audit en cours');
    expect(screen.getByTestId('rgaa-taux').textContent).toBe('100 %');
    expect(screen.getByTestId('rgaa-avancement').textContent).toBe('60 / 106');
    expect(screen.getByText(/taux de conformité provisoire/)).toBeTruthy();
  });

  it('liste 5 non-conformités au plus et renvoie à l’export pour le reste', () => {
    const r = rapport();
    r.rgaa = { ...r.rgaa!, nonConformes: 7, conformes: 33, taux: 82.5, nonConformites: nonConformites(7) };
    render(<ContenuQualite rapport={r} />);
    const liste = screen.getByTestId('rgaa-non-conformites');
    expect(within(liste).getAllByRole('listitem')).toHaveLength(6);
    expect(liste.textContent).toContain('Texte gris trop clair');
    expect(liste.textContent).toContain('et 2 autre(s)');
    expect(screen.getByTestId('rgaa-taux').textContent).toBe('82,5 %');
  });

  it('explique l’absence de bilan pour un rapport antérieur à la v15', () => {
    const r = rapport();
    delete r.rgaa;
    render(<ContenuQualite rapport={r} />);
    expect(screen.getByTestId('audit-rgaa').textContent).toContain('version 15 du kit');
  });
});

describe('Export PDF (v15)', () => {
  it('imprime la synthèse, les 8 domaines, toutes les priorités, l’audit RGAA et l’empreinte, avec le radar', () => {
    const r = rapport();
    r.rgaa = { ...r.rgaa!, nonConformes: 2, nonConformites: nonConformites(2), taux: 95.2 };
    render(<ContenuImpression rapport={r} />);
    const c = screen.getByTestId('qualite-impression-contenu');
    expect(within(c).getByRole('heading', { level: 1 }).textContent).toContain('Rapport qualité');
    expect(within(c).getAllByRole('heading', { level: 3 })).toHaveLength(8);
    expect(c.textContent).toContain('95,2 %');
    expect(c.textContent).toContain('Critère d’essai 2');
    expect(c.textContent).toContain('g CO₂e par ouverture');
    expect(c.textContent).toContain('ni certification ni audit officiel');
    const radar = within(c).getByTestId('qualite-impression-radar');
    expect(radar.getAttribute('role')).toBe('img');
    expect(radar.querySelectorAll('text')).toHaveLength(8);
    const priorites = within(c).getAllByRole('table')[1]!;
    expect(within(priorites).getAllByRole('row')).toHaveLength(11);
  });

  it('signale des mesures périmées dans le document imprimé', () => {
    render(<ContenuImpression rapport={{ ...rapport(), versionLivree: 'fff0000' }} />);
    expect(screen.getByText(/Mesures périmées/)).toBeTruthy();
  });

  it('rend la vue d’impression directement sous <body>, masquée à l’écran', () => {
    render(<VueImpression rapport={rapport()} />);
    const vue = document.body.querySelector(':scope > .qualite-impression');
    expect(vue).not.toBeNull();
    const css = vue!.querySelector('style')!.textContent!;
    expect(css).toContain('@media print');
    // v15.1 : couleurs imprimées, numéros de page, aucune largeur imposée par l'écran.
    expect(css).toContain('print-color-adjust: exact');
    expect(css).toContain('counter(pages)');
    expect(css).toContain('min-width: 0');
  });

  it('ouvre la fenêtre d’impression et retire la classe d’impression ensuite', () => {
    const ecouteurs: Record<string, () => void> = {};
    let imprime = 0;
    const fenetre = {
      document,
      print: () => {
        imprime += 1;
        expect(document.body.classList.contains(CLASSE_IMPRESSION)).toBe(true);
      },
      addEventListener: (type: string, f: () => void) => (ecouteurs[type] = f),
      removeEventListener: (type: string) => delete ecouteurs[type],
    } as unknown as Window;
    exporterPdf(fenetre);
    expect(imprime).toBe(1);
    act(() => ecouteurs.afterprint!());
    expect(document.body.classList.contains(CLASSE_IMPRESSION)).toBe(false);
    expect(ecouteurs.afterprint).toBeUndefined();
  });
});
