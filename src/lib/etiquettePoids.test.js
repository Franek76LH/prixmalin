import { describe, it, expect } from 'vitest';
import {
  prixLigneTicket, lireNombre, prixConcorde, completerLecture, verifierEtiquette, depuisPrixKgTape,
  ressembleAuPoids, proposerEtiquette, messageErreurBase, kilos, euros, nomNouveauProduit, rayonsParCategorie,
} from './etiquettePoids';
import { messageRienReconnu } from './bilanFinCoursesCore';

// Ticket Carrefour Bonneveine du 06/12 (François).
const CAROTTE = { id: 'l-car', libelle_ticket: '4*CAROTTE FQC VRAC', prix_unitaire: 0.39, quantite: 1, montant_brut: 0.39, produit_id: 'p-car' };
const OIGNON = { id: 'l-oig', libelle_ticket: '4*OIGNON JAUNE', prix_unitaire: 0.51, quantite: 1 };

describe('chantier 259 — prix au kilo par l\'étiquette de la balance', () => {
  it('prix de la ligne : montant brut, sinon prix × quantité', () => {
    expect(prixLigneTicket(CAROTTE)).toBe(0.39);
    expect(prixLigneTicket({ prix_unitaire: 0.5, quantite: 2 })).toBe(1);
    expect(prixLigneTicket({ prix_unitaire: null })).toBeNull();
  });
  it('nombres tapés à la française', () => {
    expect(lireNombre('1,49')).toBe(1.49);
    expect(lireNombre('1.49 €/kg')).toBe(1.49);
    expect(lireNombre('')).toBeNull();
    expect(lireNombre('0')).toBeNull();
  });
  it('concordance à 3 centimes ou 5 % près (même règle que la base)', () => {
    expect(prixConcorde(0.39, 0.39)).toBe(true);
    expect(prixConcorde(0.42, 0.39)).toBe(true);
    expect(prixConcorde(0.43, 0.39)).toBe(false);
    expect(prixConcorde(10.4, 10)).toBe(true);
    expect(prixConcorde(10.6, 10)).toBe(false);
  });
  it('lecture : deux valeurs sur trois suffisent', () => {
    expect(completerLecture({ poids_kg: 0.262, prix_kg: 1.49, prix_total: 0.39 })).toEqual({ poids_kg: 0.262, prix_kg: 1.49, prix_total: 0.39 });
    expect(completerLecture({ poids_kg: null, prix_kg: 1.5, prix_total: 0.51 }).poids_kg).toBe(0.34);
    expect(completerLecture({ poids_kg: 0.34, prix_kg: null, prix_total: 0.51 }).prix_kg).toBe(1.5);
    expect(completerLecture({ poids_kg: null, prix_kg: 1.5, prix_total: null })).toMatchObject({ poids_kg: null, prix_kg: 1.5 });
  });
  it('verdict : bon, écart (mauvaise étiquette), incomplet, impossible', () => {
    expect(verifierEtiquette({ poids_kg: 0.262, prix_kg: 1.49, ligne: CAROTTE })).toMatchObject({ ok: true, prixCalcule: 0.39, prixTicket: 0.39 });
    const ecart = verifierEtiquette({ poids_kg: 0.5, prix_kg: 1.49, ligne: CAROTTE });
    expect(ecart).toMatchObject({ ok: false, raison: 'ecart' });
    expect(ecart.message).toContain('0,75 €');
    expect(ecart.message).toContain('0,39 €');
    expect(verifierEtiquette({ poids_kg: null, prix_kg: 1.49, ligne: CAROTTE }).raison).toBe('incomplet');
    expect(verifierEtiquette({ poids_kg: 262, prix_kg: 1.49, ligne: CAROTTE }).raison).toBe('impossible');
  });
  it('à la main : le prix au kilo seul, le poids se déduit du ticket et concorde toujours', () => {
    const v = depuisPrixKgTape('1,49', CAROTTE);
    expect(v).toEqual({ poids_kg: 0.262, prix_kg: 1.49 });
    expect(verifierEtiquette({ ...v, ligne: CAROTTE }).ok).toBe(true);
    expect(depuisPrixKgTape('', CAROTTE).poids_kg).toBeNull();
  });
  it('quelles lignes ont le bouton « ⚖️ Prix au kilo »', () => {
    // reliée à un produit au poids, sans format « 1 kg » : oui
    expect(proposerEtiquette(CAROTTE, { type_unite: 'poids' }, null)).toBe(true);
    // déjà au kilo : non
    expect(proposerEtiquette(CAROTTE, { type_unite: 'poids' }, { quantite_nette: '1.000', unite_quantite: 'kg' })).toBe(false);
    // produit en boîte : non
    expect(proposerEtiquette(CAROTTE, { type_unite: 'volume' }, null)).toBe(false);
    // inconnue mais « VRAC / FQC » ou marquée sans code-barres : oui
    expect(proposerEtiquette({ ...OIGNON, libelle_ticket: '4*CLEMENT.CORSE FQC' })).toBe(true);
    expect(proposerEtiquette({ ...OIGNON, sans_code_barres: true })).toBe(true);
    // inconnue ordinaire : non (le code-barres reste le bon geste)
    expect(proposerEtiquette(OIGNON)).toBe(false);
    expect(proposerEtiquette({ ...CAROTTE, prix_unitaire: null, montant_brut: null }, { type_unite: 'poids' })).toBe(false);
  });
  it('ressemble au poids : VRAC, FQC, KG en mot entier', () => {
    expect(ressembleAuPoids({ libelle_ticket: 'CAROTTE FQC VRAC' })).toBe(true);
    expect(ressembleAuPoids({ libelle: 'POMME GALA KG' })).toBe(true);
    expect(ressembleAuPoids({ libelle_ticket: 'BANANE VRAC' })).toBe(true);
    expect(ressembleAuPoids({ libelle_ticket: 'VRACKO SAUCE' })).toBe(false);
    expect(ressembleAuPoids({ libelle_ticket: '4*1KG HACHE' })).toBe(false);
  });
  it('erreurs de la base en phrases', () => {
    expect(messageErreurBase({ code: 'INCOHERENT', prix_calcule: 0.75, prix_ticket: 0.39 })).toContain('0,75 €');
    expect(messageErreurBase({ code: 'PAS_AU_POIDS' })).toMatch(/vrac/);
    expect(messageErreurBase(null)).toMatch(/réessaie/);
  });
  it('affichages', () => {
    expect(kilos(0.262)).toBe('262 g');
    expect(kilos(1.25)).toBe('1,25 kg');
    expect(euros(1.5)).toBe('1,50 €');
  });
  it('fin de courses : conseil « étiquette » quand des lignes ressemblent à du vrac', () => {
    const bilan = (libelles) => ({ avecTicket: true, retrouves: [], enPlus: [], nonReconnues: libelles.map(l => ({ libelle: l })) });
    expect(messageRienReconnu(bilan(['4*CAROTTE FQC VRAC', 'LAIT'])).conseilPoids).toMatch(/étiquette de la balance/);
    expect(messageRienReconnu(bilan(['LAIT', 'PATES'])).conseilPoids).toBeNull();
  });
});

import { pistesProduit, proposerProduits } from './etiquettePoids';
describe('chantier 285 — produit proposé d\'après le ticket et l\'étiquette', () => {
  it('les trois paquets de François (19/12)', () => {
    expect(pistesProduit('1XENTRECOTE***', 'VIANDE BOVINE 1X ENTRECOTE***')).toEqual(['entrecote']);
    expect(pistesProduit('BOUDIN BLANC FOIE GRAS 10%', 'Boudin blanc au Foie de Canard à cuire - 10% de Foie Gras de Canard').slice(0, 2)).toEqual(['boudin blanc', 'boudin']);
    expect(pistesProduit(null, null)).toEqual([]);
  });
  it('s\'arrête à la première piste qui trouve, et survit à une panne', async () => {
    const vus = [];
    const chercher = async (t) => { vus.push(t); if (t === 'boudin blanc') throw new Error('réseau'); return t === 'boudin' ? [{ id: 'p', nom: 'Boudins blancs' }] : []; };
    expect(await proposerProduits(chercher, 'BOUDIN BLANC FOIE GRAS 10%', null)).toEqual([{ id: 'p', nom: 'Boudins blancs' }]);
    expect(vus).toEqual(['boudin blanc', 'boudin']);
    expect(await proposerProduits(async () => [], 'XYZ', null)).toEqual([]);
  });
});

describe('chantier 313 — créer le produit quand il n\'existe pas', () => {
  it('nom de la fiche : ce qui est tapé, sans chiffre ni poids, une majuscule', () => {
    expect(nomNouveauProduit('Filet de sole tropicale')).toBe('Filet de sole tropicale');
    expect(nomNouveauProduit('  langoustines   cuites 276 g ')).toBe('Langoustines cuites');
    expect(nomNouveauProduit('FILET DE SOLE TROPICALE CAISS')).toBe('Filet de sole tropicale caiss');
    expect(nomNouveauProduit('Cœur de bœuf')).toBe('Cœur de bœuf');
  });
  it('rien d\'utilisable : on passe au texte suivant, puis null', () => {
    expect(nomNouveauProduit('', 'ab', 'Entrecôte')).toBe('Entrecôte');
    expect(nomNouveauProduit('12', null, undefined)).toBeNull();
    expect(nomNouveauProduit()).toBeNull();
  });
  it('rayons groupés par catégorie, dans l\'ordre reçu', () => {
    expect(rayonsParCategorie([
      { id: 'a', nom: 'Poisson frais', categorie: 'Poissons' },
      { id: 'b', nom: 'Fruits de mer', categorie: 'Poissons' },
      { id: 'c', nom: 'Charcuterie', categorie: 'Viandes' },
      { nom: 'sans id' },
    ])).toEqual([
      { categorie: 'Poissons', rayons: [{ id: 'a', nom: 'Poisson frais' }, { id: 'b', nom: 'Fruits de mer' }] },
      { categorie: 'Viandes', rayons: [{ id: 'c', nom: 'Charcuterie' }] },
    ]);
    expect(rayonsParCategorie(null)).toEqual([]);
  });
});
