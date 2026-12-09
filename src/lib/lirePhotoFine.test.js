import { describe, it, expect, vi } from 'vitest';
import { lirePhotoFine, lirePhotoSimple } from './lirePhotoFine';

const outils = (w, h) => ({ charger: async () => ({ naturalWidth: w, naturalHeight: h }), quarts: () => ['q1', 'q2', 'q3', 'q4'], tuiles: (_img, bande) => bande.map(t => `t${t.x}-${t.y}`) });
const etiq = (libelle, prix, plus = {}) => ({ libelle, prix, marque: null, format: null, prix_unite: null, unite: null, code_barres: null, promo: null, certain: true, controle: 'impossible', ...plus });

describe('lecture fine d\'une photo entière', () => {
  it('photo d\'iPhone : 1 appel pour les quarts + 7 bandes, magasin et lot transmis', async () => {
    const invoquer = vi.fn(async (corps) => corps.mode === 'classique'
      ? { verdict: 'trop_loin', etiquettes_visibles: 10, etiquettes: [etiq('BOULE BON AP SEIGLE', 2.31)], jetons_entree: 7000, jetons_sortie: 50, essai_id: 'e1' }
      : { verdict: 'ok', etiquettes_visibles: 2, etiquettes: [etiq('BOULE BON AP SEIGLE', 2.31, { marque: 'JACQUET', format: '0.5 Kg', prix_unite: 4.62, unite: 'kg', controle: 'ok' })], jetons_entree: 5000, jetons_sortie: 60 });
    const lu = await lirePhotoFine({ photo: {}, magasinId: 'm1', mesures: { source: 'rafale' } }, invoquer, outils(3024, 4032));
    expect(invoquer).toHaveBeenCalledTimes(8);
    const corps = invoquer.mock.calls.map(c => c[0]);
    expect(corps.filter(c => c.mode === 'classique')).toHaveLength(1);
    expect(corps.filter(c => c.mode === 'fin').every(c => c.images.length === 3)).toBe(true);
    expect(corps.every(c => c.magasinId === 'm1' && c.mesures.source === 'rafale' && c.mesures.lot.sur === 8)).toBe(true);
    expect(new Set(corps.map(c => c.mesures.lot.id)).size).toBe(1);
    expect(lu.etiquettes).toHaveLength(1);
    expect(lu.etiquettes[0]).toMatchObject({ marque: 'JACQUET', controle: 'ok' });
    expect(lu).toMatchObject({ appels: 8, jetons_entree: 42000, essai_id: 'e1' });
  });
  it('jamais plus de 3 appels à la fois', async () => {
    let enCours = 0, max = 0;
    const invoquer = async () => { enCours++; max = Math.max(max, enCours); await new Promise(r => setTimeout(r, 5)); enCours--; return { verdict: 'ok', etiquettes: [] }; };
    await lirePhotoFine({ photo: {} }, invoquer, outils(3024, 4032));
    expect(max).toBe(3);
  });
  it('réseau coupé ou lecture refusée : erreur, la photo restera dans la file', async () => {
    await expect(lirePhotoFine({ photo: {} }, async () => { throw new Error('Failed to fetch'); }, outils(3024, 4032))).rejects.toThrow();
    await expect(lirePhotoFine({ photo: {} }, async () => ({ error: 'Essai réservé' }), outils(3024, 4032))).rejects.toThrow('Essai réservé');
  });
  it('petite photo : les quarts seulement', async () => {
    const invoquer = vi.fn(async () => ({ verdict: 'ok', etiquettes: [] }));
    await lirePhotoFine({ photo: {} }, invoquer, outils(1200, 800));
    expect(invoquer).toHaveBeenCalledTimes(1);
  });
});

describe('lecture simple d\'une photo entière (lecture en détail en pause)', () => {
  it('un seul appel, 4 quarts, sans lot ni mode fin', async () => {
    const invoquer = vi.fn(async () => ({ verdict: 'ok', etiquettes: [] }));
    await lirePhotoSimple({ photo: {}, magasinId: 'm1', mesures: { source: 'rafale' } }, invoquer, outils(3024, 4032));
    expect(invoquer).toHaveBeenCalledTimes(1);
    const corps = invoquer.mock.calls[0][0];
    expect(corps.images).toHaveLength(4);
    expect(corps.mode).toBeUndefined();
    expect(corps.mesures.lot).toBeUndefined();
    expect(corps.mesures).toMatchObject({ source: 'rafale', largeur: 3024 });
  });
});
