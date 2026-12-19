import { describe, it, expect } from 'vitest';
import { lireQuantiteTapee, aideQuantite, appliquerCorrections, manquesFiche } from './corrigerFiche';
import { RECHERCHE_INCONNU, RECHERCHE_CONNU, offPourCreation } from './scanDepuisHistorique';

describe('quantité tapée par l\'utilisateur', () => {
  it('lit ce qui est écrit sur un emballage', () => {
    expect(lireQuantiteTapee('160 g')).toMatchObject({ total: 160, unite: 'g', n: 1, libelle: '160 g' });
    expect(lireQuantiteTapee('4 x 40 g')).toMatchObject({ total: 160, unite: 'g', n: 4, parUnite: 40, libelle: '160 g (4 x 40 g)' });
    expect(lireQuantiteTapee('4x40g')).toMatchObject({ total: 160, n: 4 });
    expect(lireQuantiteTapee('1,5 L')).toMatchObject({ total: 1.5, unite: 'l', libelle: '1,5 L' });
    expect(lireQuantiteTapee('6×1,15 l')).toMatchObject({ total: 6.9, n: 6, libelle: '6,9 L (6 x 1,15 L)' });
    expect(lireQuantiteTapee('50cl')).toMatchObject({ total: 50, unite: 'cl' });
    expect(lireQuantiteTapee('2 x 200 g')).toMatchObject({ total: 400, libelle: '400 g (2 x 200 g)' });
  });
  it('ne devine jamais', () => {
    for (const t of ['', '160', 'grand', '0 g', '160 grammes environ', 'x4', '99 x 10 g']) expect(lireQuantiteTapee(t)).toBeNull();
    expect(aideQuantite('160')).toMatch(/comme sur l'emballage/);
    expect(aideQuantite('')).toBeNull();
    expect(aideQuantite('160 g')).toBeNull();
  });
});

describe('corrections reportées dans la fiche d\'un produit inconnu', () => {
  const inconnu = { statut: RECHERCHE_INCONNU, code: '3700009286517', off: {}, fiche: { nom: 'MISE EN BOUCHE BUTTERNUT CHORIZ', marque: null, format: null, source: 'aucune' } };
  it('les mises en bouche du 19/12 : nom, marque et poids arrivent dans la fiche montrée ET créée', () => {
    const r = appliquerCorrections(inconnu, { nom: 'Mises en bouche chaudes chorizo butternut', marque: 'Mix Buffet', quantite: '4 x 40 g' });
    expect(r.fiche).toMatchObject({ nom: 'Mises en bouche chaudes chorizo butternut', marque: 'Mix Buffet', format: '160 g (4 x 40 g)' });
    const envoye = offPourCreation(r.off);
    expect(envoye).toMatchObject({ product_name: 'Mises en bouche chaudes chorizo butternut', brands: 'Mix Buffet', product_quantity: 160, product_quantity_unit: 'g' });
    expect(r.code).toBe('3700009286517');
    expect(manquesFiche(r.fiche)).toEqual([]);
  });
  it('un champ vide ou illisible ne change rien', () => {
    expect(appliquerCorrections(inconnu, { nom: ' ', marque: '', quantite: 'beaucoup' })).toBe(inconnu);
    const r = appliquerCorrections(inconnu, { marque: 'Mix Buffet' });
    expect(r.fiche.nom).toBe('MISE EN BOUCHE BUTTERNUT CHORIZ');
    expect(r.fiche.format).toBeNull();
    expect(manquesFiche(r.fiche)).toEqual(['le poids']);
  });
  it('la quantité tapée remplace un lot déduit du ticket', () => {
    const avecLot = { ...inconnu, lot: { n: 3, actif: true, libelle: '3 × 100 g' }, fiche: { ...inconnu.fiche, format: '3 × 100 g', lot: true } };
    const r = appliquerCorrections(avecLot, { quantite: '300 g' });
    expect(r.lot).toBeNull();
    expect(r.fiche).toMatchObject({ format: '300 g', lot: false });
  });
  it('un produit déjà dans notre base n\'est jamais modifié ici', () => {
    const connu = { statut: RECHERCHE_CONNU, variante: { id: 'v' }, fiche: { nom: 'Lardons fumés', format: '0,195 kg' } };
    expect(appliquerCorrections(connu, { quantite: '400 g' })).toBe(connu);
  });
});
