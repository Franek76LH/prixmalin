import { describe, it, expect } from 'vitest';
import {
  formatDepuisOff, marqueProposee, rangementPropose, texteFormat, comparerMagasinTicket,
  famillesEnseigne, villeLue, fonctionAbsente, lireLot,
} from './rangementPropositionScan';

const FICHE = '461561f4-339a-43b4-b47b-cdf3c798cfc5';
const RAYON = '8318f55e-c696-4f51-97ca-b0654a9a583c';

describe('chantier 244 — format déduit d\'Open Food Facts', () => {
  it('« 5 x 28 g » Granola -> 5 × 0,028 kg', () => {
    expect(formatDepuisOff({ quantity: '5 x 28 g', product_quantity: 140, product_quantity_unit: 'g' }))
      .toEqual({ quantite_nette: 0.028, unite_quantite: 'kg', nombre_unites: 5, libelle: '5 × 28 g' });
  });
  it('« 400g » Mutti -> 0,4 kg', () => {
    expect(formatDepuisOff({ quantity: '400g', product_quantity: 400, product_quantity_unit: 'g' }))
      .toEqual({ quantite_nette: 0.4, unite_quantite: 'kg', nombre_unites: 1, libelle: '400 g' });
  });
  it('« 8x25g » Nesquik -> 8 × 0,025 kg', () => {
    expect(formatDepuisOff({ quantity: '8x25g' }))
      .toEqual({ quantite_nette: 0.025, unite_quantite: 'kg', nombre_unites: 8, libelle: '8 × 25 g' });
  });
  it('Nesquik réel : OFF « 200 g », ticket « 8X25G » -> découpage du ticket (même total)', () => {
    expect(formatDepuisOff({ quantity: '200 g', product_quantity: 200, product_quantity_unit: 'g' }, 'BARRES CEREALES NESQUIK 8X25G'))
      .toEqual({ quantite_nette: 0.025, unite_quantite: 'kg', nombre_unites: 8, libelle: '8 × 25 g' });
  });
  it('le ticket ne découpe pas un total différent', () => {
    expect(formatDepuisOff({ product_quantity: 200, product_quantity_unit: 'g' }, 'TRUC 6X25G'))
      .toEqual({ quantite_nette: 0.2, unite_quantite: 'kg', nombre_unites: 1, libelle: '200 g' });
  });
  it('« 75 cl » -> 0,75 L ; « 1,5 L » -> 1,5 L ; 500 ml -> 0,5 L', () => {
    expect(formatDepuisOff({ quantity: '75 cl' })).toEqual({ quantite_nette: 0.75, unite_quantite: 'l', nombre_unites: 1, libelle: '75 cl' });
    expect(formatDepuisOff({ quantity: '1,5 L' })).toEqual({ quantite_nette: 1.5, unite_quantite: 'l', nombre_unites: 1, libelle: '1,5 L' });
    expect(formatDepuisOff({ product_quantity: '500', product_quantity_unit: 'ml' })).toEqual({ quantite_nette: 0.5, unite_quantite: 'l', nombre_unites: 1, libelle: '500 ml' });
  });
  it('format illisible ou absent -> null (parcours actuel)', () => {
    expect(formatDepuisOff({})).toBeNull();
    expect(formatDepuisOff(null)).toBeNull();
    expect(formatDepuisOff({ quantity: '6 pièces' })).toBeNull();
    expect(formatDepuisOff({ product_quantity: 0, product_quantity_unit: 'g' })).toBeNull();
    expect(lireLot('1 x 500 g')).toBeNull();
  });
});

describe('chantier 244 — marque proposée', () => {
  it('ia.marque d\'abord, sinon le premier nom de brands', () => {
    expect(marqueProposee({ ia: { marque: 'Nesquik' }, brands: 'Nestlé, Nesquik' })).toBe('Nesquik');
    expect(marqueProposee({ brands: 'Nesquik, Nestlé' })).toBe('Nesquik');
    expect(marqueProposee({ brands: '' })).toBeNull();
    expect(marqueProposee(null)).toBeNull();
  });
});

describe('chantier 244 — rangement proposé', () => {
  const offMutti = { ia: { marque: 'Mutti', produit_id: FICHE, nom_generique: 'Sauce tomate provençale', sous_categorie_id: RAYON }, brands: 'Mutti', quantity: '400g', product_quantity: 400, product_quantity_unit: 'g' };
  const fiches = new Map([[FICHE, { nom: 'Sauce tomate', actif: true }]]);
  const rayons = new Map([[RAYON, { nom: 'Sauces & condiments', actif: true }]]);
  const sansProduit = { id: 'p1', produit_id: null, libelle_ticket: 'SCE TOMATE MUTTI 400G' };

  it('fiche proposée active -> « Rangement proposé » avec marque et format', () => {
    const r = rangementPropose({ proposition: sansProduit, infosOff: offMutti, fiches, rayons });
    expect(r).toMatchObject({ mode: 'fiche', produitId: FICHE, nomFiche: 'Sauce tomate', marque: 'Mutti' });
    expect(texteFormat(r)).toBe('Mutti · 400 g');
  });
  it('sans fiche (ou fiche inactive) mais nom générique + rayon -> « Nouvelle fiche proposée »', () => {
    const off = { ...offMutti, ia: { ...offMutti.ia, produit_id: undefined } };
    expect(rangementPropose({ proposition: sansProduit, infosOff: off, fiches, rayons }))
      .toMatchObject({ mode: 'nouvelle', nomGenerique: 'Sauce tomate provençale', sousCategorieId: RAYON, rayon: 'Sauces & condiments' });
    const inactive = new Map([[FICHE, { nom: 'Sauce tomate', actif: false }]]);
    expect(rangementPropose({ proposition: sansProduit, infosOff: offMutti, fiches: inactive, rayons }).mode).toBe('nouvelle');
  });
  it('rien à proposer : pas d\'ia, format illisible, produit déjà assigné, rayon inconnu', () => {
    expect(rangementPropose({ proposition: sansProduit, infosOff: { quantity: '400g' }, fiches, rayons })).toBeNull();
    expect(rangementPropose({ proposition: sansProduit, infosOff: { ...offMutti, quantity: '', product_quantity: null }, fiches, rayons })).toBeNull();
    expect(rangementPropose({ proposition: { ...sansProduit, produit_id: FICHE }, infosOff: offMutti, fiches, rayons })).toBeNull();
    const off = { ...offMutti, ia: { nom_generique: 'X', sous_categorie_id: RAYON } };
    expect(rangementPropose({ proposition: sansProduit, infosOff: off, fiches, rayons: new Map() })).toBeNull();
    expect(rangementPropose({ proposition: null, infosOff: offMutti })).toBeNull();
  });
});

describe('chantier 244 — garde-fou magasin', () => {
  it('ticket « Carrefour, Avenue De L Europa, 13090 AIX EN PROVENCE » rattaché à « Leclerc, Marseille » -> alerte', () => {
    const r = comparerMagasinTicket(
      { store: 'Carrefour', address: 'Avenue De L Europa, 13090 AIX EN PROVENCE' },
      { nom: 'Leclerc', ville: 'Marseille' },
    );
    expect(r.alerte).toBe(true);
    expect(r.raisons).toEqual(['enseigne', 'ville']);
    expect(r.texteLu).toBe('Carrefour, Avenue De L Europa, 13090 AIX EN PROVENCE');
    expect(r.texteRattache).toBe('Leclerc, Marseille');
  });
  it('cas réel en base : Carrefour lu, rattaché à « U Express Aix-en-Provence Europe » -> alerte (enseigne)', () => {
    const r = comparerMagasinTicket(
      { store: 'Carrefour', address: 'Avenue De L Europa, 13090 AIX EN PROVENCE' },
      { nom: 'U Express Aix-en-Provence Europe', ville: 'Aix-en-Provence', enseigne: 'U Express' },
    );
    expect(r).toMatchObject({ alerte: true, raisons: ['enseigne'] });
  });
  it('même enseigne (famille) et même ville -> pas d\'alerte', () => {
    expect(comparerMagasinTicket({ store: 'U EXPRESS', address: '2 av. de l\'Europe 13090 Aix-en-Provence' }, { nom: 'U Express Aix-en-Provence Europe', ville: 'Aix-en-Provence' }).alerte).toBe(false);
    expect(comparerMagasinTicket({ store: 'CARREFOUR MARKET', address: '13008 MARSEILLE' }, { nom: 'Carrefour City Prado', ville: 'Marseille' }).alerte).toBe(false);
    expect(comparerMagasinTicket({ store: 'E.LECLERC SORMIOU', address: '13009 MARSEILLE 9E' }, { nom: 'Leclerc', ville: 'Marseille' }).alerte).toBe(false);
  });
  it('info illisible -> pas d\'alerte', () => {
    expect(comparerMagasinTicket({ store: null, address: null }, { nom: 'Leclerc', ville: 'Marseille' }).alerte).toBe(false);
    expect(comparerMagasinTicket({ store: 'Carrefour' }, { nom: null, ville: null }).alerte).toBe(false);
    expect(comparerMagasinTicket(null, null).alerte).toBe(false);
    // enseigne inconnue des deux côtés et pas de ville : rien à comparer
    expect(comparerMagasinTicket({ store: 'EPICERIE DU COIN' }, { nom: 'Leclerc', ville: 'Marseille' }).alerte).toBe(false);
  });
  it('sans ville lue : comparaison sur le département du code postal', () => {
    expect(comparerMagasinTicket({ store: 'Leclerc', address: '75011' }, { nom: 'Leclerc', codePostal: '13009' }).alerte).toBe(true);
    expect(comparerMagasinTicket({ store: 'Leclerc', address: '13008' }, { nom: 'Leclerc', codePostal: '13009' }).alerte).toBe(false);
  });
  it('outils : familles d\'enseigne et ville lue', () => {
    expect([...famillesEnseigne('SUPER U')]).toEqual(['u']);
    expect([...famillesEnseigne('Intermarché Super Tassigny')]).toEqual(['intermarche']);
    expect(villeLue('Avenue De L Europa, 13090 AIX EN PROVENCE')).toBe('aix en provence');
    expect(villeLue('Aix-en-Provence')).toBe('aix en provence');
  });
});

describe('chantier 244 — fonction de base absente', () => {
  it('PGRST202 ou « could not find the function » -> absente', () => {
    expect(fonctionAbsente({ code: 'PGRST202', message: 'x' })).toBe(true);
    expect(fonctionAbsente({ message: 'Could not find the function public.ranger_et_valider_proposition_scan' })).toBe(true);
    expect(fonctionAbsente({ code: 'P0001', message: 'réservé admin' })).toBe(false);
    expect(fonctionAbsente(null)).toBe(false);
  });
});

// Chantier 247 — même comparaison au moment du scan, contre le magasin de la séance de courses.
describe('chantier 247 — ticket scanné dans une séance ouverte ailleurs', () => {
  const seanceLeclerc = { nom: 'Leclerc', enseigne: 'Leclerc', ville: 'Marseille', codePostal: '13009' };
  it('ticket de Vero (29/11) : lu à Aix, séance au Leclerc de Marseille -> alerte (enseigne + ville)', () => {
    const r = comparerMagasinTicket({ store: 'Carrefour', address: 'Avenue De L Europa, 13090 AIX EN PROVENCE' }, seanceLeclerc);
    expect(r.alerte).toBe(true);
    expect(r.raisons).toEqual(expect.arrayContaining(['enseigne', 'ville']));
  });
  it('enseigne mal lue mais même ville -> alerte quand même (enseigne seule)', () => {
    expect(comparerMagasinTicket({ store: 'Carrefour', address: '13009 Marseille' }, seanceLeclerc).raisons).toEqual(['enseigne']);
  });
  it('ticket du bon magasin -> pas d\'alerte', () => {
    expect(comparerMagasinTicket({ store: 'E.LECLERC', address: 'Chemin du Roy d\'Espagne 13009 MARSEILLE' }, seanceLeclerc).alerte).toBe(false);
  });
  it('rien de lisible sur le ticket -> pas d\'alerte (comportement d\'avant)', () => {
    expect(comparerMagasinTicket({ store: '', address: '' }, seanceLeclerc).alerte).toBe(false);
  });
});
