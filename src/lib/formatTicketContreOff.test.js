import { describe, it, expect } from 'vitest';
import { lireFormatSeulTicket, nettoyerLibelleFormat, accorderOffAuTicket } from './formatTicketContreOff';
import { quantiteOff } from './lotTicket';

describe('format imprimé sur le ticket', () => {
  it('les libellés du ticket Carrefour du 16/12', () => {
    expect(lireFormatSeulTicket('4 350G EMMENTAL RAPE')).toEqual({ quantite: 350, unite: 'g' });
    expect(lireFormatSeulTicket('4 0,9L PEC AB DANAO')).toEqual({ quantite: 0.9, unite: 'l' });
    expect(lireFormatSeulTicket('6 BTE 50CL 8,6 ORIG')).toEqual({ quantite: 50, unite: 'cl' });
    expect(lireFormatSeulTicket('4 SCH 1KG ENDIVE')).toEqual({ quantite: 1, unite: 'kg' });
    expect(lireFormatSeulTicket('4 100G FG CND TORCH')).toEqual({ quantite: 100, unite: 'g' });
    expect(lireFormatSeulTicket('150GR ROSETTE XXL')).toEqual({ quantite: 150, unite: 'g' });
  });
  it('pas de format, lot, plusieurs formats, lettres collées -> null', () => {
    expect(lireFormatSeulTicket('4 LE BON PARIS -25%')).toBeNull();
    expect(lireFormatSeulTicket('4 TOASTS RONDS NAT.')).toBeNull();
    expect(lireFormatSeulTicket('6 IGP CHARDONNAY PAR')).toBeNull();
    expect(lireFormatSeulTicket('3X400G POLPA FINE')).toBeNull();
    expect(lireFormatSeulTicket('500G PATES + 100G GRATUIT')).toBeNull();
    expect(lireFormatSeulTicket('4 GRANOLA')).toBeNull();
    expect(lireFormatSeulTicket('')).toBeNull();
    expect(lireFormatSeulTicket(null)).toBeNull();
  });
});

describe('libellé du format', () => {
  it('foie gras du 16/12 : « 100 g⏎2 à 3 personnes » -> « 100 g »', () => {
    expect(nettoyerLibelleFormat('100 g\n2 à 3 personnes', { quantite: 100, unite: 'g' })).toBe('100 g');
  });
  it('un libellé court et parlant est gardé ; un texte long ou sans chiffre est remplacé', () => {
    expect(nettoyerLibelleFormat('6 tranches - 210 g', { quantite: 210, unite: 'g' })).toBe('6 tranches - 210 g');
    expect(nettoyerLibelleFormat('  900   ml ', { quantite: 900, unite: 'ml' })).toBe('900 ml');
    expect(nettoyerLibelleFormat('Barquette familiale à partager entre amis 350 g', { quantite: 350, unite: 'g' })).toBe('350 g');
    expect(nettoyerLibelleFormat('le paquet', { quantite: 250, unite: 'g' })).toBe('250 g');
    expect(nettoyerLibelleFormat('', { quantite: 250, unite: 'g' })).toBe('250 g');
    expect(nettoyerLibelleFormat('le paquet', null)).toBe('le paquet');
    expect(nettoyerLibelleFormat(null, null)).toBeNull();
  });
});

describe('le ticket contre Open Food Facts', () => {
  const EMMENTAL = { brands: 'Carrefour', quantity: '52 g', product_quantity: 52, product_quantity_unit: 'g', product_name: 'EMMENTAL Râpé' };
  it('emmental du 16/12 : ticket 350 G, Open Food Facts 52 g -> 350 g', () => {
    const { off, ecart } = accorderOffAuTicket(EMMENTAL, '4 350G EMMENTAL RAPE');
    expect(ecart).toEqual({ ticket: '350 g', off: '52 g' });
    expect(off).toMatchObject({ product_quantity: 350, product_quantity_unit: 'g', quantity: '350 g', brands: 'Carrefour', format_ecarte: { ticket: '350 g', off: '52 g' } });
    expect(quantiteOff(off)).toEqual({ quantite: 350, unite: 'g' });
    expect(EMMENTAL.product_quantity).toBe(52); // l'objet d'origine n'est pas modifié
  });
  it('volume : ticket 1,5L, Open Food Facts 1 L -> 1 500 ml', () => {
    const { off, ecart } = accorderOffAuTicket({ quantity: '1 L', product_quantity: 1000, product_quantity_unit: 'ml' }, 'COLA ZERO 1,5L');
    expect(ecart).toEqual({ ticket: '1,5 L', off: '1000 ml' });
    expect(off).toMatchObject({ product_quantity: 1500, product_quantity_unit: 'ml', quantity: '1,5 L' });
  });
  it('d\'accord (mêmes quantités, unités différentes) -> rien ne change', () => {
    const danao = { quantity: '900 ml', product_quantity: 900, product_quantity_unit: 'ml' };
    expect(accorderOffAuTicket(danao, '4 0,9L PEC AB DANAO')).toEqual({ off: danao, ecart: null });
    const endives = { quantity: '1 kg', product_quantity: 1000, product_quantity_unit: 'g' };
    expect(accorderOffAuTicket(endives, '4 SCH 1KG ENDIVE')).toEqual({ off: endives, ecart: null });
  });
  it('paquet décrit de deux façons (multiple entier) -> on ne touche pas', () => {
    const yaourts = { quantity: '4 x 125 g', product_quantity: 500, product_quantity_unit: 'g' };
    expect(accorderOffAuTicket(yaourts, 'YAOURT NATURE 125G').ecart).toBeNull();
    expect(accorderOffAuTicket({ quantity: '250 g', product_quantity: 250, product_quantity_unit: 'g' }, 'CAFE MOULU 1KG').ecart).toBeNull();
  });
  it('petit écart (moins de 5 %) -> on ne touche pas', () => {
    expect(accorderOffAuTicket({ quantity: '340 g', product_quantity: 340, product_quantity_unit: 'g' }, 'CONFITURE 350G').ecart).toBeNull();
  });
  it('lot annoncé par le ticket, ticket sans format, poids contre volume -> on ne touche pas', () => {
    const boite = { quantity: '400 g', product_quantity: 400, product_quantity_unit: 'g' };
    expect(accorderOffAuTicket(boite, '3X400G POLPA FINE')).toEqual({ off: boite, ecart: null });
    expect(accorderOffAuTicket(boite, '4 LE BON PARIS -25%')).toEqual({ off: boite, ecart: null });
    expect(accorderOffAuTicket(boite, 'SAUCE 50CL').ecart).toBeNull();
  });
  it('le libellé est nettoyé même sans désaccord (foie gras)', () => {
    const { off, ecart } = accorderOffAuTicket({ quantity: '100 g\n2 à 3 personnes', product_quantity: 100, product_quantity_unit: 'g' }, '4 100G FG CND TORCH');
    expect(ecart).toBeNull();
    expect(off.quantity).toBe('100 g');
  });
  it('Open Food Facts muet ou entrée absurde -> rendu tel quel, jamais d\'exception', () => {
    expect(accorderOffAuTicket({}, '4 350G EMMENTAL RAPE')).toEqual({ off: {}, ecart: null });
    expect(accorderOffAuTicket(null, '4 350G EMMENTAL RAPE')).toEqual({ off: {}, ecart: null });
    expect(accorderOffAuTicket({ brands: 'X' }, '4 350G EMMENTAL RAPE')).toEqual({ off: { brands: 'X' }, ecart: null });
  });
});
