// @vitest-environment node
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { exporterModeleExcel } from './exportModele';

function creerModele(options: { ligneVide?: boolean; formulePartagee?: boolean } = {}): Uint8Array {
  const formule = options.formulePartagee
    ? '<f t="shared" ref="C2:C2" si="0">IF(A2=&quot;&quot;,&quot;&quot;,A2&amp;$B$2)</f>'
    : '<f>IF(A2=&quot;&quot;,&quot;&quot;,A2)</f>';
  const lignes = [
    '<row r="1"><c r="A1" t="inlineStr"><is><t>Réf</t></is></c><c r="B1" t="inlineStr"><is><t>Date</t></is></c><c r="C1" t="inlineStr"><is><t>Phase</t></is></c></row>',
    `<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" s="2" t="inlineStr"><is><t>Ancienne valeur</t></is></c><c r="C2" s="3">${formule}<v>ANO-001</v></c></row>`,
    ...(options.ligneVide
      ? ['<row r="3" spans="1:3"><c r="A3" s="1"/><c r="B3" s="2"/><c r="C3" s="3"><f t="shared" si="0"/></c></row>']
      : []),
  ].join('');
  const archive = {
    '[Content_Types].xml': strToU8(
      '<Types><Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/></Types>',
    ),
    'xl/workbook.xml': strToU8(
      '<workbook xmlns:r="r"><sheets><sheet name="Suivi" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="ReferencesSuivi">\'Suivi\'!$A$2:$A$2</definedName><definedName name="DatesLocales" localSheetId="0">$B$2:$B$2</definedName></definedNames><calcPr calcId="1"/></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="worksheet"/><Relationship Id="rId2" Target="calcChain.xml" Type="calcChain"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet><dimension ref="A1:C${options.ligneVide ? 3 : 2}"/><sheetData>${lignes}</sheetData><conditionalFormatting sqref="A2:C2"><cfRule/></conditionalFormatting><extLst><ext><x14:dataValidations><x14:dataValidation><xm:sqref>A2:A2</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst></worksheet>`,
    ),
    'xl/worksheets/sheet2.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1"><v>inchangé</v></c></row></sheetData></worksheet>'),
    'xl/worksheets/_rels/sheet1.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId1" Target="../tables/table1.xml" Type="table"/></Relationships>',
    ),
    'xl/tables/table1.xml': strToU8('<table ref="A1:C2"><autoFilter ref="A1:C2"/></table>'),
    'xl/sharedStrings.xml': strToU8('<sst><si><t>ANO-001</t></si></sst>'),
    'xl/styles.xml': strToU8('<styleSheet>non modifié</styleSheet>'),
    'xl/calcChain.xml': strToU8('<calcChain/>'),
  };
  return zipSync(archive, { level: 0 });
}

const optionsBase = {
  nomOriginal: 'Suivi_Recette_exemple.xlsx',
  date: '2026-10-23',
  onglets: [
    {
      nom: 'Suivi',
      ligneEntetes: 1,
      colonneCle: 1,
      colonnesSaisie: [1, 2],
      lignes: [{ cle: 'ANO-001', valeurs: { 1: 'ANO-001', 2: '2026-10-22' } }],
    },
  ],
};

describe('exporterModeleExcel', () => {
  it('réécrit les cellules ciblées, conserve les formules et les autres entrées', () => {
    const modele = creerModele({ ligneVide: true });
    const resultat = exporterModeleExcel({
      ...optionsBase,
      modele,
      onglets: [
        {
          ...optionsBase.onglets[0]!,
          lignes: [
            { cle: 'ANO-001', valeurs: { 1: 'ANO-001', 2: '2026-10-22' } },
            { cle: 'ANO-002', valeurs: { 1: 'ANO-002', 2: 'Équipe & <test>\nligne 2' } },
          ],
        },
      ],
    });
    const entree = unzipSync(modele);
    const sortie = unzipSync(resultat.octets);
    const xml = strFromU8(sortie['xl/worksheets/sheet1.xml']!);
    expect(resultat.nomFichier).toBe('Suivi_Recette_exemple_2026-10-23.xlsx');
    expect(resultat.rapport).toEqual([{ onglet: 'Suivi', reecrites: 1, ajoutees: 1, videes: 0 }]);
    expect(xml).toContain('<c r="B2" s="2"><v>46317</v></c>');
    expect(xml).toContain('<t xml:space="preserve">Équipe &amp; &lt;test&gt;\nligne 2</t>');
    expect(xml).toContain('<f>IF(A2=&quot;&quot;,&quot;&quot;,A2)</f><v></v>');
    expect(xml).toContain('<f t="shared" si="0"/>');
    expect(strFromU8(sortie['xl/worksheets/sheet2.xml']!)).toBe(strFromU8(entree['xl/worksheets/sheet2.xml']!));
    expect(strFromU8(sortie['xl/sharedStrings.xml']!)).toBe(strFromU8(entree['xl/sharedStrings.xml']!));
    expect(strFromU8(sortie['xl/styles.xml']!)).toBe(strFromU8(entree['xl/styles.xml']!));
    expect(strFromU8(sortie['xl/tables/table1.xml']!)).toBe(strFromU8(entree['xl/tables/table1.xml']!));
    expect(sortie['xl/calcChain.xml']).toBeUndefined();
    expect(strFromU8(sortie['xl/workbook.xml']!)).toContain('fullCalcOnLoad="1"');
    expect(strFromU8(sortie['xl/_rels/workbook.xml.rels']!)).not.toContain('calcChain');
    expect(strFromU8(sortie['[Content_Types].xml']!)).not.toContain('calcChain');
  });

  it('clone une ligne au-delà des plages préformatées et décale les références de formule', () => {
    const modele = creerModele();
    const resultat = exporterModeleExcel({
      ...optionsBase,
      modele,
      onglets: [
        {
          ...optionsBase.onglets[0]!,
          lignes: [
            { cle: 'ANO-001', valeurs: { 1: 'ANO-001', 2: '2026-10-22' } },
            { cle: 'ANO-002', valeurs: { 1: 'ANO-002', 2: '2026-10-23' } },
          ],
        },
      ],
    });
    const sortie = unzipSync(resultat.octets);
    const xml = strFromU8(sortie['xl/worksheets/sheet1.xml']!);
    expect(resultat.rapport[0]).toMatchObject({ reecrites: 1, ajoutees: 1 });
    expect(xml).toContain('<row r="3"');
    expect(xml).toContain('<c r="C3" s="3"><f>IF(A3=&quot;&quot;,&quot;&quot;,A3)</f><v></v></c>');
    expect(xml).toContain('conditionalFormatting sqref="A2:C3"');
    expect(xml).toContain('<xm:sqref>A2:A3</xm:sqref>');
    const classeur = strFromU8(sortie['xl/workbook.xml']!);
    expect(classeur).toContain("'Suivi'!$A$2:$A$3");
    expect(classeur).toContain('$B$2:$B$3');
    expect(strFromU8(sortie['xl/tables/table1.xml']!)).toContain('ref="A1:C3"');
  });

  it('vide les cellules de saisie des lignes devenues absentes et conserve la formule calculée', () => {
    const modele = creerModele();
    const resultat = exporterModeleExcel({
      ...optionsBase,
      modele,
      onglets: [{ ...optionsBase.onglets[0]!, lignes: [] }],
    });
    const xml = strFromU8(unzipSync(resultat.octets)['xl/worksheets/sheet1.xml']!);

    expect(resultat.rapport).toEqual([{ onglet: 'Suivi', reecrites: 0, ajoutees: 0, videes: 1 }]);
    expect(xml).toContain('<c r="A2"></c>');
    expect(xml).toContain('<c r="B2" s="2"></c>');
    expect(xml).toContain('<c r="C2" s="3"><f>IF(A2=&quot;&quot;,&quot;&quot;,A2)</f><v></v></c>');
  });

  it('déplie les formules partagées copiées et conserve les références absolues', () => {
    const modele = creerModele({ formulePartagee: true });
    const resultat = exporterModeleExcel({
      ...optionsBase,
      modele,
      onglets: [
        {
          ...optionsBase.onglets[0]!,
          lignes: [
            { cle: 'ANO-001', valeurs: { 1: 'ANO-001', 2: '2026-10-22' } },
            { cle: 'ANO-002', valeurs: { 1: 'ANO-002', 2: '2026-10-23' } },
          ],
        },
      ],
    });
    const sortie = unzipSync(resultat.octets);
    const xml = strFromU8(sortie['xl/worksheets/sheet1.xml']!);

    expect(xml).toContain('<f>IF(A3=&quot;&quot;,&quot;&quot;,A3&amp;$B$2)</f>');
  });

  it('efface uniquement les codes d’absence obsolètes dans une grille', () => {
    const modele = zipSync(
      {
        '[Content_Types].xml': strToU8('<Types/>'),
        'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="Absences" sheetId="1" r:id="rId1"/></sheets></workbook>'),
        'xl/_rels/workbook.xml.rels': strToU8(
          '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="worksheet"/></Relationships>',
        ),
        'xl/worksheets/sheet1.xml': strToU8(
          '<worksheet><sheetData><row r="1"><c r="A1"><v>Personne</v></c><c r="B1"><v>jour 1</v></c><c r="C1"><v>jour 2</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Alice</t></is></c><c r="B2" t="inlineStr"><is><t>C</t></is></c><c r="C2" t="inlineStr"><is><t>P</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Bob</t></is></c><c r="B3" t="inlineStr"><is><t>M</t></is></c><c r="C3"/></row></sheetData></worksheet>',
        ),
      },
      { level: 0 },
    );
    const resultat = exporterModeleExcel({
      modele,
      nomOriginal: 'Absences.xlsx',
      date: '2026-10-23',
      onglets: [
        {
          nom: 'Absences',
          ligneEntetes: 1,
          colonneCle: 1,
          colonnesSaisie: [2, 3],
          grille: { codeAbsence: 'C' },
          lignes: [
            { cle: 'Alice', valeurs: { 1: 'Alice', 2: null } },
            { cle: 'Bob', valeurs: { 1: 'Bob', 3: 'C' } },
          ],
        },
      ],
    });
    const xml = strFromU8(unzipSync(resultat.octets)['xl/worksheets/sheet1.xml']!);

    expect(xml).toContain('<c r="B2"></c>');
    expect(xml).toContain('<c r="C2" t="inlineStr"><is><t>P</t></is></c>');
    expect(xml).toContain('<c r="B3" t="inlineStr"><is><t>M</t></is></c>');
    expect(xml).toContain('<c r="C3" t="inlineStr"><is><t>C</t></is></c>');
  });

  it('refuse de modifier Listes et les clés dupliquées', () => {
    const modele = creerModele();
    expect(() =>
      exporterModeleExcel({
        ...optionsBase,
        modele,
        onglets: [{ ...optionsBase.onglets[0]!, nom: 'Listes' }],
      }),
    ).toThrow('ne peut pas être réécrit');
    expect(() =>
      exporterModeleExcel({
        ...optionsBase,
        modele,
        onglets: [
          {
            ...optionsBase.onglets[0]!,
            lignes: [
              { cle: 'ANO-001', valeurs: {} },
              { cle: 'ANO-001', valeurs: {} },
            ],
          },
        ],
      }),
    ).toThrow('dupliquée');
  });
});
