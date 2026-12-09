import { describe, it, expect } from 'vitest';
import { planFin, memeEtiquette, fusionnerEtiquettes, fusionnerLectures, bilanFin, TUILE_L, TUILE_H } from './lectureFine';

describe('plan de la lecture fine', () => {
  it('photo d\'iPhone en hauteur : 7 bandes de 3 tuiles en taille réelle', () => {
    const bandes = planFin(3024, 4032);
    expect(bandes.length).toBe(7);
    expect(bandes.every(b => b.length === 3)).toBe(true);
    for (const t of bandes.flat()) {
      expect(t.l).toBe(TUILE_L); expect(t.h).toBe(TUILE_H);
      expect(t.x + t.l).toBeLessThanOrEqual(3024); expect(t.y + t.h).toBeLessThanOrEqual(4032);
    }
    expect(bandes[0][2].x + TUILE_L).toBe(3024);
    expect(bandes[6][0].y + TUILE_H).toBe(4032);
  });
  it('les tuiles se recouvrent assez pour une étiquette prise de loin (500 points)', () => {
    const [b] = planFin(3024, 4032);
    expect(b[0].x + TUILE_L - b[1].x).toBeGreaterThanOrEqual(500);
    const bandes = planFin(3024, 4032);
    expect(bandes[0][0].y + TUILE_H - bandes[1][0].y).toBeGreaterThanOrEqual(250);
  });
  it('petite photo : rien à ajouter aux quarts', () => {
    expect(planFin(1200, 800)).toEqual([]);
    expect(planFin(0, 0)).toEqual([]);
  });
  it('photo couchée : plus de colonnes, moins de bandes', () => {
    const bandes = planFin(4032, 3024);
    expect(bandes[0].length).toBeGreaterThan(3);
    expect(bandes.length).toBeLessThan(7);
  });
});

const e = (libelle, prix, plus = {}) => ({ libelle, prix, marque: null, format: null, prix_unite: null, unite: null, code_barres: null, promo: null, certain: true, controle: 'impossible', ...plus });

describe('fusion des lectures d\'une même photo', () => {
  it('reconnaît la même étiquette, entière, coupée ou à une lettre près', () => {
    expect(memeEtiquette(e('BOULE BON AP SEIGLE', 2.31), e('Boule bon ap. seigle', 2.31))).toBe(true);
    expect(memeEtiquette(e('ILOTTANTES 4X100G', 2.16), e('ILES FLOTTANTES 4X100G', 2.16))).toBe(true);
    expect(memeEtiquette(e('8.6 B.BLD ORIGINAL 8', 1.5), e('8.6 B.BLO ORIGINAL 8', 1.5))).toBe(true);
  });
  it('ne confond pas deux produits', () => {
    expect(memeEtiquette(e('SIGGIS FRAMBOISE X2', 2.27), e('SIGGIS FRAMBOISE X2', 2.34))).toBe(false);
    expect(memeEtiquette(e('EXCELLENCE NOIR ORANGE', 2.63), e('TAB NOIR CARAMEL SALE', 2.63))).toBe(false);
    expect(memeEtiquette(e('CARAMEL CAFE 10 CAPSULES', 4.03), e('VANILLE CAFE 10 CAPSULES', 4.03))).toBe(false);
  });
  it('garde la lecture la plus complète et le nom entier', () => {
    const quart = e('BOULE BON AP SEIGLE', 2.31);
    const tuile = e('BOULE BON AP SEIGLE', 2.31, { marque: 'JACQUET', format: '0.5 Kg', prix_unite: 4.62, unite: 'kg', controle: 'ok' });
    const coupe = e('OULE BON AP SEIGLE', 2.31);
    const r = fusionnerEtiquettes([[quart], [tuile], [coupe]]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ libelle: 'BOULE BON AP SEIGLE', marque: 'JACQUET', prix_unite: 4.62, controle: 'ok' });
  });
  it('complète une lecture par l\'autre quand aucune n\'est vérifiée', () => {
    const r = fusionnerEtiquettes([[e('TARTINES CAMPAGNE', 1.77, { marque: 'LA BOULANGERE' })], [e('TARTINES CAMPAGNE', 1.77, { format: '0.45 Kg' })]]);
    expect(r[0]).toMatchObject({ marque: 'LA BOULANGERE', format: '0.45 Kg' });
  });
  it('additionne les appels et ignore ceux qui ont échoué', () => {
    const l = fusionnerLectures([
      { verdict: 'trop_loin', etiquettes_visibles: 12, etiquettes: [e('A PRODUIT UN', 1)], jetons_entree: 7000, jetons_sortie: 100, modele: 'm', essai_id: 'x' },
      { error: 'panne' },
      { verdict: 'ok', etiquettes_visibles: 3, etiquettes: [e('A PRODUIT UN', 1, { format: '100 g' }), e('B PRODUIT DEUX', 2)], jetons_entree: 5000, jetons_sortie: 80 },
    ]);
    expect(l).toMatchObject({ appels: 2, jetons_entree: 12000, jetons_sortie: 180, essai_id: 'x', etiquettes_visibles: 12 });
    expect(l.etiquettes).toHaveLength(2);
    expect(l.verdict).toBe('trop_loin'); // 2 lues sur 12 vues
  });
  it('rien de lu : le verdict des quarts', () => {
    expect(fusionnerLectures([{ verdict: 'pas_d_etiquette', etiquettes_visibles: 0, etiquettes: [] }, { verdict: 'pas_d_etiquette', etiquettes: [] }]).verdict).toBe('pas_d_etiquette');
  });
  it('compte les prix complets', () => {
    expect(bilanFin({ etiquettes: [e('A', 1, { controle: 'ok', format: '100 g', prix_unite: 10 }), e('B', 2, { format: '0.5 kg', format_deduit: true, prix_unite: 4 }), e('C', 3)] })).toEqual({ lus: 3, complets: 2, verifies: 1 });
  });
});
