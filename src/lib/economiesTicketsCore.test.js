import { describe, it, expect, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { economieDuTicket, phraseEcart, phraseCompares, associerAuxArchives, bilanEconomiesTickets } from './economiesTicketsCore';

describe('chantier 298 — économie d\'un ticket', () => {
  it('ne compte que les lignes qui ont un prix moyen ailleurs, quantité comprise', () => {
    const e = economieDuTicket([
      { libelle: 'LINGUINE', quantite: 2, prixPaye: 1.07, reference: 1.5 },
      { libelle: 'VITTEL', quantite: 1, prixPaye: 2.75, reference: 2.5 },
      { libelle: 'GAMBAS', quantite: 1, prixPaye: 6.99, reference: null },
    ], 25);
    expect(e).toMatchObject({ nbLignes: 25, nbComparees: 2, economie: 0.61 });
    expect(e.lignes.map(l => l.ecart)).toEqual([0.86, -0.25]);
  });
  it('rien de comparable : pas de montant (jamais un zéro inventé)', () => {
    expect(economieDuTicket([{ prixPaye: 2, reference: null }])).toMatchObject({ nbComparees: 0, economie: null });
    expect(economieDuTicket(null)).toMatchObject({ nbLignes: 0, nbComparees: 0, economie: null });
  });
  it('phrases', () => {
    expect(phraseEcart(0.88)).toBe('0,88 € de moins que la moyenne');
    expect(phraseEcart(-0.74)).toBe('0,74 € de plus que la moyenne');
    expect(phraseEcart(0)).toBe('au prix moyen');
    expect(phraseEcart(null)).toBe('');
    expect(phraseCompares({ nbComparees: 4, nbLignes: 25 })).toBe('4 produits comparés sur 25');
    expect(phraseCompares({ nbComparees: 1, nbLignes: 9 })).toBe('1 produit comparé sur 9');
    expect(phraseCompares({ nbComparees: 0, nbLignes: 13 })).toBe('Aucun produit comparable pour l\'instant');
  });
});

describe('chantier 298 — rattacher les tickets de la base à « Mes tickets »', () => {
  const eco = (n) => ({ nbLignes: n, nbComparees: 1, economie: 1, lignes: [] });
  it('même jour et même total', () => {
    const m = associerAuxArchives(
      [{ id: 'a1', date: '2026-12-18T10:00:00Z', total: 92.2 }, { id: 'a2', date: '2026-12-16T10:00:00Z', total: 41.88 }],
      [{ id: 't2', date: '2026-12-16', creeLe: '2026-12-16T15:41:00Z', total: 41.88, eco: eco(9) }, { id: 't1', date: '2026-12-18', creeLe: '2026-12-19T10:07:00Z', total: 92.2, eco: eco(25) }]);
    expect(m.get('a1').nbLignes).toBe(25);
    expect(m.get('a2').nbLignes).toBe(9);
  });
  it('archive datée du jour du scan : le jour de création du ticket compte aussi', () => {
    const m = associerAuxArchives([{ id: 'a1', date: '2026-12-19T10:07:00Z', total: 92.2 }], [{ id: 't1', date: '2026-12-18', creeLe: '2026-12-19T10:07:00Z', total: 92.2, eco: eco(25) }]);
    expect(m.get('a1').nbLignes).toBe(25);
  });
  it('totaux différents : rattaché seulement s\'il n\'y a qu\'un ticket et qu\'une ligne ce jour-là', () => {
    const t = [{ id: 't1', date: '2026-12-18', total: 90, eco: eco(25) }];
    expect(associerAuxArchives([{ id: 'a1', date: '2026-12-18', total: 92.2 }], t).get('a1').nbLignes).toBe(25);
    expect(associerAuxArchives([{ id: 'a1', date: '2026-12-18', total: 92.2 }, { id: 'a2', date: '2026-12-18', total: 10 }], t).size).toBe(0);
  });
  it('un ticket ne sert qu\'une fois', () => {
    const m = associerAuxArchives([{ id: 'a1', date: '2026-12-18', total: 5 }, { id: 'a2', date: '2026-12-18', total: 5 }], [{ id: 't1', date: '2026-12-18', total: 5, eco: eco(3) }]);
    expect(m.size).toBe(1);
  });
  it('bilan du haut de l\'écran', () => {
    const m = new Map([['a', { nbLignes: 25, nbComparees: 4, economie: 0.88 }], ['b', { nbLignes: 7, nbComparees: 1, economie: -0.74 }], ['c', { nbLignes: 13, nbComparees: 0, economie: null }]]);
    expect(bilanEconomiesTickets(m)).toEqual({ nbComparees: 5, nbLignes: 45, economie: 0.14 });
    expect(bilanEconomiesTickets(new Map())).toEqual({ nbComparees: 0, nbLignes: 0, economie: null });
  });
});
