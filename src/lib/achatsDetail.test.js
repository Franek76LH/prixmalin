import { describe, it, expect } from 'vitest';
import { resumerAchats, achatsPourBesoin, libelleDernierAchat, estFormatAuKilo, libellePoids, lignesPesees } from './achatsDetail';

const variantes = [
  { id: 'v-et', produit_id: 'p-et', quantite_nette: 0.255, unite_quantite: 'kg', nombre_unites: 1, marques: { nom: 'Herta', est_mdd: false }, produits: { nom_reference: "Jambon cuit à l'étouffée" } },
  { id: 'v-sel', produit_id: 'p-sel', quantite_nette: 0.21, unite_quantite: 'kg', nombre_unites: 1, marques: { nom: 'Herta', est_mdd: false }, produits: { nom_reference: 'Jambon cuit -25 % de sel' } },
  { id: 'v-gn', produit_id: 'p-gn', quantite_nette: 0.5, unite_quantite: 'kg', nombre_unites: 1, marques: { nom: 'Lustucru', est_mdd: false }, produits: { nom_reference: 'Gnocchi à poêler jambon fromage' } },
  { id: 'v-em', produit_id: 'p-em', quantite_nette: 0.2, unite_quantite: 'kg', nombre_unites: 1, marques: { nom: 'Netto', est_mdd: true }, produits: { nom_reference: 'Emmental râpé' } },
];
const ligne = (v, p, date, magasin, prix, extra = {}) => ({ produit_id: p, variante_produit_id: v, prix_unitaire: prix, montant_net: prix, quantite: 1, tickets: { date_ticket: date, magasins: { nom: magasin } }, ...extra });
const lignes = [
  ligne('v-et', 'p-et', '2026-11-20', 'UTILE', 2.77),
  ligne('v-sel', 'p-sel', '2026-12-16', 'Carrefour', 2.69),
  ligne('v-et', 'p-et', '2026-10-02', 'Leclerc', 2.6),
  ligne('v-gn', 'p-gn', '2026-12-18', 'Leclerc', 2.98),
  ligne('v-em', 'p-em', '2026-12-01', 'Netto', 1.35),
  ligne(null, 'p-jc', '2026-12-07', 'Carrefour', 4.46),
  ligne('v-inconnue', 'p-x', '2026-12-19', 'Lidl', 1),
];

describe('resumerAchats', () => {
  const achats = resumerAchats(lignes, variantes);
  it('un achat par format, le plus récent en premier', () => {
    expect(achats.map(a => a.variante_id)).toEqual(['v-gn', 'v-sel', 'v-em', 'v-et']);
  });
  it('garde le dernier magasin, la dernière date, le dernier prix, et compte', () => {
    const et = achats.find(a => a.variante_id === 'v-et');
    expect(et).toMatchObject({ marque: 'Herta', produit_nom: "Jambon cuit à l'étouffée", date: '2026-11-20', magasin: 'UTILE', prix: 2.77, nb: 2, est_mdd: false });
    expect(et.format).toContain('255');
  });
  it('ignore les lignes sans format connu', () => {
    expect(achats.some(a => a.produit_id === 'p-jc' || a.produit_id === 'p-x')).toBe(false);
  });
  it('prix déduit du montant quand le prix unitaire manque', () => {
    const r = resumerAchats([ligne('v-et', 'p-et', '2026-11-20', 'UTILE', null, { montant_net: 5.54, quantite: 2 })], variantes);
    expect(r[0].prix).toBeCloseTo(2.77);
  });
  it('entrées vides', () => {
    expect(resumerAchats(null, null)).toEqual([]);
  });
});

describe('achatsPourBesoin', () => {
  const achats = resumerAchats(lignes, variantes);
  it('le nom du produit commence par le besoin', () => {
    expect(achatsPourBesoin('Jambon', achats).map(a => a.variante_id)).toEqual(['v-sel', 'v-et']);
    expect(achatsPourBesoin('jambons cuits', achats).map(a => a.variante_id)).toEqual(['v-sel', 'v-et']);
  });
  it('une fiche proposée par Ma liste compte aussi', () => {
    expect(achatsPourBesoin('fromage râpé', achats)).toEqual([]);
    expect(achatsPourBesoin('fromage râpé', achats, [{ produit_id: 'p-em' }]).map(a => a.variante_id)).toEqual(['v-em']);
  });
  it('trois au plus, rien pour un besoin vide', () => {
    const beaucoup = Array.from({ length: 6 }, (_, i) => ({ variante_id: 'v' + i, produit_id: 'p' + i, produit_nom: 'Jambon cuit ' + i, date: '2026-12-0' + (i + 1) }));
    expect(achatsPourBesoin('jambon', beaucoup)).toHaveLength(3);
    expect(achatsPourBesoin('', achats)).toEqual([]);
  });
});

describe('libelleDernierAchat', () => {
  it('magasin, date, prix', () => {
    expect(libelleDernierAchat({ magasin: 'UTILE', date: '2026-11-20', prix: 2.77 })).toBe('UTILE · 20/11 · 2,77 €');
    expect(libelleDernierAchat({ magasin: null, date: null, prix: null })).toBe('');
    expect(libelleDernierAchat({ magasin: 'Leclerc', date: '2026-12-18T10:00:00Z', prix: 0 })).toBe('Leclerc · 18/12');
  });
});

describe('chantier 315 — produit pesé : « au poids », pas « 1 kg »', () => {
  const langoustine = { id: 'v1', produit_id: 'p1', marque_id: null, quantite_nette: 1, unite_quantite: 'kg', nombre_unites: 1, marques: null, produits: { nom_reference: 'Langoustine cuite' } };
  const nutella = { id: 'v2', produit_id: 'p2', marque_id: 'm', quantite_nette: 1, unite_quantite: 'kg', nombre_unites: 1, marques: { nom: 'Nutella' }, produits: { nom_reference: 'Pâte à tartiner' } };
  it('1 kg sans marque = prix au kilo ; 1 kg avec marque = vrai paquet', () => {
    expect(estFormatAuKilo(langoustine)).toBe(true);
    expect(estFormatAuKilo(nutella)).toBe(false);
    expect(estFormatAuKilo({ ...langoustine, quantite_nette: 0.5 })).toBe(false);
    expect(estFormatAuKilo(null)).toBe(false);
  });
  it('les langoustines de François : « au poids … 4,39 € payés »', () => {
    const [a] = resumerAchats([{ variante_produit_id: 'v1', quantite: 1, montant_net: 4.39, prix_unitaire: 4.39, tickets: { date_ticket: '2026-12-31', magasins: { nom: 'Carrefour' } } }], [langoustine]);
    expect(a.format).toBe('au poids');
    expect(libelleDernierAchat(a)).toBe('Carrefour · 31/12 · 4,39 € payés');
  });
  it('un vrai paquet d\'un kilo ne change pas', () => {
    const [a] = resumerAchats([{ variante_produit_id: 'v2', quantite: 1, montant_net: 7.49, prix_unitaire: 7.49, tickets: { date_ticket: '2026-12-31', magasins: { nom: 'Carrefour' } } }], [nutella]);
    expect(a.format).not.toBe('au poids');
    expect(libelleDernierAchat(a)).toBe('Carrefour · 31/12 · 7,49 €');
  });
});

describe('chantier 316 — le poids acheté sur la carte', () => {
  const langoustine = { id: 'v1', produit_id: 'p1', marque_id: null, quantite_nette: 1, unite_quantite: 'kg', nombre_unites: 1, marques: null, produits: { nom_reference: 'Langoustine cuite' } };
  const ligne = { id: 'l1', variante_produit_id: 'v1', quantite: 1, montant_net: 4.39, prix_unitaire: 4.39, tickets: { date_ticket: '2026-12-31', magasins: { nom: 'Carrefour' } } };
  it('grammes sous le kilo, kilos au-dessus, rien si inconnu', () => {
    expect(libellePoids(0.276)).toBe('276 g');
    expect(libellePoids('1.250')).toBe('1,25 kg');
    expect(libellePoids(2)).toBe('2 kg');
    expect(libellePoids(null)).toBeNull();
    expect(libellePoids(0)).toBeNull();
  });
  it('seules les lignes de produits pesés sont à lire', () => {
    expect(lignesPesees([ligne, { id: 'l2', variante_produit_id: 'autre' }, { variante_produit_id: 'v1' }], [langoustine])).toEqual(['l1']);
  });
  it('avec le poids : « 276 g … 4,39 € payés » ; sans : « au poids »', () => {
    const [a] = resumerAchats([ligne], [langoustine], new Map([['l1', '0.276']]));
    expect(a.format).toBe('276 g');
    expect(libelleDernierAchat(a)).toBe('Carrefour · 31/12 · 4,39 € payés');
    expect(resumerAchats([ligne], [langoustine])[0].format).toBe('au poids');
  });
  it('deux achats : le poids du plus récent', () => {
    const ancien = { ...ligne, id: 'l0', montant_net: 6, tickets: { date_ticket: '2026-12-01', magasins: { nom: 'Leclerc' } } };
    const [a] = resumerAchats([ancien, ligne], [langoustine], new Map([['l1', 0.276], ['l0', 0.4]]));
    expect(a.format).toBe('276 g');
    expect(a.nb).toBe(2);
  });
});
