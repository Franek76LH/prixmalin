import { describe, it, expect } from 'vitest';
import { peseesDeLecture, associerPesees, peseesAEnregistrer } from './articlesPesesTicket';
import { texteDeLecture } from './lectureTicketConservee';
import { proposerEtiquette } from './etiquettePoids';

// Ticket Intermarché Aix du 08/11 : banane vrac pesée, rumsteck pesé.
const LECTURE = { products: [
  { libelle_ticket: 'BANANE VRAC', total: 0.55, poids_kg: 0.276, prix_kg: 1.99 },
  { libelle_ticket: 'V.BOVINE 1 X RUMSTEC', total: 15.07, poids_kg: 0.458, prix_kg: 32.9 },
  { libelle_ticket: 'CHOU FLEUR PIECE', total: 2.79 },
  { libelle_ticket: 'BANANE VRAC', total: 0.6, poids_kg: '0,301', prix_kg: '1,99' },
] };

describe('chantier 260 — poids et prix au kilo imprimés sur le ticket', () => {
  it('pesées de la lecture : seulement les articles qui ont les deux chiffres', () => {
    expect(peseesDeLecture(LECTURE)).toEqual([
      { libelle: 'BANANE VRAC', poids_kg: 0.276, prix_kg: 1.99 },
      { libelle: 'V.BOVINE 1 X RUMSTEC', poids_kg: 0.458, prix_kg: 32.9 },
      { libelle: 'BANANE VRAC', poids_kg: 0.301, prix_kg: 1.99 },
    ]);
    expect(peseesDeLecture(null)).toEqual([]);
  });
  it('association aux lignes par texte de caisse, chaque pesée une seule fois, dans l\'ordre', () => {
    const lignes = [
      { id: 'l1', libelle_ticket: 'banane  vrac', produit_id: 'p-ban' },
      { id: 'l2', libelle_ticket: 'CHOU FLEUR PIECE', produit_id: 'p-chou' },
      { id: 'l3', libelle_ticket: 'BANANE VRAC', produit_id: null },
      { id: 'l4', libelle_ticket: 'BANANE VRAC', produit_id: 'p-ban' },
    ];
    const m = associerPesees(peseesDeLecture(LECTURE), lignes);
    expect(m.get('l1')).toEqual({ poids_kg: 0.276, prix_kg: 1.99 });
    expect(m.get('l3')).toEqual({ poids_kg: 0.301, prix_kg: 1.99 });
    expect(m.has('l2')).toBe(false);
    expect(m.has('l4')).toBe(false);
    // seules les lignes reconnues partent tout de suite en base
    expect(peseesAEnregistrer(m, lignes)).toEqual([{ ligneId: 'l1', produitId: 'p-ban', poids_kg: 0.276, prix_kg: 1.99 }]);
  });
  it('la lecture conservée garde poids et prix au kilo', () => {
    expect(JSON.parse(texteDeLecture(LECTURE)).products[0]).toMatchObject({ poids_kg: 0.276, prix_kg: 1.99 });
  });
  it('ligne inconnue avec une pesée lue sur le ticket : bouton « ⚖️ Prix au kilo » proposé', () => {
    const l = { id: 'l3', libelle_ticket: 'BANANE', prix_unitaire: 0.6, quantite: 1 };
    expect(proposerEtiquette(l)).toBe(false);
    expect(proposerEtiquette(l, null, null, { poids_kg: 0.301, prix_kg: 1.99 })).toBe(true);
  });
});
