import { describe, it, expect } from 'vitest';
import { decouperBesoins, besoinPourProduit, propositionsPourBesoin, MAX_BESOINS } from './besoinsListe';

describe('decouperBesoins', () => {
  it('découpe sur virgules, points-virgules et retours à la ligne', () => {
    expect(decouperBesoins('jambon, fromage râpé ; yaourts\nsopalin')).toEqual(['Jambon', 'Fromage râpé', 'Yaourts', 'Sopalin']);
  });
  it('un seul mot reste un seul besoin', () => {
    expect(decouperBesoins('  café ')).toEqual(['Café']);
  });
  it('ne découpe pas sur « et »', () => {
    expect(decouperBesoins('chips sel et vinaigre')).toEqual(['Chips sel et vinaigre']);
  });
  it('retire les vides, les puces et les doublons (pluriel, accent, article)', () => {
    expect(decouperBesoins('- lait,, des yaourts, Yaourt, , LAIT.')).toEqual(['Lait', 'Des yaourts']);
  });
  it('rien à noter', () => {
    expect(decouperBesoins('')).toEqual([]);
    expect(decouperBesoins(' , ; ')).toEqual([]);
    expect(decouperBesoins(null)).toEqual([]);
  });
  it('plafonne le nombre de besoins', () => {
    const texte = Array.from({ length: 50 }, (_, i) => `produit${i}a`).join(',');
    expect(decouperBesoins(texte)).toHaveLength(MAX_BESOINS);
  });
});

describe('besoinPourProduit', () => {
  const jambon = { id: 1, product: 'Jambon', produit_id: null, checked: false, qty: 2 };
  const yaourts = { id: 2, product: 'yaourts', produit_id: null, checked: false, qty: 1 };
  const relie = { id: 3, product: 'Jambon cuit', produit_id: 'p-jc', checked: false, qty: 1 };

  it('tous les mots du besoin sont dans le nom du produit', () => {
    expect(besoinPourProduit([jambon, yaourts], { produit_id: 'p-jc', product: 'Jambon cuit' })).toBe(jambon);
    expect(besoinPourProduit([jambon, yaourts], { produit_id: 'p-y', product: 'Yaourt nature' })).toBe(yaourts);
  });
  it('la fiche proposée par Ma liste pour ce besoin', () => {
    const fromage = { id: 4, product: 'fromage râpé', produit_id: null, checked: false };
    expect(besoinPourProduit([fromage], { produit_id: 'p-er', product: 'Emmental râpé' }, { 4: [{ produit_id: 'p-er' }] })).toBe(fromage);
    expect(besoinPourProduit([fromage], { produit_id: 'p-er', product: 'Emmental râpé' }, {})).toBeNull();
  });
  it('la proposition passe avant la ressemblance de nom', () => {
    const a = { id: 5, product: 'jambon', produit_id: null, checked: false };
    const b = { id: 6, product: 'jambon blanc', produit_id: null, checked: false };
    expect(besoinPourProduit([a, b], { produit_id: 'p-jc', product: 'Jambon cuit' }, { 6: [{ produit_id: 'p-jc' }] })).toBe(b);
  });
  it('ignore les lignes déjà reliées, déjà prises, et les produits sans rapport', () => {
    expect(besoinPourProduit([relie], { produit_id: 'p-jc', product: 'Jambon cuit' })).toBeNull();
    expect(besoinPourProduit([{ ...jambon, checked: true }], { produit_id: 'p-jc', product: 'Jambon cuit' })).toBeNull();
    expect(besoinPourProduit([jambon], { produit_id: 'p-c', product: 'Chips goût jambon fumé' })).toBe(jambon);
    expect(besoinPourProduit([jambon], { produit_id: 'p-l', product: 'Lait demi-écrémé' })).toBeNull();
    expect(besoinPourProduit([{ ...jambon, product: 'jambon cru' }], { produit_id: 'p-jc', product: 'Jambon cuit' })).toBeNull();
  });
  it('sans produit du catalogue, rien', () => {
    expect(besoinPourProduit([jambon], { produit_id: null, product: 'Jambon' })).toBeNull();
    expect(besoinPourProduit(null, { produit_id: 'p', product: 'Jambon' })).toBeNull();
  });
});

describe('propositionsPourBesoin', () => {
  const fiches = [
    { produit_id: 'p-jc', nom_reference: 'Jambon cuit' },
    { produit_id: 'p-jcru', nom_reference: 'Jambon cru' },
    { produit_id: 'p-sel', nom_reference: 'Jambon cuit -25 % de sel sans nitrite' },
  ];
  const chercher = async () => fiches;

  it("l'habitude du carnet arrive en premier, sans relier seule", async () => {
    const memoire = { jambon: { produit_id: 'p-sel', produit_nom: 'Jambon cuit -25 % de sel sans nitrite' } };
    const r = await propositionsPourBesoin('Jambon', chercher, { memoire });
    expect(r.exacte).toBe(false);
    expect(r.propositions[0]).toMatchObject({ produit_id: 'p-sel', memorise: true });
    expect(r.propositions.length).toBeGreaterThan(1);
    expect(r.propositions.length).toBeLessThanOrEqual(3);
    expect(r.propositions.filter(p => p.produit_id === 'p-sel')).toHaveLength(1);
  });
  it('sans carnet : comme avant (propositions, pas de liaison seule)', async () => {
    const r = await propositionsPourBesoin('Jambon', chercher, {});
    expect(r.exacte).toBe(false);
    expect(r.propositions.some(p => p.memorise)).toBe(false);
  });
  it("le nom exact d'une seule fiche relie encore seul, carnet ou pas", async () => {
    const seul = async () => [{ produit_id: 'p-sop', nom_reference: 'Sopalin' }];
    expect((await propositionsPourBesoin('sopalin', seul, {})).exacte).toBe(true);
    const memoire = { sopalin: { produit_id: 'p-sop', produit_nom: 'Sopalin' } };
    const r = await propositionsPourBesoin('sopalin', seul, { memoire });
    expect(r.exacte).toBe(true);
    expect(r.propositions).toHaveLength(1);
  });
});
