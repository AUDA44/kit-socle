export function contraste(couleur: string, autre: string): number {
  const luminance = (hex: string) => {
    const valeurs = [1, 3, 5]
      .map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
      .map((valeur) => (valeur <= 0.04045 ? valeur / 12.92 : ((valeur + 0.055) / 1.055) ** 2.4));
    return valeurs[0]! * 0.2126 + valeurs[1]! * 0.7152 + valeurs[2]! * 0.0722;
  };
  const a = luminance(couleur);
  const b = luminance(autre);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function texteContraste(fond: string): string {
  return contraste(fond, '#ffffff') >= contraste(fond, '#000000') ? '#ffffff' : '#000000';
}

export function melangerCouleurs(base: string, cible: string, proportion: number): string {
  return `#${[1, 3, 5]
    .map((index) => {
      const debut = Number.parseInt(base.slice(index, index + 2), 16);
      const fin = Number.parseInt(cible.slice(index, index + 2), 16);
      return Math.round(debut + (fin - debut) * proportion)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
}

export function couleurLisible(couleur: string, fond: string): string {
  const cible = texteContraste(fond);
  // 101 pas de 0 à 100 %, sans compteur mutable (mutation testing sans boucle infinie).
  const melanges = Array.from({ length: 101 }, (_, pas) => melangerCouleurs(couleur, cible, pas / 100));
  return melanges.find((resultat) => contraste(resultat, fond) >= 4.5) ?? cible;
}
