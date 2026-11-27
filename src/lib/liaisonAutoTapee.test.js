import { describe, it, expect } from 'vitest';
import { liaisonsAutomatiques, lireRefus, ajouterRefus, cleTexte } from './liaisonAutoTapee';

const exacte = (id, nom) => ({ produit_id: id, produit_nom: nom, exacte: true });

function stockageMemoire() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

describe('liaisonsAutomatiques (chantier 231)', () => {
  it('relie un mot tapé qui correspond exactement à une seule fiche', () => {
    const items = [{ id: 'a', product: 'Échalote' }];
    const r = liaisonsAutomatiques(items, { a: [exacte('p1', 'Échalote')] });
    expect(r).toEqual([{ item: items[0], proposition: exacte('p1', 'Échalote') }]);
  });

  it('ne relie pas une simple proposition (« Tu veux dire »)', () => {
    const items = [{ id: 'a', product: 'fromage rapé' }];
    const r = liaisonsAutomatiques(items, { a: [{ produit_id: 'p1', produit_nom: 'Emmental râpé' }] });
    expect(r).toEqual([]);
  });

  it('ne relie pas quand il y a plusieurs propositions', () => {
    const items = [{ id: 'a', product: 'chips' }];
    const r = liaisonsAutomatiques(items, { a: [exacte('p1', 'Chips nature'), exacte('p2', 'Chips tuiles')] });
    expect(r).toEqual([]);
  });

  it('ignore une ligne déjà reliée, cochée, déjà tentée ou refusée', () => {
    const items = [
      { id: 'a', product: 'Échalote', produit_id: 'p1' },
      { id: 'b', product: 'Échalote', checked: true },
      { id: 'c', product: 'Échalote' },
      { id: 'd', product: 'Échalote' },
    ];
    const parLigne = { a: [exacte('p1', 'Échalote')], b: [exacte('p1', 'Échalote')], c: [exacte('p1', 'Échalote')], d: [exacte('p1', 'Échalote')] };
    expect(liaisonsAutomatiques(items, parLigne, new Set(['c']), new Set())).toEqual([{ item: items[3], proposition: parLigne.d[0] }]);
    expect(liaisonsAutomatiques(items, parLigne, new Set(['c']), new Set([cleTexte('echalotes')]))).toEqual([]);
  });

  it('liste de refus : ajout, relecture, et jamais de plantage', () => {
    const s = stockageMemoire();
    expect(lireRefus(s).size).toBe(0);
    ajouterRefus('Échalote', s);
    expect(lireRefus(s).has(cleTexte('echalote'))).toBe(true);
    const casse = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(lireRefus(casse).size).toBe(0);
    expect(() => ajouterRefus('Échalote', casse)).not.toThrow();
    s.setItem('prixmalin_liaisonAutoRefusee_v1', 'pas du json');
    expect(lireRefus(s).size).toBe(0);
  });
});
