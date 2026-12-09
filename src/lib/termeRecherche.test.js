import { describe, it, expect } from 'vitest';
import { termeSansQuantite } from './termeRecherche';

describe('recherche façon drive : la quantité ne gêne pas', () => {
  it('retire la quantité dite devant le produit', () => {
    expect(termeSansQuantite('1 kg de pâtes')).toBe('pâtes');
    expect(termeSansQuantite('1Kg de pâtes')).toBe('pâtes');
    expect(termeSansQuantite('2 bouteilles de lait')).toBe('lait');
    expect(termeSansQuantite('6 œufs')).toBe('œufs');
    expect(termeSansQuantite('500 g d\'emmental râpé')).toBe('emmental râpé');
    expect(termeSansQuantite('1,5 l de jus d\'orange')).toBe('jus d\'orange');
  });
  it('retire la quantité tapée derrière', () => {
    expect(termeSansQuantite('pâtes 1 kg')).toBe('pâtes');
    expect(termeSansQuantite('lait 6x1l')).toBe('lait 6x1l'); // format précis : on n'y touche pas
  });
  it('laisse tranquille ce qui n\'est pas une quantité', () => {
    expect(termeSansQuantite('pâtes')).toBe('pâtes');
    expect(termeSansQuantite('8.6')).toBe('8.6');
    expect(termeSansQuantite('7up')).toBe('7up');
    expect(termeSansQuantite('  coca  ')).toBe('coca');
    expect(termeSansQuantite('')).toBe('');
    expect(termeSansQuantite(null)).toBe('');
  });
});
