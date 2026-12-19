import { describe, it, expect } from 'vitest';
import { cleValide, creerConfirmateur, codeTape, lecturesRequises } from './lectureCodeBarres';

describe('lecture fiable des codes-barres (gnocchi du 19/12)', () => {
  it('la clé de contrôle ne suffit pas : le code mal lu du sachet la passe aussi', () => {
    expect(cleValide('3240931546933')).toBe(true);  // imprimé
    expect(cleValide('8232931546933')).toBe(true);  // mal lu, clé juste quand même
    expect(cleValide('3240931546934')).toBe(false);
    expect(cleValide('24661546')).toBe(true);       // le « code court » lu ensuite
  });
  it('une lecture isolée, même avec une clé juste, n\'est jamais acceptée', () => {
    const c = creerConfirmateur();
    expect(c.voir('8232931546933', 'EAN_13', 0)).toBeNull();
    expect(c.voir('3240931546933', 'EAN_13', 100)).toBeNull(); // lecture différente : on repart de zéro
    expect(c.voir('3240931546933', 'EAN_13', 200)).toEqual({ code: '3240931546933', format: 'EAN_13' });
  });
  it('un code court demande trois lectures identiques', () => {
    const c = creerConfirmateur();
    expect(lecturesRequises('24661546')).toBe(3);
    expect(c.voir('24661546', 'EAN_8', 0)).toBeNull();
    expect(c.voir('24661546', 'EAN_8', 100)).toBeNull();
    expect(c.voir('24661546', 'EAN_8', 200)).toEqual({ code: '24661546', format: 'EAN_8' });
  });
  it('une fausse lecture au milieu remet le compteur à zéro', () => {
    const c = creerConfirmateur();
    c.voir('3240931546933', 'EAN_13', 0);
    c.voir('8232931546933', 'EAN_13', 100);
    expect(c.voir('3240931546933', 'EAN_13', 200)).toBeNull();
    expect(c.voir('3240931546933', 'EAN_13', 300)).not.toBeNull();
  });
  it('deux lectures trop éloignées dans le temps ne se confirment pas', () => {
    const c = creerConfirmateur({ delaiMs: 4000 });
    c.voir('3240931546933', 'EAN_13', 0);
    expect(c.voir('3240931546933', 'EAN_13', 10000)).toBeNull();
  });
  it('code tapé à la main : accepté seulement complet et avec une clé juste', () => {
    expect(codeTape('3 240931 546933')).toEqual({ code: '3240931546933', format: 'EAN_13' });
    expect(codeTape('3240931546934').erreur).toMatch(/chiffre ne va pas/);
    expect(codeTape('32409').erreur).toMatch(/5 chiffres sur 13/);
    expect(codeTape('').erreur).toBeNull();
    expect(codeTape('32409315469331').erreur).toMatch(/Trop de chiffres/);
  });
});
