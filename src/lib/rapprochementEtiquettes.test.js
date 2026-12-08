import { describe, it, expect } from 'vitest';
import { enBase, lireFormat, memeFormat, classerEtiquette, rapprocherEtiquettes, bilanRapprochement, messageRapprochement, chargerIndices } from './rapprochementEtiquettes';

const et = (o = {}) => ({ libelle: 'NUTELLA BISCUIT T12 168G', prix: 3.6, certain: true, format: '168G', controle: 'ok', code_barres: null, ...o });
const v168 = { id: 'v168', produit_id: 'p1', nom: 'Biscuits Nutella', quantite_nette: 168, unite_quantite: 'g', nombre_unites: 1 };
const v304 = { id: 'v304', produit_id: 'p1', nom: 'Biscuits Nutella', quantite_nette: 0.304, unite_quantite: 'kg', nombre_unites: 1 };

describe('formats', () => {
  it('ramène à la base', () => {
    expect(enBase(0.5, 'kg')).toEqual({ total: 500, unite: 'g' });
    expect(enBase(33, 'cl')).toEqual({ total: 330, unite: 'ml' });
    expect(enBase(6, 'pièce')).toBeNull();
  });
  it('lit les formats imprimés', () => {
    expect(lireFormat('187G')).toEqual({ total: 187, unite: 'g', nombre: 1 });
    expect(lireFormat('1,5 L')).toEqual({ total: 1500, unite: 'ml', nombre: 1 });
    expect(lireFormat('6x33cl')).toEqual({ total: 1980, unite: 'ml', nombre: 6 });
    expect(lireFormat('2 X 125 G')).toEqual({ total: 250, unite: 'g', nombre: 2 });
  });
  it('« x4 250g » : les deux lectures sont gardées', () => {
    const f = lireFormat('X4 250G');
    expect(f).toEqual({ total: 250, autreTotal: 1000, unite: 'g', nombre: 4 });
    expect(memeFormat(f, { quantite_nette: 250, unite_quantite: 'g' })).toBe(true);
    expect(memeFormat(f, { quantite_nette: 1, unite_quantite: 'kg' })).toBe(true);
    expect(memeFormat(f, { quantite_nette: 500, unite_quantite: 'g' })).toBe(false);
  });
  it('un nombre sans poids n\'est pas un format pesable', () => {
    expect(lireFormat('x30')).toBeNull();
    expect(lireFormat(null)).toBeNull();
    expect(lireFormat('grand')).toBeNull();
  });
  it('compare au format de la base', () => {
    expect(memeFormat(lireFormat('304G'), v304)).toBe(true);
    expect(memeFormat(lireFormat('168G'), v304)).toBe(false);
    expect(memeFormat(lireFormat('6x33cl'), { quantite_nette: 33, unite_quantite: 'cl', nombre_unites: 6 })).toBe(true);
    expect(memeFormat(lireFormat('168G'), { quantite_nette: 1, unite_quantite: 'pièce' })).toBeNull();
    expect(memeFormat(lireFormat('500G'), { quantite_nette: 500, unite_quantite: 'ml' })).toBe(false);
  });
});

describe('classerEtiquette', () => {
  it('écarte un prix pas sûr ou incohérent', () => {
    expect(classerEtiquette(et({ certain: false })).statut).toBe('ecarte');
    expect(classerEtiquette(et({ prix: null })).statut).toBe('ecarte');
    expect(classerEtiquette(et({ controle: 'ecart' })).statut).toBe('ecarte');
  });
  it('poids non lu = trop loin, même avec un produit reconnu', () => {
    const c = classerEtiquette(et({ format: null }), { reconnaissance: { methode: 'memoire_exacte', produit_id: 'p1', variante_id: 'v168' }, variantesParProduit: { p1: [v168] } });
    expect(c.statut).toBe('trop_loin');
    expect(c.variante_id).toBeNull();
  });
  it('code-barres connu = prêt', () => {
    const c = classerEtiquette(et({ code_barres: '123' }), { parCode: { 123: v168 } });
    expect(c).toMatchObject({ statut: 'pret', methode: 'code_barres', variante_id: 'v168', nom: 'Biscuits Nutella' });
  });
  it('code-barres connu mais poids différent = à ranger', () => {
    const c = classerEtiquette(et({ code_barres: '123', format: '304G' }), { parCode: { 123: v168 } });
    expect(c.statut).toBe('a_ranger');
    expect(c.variante_id).toBeNull();
  });
  it('mémoire exacte avec le bon format = prêt', () => {
    const c = classerEtiquette(et(), { reconnaissance: { methode: 'memoire_exacte', produit_id: 'p1', variante_id: null }, variantesParProduit: { p1: [v168, v304] } });
    expect(c).toMatchObject({ statut: 'pret', methode: 'memoire', variante_id: 'v168' });
  });
  it('mémoire exacte mais format absent = à ranger, format nouveau', () => {
    const c = classerEtiquette(et({ format: '400G' }), { reconnaissance: { methode: 'memoire_exacte', produit_id: 'p1', variante_id: null }, variantesParProduit: { p1: [v168, v304] } });
    expect(c).toMatchObject({ statut: 'a_ranger', nouveauFormat: true, produit_id: 'p1' });
  });
  it('deux marques au même poids = on ne devine pas', () => {
    const c = classerEtiquette(et(), { reconnaissance: { methode: 'memoire_exacte', produit_id: 'p1', variante_id: null }, variantesParProduit: { p1: [v168, { ...v168, id: 'autre' }] } });
    expect(c).toMatchObject({ statut: 'a_ranger', nouveauFormat: false });
  });
  it('une ressemblance n\'est jamais un rattachement', () => {
    const c = classerEtiquette(et(), { reconnaissance: { methode: 'suggestion', produit_id: 'p1', variante_id: 'v168' }, variantesParProduit: { p1: [v168] } });
    expect(c.statut).toBe('a_ranger');
    expect(c.variante_id).toBeNull();
    expect(c.nom).toBe('Biscuits Nutella');
  });
  it('rien de connu = à ranger', () => {
    expect(classerEtiquette(et())).toMatchObject({ statut: 'a_ranger', produit_id: null });
  });
});

describe('ensemble de la photo', () => {
  it('jamais deux fois le même format', () => {
    const ind = { parCode: { 123: v168 } };
    const l = rapprocherEtiquettes([et({ code_barres: '123' }), et({ code_barres: '123' })], [ind, ind]);
    expect(l.map(x => x.statut)).toEqual(['pret', 'a_ranger']);
  });
  it('bilan et message', () => {
    const l = rapprocherEtiquettes([et({ code_barres: '123' }), et({ format: null }), et({ format: null }), et(), et({ certain: false })], [{ parCode: { 123: v168 } }]);
    const b = bilanRapprochement(l);
    expect(b).toEqual({ pret: 1, trop_loin: 2, a_ranger: 1, ecarte: 1 });
    expect(messageRapprochement(b)).toBe('1 prix serait enregistré · 1 produit à ranger · 2 trop loin pour être sûrs — rapproche-toi pour ceux-là · 1 prix écarté');
    expect(messageRapprochement({ pret: 0, trop_loin: 0, a_ranger: 3, ecarte: 0 })).toBe('Aucun prix ne serait enregistré · 3 produits à ranger');
  });
});

describe('chargerIndices', () => {
  const client = (reco, panne = false) => ({
    from: (table) => ({
      select: () => ({
        in: async () => {
          if (panne) throw new Error('réseau');
          if (table === 'codes_barres_variante') return { data: [{ code_barres: '123', variantes_produit: { id: 'v168', produit_id: 'p1', quantite_nette: 168, unite_quantite: 'g', nombre_unites: 1, produits: { nom_reference: 'Biscuits Nutella' } } }] };
          return { data: [{ id: 'v304', produit_id: 'p2', quantite_nette: 304, unite_quantite: 'g', nombre_unites: 1, produits: { nom_reference: 'Autre' } }] };
        },
      }),
    }),
    rpc: async () => ({ data: reco, error: null }),
  });
  it('assemble codes-barres, mémoire et formats', async () => {
    const ind = await chargerIndices(client([{ i: 1, methode: 'memoire_exacte', produit_id: 'p2', variante_id: null }]), 'm1', [et({ code_barres: '123' }), et({ format: '304G' })]);
    expect(ind[0].parCode['123'].nom).toBe('Biscuits Nutella');
    expect(ind[1].reconnaissance.produit_id).toBe('p2');
    const l = rapprocherEtiquettes([et({ code_barres: '123' }), et({ format: '304G' })], ind);
    expect(l.map(x => x.statut)).toEqual(['pret', 'pret']);
  });
  it('une panne ne rattache rien', async () => {
    const ind = await chargerIndices(client([], true), 'm1', [et({ code_barres: '123' })]);
    expect(ind).toEqual([{}]);
    expect(rapprocherEtiquettes([et({ code_barres: '123' })], ind)[0].statut).toBe('a_ranger');
  });
});
