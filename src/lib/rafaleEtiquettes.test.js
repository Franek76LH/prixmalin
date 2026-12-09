import { describe, it, expect } from 'vitest';
import { verdictRafale, texteCompteur, messageFinRafale, finesse, reglagesAppareil, messageAppareilRefuse } from './rafaleEtiquettes';

describe('mode rafale des étiquettes', () => {
  it('garde une photo nette et claire', () => {
    expect(verdictRafale({ luminosite: 120, nettete: 80 })).toMatchObject({ ok: true, titre: '✓ Gardée' });
  });
  it('refuse une photo floue ou trop sombre, et dit quoi faire', () => {
    expect(verdictRafale({ luminosite: 120, nettete: 3 })).toMatchObject({ ok: false, motif: 'flou' });
    expect(verdictRafale({ luminosite: 10, nettete: 80 })).toMatchObject({ ok: false, motif: 'sombre' });
    expect(verdictRafale({ luminosite: 10, nettete: 80 }).conseil).toBeTruthy();
  });
  it('ne bloque pas quand la mesure a échoué', () => {
    expect(verdictRafale({ luminosite: null, nettete: null }).ok).toBe(true);
    expect(verdictRafale(null).ok).toBe(true);
  });
  it('compte les photos en bon français', () => {
    expect(texteCompteur(0)).toBe('Aucune photo pour l\'instant');
    expect(texteCompteur(1)).toBe('1 photo gardée');
    expect(texteCompteur(7)).toBe('7 photos gardées');
  });
  it('dit quand les photos seront lues', () => {
    expect(messageFinRafale(0, true)).toBeNull();
    expect(messageFinRafale(1, true)).toBe('📥 1 photo gardée — elle sera lue quand tes courses seront finies');
    expect(messageFinRafale(14, true)).toBe('📥 14 photos gardées — elles seront lues quand tes courses seront finies');
    expect(messageFinRafale(3, false)).toBe('📥 3 photos gardées — lecture en cours');
  });
  it('juge la finesse de l\'image reçue de l\'appareil', () => {
    expect(finesse(4032, 3024)).toBe('fine');
    expect(finesse(1080, 1920)).toBe('moyenne');
    expect(finesse(0, 0)).toBe('inconnue');
  });
  it('demande l\'appareil arrière, sans le son, en grande taille', () => {
    const r = reglagesAppareil();
    expect(r.audio).toBe(false);
    expect(r.video.facingMode.ideal).toBe('environment');
    expect(r.video.width.ideal).toBeGreaterThanOrEqual(4000);
  });
  it('explique en clair un appareil refusé', () => {
    expect(messageAppareilRefuse({ name: 'NotAllowedError' })).toMatch(/droit/);
    expect(messageAppareilRefuse({ name: 'NotFoundError' })).toMatch(/Aucun appareil/);
    expect(messageAppareilRefuse(null)).toMatch(/une par une/);
  });
});
