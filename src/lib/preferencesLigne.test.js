import { describe, it, expect } from 'vitest';
import { quantiteTotale, libelleMinimum, libellePreferences, fichesPourPreciser, optionsPreciser, MAX_MINIMUMS } from './preferencesLigne';

describe('quantiteTotale', () => {
  it('ramène à kg, l ou pièce, lots compris', () => {
    expect(quantiteTotale({ quantite_nette: 0.255, unite_quantite: 'kg', nombre_unites: 1 })).toEqual({ quantite: 0.255, unite: 'kg' });
    expect(quantiteTotale({ quantite_nette: 250, unite_quantite: 'g' })).toEqual({ quantite: 0.25, unite: 'kg' });
    expect(quantiteTotale({ quantite_nette: 33, unite_quantite: 'cl', nombre_unites: 6 })).toEqual({ quantite: 1.98, unite: 'l' });
    expect(quantiteTotale({ quantite_nette: 1, unite_quantite: 'pièce', nombre_unites: 4 })).toEqual({ quantite: 4, unite: 'pièce' });
  });
  it('rien si la quantité ou l\'unité manque', () => {
    expect(quantiteTotale({ quantite_nette: null, unite_quantite: 'kg' })).toBeNull();
    expect(quantiteTotale({ quantite_nette: 2, unite_quantite: 'sachet' })).toBeNull();
    expect(quantiteTotale(null)).toBeNull();
  });
});

describe('libellés', () => {
  it('minimum lisible', () => {
    expect(libelleMinimum(0.2, 'kg')).toBe('200 g');
    expect(libelleMinimum(1.5, 'l')).toBe('1,5 L');
    expect(libelleMinimum(4, 'pièce')).toBe('4 pièces');
    expect(libelleMinimum(null, 'kg')).toBeNull();
    expect(libelleMinimum(0.2, null)).toBeNull();
  });
  it('préférences de la ligne', () => {
    expect(libellePreferences({ marque_preferee_nom: 'Herta', quantite_min: 0.2, unite_min: 'kg' })).toBe('plutôt Herta · au moins 200 g');
    expect(libellePreferences({ marque_preferee_nom: 'Herta' })).toBe('plutôt Herta');
    expect(libellePreferences({ quantite_min: 0.2, unite_min: 'kg' })).toBe('au moins 200 g');
    expect(libellePreferences({})).toBe('');
  });
});

describe('fichesPourPreciser', () => {
  const trouvees = [
    { produit_id: 'a', nom_reference: 'Jambon cuit' }, { produit_id: 'b', nom_reference: 'Jambon cru' },
    { produit_id: 'c', nom_reference: 'Cappelletti jambon' }, { produit_id: 'd', nom_reference: 'Jambonneau en conserve' },
    { produit_id: 'e', nom_reference: "Jambon cuit à l'étouffée" },
  ];
  it('garde les fiches dont le nom commence par le besoin', () => {
    expect(fichesPourPreciser('Jambon', trouvees).map(f => f.produit_id)).toEqual(['a', 'b', 'e']);
  });
  it('la fiche actuelle en tête, sans doublon', () => {
    expect(fichesPourPreciser("Jambon cuit à l'étouffée", trouvees, { produit_id: 'e', produit_nom: "Jambon cuit à l'étouffée" }).map(f => f.produit_id)).toEqual(['e', 'a', 'b']);
  });
  it('rien de trouvé : seulement la fiche actuelle, ou rien', () => {
    expect(fichesPourPreciser('Sopalin', [])).toEqual([]);
    expect(fichesPourPreciser('Sopalin', null, { produit_id: 'z', produit_nom: 'Essuie-tout' })).toEqual([{ produit_id: 'z', produit_nom: 'Essuie-tout' }]);
  });
});

describe('optionsPreciser', () => {
  const V = (id, p, marque, mdd, kg) => ({ id, produit_id: p, quantite_nette: kg, unite_quantite: 'kg', nombre_unites: 1, marques: marque ? { id: 'm-' + marque, nom: marque, est_mdd: mdd } : null });
  const variantes = [V(1, 'e', 'Herta', false, 0.17), V(2, 'e', 'Herta', false, 0.255), V(3, 'a', 'Fleury Michon', false, 0.14), V(4, 'a', 'Netto', true, 0.2), V(5, 'a', null, false, 1)];
  it('marques nationales seulement, déjà achetées d\'abord', () => {
    const o = optionsPreciser(variantes, { marquesAchetees: ['herta'] });
    expect(o.marques.map(m => m.nom)).toEqual(['Herta', 'Fleury Michon']);
    expect(o.marques[0].dejaAchetee).toBe(true);
  });
  it('minimums triés, sans doublon', () => {
    expect(optionsPreciser(variantes).minimums.map(m => m.libelle)).toEqual(['140 g', '170 g', '200 g', '255 g', '1 kg']);
  });
  it('la marque se choisit AVANT la variante : toutes les marques restent proposées', () => {
    const o = optionsPreciser(variantes, { produitChoisi: 'a' });
    expect(o.marques.map(m => m.nom)).toEqual(['Fleury Michon', 'Herta']);
    expect(o.fichesDeLaMarque).toBeNull();
  });
  it('la marque choisie dit dans quelles variantes elle existe', () => {
    const o = optionsPreciser(variantes, { marqueChoisie: 'm-Herta' });
    expect([...o.fichesDeLaMarque]).toEqual(['e']);
    expect(o.minimums.map(m => m.libelle)).toEqual(['170 g', '255 g']);
  });
  it('minimums de la variante choisie ; repli si la marque n\'y existe pas', () => {
    expect(optionsPreciser(variantes, { produitChoisi: 'e' }).minimums.map(m => m.libelle)).toEqual(['170 g', '255 g']);
    // « Jambon cuit » n'existe pas chez Herta : on propose les formats Herta (vu en vrai le 21/12).
    expect(optionsPreciser(variantes, { produitChoisi: 'a', marqueChoisie: 'm-Herta' }).minimums.map(m => m.libelle)).toEqual(['170 g', '255 g']);
    // « 1 pièce » n'est jamais proposé comme minimum.
    const piece = { id: 9, produit_id: 'z', quantite_nette: 1, unite_quantite: 'pièce', nombre_unites: 1, marques: null };
    expect(optionsPreciser([piece], { produitChoisi: 'z' }).minimums).toEqual([]);
    expect(optionsPreciser([piece, ...variantes], { produitChoisi: 'z' }).minimums.map(m => m.libelle)).toEqual(['140 g', '170 g', '200 g', '255 g', '1 kg']);
  });
  it('plafonne le nombre de minimums et garde les extrêmes', () => {
    const beaucoup = Array.from({ length: 20 }, (_, i) => V(i, 'a', 'X', false, 0.1 + i * 0.05));
    const m = optionsPreciser(beaucoup).minimums;
    expect(m).toHaveLength(MAX_MINIMUMS);
    expect(m[0].libelle).toBe('100 g');
    expect(m[m.length - 1].quantite).toBeCloseTo(1.05);
  });
  it('rien à proposer', () => {
    expect(optionsPreciser(null)).toEqual({ marques: [], fichesDeLaMarque: null, minimums: [] });
  });
});
