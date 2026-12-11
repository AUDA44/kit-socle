import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bandeauEntete,
  couloirs,
  elementsDeLaLigne,
  Gantt,
  libelleUnite,
  ordonnerLignes,
  periodeGantt,
  plusProche,
  position,
  segment,
  unitesDe,
  type BarreGantt,
  type LigneGantt,
} from './Gantt';

afterEach(cleanup);

const barre = (id: string, debut: string, fin: string, extra: Partial<BarreGantt> = {}): BarreGantt => ({
  id,
  debut,
  fin,
  libelle: `Barre ${id} du ${debut} au ${fin}`,
  ...extra,
});

const LIGNES: LigneGantt[] = [
  {
    id: 'A',
    titre: <span>Projet A</span>,
    libelle: 'Projet A',
    groupe: 'Atelier',
    barres: [barre('a', '2026-10-05', '2027-01-29', { ton: 'chart-1', avancement: 0.4 })],
    jalons: [
      { id: 'ja1', date: '2026-11-10', libelle: 'Jalon Cadrage de A, atteint', etat: 'atteint' },
      { id: 'ja2', date: '2026-12-15', libelle: 'Jalon Recette de A, à venir', etat: 'a_venir' },
    ],
  },
  {
    id: 'B',
    titre: <span>Projet B</span>,
    libelle: 'Projet B',
    groupe: 'Bureau',
    barres: [barre('b', '2026-12-01', '2027-03-31', { ton: 'chart-2', pointille: true })],
    jalons: [{ id: 'jb1', date: '2026-11-02', libelle: 'Jalon Lancement de B, en retard', etat: 'en_retard' }],
  },
  {
    id: 'C',
    titre: <span>Projet C</span>,
    libelle: 'Projet C',
    groupe: 'Atelier',
    barres: [barre('c', '2027-02-01', '2027-04-30', { ton: 'chart-1' })],
  },
];

const GROUPES = [
  { id: 'Atelier', libelle: 'Atelier', ton: 'chart-1' as const },
  { id: 'Bureau', libelle: 'Bureau', ton: 'chart-2' as const },
];

describe('Gantt : période et graduations', () => {
  it('période au mois : du 1er du mois de la plus petite date au 1er du mois qui suit la plus grande', () => {
    expect(periodeGantt(LIGNES, '2026-11-22', 'mois')).toEqual({ debut: '2026-10-01', finExclue: '2027-05-01' });
  });

  it('période à la semaine : du lundi de la première semaine au lundi qui suit la dernière', () => {
    const p = periodeGantt([{ barres: [barre('x', '2026-11-25', '2026-12-09')] }], '2026-11-25', 'semaine');
    expect(p).toEqual({ debut: '2026-11-23', finExclue: '2026-12-14' });
    expect(unitesDe(p, 'semaine')).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(libelleUnite('2026-11-23', 'semaine')).toBe('S48');
  });

  it('au moins 3 unités ; dates invalides ignorées ; bornes imposées', () => {
    const p = periodeGantt([{ barres: [barre('x', '1900-01-01', 'n/a')] }], '2026-11-22', 'mois');
    expect(p).toEqual({ debut: '2026-11-01', finExclue: '2027-02-01' });
    expect(periodeGantt(LIGNES, '2026-11-22', 'mois', { debut: '2026-12-10', fin: '2027-02-02' })).toEqual({
      debut: '2026-12-01',
      finExclue: '2027-03-01',
    });
  });

  it('position, segment coupé aux bords, hors période → rien', () => {
    const p = { debut: '2026-11-01', finExclue: '2026-12-01' }; // 30 jours
    expect(position('2026-11-16', p)).toBeCloseTo(0.5);
    expect(segment(barre('x', '2026-11-01', '2026-11-30'), p)).toEqual({ gauche: 0, largeur: 1, coupeeAvant: false, coupeeApres: false });
    const coupee = segment(barre('x', '2026-10-20', '2026-12-10'), p)!;
    expect(coupee).toMatchObject({ gauche: 0, largeur: 1, coupeeAvant: true, coupeeApres: true });
    expect(segment(barre('x', '2026-12-01', '2026-12-05'), p)).toBeNull();
    expect(segment(barre('x', '2026-10-01', '2026-10-31'), p)).toBeNull();
    expect(segment(barre('x', '2026-13-01', '2026-12-05'), p)).toBeNull();
    // Fin avant le début (donnée aberrante) : une journée, jamais une largeur négative.
    expect(segment(barre('x', '2026-11-11', '2026-11-01'), p)!.largeur).toBeCloseTo(1 / 30);
  });

  it('bandeau : années (échelle mois), mois (échelle semaine)', () => {
    const p = { debut: '2026-10-01', finExclue: '2027-05-01' };
    expect(bandeauEntete(p, 'mois').map((b) => b.libelle)).toEqual(['2026', '2027']);
    expect(libelleUnite('2027-01-01', 'mois')).toBe('janv.');
    const s = { debut: '2026-11-23', finExclue: '2026-12-14' };
    expect(bandeauEntete(s, 'semaine').map((b) => b.libelle)).toEqual(['novembre 2026', 'décembre 2026']);
  });
});

describe('Gantt : couloirs, ordre et navigation', () => {
  it('deux barres qui se chevauchent (même un jour) prennent deux couloirs ; consécutives, un seul', () => {
    const r = couloirs([
      barre('1', '2026-01-05', '2026-01-16'),
      barre('2', '2026-01-16', '2026-01-30'),
      barre('3', '2026-01-19', '2026-02-06'),
    ]);
    expect(r.nombre).toBe(2);
    expect([r.couloir.get('1'), r.couloir.get('2'), r.couloir.get('3')]).toEqual([0, 1, 0]);
    expect(couloirs([]).nombre).toBe(1);
  });

  it('éléments d’une ligne dans l’ordre du temps, barre avant jalon le même jour ; hors période exclus', () => {
    const p = { debut: '2026-10-01', finExclue: '2027-01-01' };
    const l: LigneGantt = {
      id: 'L',
      titre: null,
      libelle: 'L',
      barres: [barre('b2', '2026-12-01', '2026-12-31'), barre('b1', '2026-09-01', '2026-10-15'), barre('hors', '2027-02-01', '2027-02-10')],
      jalons: [
        { id: 'j1', date: '2026-12-01', libelle: 'j1', etat: 'a_venir' },
        { id: 'j0', date: '2026-09-15', libelle: 'hors', etat: 'atteint' },
      ],
    };
    expect(elementsDeLaLigne(l, p).map((e) => (e.element.type === 'barre' ? e.element.barre.id : e.element.jalon.id))).toEqual([
      'b1',
      'b2',
      'j1',
    ]);
    expect(plusProche(elementsDeLaLigne(l, p), '2026-11-28')?.date).toBe('2026-12-01');
    expect(plusProche([], '2026-11-28')).toBeNull();
  });

  it('lignes ordonnées par groupe (ordre des groupes), puis celles sans groupe connu', () => {
    const r = ordonnerLignes([...LIGNES, { ...LIGNES[2]!, id: 'D', groupe: 'Inconnu' }], GROUPES);
    expect(r.map((b) => [b.groupe, b.lignes.map((l) => l.id)])).toEqual([
      ['Atelier', ['A', 'C']],
      ['Bureau', ['B']],
      [null, ['D']],
    ]);
    expect(ordonnerLignes(LIGNES, undefined)).toHaveLength(1);
  });
});

describe('Gantt : rendu', () => {
  it('barres, jalons et ligne du jour avec un libellé texte ; groupes avec leur nombre de lignes ; légende', () => {
    render(<Gantt libelle="Planning" lignes={LIGNES} groupes={GROUPES} aujourdhui="2026-11-22" titreLignes="Projet" />);
    const racine = screen.getByRole('group', { name: 'Planning' });
    expect(within(racine).getByRole('button', { name: 'Barre a du 2026-10-05 au 2027-01-29' })).toBeTruthy();
    expect(within(racine).getByRole('button', { name: 'Jalon Recette de A, à venir' }).getAttribute('data-etat')).toBe('a_venir');
    expect(within(racine).getByRole('button', { name: 'Jalon Lancement de B, en retard' }).getAttribute('data-etat')).toBe('en_retard');
    // Groupes nommés (Atelier : A et C ; Bureau : B), lignes nommées.
    const digital = screen.getByTestId('gantt-groupe-Atelier');
    expect(within(digital).getByRole('group', { name: 'Projet A' })).toBeTruthy();
    expect(within(digital).getByRole('group', { name: 'Projet C' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Atelier, 2 lignes' })).toBe(digital);
    expect(screen.getByRole('group', { name: 'Bureau, 1 ligne' })).toBe(screen.getByTestId('gantt-groupe-Bureau'));
    expect(screen.getByTestId('gantt-aujourdhui')).toBeTruthy();
    expect(screen.getByTestId('gantt-aujourdhui-etiquette').textContent).toBe('Aujourd’hui');
    const legende = screen.getByTestId('gantt-legende').textContent;
    expect(legende).toContain('Jalon à venir');
    expect(legende).toContain('Jalon atteint');
    expect(legende).toContain('Jalon en retard');
    expect(legende).toContain('Aujourd’hui (22/11/2026)');
    expect(screen.getByTestId('gantt-description').textContent).toMatch(
      /Planning : 3 lignes, du 01\/10\/2026 au 30\/04\/2027, aujourd’hui le 22\/11\/2026/,
    );
  });

  it('avancement : partie pleine proportionnelle ; pointillés ; couleurs par jetons seulement (aucune couleur en dur)', () => {
    const { container } = render(<Gantt libelle="Planning" lignes={LIGNES} aujourdhui="2026-11-22" />);
    const a = screen.getByTestId('gantt-barre-a');
    expect((a.firstElementChild as HTMLElement).style.transform).toBe('scaleX(0.4)');
    expect(screen.getByTestId('gantt-barre-b').className).toContain('border-dashed');
    expect(screen.getByTestId('gantt-barre-c').firstElementChild).toBeNull();
    const styles = Array.from(container.querySelectorAll<HTMLElement>('[style]')).map((e) => e.getAttribute('style') ?? '');
    expect(styles.some((s) => /#[0-9a-f]{3,6}\b|rgb\(/i.test(s))).toBe(false);
    expect(a.getAttribute('style')).toContain('var(--chart-1)');
  });

  it('texte visible dans la barre (option `texte`) : barres de 18 px, nom accessible inchangé ; sans texte : 14 px', () => {
    const avecTexte: LigneGantt[] = [{ ...LIGNES[2]!, barres: [barre('c', '2027-02-01', '2027-04-30', { texte: 'PRJ-011 · 3 j/sem.' })] }];
    render(<Gantt libelle="Charge" lignes={avecTexte} aujourdhui="2026-11-22" />);
    const c = screen.getByTestId('gantt-barre-c');
    expect(c.textContent).toBe('PRJ-011 · 3 j/sem.');
    expect(c.querySelector('[data-gantt-texte]')?.getAttribute('aria-hidden')).toBe('true');
    expect(c.getAttribute('aria-label')).toBe('Barre c du 2027-02-01 au 2027-04-30');
    expect(c.style.height).toBe('18px');
    cleanup();
    render(<Gantt libelle="Planning" lignes={LIGNES} aujourdhui="2026-11-22" />);
    expect(screen.getByTestId('gantt-barre-c').style.height).toBe('14px');
  });

  it('clic sur une barre ou un jalon → onActiver(ligne, élément)', () => {
    const onActiver = vi.fn();
    render(<Gantt libelle="Planning" lignes={LIGNES} aujourdhui="2026-11-22" onActiver={onActiver} />);
    fireEvent.click(screen.getByTestId('gantt-jalon-jb1'));
    expect(onActiver).toHaveBeenCalledWith(expect.objectContaining({ id: 'B' }), {
      type: 'jalon',
      jalon: expect.objectContaining({ id: 'jb1' }),
    });
    fireEvent.click(screen.getByTestId('gantt-barre-c'));
    expect(onActiver).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'C' }), {
      type: 'barre',
      barre: expect.objectContaining({ id: 'c' }),
    });
  });

  it('aucune ligne : contenu « vide » de l’appelant', () => {
    render(<Gantt libelle="Planning" lignes={[]} aujourdhui="2026-11-22" vide={<p>Aucun projet.</p>} />);
    expect(screen.getByText('Aucun projet.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Gantt : clavier (focus itinérant)', () => {
  const focalisables = () => screen.getAllByRole('button').filter((b) => b.getAttribute('tabindex') === '0');

  it('un seul arrêt de tabulation ; flèches dans la ligne, haut / bas vers l’élément le plus proche, Début / Fin', () => {
    render(<Gantt libelle="Planning" lignes={LIGNES} groupes={GROUPES} aujourdhui="2026-11-22" />);
    expect(focalisables()).toHaveLength(1);
    const a = screen.getByTestId('gantt-barre-a');
    expect(a.getAttribute('tabindex')).toBe('0');
    a.focus();
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByTestId('gantt-jalon-ja1'));
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByTestId('gantt-jalon-ja2'));
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(a);
    // Ligne suivante dans l'ordre affiché : C (Atelier), au plus près du 2026-10-05 → sa barre.
    fireEvent.keyDown(a, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('gantt-barre-c'));
    // Puis B (Bureau) : jalon du 2026-11-02 ou barre du 2026-12-01 ; la plus proche du 2027-02-01 est la barre.
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('gantt-barre-b'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' }); // dernière ligne : reste en place
    expect(document.activeElement).toBe(screen.getByTestId('gantt-barre-b'));
    fireEvent.keyDown(document.activeElement!, { key: 'Home', ctrlKey: true });
    expect(document.activeElement).toBe(a);
    expect(focalisables()).toEqual([a]);
  });

  it('Entrée et Espace : bouton natif (l’élément focalisé s’ouvre comme au clic)', () => {
    const onActiver = vi.fn();
    render(<Gantt libelle="Planning" lignes={LIGNES} aujourdhui="2026-11-22" onActiver={onActiver} />);
    const a = screen.getByTestId('gantt-barre-a');
    expect(a.tagName).toBe('BUTTON');
    expect(a.getAttribute('type')).toBe('button');
  });
});

describe('Gantt : volume (C2 : ~5 000 affectations par an) et rendu limité', () => {
  // 45 personnes × 112 périodes d'affectation sur un an (deux projets en parallèle une semaine sur deux) = 5 040 barres.
  const LIGNES_VOLUME: LigneGantt[] = Array.from({ length: 45 }, (_, p) => ({
    id: `P${p}`,
    titre: `Personne ${p}`,
    libelle: `Personne ${p}`,
    barres: Array.from({ length: 112 }, (_, k) => {
      const semaine = Math.floor(k / 2);
      const lundi = new Date(Date.UTC(2026, 0, 5 + semaine * 7)).toISOString().slice(0, 10);
      const vendredi = new Date(Date.UTC(2026, 0, 9 + semaine * 7 + (k % 2) * 3)).toISOString().slice(0, 10);
      return barre(`P${p}-${k}`, lundi, vendredi, { ton: k % 2 ? 'chart-2' : 'chart-1' });
    }),
  }));

  it('calcul de la mise en page des 5 040 barres en moins de 300 ms', () => {
    const t0 = performance.now();
    const p = periodeGantt(LIGNES_VOLUME, '2026-06-15', 'semaine');
    let elements = 0;
    for (const l of LIGNES_VOLUME) {
      couloirs(l.barres);
      elements += elementsDeLaLigne(l, p).length;
    }
    expect(elements).toBe(5040);
    expect(performance.now() - t0).toBeLessThan(300);
  });

  it('seules `lignesMax` lignes sont rendues ; « Afficher les lignes suivantes » rend la suite et y place le focus', () => {
    render(
      <Gantt
        libelle="Charge"
        lignes={LIGNES_VOLUME.slice(0, 12).map((l) => ({ ...l, barres: l.barres.slice(0, 4) }))}
        aujourdhui="2026-01-05"
        echelle="semaine"
        lignesMax={5}
      />,
    );
    expect(screen.getAllByTestId(/^gantt-ligne-/)).toHaveLength(5);
    expect(screen.getAllByRole('button', { name: /^Barre / })).toHaveLength(20);
    const plus = screen.getByTestId('gantt-afficher-plus');
    expect(plus.textContent).toBe('Afficher les 5 lignes suivantes (7 restantes)');
    fireEvent.click(plus);
    expect(screen.getAllByTestId(/^gantt-ligne-/)).toHaveLength(10);
    expect(document.activeElement).toBe(screen.getByTestId('gantt-barre-P5-0'));
    fireEvent.click(screen.getByTestId('gantt-afficher-plus'));
    expect(screen.getAllByTestId(/^gantt-ligne-/)).toHaveLength(12);
    expect(screen.queryByTestId('gantt-afficher-plus')).toBeNull();
  });
});
