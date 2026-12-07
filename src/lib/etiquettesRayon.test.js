import { describe, it, expect } from 'vitest';
import {
  planDecoupage, tailleEnvoi, mesurerGris, rgbaVersGris, problemeLocal, titreResultat, conseilResultat,
  prixUnite, euros, bilanSeance, COTE_MAX_PARTIE,
} from './etiquettesRayon';

describe('chantier 261 — essai étiquettes de rayon (téléphone)', () => {
  it('découpage : petite photo entière, grande photo en 4 quarts qui se chevauchent', () => {
    expect(planDecoupage(1000, 1400)).toEqual([{ x: 0, y: 0, l: 1000, h: 1400 }]);
    const p = planDecoupage(3024, 4032);
    expect(p).toHaveLength(4);
    expect(p[0]).toMatchObject({ x: 0, y: 0 });
    expect(p[3].x + p[3].l).toBe(3024);
    expect(p[3].y + p[3].h).toBe(4032);
    expect(p[1].x).toBeLessThan(p[0].x + p[0].l); // chevauchement horizontal
    expect(p[2].y).toBeLessThan(p[0].y + p[0].h); // chevauchement vertical
    expect(planDecoupage(0, 10)).toEqual([]);
  });

  it('taille d\'envoi : côté long ramené au maximum', () => {
    expect(tailleEnvoi(3024, 1500)).toEqual({ l: COTE_MAX_PARTIE, h: Math.round(1500 * COTE_MAX_PARTIE / 3024) });
    expect(tailleEnvoi(800, 600)).toEqual({ l: 800, h: 600 });
  });

  it('mesures : image unie = netteté nulle ; damier = très nette ; sombre détecté', () => {
    const uni = new Uint8Array(100).fill(128);
    expect(mesurerGris(uni, 10, 10)).toEqual({ luminosite: 128, nettete: 0 });
    const damier = new Uint8Array(100).map((_, i) => ((i % 10) + Math.floor(i / 10)) % 2 ? 255 : 0);
    expect(mesurerGris(damier, 10, 10).nettete).toBeGreaterThan(1000);
    expect(problemeLocal(mesurerGris(new Uint8Array(100).fill(10), 10, 10))).toBe('sombre');
    expect(problemeLocal({ luminosite: 120, nettete: 3 })).toBe('flou');
    expect(problemeLocal({ luminosite: 120, nettete: 400 })).toBeNull();
    expect(problemeLocal(null)).toBeNull();
    expect(mesurerGris(null, 0, 0)).toEqual({ luminosite: null, nettete: null });
  });

  it('rgba -> gris', () => {
    expect(Array.from(rgbaVersGris(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]), 2, 1))).toEqual([255, 0]);
  });

  it('titres et conseils', () => {
    expect(titreResultat({ verdict: 'ok', etiquettes: [{}, {}] })).toBe('✓ 2 prix lus');
    expect(titreResultat({ verdict: 'ok', etiquettes: [{}] })).toBe('✓ 1 prix lu');
    expect(titreResultat({ verdict: 'trop_loin', etiquettes: [] })).toBe('🔭 Trop loin');
    expect(titreResultat({ verdict: 'trop_loin', etiquettes: [{}] })).toBe('✓ 1 prix lu');
    expect(conseilResultat({ verdict: 'trop_loin' })).toMatch(/Rapproche-toi/);
    expect(conseilResultat({ verdict: 'ok' })).toBeNull();
  });

  it('affichage des prix et bilan', () => {
    expect(euros(4.31)).toBe('4,31 €');
    expect(euros(null)).toBe('—');
    expect(prixUnite({ prix_unite: 14.37, unite: 'kg' })).toBe('14,37 €/kg');
    expect(prixUnite({ prix_unite: 1.2, unite: 'L' })).toBe('1,20 €/L');
    expect(prixUnite({ prix_unite: null })).toBeNull();
    expect(bilanSeance([{ etiquettes: [{ controle: 'ok' }, { controle: 'ecart' }] }, { etiquettes: [] }])).toEqual({ photos: 2, lus: 2, controles: 1 });
  });
});
