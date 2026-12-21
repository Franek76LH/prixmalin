import { describe, it, expect } from 'vitest';
import { quantiteTotale, libelleMinimum, libellePreferences, fichesPourPreciser, optionsPreciser, MAX_MINIMUMS, referenceAvecMinimum, appliquerPreferences, offreAvecPreferences, notesPreference } from './preferencesLigne';
import { offreRameneeAuFormat } from './offreSansFormat';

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

describe('lot B — le comparateur respecte les préférences', () => {
  // Prix d'un magasin : marque, poids (kg), prix du paquet.
  const P = (id, marque, kg, prix, extra = {}) => ({ prix_id: id, variante_produit_id: 'v' + id, magasin_id: 'm1', nom_marque: marque, est_mdd: false, quantite_nette: kg, unite_quantite: 'kg', nombre_unites: 1, prix_total: prix, observe_le: '2026-12-10', quantite_fiable: true, ...extra });
  const ref = { libelleUnite: '€/kg', unite: 'kg', quantite: 0.14, libelle: '140 g' };
  const herta170 = P(1, 'Herta', 0.17, 2.55);      // 15,00 €/kg
  const herta255 = P(2, 'Herta', 0.255, 3.06);     // 12,00 €/kg
  const fleury140 = P(3, 'Fleury Michon', 0.14, 1.4); // 10,00 €/kg
  const fleury200 = P(4, 'Fleury Michon', 0.2, 2.2);  // 11,00 €/kg
  const mdd200 = P(5, 'Netto', 0.2, 1.8, { est_mdd: true }); // 9,00 €/kg
  const magasin = [herta170, herta255, fleury140, fleury200, mdd200];

  it('sans préférence : exactement comme avant', () => {
    const item = { quantite_min: null, unite_min: null, marque_preferee_nom: null };
    expect(appliquerPreferences(magasin, item).preference).toBeNull();
    expect(offreAvecPreferences(magasin, ref, item)).toEqual(offreRameneeAuFormat(magasin, ref));
    expect(offreAvecPreferences(magasin, ref, item).preference).toBeUndefined();
  });
  it('marque préférée présente : son offre la moins chère au kilo, et on signale une autre marque moins chère', () => {
    const o = offreAvecPreferences(magasin, ref, { marque_preferee_nom: 'herta' });
    expect(o.prix_id).toBe(2);
    expect(o.preference).toMatchObject({ marque: 'herta', marqueTrouvee: true, marqueAVerifier: false, minimum: null, minimumRespecte: null });
    expect(o.preference.autreMoinsChere).toMatchObject({ marque: 'une marque de magasin', libelleUnite: '€/kg' });
    expect(o.preference.autreMoinsChere.unitaire).toBeCloseTo(9);
  });
  it('marque préférée absente du magasin : la meilleure autre offre, jamais « manquant »', () => {
    const o = offreAvecPreferences([fleury140, fleury200], ref, { marque_preferee_nom: 'Herta' });
    expect(o.prix_id).toBe(3);
    expect(o.preference).toMatchObject({ marqueTrouvee: false, autreMoinsChere: null });
  });
  it('minimum : les paquets trop petits ne concourent plus, et on compare sur le minimum', () => {
    const item = { quantite_min: 0.2, unite_min: 'kg', marque_preferee_nom: null };
    const o = offreAvecPreferences(magasin, ref, item);
    expect(o.prix_id).toBe(5); // Netto 200 g, 9 €/kg ; Fleury 140 g (10 €/kg) est écarté
    expect(o.ramene.libelle).toBe('200 g');
    expect(o.prix_compare).toBeCloseTo(1.8);
    expect(o.preference).toMatchObject({ minimum: '200 g', minimumRespecte: true, marqueTrouvee: null });
  });
  it('minimum + marque : la marque parmi les paquets assez grands', () => {
    const o = offreAvecPreferences(magasin, ref, { quantite_min: 0.2, unite_min: 'kg', marque_preferee_nom: 'Herta' });
    expect(o.prix_id).toBe(2);
    expect(o.preference).toMatchObject({ marqueTrouvee: true, minimumRespecte: true });
    expect(o.preference.autreMoinsChere.unitaire).toBeCloseTo(9);
  });
  it('aucun paquet assez grand : on garde la meilleure offre et on le dit', () => {
    const o = offreAvecPreferences([herta170, fleury140], ref, { quantite_min: 0.5, unite_min: 'kg', marque_preferee_nom: 'Herta' });
    expect(o.prix_id).toBe(1);
    expect(o.preference).toMatchObject({ minimumRespecte: false, marqueTrouvee: true });
  });
  it('référence : jamais plus petite que le minimum, inchangée sinon', () => {
    expect(referenceAvecMinimum(ref, { quantite_min: 0.2, unite_min: 'kg' })).toMatchObject({ quantite: 0.2, libelle: '200 g' });
    expect(referenceAvecMinimum(ref, { quantite_min: 0.1, unite_min: 'kg' })).toBe(ref);
    expect(referenceAvecMinimum(ref, { quantite_min: 1, unite_min: 'l' })).toBe(ref);
    expect(referenceAvecMinimum(null, { quantite_min: 1, unite_min: 'kg' })).toBeNull();
    expect(referenceAvecMinimum(ref, {})).toBe(ref);
  });
  it('une offre à quantité inventée ne prend jamais la place d\'un prix sûr, même de la marque préférée (Leclerc, 21/12)', () => {
    const hertaDouteux = P(8, 'Herta', 1, 2.7, { quantite_fiable: false });
    const foue = P(9, 'Le Foué', 0.24, 4.9);
    const o = offreAvecPreferences([hertaDouteux, foue], ref, { marque_preferee_nom: 'Herta', quantite_min: 0.17, unite_min: 'kg' });
    expect(o.prix_id).toBe(9);
    expect(o.preference).toMatchObject({ marqueTrouvee: false, marqueAVerifier: true, minimumRespecte: true });
    expect(notesPreference(o)).toEqual(['Herta : prix à vérifier ici — Le Foué, la meilleure autre offre']);
    // S'il n'y a QUE des prix à vérifier, on les garde (règle du chantier 104).
    const seul = offreAvecPreferences([hertaDouteux], ref, { marque_preferee_nom: 'Herta' });
    expect(seul.prix_id).toBe(8);
    expect(seul.preference).toMatchObject({ marqueTrouvee: true, marqueAVerifier: false });
  });
  it('magasin vide', () => {
    expect(offreAvecPreferences([], ref, { marque_preferee_nom: 'Herta' })).toBeNull();
  });
  it('phrases pour l\'écran', () => {
    expect(notesPreference(offreAvecPreferences(magasin, ref, { marque_preferee_nom: 'Herta' }))).toEqual(['Herta, ta marque', '💡 une marque de magasin est moins cher : 9,00 €/kg']);
    expect(notesPreference(offreAvecPreferences([fleury140], ref, { marque_preferee_nom: 'Herta' }))).toEqual(['Pas de Herta ici — Fleury Michon, la meilleure autre offre']);
    expect(notesPreference(offreAvecPreferences([herta170], ref, { quantite_min: 0.5, unite_min: 'kg' }))).toEqual(["rien d'au moins 500 g ici"]);
    expect(notesPreference(offreRameneeAuFormat(magasin, ref))).toEqual([]);
    expect(notesPreference(null)).toEqual([]);
  });
});
