import { describe, it, expect } from 'vitest';
import { ligneRessembleAuProduit, motsSeRessemblent } from './ressemblanceLigne';
import { avertissementLigneDifferente } from './parcoursIdentification';

describe('chantier 256 — ressemblance ligne / produit scanné', () => {
  it('mots abrégés ou au pluriel', () => {
    expect(motsSeRessemblent('conce', 'concentre')).toBe(true);
    expect(motsSeRessemblent('tomate', 'tomates')).toBe(true);
    expect(motsSeRessemblent('petil', 'petillante')).toBe(true);
    expect(motsSeRessemblent('chou', 'biere')).toBe(false);
    expect(motsSeRessemblent('van', 'vanille')).toBe(false); // 3 lettres : trop court
  });
  it('cas réels du 06/12 (Carrefour) : plus d\'alerte', () => {
    expect(avertissementLigneDifferente('4*3X400G POLPA FINE', { nom: 'Pulpe de tomates', marque: 'Mutti' }, 'Sauce tomate')).toBeNull();
    expect(avertissementLigneDifferente('4*130G DBL CONCE.TOM', { nom: 'Concentré de tomate à l\'ail', marque: 'Mutti' }, 'Sauce tomate')).toBeNull();
  });
  it('la bière scannée sur le chou-fleur (09/11) reste signalée, même avec le nom du lecteur', () => {
    expect(avertissementLigneDifferente('CHOU FLEUR PIECE', { nom: 'Bière blonde', marque: '8.6' }, 'Chou-fleur')).toMatch(/ne ressemble pas/);
  });
  it('les formats chiffrés ne comptent pas', () => {
    expect(ligneRessembleAuProduit(['400G TRUC'], 'Bière 400G')).toBe(false);
  });
});
