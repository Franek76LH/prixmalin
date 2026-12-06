import { describe, it, expect } from 'vitest';
import { emailValideOuVide, messageAvecReponse } from './contactReponse';

describe('chantier 251 — adresse pour répondre (facultative)', () => {
  it('vide = accepté, adresse correcte = acceptée, adresse fausse = refusée', () => {
    expect(emailValideOuVide('')).toBe(true);
    expect(emailValideOuVide('   ')).toBe(true);
    expect(emailValideOuVide(' vero@gmail.com ')).toBe(true);
    expect(emailValideOuVide('vero@gmail')).toBe(false);
    expect(emailValideOuVide('vero gmail.com')).toBe(false);
  });
  it('adresse ajoutée à la fin du message seulement si elle est écrite', () => {
    expect(messageAvecReponse(' Bug carte ', '')).toBe('Bug carte');
    expect(messageAvecReponse('Bug carte', ' a@b.fr ')).toBe('Bug carte\n\n— Adresse pour répondre : a@b.fr');
  });
});
