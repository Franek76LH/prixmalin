import { describe, it, expect, vi } from 'vitest';
vi.mock('./supabase', () => ({ supabase: {} }));
import { emojiArticleListe, emojiCategorieDevinee, cleProduitsListe, auSingulier, varianteHabituelleParProduit, variantePourPhoto, EMOJI_PAR_DEFAUT, dessinDuRayon, emojiMotPrecis } from './iconeListe';

describe('Chantier 224 — icône de repli de « Ma liste »', () => {
  const rayons = new Map([[12, { categorie_slug: 'produits-laitiers-oeufs' }], [7, { categorie_slug: 'boissons-non-alcoolisees' }]]);

  it('prend le rayon réel du produit en priorité', () => {
    expect(emojiArticleListe({ produit_id: 12, product: 'Coca' }, rayons, () => 'Boissons non alcoolisées')).toBe('🥛');
    expect(emojiArticleListe({ produit_id: 7 }, rayons)).toBe('🥤');
  });

  it('devine sur le nom quand la ligne n’a pas de produit relié', () => {
    expect(emojiArticleListe({ product: 'pain de mie' }, new Map(), () => 'Épicerie salée')).toBe('🧂');
  });

  it('panier par défaut sinon (catégorie inconnue, rien de relié, rien à deviner)', () => {
    expect(emojiArticleListe({ product: 'truc' }, new Map(), () => 'Autres')).toBe(EMOJI_PAR_DEFAUT);
    expect(emojiArticleListe({ produit_id: 99 }, new Map())).toBe(EMOJI_PAR_DEFAUT);
    expect(emojiArticleListe(null, null)).toBe(EMOJI_PAR_DEFAUT);
  });

  it('rayon réel avec un slug inconnu → panier, sans planter', () => {
    expect(emojiArticleListe({ produit_id: 3 }, new Map([[3, { categorie_slug: 'nouveau' }]]))).toBe(EMOJI_PAR_DEFAUT);
  });

  it('la sous-catégorie donne un dessin plus précis que le rayon', () => {
    const r = new Map([['p', { categorie_slug: 'epicerie-salee', sous_categorie_nom: 'Pâtes' }], ['q', { categorie_slug: 'epicerie-salee', sous_categorie_nom: 'Inconnue' }]]);
    expect(emojiArticleListe({ produit_id: 'p' }, r)).toBe('🍝');
    expect(emojiArticleListe({ produit_id: 'q' }, r)).toBe('🧂');
  });

  it('libellés devinés connus', () => {
    expect(emojiCategorieDevinee('Fruits et légumes')).toBe('🥦');
    expect(emojiCategorieDevinee('Autres')).toBe(null);
  });

  it('clé stable : ordre et doublons sans effet, coches sans effet', () => {
    expect(cleProduitsListe([{ produit_id: 5 }, { produit_id: 2 }, { produit_id: 5, checked: true }, { product: 'x' }])).toBe('2,5');
    expect(cleProduitsListe([])).toBe('');
  });

  it('chantier 225 — pluriels : on retente au singulier', () => {
    expect(auSingulier('Pommes')).toBe('Pomme');
    expect(auSingulier('Poireaux bio')).toBe('Poireau bio');
    expect(auSingulier('jus')).toBe('jus');
    const deviner = (n) => (/\b(pomme|tomate|poireau)\b/i.test(n) ? 'Fruits et légumes' : 'Autres');
    expect(emojiArticleListe({ product: 'Pommes' }, new Map(), deviner)).toBe('🥦');
    expect(emojiArticleListe({ product: 'Poireaux' }, new Map(), deviner)).toBe('🥦');
    expect(emojiArticleListe({ product: 'Trucs' }, new Map(), deviner)).toBe(EMOJI_PAR_DEFAUT);
  });

  it('chantier 226 — sauces (mayonnaise…) en pot, pas en boîte de conserve', () => {
    const r = new Map([['m', { categorie_slug: 'epicerie-salee', sous_categorie_nom: 'Sauces & condiments' }]]);
    expect(emojiArticleListe({ produit_id: 'm' }, r)).toBe('🫙');
  });

  it('chantier 227 — format le plus acheté pour une ligne « Format indifférent »', () => {
    const lignes = [
      { produit_id: 'mayo', variante_produit_id: 'maille' },
      { produit_id: 'mayo', variante_produit_id: 'amora' },
      { produit_id: 'mayo', variante_produit_id: 'maille' },
      { produit_id: 'pain', variante_produit_id: 'b' },
      { produit_id: 'pain', variante_produit_id: 'a' },
      { produit_id: 'riz', variante_produit_id: null },
      null,
    ];
    expect(varianteHabituelleParProduit(lignes)).toEqual({ mayo: 'maille', pain: 'a' });
    expect(varianteHabituelleParProduit(null)).toEqual({});
  });

  it('chantier 227 — la variante choisie passe avant le format habituel', () => {
    const hab = { mayo: 'maille' };
    expect(variantePourPhoto({ produit_id: 'mayo', variante_produit_id: 'amora' }, hab)).toBe('amora');
    expect(variantePourPhoto({ produit_id: 'mayo' }, hab)).toBe('maille');
    expect(variantePourPhoto({ produit_id: 'ketchup' }, hab)).toBe(null);
    expect(variantePourPhoto({ product: 'truc' }, null)).toBe(null);
  });
});

describe('chantier 314 — le même dessin dans la recherche et dans Ma liste', () => {
  it('sous-rayon connu d\'abord, sinon le rayon, sinon le panier', () => {
    expect(dessinDuRayon('Fruits de mer & coquillages', '🐟')).toBe('🦐');
    expect(dessinDuRayon('Sous-rayon inconnu', '🐟')).toBe('🐟');
    expect(dessinDuRayon(null, null)).toBe('🧺');
  });
  it('« Langoustines » tapé à la main : crevette, plus de panier', () => {
    expect(emojiMotPrecis('Langoustines')).toBe('🦐');
    expect(emojiMotPrecis('Huîtres n°3')).toBe('🦐');
    expect(emojiMotPrecis('Console')).toBeNull();
    expect(emojiArticleListe({ product: 'Langoustines' }, new Map(), () => null)).toBe('🦐');
  });
  it('paquet déjà acheté : le dessin de son sous-rayon', () => {
    const rayons = new Map([['p1', { sous_categorie_nom: 'Fruits de mer & coquillages', categorie_slug: 'poissons-fruits-de-mer' }]]);
    expect(emojiArticleListe({ product: 'Langoustine cuite', produit_id: 'p1' }, rayons, () => null)).toBe('🦐');
  });
});
