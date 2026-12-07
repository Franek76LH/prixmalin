import { describe, it, expect } from 'vitest';
import { choisirOffreSansFormat, plusRecentParFormat } from './offreSansFormat';

const prix = (id, variante, prixTotal, q, unite, date, extra = {}) => ({
  prix_id: id, variante_produit_id: variante, prix_total: prixTotal, quantite_nette: q, unite_quantite: unite,
  nombre_unites: 1, observe_le: date, quantite_fiable: true, ...extra,
});

describe('chantier 263 — offre retenue pour un article « tous formats »', () => {
  // Cas réel du 07/12 : pain de mie chez Netto.
  const netto = [
    prix('a', 'netto-550', 1.19, 0.55, 'kg', '2026-12-03'),
    prix('b', 'netto-550', 1.16, 0.55, 'kg', '2026-11-09'),
    prix('c', 'sans-poids', 1.14, 1, 'pièce', '2026-05-31'),
  ];

  it('le pain Netto 550 g du 03/12 gagne : pas de vieux prix « à la pièce », pas l\'ancien relevé', () => {
    expect(choisirOffreSansFormat(netto).prix_id).toBe('a');
  });

  it('relevé le plus récent par format', () => {
    expect(plusRecentParFormat(netto).map(p => p.prix_id).sort()).toEqual(['a', 'c']);
  });

  it('seulement des prix à la pièce : la pièce la moins chère', () => {
    const oeufs = [prix('x', 'v6', 2.4, 6, 'pièce', '2026-12-01'), prix('y', 'v12', 4.2, 12, 'pièce', '2026-12-01')];
    expect(choisirOffreSansFormat(oeufs).prix_id).toBe('y');
  });

  it('formats au kilo : le moins cher au kilo (même si son paquet coûte plus)', () => {
    const l = [prix('p', 'v200', 1.64, 0.2, 'kg', '2026-12-01'), prix('q', 'v1kg', 7.0, 1, 'kg', '2026-12-01')];
    expect(choisirOffreSansFormat(l).prix_id).toBe('q');
  });

  it('une quantité inventée ne passe pas devant une quantité sûre ; rien de calculable -> paquet le moins cher', () => {
    const l = [prix('s', 'v1', 2, 0.5, 'kg', '2026-12-01'), prix('t', 'v2', 1, 1, 'kg', '2026-12-01', { quantite_fiable: false })];
    expect(choisirOffreSansFormat(l).prix_id).toBe('s');
    const sansFormat = [prix('u', null, 2.5, null, null, '2026-12-01'), prix('w', null, 1.9, null, null, '2026-11-01')];
    expect(choisirOffreSansFormat(sansFormat).prix_id).toBe('w');
    expect(choisirOffreSansFormat([])).toBeNull();
  });
});

import { formatDeReference, offreRameneeAuFormat, quantiteBase, libelleQuantite } from './offreSansFormat';

describe('chantier 264 — total « tous formats » ramené au format le plus courant', () => {
  const p = (id, mag, variante, prixTotal, q, unite, n = 1, date = '2026-12-01') => ({
    prix_id: id, magasin_id: mag, variante_produit_id: variante, prix_total: prixTotal,
    quantite_nette: q, unite_quantite: unite, nombre_unites: n, observe_le: date, quantite_fiable: true,
  });
  // Cola : la bouteille 1,5 L est vendue dans 2 magasins, le pack 6 × 1,5 L dans 1.
  const cola = [
    p('a', 'leclerc', 'pack6', 6.0, 1.5, 'L', 6),
    p('b', 'carrefour', 'bout', 1.6, 1.5, 'L'),
    p('c', 'lidl', 'bout', 1.5, 1.5, 'L'),
  ];

  it('le format de référence est celui vendu dans le plus de magasins', () => {
    expect(formatDeReference(cola)).toMatchObject({ libelleUnite: '€/L', unite: 'L', quantite: 1.5, libelle: '1,5 L' });
  });

  it('le pack gagne enfin : ramené à 1,5 L il vaut 1,00 € (contre 1,60 € et 1,50 €)', () => {
    const ref = formatDeReference(cola);
    const leclerc = offreRameneeAuFormat(cola.filter(x => x.magasin_id === 'leclerc'), ref);
    expect(leclerc).toMatchObject({ prix_id: 'a', prix_total: 6.0, prix_compare: 1.0 });
    expect(leclerc.ramene).toMatchObject({ libelle: '1,5 L', libelleUnite: '€/L' });
    expect(offreRameneeAuFormat(cola.filter(x => x.magasin_id === 'carrefour'), ref).prix_compare).toBe(1.6);
  });

  it('pain de mie : un magasin qui n\'a qu\'un prix « à la pièce » n\'est pas comparé au kilo', () => {
    const pain = [
      p('n', 'netto', 'netto550', 1.19, 0.55, 'kg', 1, '2026-12-03'),
      p('h', 'vival', 'harrys600', 3.98, 0.6, 'kg', 1, '2026-11-26'),
      p('l', 'leclerc', 'piece', 2.26, 1, 'pièce', 1, '2026-07-08'),
    ];
    const ref = formatDeReference(pain);
    expect(ref.libelleUnite).toBe('€/kg');
    expect(ref.quantite).toBe(0.55); // égalité de magasins et de relevés : le plus petit format
    expect(offreRameneeAuFormat(pain.filter(x => x.magasin_id === 'leclerc'), ref)).toBeNull();
    expect(offreRameneeAuFormat(pain.filter(x => x.magasin_id === 'vival'), ref).prix_compare).toBeCloseTo(3.65, 2);
  });

  it('sans aucune quantité mesurable : pas de référence, offre choisie comme avant', () => {
    const l = [p('x', 'm', null, 2.5, null, null)];
    expect(formatDeReference(l)).toBeNull();
    expect(offreRameneeAuFormat(l, null)).toMatchObject({ prix_id: 'x' });
  });

  it('outils', () => {
    expect(quantiteBase({ quantite_nette: 33, unite_quantite: 'cl', nombre_unites: 6 })).toBeCloseTo(1.98);
    expect(libelleQuantite(0.25, 'kg')).toBe('250 g');
    expect(libelleQuantite(0.33, 'L')).toBe('33 cl');
    expect(libelleQuantite(6, 'pièce')).toBe('6 pièces');
  });
});
