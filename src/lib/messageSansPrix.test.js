import { describe, it, expect } from 'vitest';
import { messageSansPrix } from './messageSansPrix';

describe('chantier 317 — comparateur sans prix : dire quoi faire', () => {
  it('rien à préciser : le message d\'avant, inchangé', () => {
    const m = messageSansPrix(0);
    expect(m.titre).toBe('Aucun prix correspondant');
    expect(m.aPreciser).toBe(false);
    expect(messageSansPrix(undefined).titre).toBe('Aucun prix correspondant');
  });
  it('un produit à préciser : on renvoie vers le cadre bleu', () => {
    const m = messageSansPrix(1);
    expect(m.titre).toBe('Choisis d\'abord ton produit ci-dessus');
    expect(m.texte).toContain('cadre bleu');
    expect(m.aPreciser).toBe(true);
  });
  it('plusieurs : au pluriel', () => {
    expect(messageSansPrix(3).titre).toBe('Choisis d\'abord tes produits ci-dessus');
  });
});
