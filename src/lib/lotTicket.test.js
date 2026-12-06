import { describe, it, expect } from 'vitest';
import { lireLotTicket, lotPourVariante, enUniteDeBase } from './lotTicket';

describe('chantier 254 — lot lu sur le ticket', () => {
  it('cas réels du 06/12 (Carrefour, code de rayon « 4* » en tête)', () => {
    expect(lireLotTicket('4*3X400G POLPA FINE')).toEqual({ n: 3, quantite: 400, unite: 'g' });
    expect(lireLotTicket('4*3X20CL CREME UHT 3')).toEqual({ n: 3, quantite: 20, unite: 'cl' });
  });
  it('pas de lot : format simple, code de rayon seul, « 6 EAU », nombre d\'articles hors bornes', () => {
    expect(lireLotTicket('4*400G LASAGNE RAPI')).toBeNull();
    expect(lireLotTicket('4*6 EAU PETIL.CRIST')).toBeNull();
    expect(lireLotTicket('4*1KG HACHE VRAC 15%')).toBeNull();
    expect(lireLotTicket('1X400G TRUC')).toBeNull();
    expect(lireLotTicket('')).toBeNull();
  });
  it('autres écritures : 6 x 1,5L, 2×33CL, 4X4X125G', () => {
    expect(lireLotTicket('4*4X125G YAOURT NAT')).toEqual({ n: 4, quantite: 125, unite: 'g' });
    // Prudence : « 4X125G » en tête se confond avec le code de rayon « 4* » lu « 4X » ;
    // on ne devine pas de lot (comportement d'avant : rangé sur le produit scanné).
    expect(lireLotTicket('4X125G YAOURT NAT')).toBeNull();
    expect(lireLotTicket('EAU 6 x 1,5L')).toEqual({ n: 6, quantite: 1.5, unite: 'l' });
    expect(lireLotTicket('COLA 2×33CL')).toEqual({ n: 2, quantite: 33, unite: 'cl' });
  });
  it('unités ramenées en g / ml', () => {
    expect(enUniteDeBase(0.2, 'l')).toEqual({ famille: 'volume', valeur: 200 });
    expect(enUniteDeBase(20, 'cl')).toEqual({ famille: 'volume', valeur: 200 });
    expect(enUniteDeBase(1, 'pièce')).toBeNull();
  });
});

describe('chantier 254 — lot à appliquer à la variante scannée', () => {
  it('Mutti : boîte de 400 g scannée, ticket 3X400G -> lot de 3', () => {
    const lot = lotPourVariante('4*3X400G POLPA FINE', { quantite_nette: 400, unite_quantite: 'g', nombre_unites: 1 });
    expect(lot).toEqual({ n: 3, libelleUnite: '400 g', libelle: 'Lot de 3 × 400 g' });
  });
  it('crème : brique de 0,2 L scannée, ticket 3X20CL -> lot de 3', () => {
    expect(lotPourVariante('4*3X20CL CREME UHT 3', { quantite_nette: 0.2, unite_quantite: 'l', nombre_unites: 1 })?.n).toBe(3);
  });
  it('pas de lot si : la variante est déjà un lot, le format diffère, l\'unité n\'est pas comparable', () => {
    expect(lotPourVariante('4*3X400G POLPA FINE', { quantite_nette: 400, unite_quantite: 'g', nombre_unites: 3 })).toBeNull();
    expect(lotPourVariante('4*3X400G POLPA FINE', { quantite_nette: 800, unite_quantite: 'g', nombre_unites: 1 })).toBeNull();
    expect(lotPourVariante('4*3X400G POLPA FINE', { quantite_nette: 1, unite_quantite: 'pièce', nombre_unites: 1 })).toBeNull();
    expect(lotPourVariante('4*3X20CL CREME', { quantite_nette: 200, unite_quantite: 'g', nombre_unites: 1 })).toBeNull();
    expect(lotPourVariante('4*400G LASAGNE', { quantite_nette: 400, unite_quantite: 'g', nombre_unites: 1 })).toBeNull();
  });
});
