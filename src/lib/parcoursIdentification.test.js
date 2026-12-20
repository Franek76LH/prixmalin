import { ligneDejaSurCeProduit, messageDejaSurCeProduit } from './parcoursIdentification';
import { describe, it, expect, vi } from 'vitest';
import {
  creerParcoursIdentification, fileDepuis, doubleLectureRequise, AVERTISSEMENT_AUCUNE_INFO,
  PHASE_CAMERA, PHASE_VERIFICATION, PHASE_REFUS, PHASE_SUCCES, PHASE_FIN, PHRASE_ENGAGEMENT,
} from './parcoursIdentification';
import { SOURCE_BASE, SOURCE_OFF, SOURCE_AUCUNE, offPourCreation, ficheVerification, RECHERCHE_INCONNU, iaPourCreation, appliquerRangement, demanderRangement } from './scanDepuisHistorique';

// Ticket Intermarché Aix du 08/11 : 3 lignes à identifier + 1 reconnue.
const RUMSTECK = { id: 'l-rum', libelle_ticket: 'V.BOVINE 1 X RUMSTEC', statut_validation_produit: 'non_valide', prix_unitaire: 9.9, numero_ligne: 2 };
const BANANE = { id: 'l-ban', libelle_ticket: 'BANANE VRAC', statut_validation_produit: 'non_valide', produit_suggere_ia_id: 'p-banane', prix_unitaire: 1.2, numero_ligne: 3 };
const CHOU = { id: 'l-chou', libelle_ticket: 'CHOU FLEUR PIECE', statut_validation_produit: 'non_valide', prix_unitaire: 2.79, numero_ligne: 4 };
const CAFE = { id: 'l-cafe', libelle_ticket: 'POT CAFE FORTE X44 C', statut_validation_produit: 'valide', produit_id: 'p-cafe', numero_ligne: 1 };
const TICKET = [CAFE, RUMSTECK, BANANE, CHOU];

const BIERE = { id: 'v-biere', produit_id: 'p-biere', actif: true, quantite_nette: 500, unite_quantite: 'ml', produits: { nom_reference: 'Bière' }, marques: { nom: '8.6' } };
const OFF_BIERE = { product_name: 'Beer', product_name_fr: 'Bière blonde', brands: '8.6', quantity: '500 ml', image_front_url: 'https://images.openfoodfacts.org/x/front.400.jpg' };

function deps(over = {}) {
  return {
    chercherVarianteParCode: vi.fn().mockResolvedValue({ connu: false, variante: null }),
    chercherOff: vi.fn().mockResolvedValue({}),
    relier: vi.fn().mockResolvedValue({ data: null, error: null }),
    creerDepuisCode: vi.fn().mockResolvedValue({ data: { succes: true, produit_id: 'p', variante_produit_id: 'v', a_completer: false }, error: null }),
    annuler: vi.fn().mockResolvedValue({ data: { succes: true, prix_supprimes: 1 }, error: null }),
    ...over,
  };
}
const connu = () => ({ chercherVarianteParCode: vi.fn().mockResolvedValue({ connu: true, variante: BIERE }) });
const parcours = (d, opts = {}) => creerParcoursIdentification({
  lignes: TICKET, ligneDepartId: 'l-chou', deps: d, attendre: () => Promise.resolve(), journal: { info: vi.fn() }, ...opts,
});
const rienEcrit = (d) => {
  expect(d.relier).not.toHaveBeenCalled();
  expect(d.creerDepuisCode).not.toHaveBeenCalled();
};

describe('file des lignes', () => {
  it('part de la ligne choisie, puis boucle ; les lignes reconnues sont exclues', () => {
    expect(fileDepuis(TICKET, 'l-chou').map(l => l.id)).toEqual(['l-chou', 'l-rum', 'l-ban']);
    expect(fileDepuis(TICKET, 'l-rum').map(l => l.id)).toEqual(['l-rum', 'l-ban', 'l-chou']);
    expect(fileDepuis(TICKET, 'inconnue').map(l => l.id)).toEqual(['l-rum', 'l-ban', 'l-chou']);
  });
  it('phrase d\'engagement', () => {
    expect(PHRASE_ENGAGEMENT).toBe('Vérifie bien : chaque produit confirmé aide tout le monde à comparer juste.');
  });
});

describe('(1) AUCUNE écriture avant « ✓ C\'est bien ça »', () => {
  it('scan d\'un code connu (bière sur CHOU FLEUR) puis ✗ : aucune RPC d\'écriture, caméra rouverte sur la même ligne', async () => {
    const d = deps(connu());
    const p = parcours(d);
    expect(p.etat().phase).toBe(PHASE_CAMERA);
    expect(p.etat().ligne.id).toBe('l-chou');

    await p.codeLu('8712000900045');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().recherche.fiche).toMatchObject({ nom: 'Bière', marque: '8.6', format: '500 ml', source: SOURCE_BASE });
    rienEcrit(d); // la fiche s'affiche : toujours rien d'écrit

    p.refuser();
    expect(p.etat().phase).toBe(PHASE_CAMERA);
    expect(p.etat().ligne.id).toBe('l-chou');
    expect(p.etat().refus).toBe(1);
    rienEcrit(d);
  });

  it('le refus est tracé dans la console : [C119] refus — <ean> — <ligne>', async () => {
    const journal = { info: vi.fn() };
    const p = parcours(deps(connu()), { journal });
    await p.codeLu('8712000900045');
    p.refuser();
    expect(journal.info).toHaveBeenCalledWith('[C119] refus — 8712000900045 — CHOU FLEUR PIECE');
  });

  it('code inconnu (OFF) puis ✗ : rien d\'écrit non plus', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE) });
    const p = parcours(d);
    await p.codeLu('3017620422003');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    p.refuser();
    rienEcrit(d);
  });

  it('« Passer cette ligne » n\'écrit rien et passe à la suivante', async () => {
    const d = deps(connu());
    const p = parcours(d);
    await p.codeLu('8712000900045');
    p.passer();
    expect(p.etat().ligne.id).toBe('l-rum');
    expect(p.etat().passees).toBe(1);
    rienEcrit(d);
  });

  it('confirmer hors de l\'écran de vérification ne fait rien', async () => {
    const d = deps(connu());
    const p = parcours(d);
    await p.confirmer();
    rienEcrit(d);
  });
});

describe('(2) après ✓, la bonne RPC selon le cas', () => {
  it('code connu -> relier_variante_scan_code_barres(ligne, produit, variante, libelle_ticket)', async () => {
    const d = deps(connu());
    const p = parcours(d);
    await p.codeLu('8712000900045');
    await p.confirmer();
    expect(d.relier).toHaveBeenCalledWith({ ligneId: 'l-chou', produitId: 'p-biere', varianteId: 'v-biere', libelleAlias: 'CHOU FLEUR PIECE' });
    expect(d.creerDepuisCode).not.toHaveBeenCalled();
  });

  it('code inconnu, OFF répond -> creer_produit_depuis_code_barres avec le JSON OFF (nom français confirmé)', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE) });
    const p = parcours(d);
    await p.codeLu('3017620422003');
    expect(p.etat().recherche.fiche).toMatchObject({ nom: 'Bière blonde', marque: '8.6', format: '500 ml', source: SOURCE_OFF });
    await p.confirmer();
    expect(d.creerDepuisCode).toHaveBeenCalledWith({ ligneId: 'l-chou', code: '3017620422003', off: { ...OFF_BIERE, product_name: 'Bière blonde' } });
    expect(d.relier).not.toHaveBeenCalled();
  });

  it('code inconnu, OFF muet -> (après double lecture) creer_produit_depuis_code_barres avec {} ; fiche = texte de caisse, sans photo', async () => {
    const d = deps({ chercherOff: vi.fn().mockRejectedValue(new Error('offline')) });
    const p = parcours(d);
    await p.codeLu('3017620422003');
    expect(p.etat().recherche.fiche).toEqual({ nom: 'CHOU FLEUR PIECE', marque: null, format: null, photoOff: null, source: SOURCE_AUCUNE, rayon: null });
    p.rescannerPourConfirmer();
    await p.codeLu('3017620422003');
    await p.confirmer();
    expect(d.creerDepuisCode).toHaveBeenCalledWith({ ligneId: 'l-chou', code: '3017620422003', off: {} });
  });

  it('RPC absente -> « Indisponible pour le moment », retour sur la fiche, ligne non comptée', async () => {
    const d = deps({ ...connu(), relier: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }) });
    const p = parcours(d);
    await p.codeLu('8712000900045');
    await p.confirmer();
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().message).toMatch(/Indisponible pour le moment/);
    expect(p.etat().confirmes).toBe(0);
    expect(p.etat().ligne.id).toBe('l-chou');
  });
});

describe('(3) préfixe 2 -> refus sans écriture', () => {
  it('code boucherie sur le rumsteck : écran de refus, aucune lecture ni écriture', async () => {
    const d = deps();
    const p = creerParcoursIdentification({ lignes: TICKET, ligneDepartId: 'l-rum', deps: d, attendre: () => Promise.resolve() });
    await p.codeLu('2401234009905');
    expect(p.etat().phase).toBe(PHASE_REFUS);
    expect(p.etat().message).toMatch(/poids variable, non réutilisable/i);
    expect(d.chercherVarianteParCode).not.toHaveBeenCalled();
    rienEcrit(d);
    // « Scanner un autre code » : caméra rouverte sur la même ligne
    p.scannerAutre();
    expect(p.etat().phase).toBe(PHASE_CAMERA);
    expect(p.etat().ligne.id).toBe('l-rum');
  });

  it('produit archivé -> écran de refus, rien d\'écrit', async () => {
    const d = deps({ chercherVarianteParCode: vi.fn().mockResolvedValue({ connu: true, variante: { ...BIERE, actif: false } }) });
    const p = parcours(d);
    await p.codeLu('8712000900045');
    expect(p.etat().phase).toBe(PHASE_REFUS);
    expect(p.etat().message).toMatch(/archivé/i);
    rienEcrit(d);
  });
});

describe('(4) enchaînement automatique puis « Ticket complet »', () => {
  it('✓ -> ✓ animé -> ligne suivante, caméra rouverte ; après la dernière -> fin, complet', async () => {
    const d = deps(connu());
    const vus = [];
    const p = creerParcoursIdentification({
      lignes: TICKET, ligneDepartId: 'l-chou', deps: d, journal: { info: vi.fn() },
      attendre: () => { vus.push(p.etat().phase); return Promise.resolve(); },
    });
    for (const attendue of ['l-chou', 'l-rum', 'l-ban']) {
      expect(p.etat().phase).toBe(PHASE_CAMERA);
      expect(p.etat().ligne.id).toBe(attendue);
      await p.codeLu('8712000900045');
      p.accepterDoublon(); // chantier 289 : ce test range le même code sur trois lignes différentes, exprès
      await p.confirmer();
    }
    expect(vus).toEqual([PHASE_SUCCES, PHASE_SUCCES, PHASE_SUCCES]); // le ✓ animé passe à chaque fois
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(true);
    expect(p.etat().confirmes).toBe(3);
    expect(d.relier).toHaveBeenCalledTimes(3);
  });

  it('position « ligne N / total » suit l\'avancement', async () => {
    const p = parcours(deps(connu()));
    expect(p.position()).toEqual({ rang: 1, total: 3 });
    await p.codeLu('8712000900045');
    await p.confirmer();
    expect(p.position()).toEqual({ rang: 2, total: 3 });
  });

  it('une ligne passée reste en attente : fin, mais PAS « complet »', async () => {
    const p = parcours(deps(connu()));
    p.passer(); p.passer(); p.passer();
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(false);
    expect(p.etat().passees).toBe(3);
  });

  it('ticket sans ligne à identifier -> fin complet d\'emblée', () => {
    const p = creerParcoursIdentification({ lignes: [CAFE], deps: deps() });
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(true);
  });
});

describe('« ↩ Annuler » dans l\'en-tête', () => {
  it('après ✓ : annulable ; annuler -> annuler_scan_ligne_ticket, la ligne revient en tête, caméra rouverte dessus', async () => {
    const d = deps(connu());
    const p = parcours(d);
    await p.codeLu('8712000900045');
    await p.confirmer();
    expect(p.etat().annulable).toMatchObject({ ligneId: 'l-chou', libelle: 'Bière · 8.6 · 500 ml' });
    expect(p.etat().ligne.id).toBe('l-rum');
    const r = await p.annuler();
    expect(r.ok).toBe(true);
    expect(d.annuler).toHaveBeenCalledWith('l-chou');
    expect(p.etat().phase).toBe(PHASE_CAMERA);
    expect(p.etat().ligne.id).toBe('l-chou');
    expect(p.etat().ligne.statut_validation_produit).toBe('non_valide');
    expect(p.etat().confirmes).toBe(0);
    expect(p.etat().annulable).toBeNull();
  });

  it('annuler PENDANT le ✓ animé : l\'enchaînement ne saute pas la ligne annulée', async () => {
    const d = deps(connu());
    let relacher;
    const p = creerParcoursIdentification({ lignes: TICKET, ligneDepartId: 'l-chou', deps: d, attendre: () => new Promise(r => { relacher = r; }) });
    await p.codeLu('8712000900045');
    const confirmation = p.confirmer();
    await Promise.resolve(); await Promise.resolve();
    expect(p.etat().phase).toBe(PHASE_SUCCES);
    await p.annuler();
    relacher();
    await confirmation;
    expect(p.etat().ligne.id).toBe('l-chou');
    expect(p.etat().phase).toBe(PHASE_CAMERA);
  });

  it('refus de la base -> message, rien ne bouge', async () => {
    const d = deps({ ...connu(), annuler: vi.fn().mockResolvedValue({ data: { succes: false, message: 'Déjà annulé.' }, error: null }) });
    const p = parcours(d);
    await p.codeLu('8712000900045');
    await p.confirmer();
    await p.annuler();
    expect(p.etat().message).toBe('Déjà annulé.');
    expect(p.etat().ligne.id).toBe('l-rum');
    expect(p.etat().confirmes).toBe(1);
  });

  it('expiration des 8 s : le bouton disparaît, rien d\'autre', async () => {
    const p = parcours(deps(connu()));
    await p.codeLu('8712000900045');
    await p.confirmer();
    p.expirerAnnulation();
    expect(p.etat().annulable).toBeNull();
    expect(p.etat().confirmes).toBe(1);
  });
});

describe('fiche et JSON de création', () => {
  it('offPourCreation : {} reste {}, le nom français devient product_name', () => {
    expect(offPourCreation({})).toEqual({});
    expect(offPourCreation(null)).toEqual({});
    expect(offPourCreation({ product_name: 'Beer', product_name_fr: 'Bière' }).product_name).toBe('Bière');
    expect(offPourCreation({ brands: 'X' })).toEqual({ brands: 'X' });
  });
  it('format OFF depuis product_quantity + unité quand quantity manque', () => {
    expect(ficheVerification({ statut: RECHERCHE_INCONNU, off: { product_name: 'X', product_quantity: 330, product_quantity_unit: 'ml' } }).format).toBe('330 ml');
  });
});

// ── Correctif du 09/11 : double lecture quand personne ne connaît le code ──
// Cas réel : 11128663 lu sur V.BOVINE 1 X RUMSTEC (étiquette 2250328887977).
describe('cas « aucune info » : seconde lecture identique obligatoire avant de créer', () => {
  const OFF_MUET = { chercherOff: vi.fn().mockResolvedValue({}) };
  const rumsteck = (d, opts = {}) => creerParcoursIdentification({
    lignes: TICKET, ligneDepartId: 'l-rum', deps: d, attendre: () => Promise.resolve(), journal: { info: vi.fn() }, ...opts,
  });

  it('avertissement exact', () => {
    expect(AVERTISSEMENT_AUCUNE_INFO).toBe('Produit inconnu partout. Vérifie que le code affiché est bien celui imprimé sous les barres du produit.');
  });

  it('code partiel 11128663 (EAN-8) : fiche « aucune info », double lecture exigée', async () => {
    const p = rumsteck(deps(OFF_MUET));
    await p.codeLu('11128663');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().recherche.fiche.source).toBe(SOURCE_AUCUNE);
    expect(p.etat().doubleLecture).toEqual({ code: '11128663', relu: false });
    expect(doubleLectureRequise(p.etat().recherche)).toBe(true);
  });

  it('sans double lecture : « Créer quand même » n\'écrit RIEN, même appelé plusieurs fois', async () => {
    const d = deps(OFF_MUET);
    const p = rumsteck(d);
    await p.codeLu('11128663');
    await p.confirmer();
    await p.confirmer();
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    rienEcrit(d);
  });

  it('deux lectures identiques -> creer_produit_depuis_code_barres avec p_off = {}', async () => {
    const d = deps(OFF_MUET);
    const journal = { info: vi.fn() };
    const p = rumsteck(d, { journal });
    await p.codeLu('11128663');
    p.rescannerPourConfirmer();
    expect(p.etat().phase).toBe(PHASE_CAMERA);
    expect(p.etat().ligne.id).toBe('l-rum');
    expect(p.etat().message).toBe('Relis le même code pour confirmer : 11128663');
    rienEcrit(d);
    await p.codeLu('11128663');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().doubleLecture).toEqual({ code: '11128663', relu: true });
    expect(d.chercherVarianteParCode).toHaveBeenCalledTimes(1); // pas de nouvelle recherche
    rienEcrit(d); // relu, mais toujours rien d'écrit tant qu'on ne confirme pas
    await p.confirmer();
    expect(d.creerDepuisCode).toHaveBeenCalledTimes(1);
    expect(d.creerDepuisCode).toHaveBeenCalledWith({ ligneId: 'l-rum', code: '11128663', off: {} });
    expect(journal.info).toHaveBeenCalledWith('[C119] double lecture — identique — 11128663 / 11128663');
  });

  it('lectures différentes -> aucune écriture, on repart sur la fiche du nouveau code', async () => {
    const d = deps(OFF_MUET);
    const p = rumsteck(d);
    await p.codeLu('11128663');
    p.rescannerPourConfirmer();
    await p.codeLu('3017620422003');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().recherche.code).toBe('3017620422003');
    expect(p.etat().doubleLecture).toEqual({ code: '3017620422003', relu: false }); // nouveau code, nouvelle double lecture
    await p.confirmer();
    rienEcrit(d);
  });

  it('la vraie étiquette relue (préfixe 2) -> refus poids variable, rien d\'écrit', async () => {
    const d = deps(OFF_MUET);
    const p = rumsteck(d);
    await p.codeLu('11128663');
    p.rescannerPourConfirmer();
    await p.codeLu('2250328887977');
    expect(p.etat().phase).toBe(PHASE_REFUS);
    rienEcrit(d);
  });

  it('« ✗ Ce n\'est pas ça » efface la relecture en cours', async () => {
    const d = deps(OFF_MUET);
    const p = rumsteck(d);
    await p.codeLu('11128663');
    p.refuser();
    expect(p.etat().doubleLecture).toBeNull();
    expect(p.etat().attenteRelecture).toBe(false);
    // re-scan du même code : nouvelle fiche, de nouveau non relue
    await p.codeLu('11128663');
    expect(p.etat().doubleLecture).toEqual({ code: '11128663', relu: false });
    await p.confirmer();
    rienEcrit(d);
  });

  it('cas « notre base » et « Open Food Facts » : pas de double lecture, ✓ écrit directement', async () => {
    const d1 = deps(connu());
    const p1 = parcours(d1);
    await p1.codeLu('8712000900045');
    expect(p1.etat().doubleLecture).toBeNull();
    await p1.confirmer();
    expect(d1.relier).toHaveBeenCalledTimes(1);

    const d2 = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE) });
    const p2 = parcours(d2);
    await p2.codeLu('3017620422003');
    expect(p2.etat().doubleLecture).toBeNull();
    await p2.confirmer();
    expect(d2.creerDepuisCode).toHaveBeenCalledTimes(1);
  });
});

// ── « Pas de code-barres (vrac, boucherie…) » ──────────────────────────────
// Constat iPhone : après avoir passé le rumsteck, la pastille affichait encore
// « 3 produits à scanner » — banane, chou-fleur, rumsteck n'auront jamais de code.
import { estAIdentifier, compterAIdentifier, compterAIdentifierParTicket, marquerSansCodeBarres, resumeDernierTicket } from './scanDepuisHistorique';

describe('lignes « sans code-barres » : hors de tous les compteurs', () => {
  const marquer = () => vi.fn().mockResolvedValue({ data: { succes: true, sans_code_barres: true }, error: null });

  it('une ligne marquée ne compte plus « à identifier » (pastille, compteur par ticket)', () => {
    const chou = { ...CHOU, ticket_id: 't1', sans_code_barres: true };
    expect(estAIdentifier(chou)).toBe(false);
    expect(compterAIdentifier([RUMSTECK, BANANE, chou])).toBe(2);
    expect(compterAIdentifierParTicket([{ ...RUMSTECK, ticket_id: 't1' }, chou]).get('t1')).toBe(1);
    // pastille de l'accueil : 0 restant -> éteinte
    expect(resumeDernierTicket({ id: 't1' }, compterAIdentifier([{ ...RUMSTECK, sans_code_barres: true }, chou]))).toBeNull();
  });

  it('ticket de 17 lignes reconnues + 3 sans code-barres = COMPLET', () => {
    const reconnues = Array.from({ length: 17 }, (_, i) => ({ id: `r${i}`, statut_validation_produit: 'valide' }));
    const vrac = [RUMSTECK, BANANE, CHOU].map(l => ({ ...l, sans_code_barres: true }));
    expect(compterAIdentifier([...reconnues, ...vrac])).toBe(0);
    // et l'écran plein s'ouvre directement sur « Ticket complet »
    const p = creerParcoursIdentification({ lignes: [...reconnues, ...vrac], deps: deps() });
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(true);
  });

  it('marquer dans l\'écran plein : RPC appelée, la ligne sort de « LIGNE n / N », enchaînement', async () => {
    const d = deps({ marquer: marquer() });
    const p = parcours(d);
    expect(p.position()).toEqual({ rang: 1, total: 3 });
    await p.sansCodeBarres();
    expect(d.marquer).toHaveBeenCalledWith('l-chou', true);
    expect(p.etat().ligne.id).toBe('l-rum');
    expect(p.position()).toEqual({ rang: 1, total: 2 });
    expect(p.etat().sansCode).toBe(1);
    rienEcrit(d);
  });

  it('les trois lignes vrac marquées -> « Ticket complet »', async () => {
    const d = deps({ marquer: marquer() });
    const p = parcours(d);
    await p.sansCodeBarres(); await p.sansCodeBarres(); await p.sansCodeBarres();
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(true);
    expect(p.etat().sansCode).toBe(3);
  });

  it('mélange : 1 confirmée + 2 sans code -> complet ; « LIGNE n / N » suit', async () => {
    const d = deps({ ...connu(), marquer: marquer() });
    const p = parcours(d);
    await p.codeLu('8712000900045');
    await p.confirmer();
    expect(p.position()).toEqual({ rang: 2, total: 3 });
    await p.sansCodeBarres();
    expect(p.position()).toEqual({ rang: 2, total: 2 });
    await p.sansCodeBarres();
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(true);
  });

  it('marquage depuis l\'écran de refus (poids variable du rumsteck)', async () => {
    const d = deps({ marquer: marquer() });
    const p = creerParcoursIdentification({ lignes: TICKET, ligneDepartId: 'l-rum', deps: d, attendre: () => Promise.resolve() });
    await p.codeLu('2250328887977');
    expect(p.etat().phase).toBe(PHASE_REFUS);
    await p.sansCodeBarres();
    expect(d.marquer).toHaveBeenCalledWith('l-rum', true);
    expect(p.etat().ligne.id).toBe('l-ban');
  });

  it('RPC en échec -> on enchaîne quand même, SANS marquer : message, ticket pas complet', async () => {
    const d = deps({ marquer: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }) });
    const p = parcours(d);
    await p.sansCodeBarres();
    expect(p.etat().ligne.id).toBe('l-rum');
    expect(p.etat().sansCode).toBe(0);
    expect(p.etat().passees).toBe(1);
    expect(p.etat().message).toMatch(/non marquée/);
    expect(p.position()).toEqual({ rang: 2, total: 3 }); // elle compte toujours
    await p.sansCodeBarres(); await p.sansCodeBarres();
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().complet).toBe(false);
  });

  it('refus de la base (ligne déjà rattachée) -> traité comme un échec', async () => {
    const r = await marquerSansCodeBarres({ ligneId: 'x', deps: { marquer: vi.fn().mockResolvedValue({ data: { succes: false, message: 'Ligne déjà rattachée à un produit.' }, error: null }) } });
    expect(r).toEqual({ ok: false, message: 'Ligne déjà rattachée à un produit.' });
  });

  it('LA CROIX ne modifie aucun état et n\'appelle rien', async () => {
    const d = deps({ ...connu(), marquer: marquer() });
    const p = parcours(d);
    await p.codeLu('8712000900045');
    const avant = p.etat();
    const bilan = p.fermer();
    expect(bilan).toEqual({ confirmes: 0, sansCode: 0, passees: 0 });
    expect(p.etat()).toBe(avant); // même objet : rien n'a bougé
    expect(d.marquer).not.toHaveBeenCalled();
    expect(d.annuler).not.toHaveBeenCalled();
    rienEcrit(d);
  });

  it('« Finalement j\'ai un code » : marquer(false), la ligne revient dans les compteurs et dans la file', async () => {
    const d = { marquer: vi.fn().mockResolvedValue({ data: { succes: true, sans_code_barres: false }, error: null }) };
    const chou = { ...CHOU, sans_code_barres: true };
    expect(compterAIdentifier([chou])).toBe(0);
    const r = await marquerSansCodeBarres({ ligneId: 'l-chou', valeur: false, deps: d });
    expect(d.marquer).toHaveBeenCalledWith('l-chou', false);
    expect(r.ok).toBe(true);
    const relue = { ...chou, sans_code_barres: r.sansCodeBarres }; // relecture de la base
    expect(compterAIdentifier([relue])).toBe(1);
    expect(fileDepuis([relue], 'l-chou').map(l => l.id)).toEqual(['l-chou']);
  });

  it('une ligne déjà marquée n\'entre pas dans la file de l\'écran plein', () => {
    expect(fileDepuis([RUMSTECK, { ...BANANE, sans_code_barres: true }, CHOU], 'l-rum').map(l => l.id)).toEqual(['l-rum', 'l-chou']);
  });
});

// Chantier 142 — garde-fou « ce produit ne ressemble pas à la ligne ».
import { avertissementLigneDifferente } from './parcoursIdentification';
describe('avertissementLigneDifferente (chantier 142)', () => {
  it('avertit quand le produit n’a aucun mot en commun avec la ligne (la bière sur le chou-fleur du 09/11)', () => {
    const message = avertissementLigneDifferente('CHOU FLEUR PIECE', { nom: 'Bière blonde', marque: '8.6' });
    expect(message).toMatch(/ne ressemble pas/);
    expect(message).toContain('CHOU FLEUR PIECE');
  });
  it('se tait quand un mot correspond (nom ou marque)', () => {
    expect(avertissementLigneDifferente('MPG MOUSSE CAFE', { nom: 'Mousse au café', marque: 'Monoprix Gourmet' })).toBeNull();
    expect(avertissementLigneDifferente('4*35,5 CL RED BULL R', { nom: 'Boisson énergisante', marque: 'Red Bull' })).toBeNull();
  });
  it('se tait quand il n’y a rien à comparer', () => {
    expect(avertissementLigneDifferente('', { nom: 'Bière blonde' })).toBeNull();
    expect(avertissementLigneDifferente('CHOU FLEUR', null)).toBeNull();
    expect(avertissementLigneDifferente('CHOU FLEUR', {})).toBeNull();
  });
});

// Chantier 151 — le rayon de la fiche à créer : proposé par la base à partir
// des catégories Open Food Facts, corrigeable d'un toucher, jamais imposé.
describe('chantier 151 — rayon proposé et rayon choisi', () => {
  const OFF_TAJINE = { product_name: 'La Tajine de Boeuf et ses Légumes du Soleil', brands: 'Fleury Michon', quantity: '350 g', categories_tags: ['fr:repas', 'fr:plats-avec-viande', 'fr:tajine'] };
  const PLATS = { id: 'sc-plats', nom: 'Plats cuisinés' };
  const SURGELES = { id: 'sc-surg', nom: 'Surgelés salés' };

  it('produit inconnu : le rayon déduit des catégories est affiché sur la fiche, sans rien écrire', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_TAJINE), devinerRayon: vi.fn().mockResolvedValue(PLATS) });
    const p = parcours(d);
    await p.codeLu('3302740368103');
    expect(d.devinerRayon).toHaveBeenCalledWith(OFF_TAJINE.categories_tags);
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().recherche.fiche.rayon).toBe('Plats cuisinés');
    expect(p.etat().recherche.rayonChoisi).toBeNull();
    expect(d.creerDepuisCode).not.toHaveBeenCalled();
  });

  it('confirmer sans rien toucher : les catégories partent à la base, aucun rayon imposé', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_TAJINE), devinerRayon: vi.fn().mockResolvedValue(PLATS) });
    const p = parcours(d);
    await p.codeLu('3302740368103');
    await p.confirmer();
    const envoye = d.creerDepuisCode.mock.calls[0][0].off;
    expect(envoye.categories_tags).toEqual(OFF_TAJINE.categories_tags);
    expect(envoye.rayon_choisi).toBeUndefined();
  });

  it('l\'utilisateur corrige le rayon : la fiche l\'affiche et il part sous rayon_choisi', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_TAJINE), devinerRayon: vi.fn().mockResolvedValue(PLATS) });
    const p = parcours(d);
    await p.codeLu('3302740368103');
    p.choisirRayon(SURGELES);
    expect(p.etat().recherche.fiche.rayon).toBe('Surgelés salés');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    await p.confirmer();
    expect(d.creerDepuisCode.mock.calls[0][0].off.rayon_choisi).toBe('sc-surg');
  });

  it('la base ne sait pas, ou l\'accès échoue : rayon vide, le parcours continue', async () => {
    for (const devinerRayon of [vi.fn().mockResolvedValue(null), vi.fn().mockRejectedValue(new Error('réseau')), undefined]) {
      const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_TAJINE), ...(devinerRayon ? { devinerRayon } : {}) });
      const p = parcours(d);
      await p.codeLu('3302740368103');
      expect(p.etat().phase).toBe(PHASE_VERIFICATION);
      expect(p.etat().recherche.fiche.rayon).toBeNull();
      await p.confirmer();
      expect(d.creerDepuisCode).toHaveBeenCalledTimes(1);
    }
  });

  it('sans catégories Open Food Facts, la base n\'est même pas interrogée', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue({ product_name: 'Café n 5 doux' }), devinerRayon: vi.fn() });
    const p = parcours(d);
    await p.codeLu('3667461000108');
    expect(d.devinerRayon).not.toHaveBeenCalled();
    expect(p.etat().recherche.fiche.rayon).toBeNull();
  });

  it('choisirRayon est sans effet pour un produit déjà connu, hors fiche, ou avec un rayon incomplet', async () => {
    const d = deps({ ...connu(), devinerRayon: vi.fn() });
    const p = parcours(d);
    expect(p.choisirRayon(SURGELES).phase).toBe(PHASE_CAMERA); // pas encore de fiche
    await p.codeLu('8714800038669');
    p.choisirRayon(SURGELES);
    expect(p.etat().recherche.rayonChoisi).toBeUndefined();
    expect(d.devinerRayon).not.toHaveBeenCalled();
    const d2 = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_TAJINE) });
    const p2 = parcours(d2);
    await p2.codeLu('3302740368103');
    p2.choisirRayon({ id: 'x' });
    p2.choisirRayon(null);
    expect(p2.etat().recherche.rayonChoisi).toBeNull();
  });

  it('offPourCreation : rayon choisi ajouté, même quand Open Food Facts est muet', () => {
    expect(offPourCreation({}, SURGELES)).toEqual({ rayon_choisi: 'sc-surg' });
    expect(offPourCreation({ product_name: 'X' }, null)).toEqual({ product_name: 'X' });
    expect(offPourCreation({}, null)).toEqual({});
  });
});

// Chantier 151, lot 2 — la fonction en ligne ranger-produit propose le rayon,
// le nom générique, la fiche à rejoindre et la marque. La fiche s'affiche sans
// l'attendre ; la confirmation l'attend ; rien n'est jamais bloqué.
describe('chantier 151, lot 2 — proposition de rangement', () => {
  const OFF_BIERE_EXTREME = { product_name: '8.6 Extreme', brands: 'Bavaria', quantity: '50 cl', categories_tags: ['en:beers'] };
  const BIERES = { id: 'sc-bieres', nom: 'Bières' };
  const PROP = { rayon: BIERES, nom_generique: 'Bière', produit: { id: 'p-biere', nom: 'Bière' }, marque: '8.6', certain: true };
  const tick = () => new Promise(r => setTimeout(r, 0));

  it('la fiche s\'affiche tout de suite ; la proposition la complète quand elle arrive', async () => {
    let livrer;
    const rangerProduit = vi.fn(() => new Promise(r => { livrer = r; }));
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), rangerProduit });
    const p = parcours(d);
    await p.codeLu('8714800026949');
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().recherche.rangement).toBeUndefined(); // pas encore arrivée
    expect(p.etat().recherche.fiche.nom).toBe('8.6 Extreme');
    expect(rangerProduit).toHaveBeenCalledWith({ off: OFF_BIERE_EXTREME, libelleTicket: 'CHOU FLEUR PIECE' });
    livrer(PROP); await tick();
    expect(p.etat().recherche.fiche).toMatchObject({ nom: '8.6 Extreme', rayon: 'Bières', range: 'Bière' });
    expect(d.creerDepuisCode).not.toHaveBeenCalled();
  });

  it('confirmer : la proposition part sous `ia`, réduite à ce que la base vérifie', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), rangerProduit: vi.fn().mockResolvedValue(PROP) });
    const p = parcours(d);
    await p.codeLu('8714800026949'); await tick();
    await p.confirmer();
    expect(d.creerDepuisCode.mock.calls[0][0].off.ia).toEqual({ nom_generique: 'Bière', marque: '8.6', sous_categorie_id: 'sc-bieres', produit_id: 'p-biere' });
  });

  it('confirmer AVANT l\'arrivée de la proposition : on l\'attend, puis on écrit avec elle', async () => {
    let livrer;
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), rangerProduit: vi.fn(() => new Promise(r => { livrer = r; })) });
    const p = parcours(d);
    await p.codeLu('8714800026949');
    const ecriture = p.confirmer();
    await tick();
    expect(d.creerDepuisCode).not.toHaveBeenCalled(); // on attend
    livrer(PROP);
    await ecriture;
    expect(d.creerDepuisCode.mock.calls[0][0].off.ia.produit_id).toBe('p-biere');
  });

  it('proposition absente, vide, illisible ou en échec : la création se fait comme au lot 1', async () => {
    for (const rangerProduit of [vi.fn().mockResolvedValue(null), vi.fn().mockResolvedValue({}), vi.fn().mockResolvedValue('x'), vi.fn().mockRejectedValue(new Error('réseau')), undefined]) {
      const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), ...(rangerProduit ? { rangerProduit } : {}) });
      const p = parcours(d);
      await p.codeLu('8714800026949'); await tick();
      expect(p.etat().recherche.fiche.range ?? null).toBeNull();
      await p.confirmer();
      expect(d.creerDepuisCode.mock.calls[0][0].off.ia).toBeUndefined();
      expect(d.creerDepuisCode.mock.calls[0][0].off.product_name).toBe('8.6 Extreme');
    }
  });

  it('la proposition ne répond jamais : on n\'attend pas au-delà du délai', async () => {
    const jamais = { rangerProduit: () => new Promise(() => {}) };
    expect(await demanderRangement({ off: OFF_BIERE_EXTREME, ligne: CHOU, deps: jamais, delaiMax: 20 })).toBeNull();
    expect(await demanderRangement({ off: {}, ligne: { libelle_ticket: '' }, deps: { rangerProduit: vi.fn() } })).toBeNull(); // rien à ranger
  });

  it('l\'utilisateur choisit un AUTRE rayon : la fiche existante proposée n\'est plus envoyée, le nom générique si', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), rangerProduit: vi.fn().mockResolvedValue(PROP) });
    const p = parcours(d);
    await p.codeLu('8714800026949'); await tick();
    p.choisirRayon({ id: 'sc-spirit', nom: 'Spiritueux & apéritifs' });
    expect(p.etat().recherche.fiche).toMatchObject({ rayon: 'Spiritueux & apéritifs', range: 'Bière' });
    await p.confirmer();
    const envoye = d.creerDepuisCode.mock.calls[0][0].off;
    expect(envoye.rayon_choisi).toBe('sc-spirit');
    expect(envoye.ia).toEqual({ nom_generique: 'Bière', marque: '8.6', sous_categorie_id: 'sc-bieres' });
  });

  it('un rayon choisi AVANT l\'arrivée de la proposition n\'est pas écrasé par elle', async () => {
    let livrer;
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), rangerProduit: vi.fn(() => new Promise(r => { livrer = r; })) });
    const p = parcours(d);
    await p.codeLu('8714800026949');
    p.choisirRayon({ id: 'sc-spirit', nom: 'Spiritueux & apéritifs' });
    livrer(PROP); await tick();
    expect(p.etat().recherche.fiche.rayon).toBe('Spiritueux & apéritifs');
    expect(p.etat().recherche.rayonChoisi).toEqual({ id: 'sc-spirit', nom: 'Spiritueux & apéritifs' });
  });

  it('une proposition qui arrive après le passage à un autre produit est ignorée', async () => {
    let livrer;
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE_EXTREME), rangerProduit: vi.fn(() => new Promise(r => { livrer = r; })) });
    const p = parcours(d);
    await p.codeLu('8714800026949');
    p.refuser();
    livrer(PROP); await tick();
    expect(p.etat().recherche?.rangement).toBeUndefined();
  });

  it('iaPourCreation et appliquerRangement : cas limites', () => {
    expect(iaPourCreation(null)).toBeNull();
    expect(iaPourCreation({})).toBeNull();
    expect(iaPourCreation({ rayon: BIERES })).toEqual({ sous_categorie_id: 'sc-bieres' });
    expect(offPourCreation({}, null, PROP)).toEqual({ ia: { nom_generique: 'Bière', marque: '8.6', sous_categorie_id: 'sc-bieres', produit_id: 'p-biere' } });
    const connue = { statut: 'connu', fiche: { nom: 'X' } };
    expect(appliquerRangement(connue, PROP)).toBe(connue); // produit déjà connu : rien à ranger
    const inconnue = { statut: RECHERCHE_INCONNU, rayon: null, rayonChoisi: null, fiche: { nom: 'X', rayon: null } };
    expect(appliquerRangement(inconnue, null)).toEqual({ ...inconnue, rangement: null });
    expect(appliquerRangement(inconnue, { rayon: BIERES, nom_generique: 'Bière', produit: null, marque: null }).fiche).toEqual({ nom: 'X', rayon: 'Bières', range: 'Bière' });
  });
});

describe('chantier 239 — articles identiques : un seul scan', () => {
  const PATES_1 = { id: 'l-p1', libelle_ticket: 'BARILLA LINGUINE 500', statut_validation_produit: 'non_valide', prix_unitaire: 1.07, numero_ligne: 1 };
  const PATES_2 = { id: 'l-p2', libelle_ticket: 'barilla  linguine 500 ', statut_validation_produit: 'non_valide', prix_unitaire: 1.07, numero_ligne: 2 };
  const PATES_CHERES = { id: 'l-p3', libelle_ticket: 'BARILLA LINGUINE 500', statut_validation_produit: 'non_valide', prix_unitaire: 1.29, numero_ligne: 3 };
  const AUTRE = { id: 'l-x', libelle_ticket: 'PEPSI ZERO', statut_validation_produit: 'non_valide', prix_unitaire: 1.13, numero_ligne: 4 };
  const lignes = [PATES_1, PATES_2, PATES_CHERES, AUTRE];
  const PATES = { id: 'v-pates', produit_id: 'p-pates', actif: true, quantite_nette: 0.5, unite_quantite: 'kg', produits: { nom_reference: 'Linguine' }, marques: { nom: 'Barilla' } };
  const p239 = (d) => creerParcoursIdentification({ lignes, ligneDepartId: 'l-p1', deps: d, attendre: () => Promise.resolve(), journal: { info: vi.fn() } });

  it('lignesIdentiques : même texte (casse, espaces ignorés) ET même prix ; jamais sans texte ni sans prix', async () => {
    const { lignesIdentiques } = await import('./parcoursIdentification');
    expect(lignesIdentiques(lignes, PATES_1).map(l => l.id)).toEqual(['l-p2']);
    expect(lignesIdentiques(lignes, AUTRE)).toEqual([]);
    expect(lignesIdentiques([{ ...PATES_1, id: 'a', libelle_ticket: '' }, { ...PATES_2, id: 'b', libelle_ticket: '' }], { ...PATES_1, id: 'a', libelle_ticket: '' })).toEqual([]);
    expect(lignesIdentiques([{ ...PATES_2, prix_unitaire: null }], { ...PATES_1, prix_unitaire: null })).toEqual([]);
    expect(lignesIdentiques([{ ...PATES_2, statut_validation_produit: 'valide', produit_id: 'p' }], PATES_1)).toEqual([]);
  });

  it('code connu : le scan relie aussi la ligne identique, pas celle d\'un autre prix ; elle sort de la file', async () => {
    const d = deps({ chercherVarianteParCode: vi.fn().mockResolvedValue({ connu: true, variante: PATES }) });
    const p = p239(d);
    await p.codeLu('8076809513388');
    await p.confirmer();
    expect(d.relier).toHaveBeenCalledTimes(2);
    expect(d.relier).toHaveBeenNthCalledWith(2, { ligneId: 'l-p2', produitId: 'p-pates', varianteId: 'v-pates', libelleAlias: 'barilla  linguine 500' });
    expect(p.etat().confirmes).toBe(2);
    expect(p.etat().ligne.id).toBe('l-p3');
    expect(p.position().total).toBe(4);
  });

  it('produit créé : la ligne identique est reliée à la variante créée', async () => {
    const d = deps({ chercherOff: vi.fn().mockResolvedValue(OFF_BIERE) });
    const p = p239(d);
    await p.codeLu('3017620422003');
    await p.confirmer();
    expect(d.creerDepuisCode).toHaveBeenCalledTimes(1);
    expect(d.relier).toHaveBeenCalledWith(expect.objectContaining({ ligneId: 'l-p2', produitId: 'p', varianteId: 'v' }));
    expect(p.etat().confirmes).toBe(2);
  });

  it('la ligne identique refusée par la base reste à identifier', async () => {
    const relier = vi.fn()
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { succes: false, message: 'non' }, error: null });
    const d = deps({ relier, chercherVarianteParCode: vi.fn().mockResolvedValue({ connu: true, variante: PATES }) });
    const p = p239(d);
    await p.codeLu('8076809513388');
    await p.confirmer();
    expect(p.etat().confirmes).toBe(1);
    expect(p.etat().ligne.id).toBe('l-p2');
  });

  it('↩ Annuler défait aussi la ligne identique', async () => {
    let finAttente;
    const d = deps({ chercherVarianteParCode: vi.fn().mockResolvedValue({ connu: true, variante: PATES }) });
    const p = creerParcoursIdentification({ lignes, ligneDepartId: 'l-p1', deps: d, attendre: () => new Promise(r => { finAttente = r; }), journal: { info: vi.fn() } });
    await p.codeLu('8076809513388');
    const confirmation = p.confirmer();
    await new Promise(r => setTimeout(r, 0));
    expect(p.etat().phase).toBe(PHASE_SUCCES);
    expect(p.etat().identiquesReliees).toBe(1);
    await p.annuler();
    expect(d.annuler).toHaveBeenCalledTimes(2);
    expect(p.etat().confirmes).toBe(0);
    expect(p.etat().ligne.id).toBe('l-p1');
    finAttente(); await confirmation;
    expect(p.restantes()).toBe(4);
  });
});

describe('chantier 283 — écran de vérification sans impasse', () => {
  const MISES = { id: 'l-mb', libelle_ticket: 'MISE EN BOUCHE BUTTERNUT CHORIZ', statut_validation_produit: 'non_valide', prix_unitaire: 4.9, numero_ligne: 1 };
  const ENTRECOTE = { id: 'l-en', libelle_ticket: '1XENTRECOTE***', statut_validation_produit: 'non_valide', prix_unitaire: 6.61, numero_ligne: 2 };
  const p2 = (d) => creerParcoursIdentification({ lignes: [MISES, ENTRECOTE], ligneDepartId: 'l-mb', deps: d, attendre: () => Promise.resolve(), journal: { info: vi.fn() } });

  it('code confirmé par le lecteur (ou tapé) : la seconde lecture est acquise', async () => {
    const d = deps();
    const p = p2(d);
    await p.codeLu('3700009286517', { confirme: true });
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    expect(p.etat().doubleLecture).toEqual({ code: '3700009286517', relu: true });
  });

  it('produit inconnu partout : le nom, la marque et le poids tapés partent dans la fiche créée', async () => {
    const d = deps();
    const p = p2(d);
    await p.codeLu('3700009286517', { confirme: true });
    p.corriger({ nom: 'Mises en bouche chaudes chorizo butternut', marque: 'Mix Buffet', quantite: '4 x 40 g' });
    expect(p.etat().recherche.fiche).toMatchObject({ marque: 'Mix Buffet', format: '160 g (4 x 40 g)' });
    rienEcrit(d); // corriger n'écrit rien
    await p.confirmer();
    expect(d.creerDepuisCode).toHaveBeenCalledTimes(1);
    const envoye = d.creerDepuisCode.mock.calls[0][0];
    expect(envoye.ligneId).toBe('l-mb');
    expect(envoye.off).toMatchObject({ product_name: 'Mises en bouche chaudes chorizo butternut', brands: 'Mix Buffet', product_quantity: 160, product_quantity_unit: 'g' });
  });

  it('corriger est sans effet sur un produit déjà dans notre base', async () => {
    const d = deps(connu());
    const p = p2(d);
    await p.codeLu('8712000900045', { confirme: true });
    const avant = p.etat().recherche;
    p.corriger({ quantite: '400 g' });
    expect(p.etat().recherche).toBe(avant);
  });

  it('barquette pesée réglée par la photo de l\'étiquette : la ligne sort de la file, sans écriture ici', async () => {
    const d = deps();
    const p = creerParcoursIdentification({ lignes: [MISES, ENTRECOTE], ligneDepartId: 'l-en', deps: d, attendre: () => Promise.resolve(), journal: { info: vi.fn() } });
    await p.codeLu('2250328887977'); // code de balance
    expect(p.etat().phase).toBe(PHASE_REFUS);
    p.regleeAutrement();
    expect(p.etat().ligne.id).toBe('l-mb');
    expect(p.etat().confirmes).toBe(1);
    rienEcrit(d);
  });
});

describe('chantier 289 — même produit scanné sur deux lignes différentes du ticket (lardons / mises en bouche, 20/12)', () => {
  const LARDONS = { id: 'l-la', libelle_ticket: 'LARDON SUP FUME MAXI FORMAT VP', statut_validation_produit: 'non_valide', prix_unitaire: 3.15, numero_ligne: 1 };
  const MISES = { id: 'l-mb', libelle_ticket: 'MISE EN BOUCHE BUTTERNUT CHORIZ', statut_validation_produit: 'non_valide', prix_unitaire: 4.9, numero_ligne: 2 };
  const lancer = (lignes, depart, d) => creerParcoursIdentification({ lignes, ligneDepartId: depart, deps: d, attendre: () => Promise.resolve(), journal: { info: vi.fn() } });

  it('dans la même séance : le second scan du même code est arrêté, rien n\'est écrit sans oui explicite', async () => {
    const d = deps(connu());
    const p = lancer([LARDONS, MISES], 'l-la', d);
    await p.codeLu('8712000900045', { confirme: true });
    expect(p.etat().doublon).toBeNull();
    await p.confirmer();
    expect(d.relier).toHaveBeenCalledTimes(1);
    expect(p.etat().ligne.id).toBe('l-mb');
    await p.codeLu('8712000900045', { confirme: true });
    expect(p.etat().doublon.message).toMatch(/LARDON SUP FUME MAXI FORMAT VP/);
    expect(p.etat().doublon.message).toMatch(/3,15 €/);
    await p.confirmer();
    expect(d.relier).toHaveBeenCalledTimes(1); // toujours une seule écriture
    expect(p.etat().phase).toBe(PHASE_VERIFICATION);
    p.accepterDoublon();
    await p.confirmer();
    expect(d.relier).toHaveBeenCalledTimes(2); // oui explicite : l'écriture part
  });

  it('ligne déjà rangée avant la séance : reconnue par son produit', () => {
    const v = BIERE;
    const dejaRangee = { ...LARDONS, statut_validation_produit: 'valide', variante_produit_id: v.id };
    const r = { statut: 'connu', code: '8712000900045', variante: v };
    expect(ligneDejaSurCeProduit({ lignes: [dejaRangee, MISES], ligne: MISES, recherche: r })?.id).toBe('l-la');
    expect(messageDejaSurCeProduit(dejaRangee)).toMatch(/déjà rangé ce produit/);
  });

  it('deux lignes au MÊME texte de caisse (deux entrecôtes) : normal, on ne dit rien', () => {
    const v = BIERE;
    const a = { id: 'a', libelle_ticket: '1XENTRECOTE***', variante_produit_id: v.id };
    const b = { id: 'b', libelle_ticket: '1XENTRECOTE***' };
    expect(ligneDejaSurCeProduit({ lignes: [a, b], ligne: b, recherche: { code: 'x', variante: v } })).toBeNull();
    expect(ligneDejaSurCeProduit({ lignes: [a, b], ligne: b, recherche: null })).toBeNull();
    expect(ligneDejaSurCeProduit({ lignes: null, ligne: b, recherche: { code: 'x', variante: { id: 'autre' } } })).toBeNull();
  });
});

describe('chantier 291 — un produit à la fois : retour à la liste après le produit choisi', () => {
  it('seule la ligne choisie est traitée ; après le ✓ le parcours est fini, sans passer à la suivante', async () => {
    const d = deps(connu());
    const p = creerParcoursIdentification({ lignes: TICKET, ligneDepartId: 'l-rum', deps: d, uneParUne: true, attendre: () => Promise.resolve(), journal: { info: vi.fn() } });
    expect(p.etat().ligne.id).toBe('l-rum');
    expect(p.position()).toEqual({ rang: 1, total: 1 });
    await p.codeLu('8712000900045');
    await p.confirmer();
    expect(d.relier).toHaveBeenCalledTimes(1);
    expect(p.etat().phase).toBe(PHASE_FIN);
    expect(p.etat().annulable?.libelle).toBeTruthy(); // nom du produit rangé, pour le bandeau de la liste
  });
  it('« Passer » ramène aussi à la liste, sans rien écrire', () => {
    const d = deps(connu());
    const p = creerParcoursIdentification({ lignes: TICKET, ligneDepartId: 'l-chou', deps: d, uneParUne: true, attendre: () => Promise.resolve(), journal: { info: vi.fn() } });
    p.passer();
    expect(p.etat().phase).toBe(PHASE_FIN);
    rienEcrit(d);
  });
  it('sans l\'option, l\'enchaînement d\'avant est inchangé', () => {
    const p = parcours(deps(connu()));
    expect(p.position()).toEqual({ rang: 1, total: 3 });
  });
});
