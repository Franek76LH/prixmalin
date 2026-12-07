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
