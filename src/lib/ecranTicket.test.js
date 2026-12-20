import { describe, it, expect } from 'vitest';
import { rangerLignesTicket, propositionFiable, avancementTicket } from './ecranTicket';

const reconnue = (id, t) => ({ id, libelle_ticket: t, statut_validation_produit: 'valide', produit_id: 'p' });
const suggeree = (id, t) => ({ id, libelle_ticket: t, statut_validation_produit: 'non_valide', produit_suggere_ia_id: 's' });
const inconnue = (id, t) => ({ id, libelle_ticket: t, statut_validation_produit: 'non_valide' });

describe('écran d\'un ticket — à faire / déjà fait', () => {
  const lignes = [reconnue('a', 'VITTEL 6X1.5L'), suggeree('b', 'PEPSI MAX 4X1,5L FORMAT FAM.'), reconnue('c', 'KNACKI'), inconnue('d', 'MISE EN BOUCHE BUTTERNUT CHORIZ')];
  it('deux groupes, chacun dans l\'ordre du ticket', () => {
    const r = rangerLignesTicket(lignes);
    expect(r.aFaire.map(l => l.id)).toEqual(['b', 'd']);
    expect(r.faites.map(l => l.id)).toEqual(['a', 'c']);
    expect(rangerLignesTicket(null)).toEqual({ aFaire: [], faites: [] });
  });
  it('avancement', () => {
    expect(avancementTicket(lignes)).toEqual({ faits: 2, total: 4, pourcent: 50 });
    expect(avancementTicket([])).toEqual({ faits: 0, total: 0, pourcent: 0 });
  });
});

describe('proposition « Est-ce bien … ? » : seulement si elle ressemble au texte imprimé', () => {
  it('les deux propositions du ticket de François (20/12) ne sont plus montrées avec un « Oui »', () => {
    expect(propositionFiable(suggeree('g', 'GAP EXTRA JBN FRO 500G LUSTUCRU'), { nom_reference: 'Jambon cuit' })).toBe(false);
    expect(propositionFiable(suggeree('p', 'PEPSI MAX 4X1,5L FORMAT FAM.'), { nom_reference: 'Cola' })).toBe(false);
  });
  it('une proposition qui ressemble reste proposée', () => {
    expect(propositionFiable(suggeree('l', 'LAIT DELISSE 1/2 ECREME 6L BT'), { nom_reference: 'Lait demi-écrémé' })).toBe(true);
    expect(propositionFiable(suggeree('k', 'PEPSI MAX PET 1.5L'), { nom_reference: 'Cola' }, { marques: { nom: 'Pepsi' } })).toBe(true); // la marque suffit
  });
  it('rien à comparer : pas de « Oui »', () => {
    expect(propositionFiable(suggeree('x', ''), { nom_reference: 'Cola' })).toBe(false);
    expect(propositionFiable(suggeree('x', 'COLA'), null)).toBe(false);
    expect(propositionFiable(inconnue('x', 'COLA'), { nom_reference: 'Cola' })).toBe(false);
  });
});
