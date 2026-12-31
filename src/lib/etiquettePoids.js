// Chantier 259 (07/12/2026) — fruits et légumes AU POIDS.
// Le ticket ne donne que le prix payé (« CAROTTE FQC VRAC 0,39 ») : sans le
// poids, pas de prix au kilo, donc rien à comparer. L'étiquette de la balance
// imprime poids, prix au kilo et prix : on la photographie (ou on tape le prix
// au kilo), on vérifie que ça redonne le prix du ticket, et le prix au kilo
// est rangé sur le format « 1 kg » du produit (convention du catalogue).
// Logique PURE (aucun accès réseau).

export const TOLERANCE_EUROS = 0.03;
export const TOLERANCE_RELATIVE = 0.05;

const arrondi2 = (n) => Math.round(n * 100) / 100;
const arrondi3 = (n) => Math.round(n * 1000) / 1000;

// Prix payé pour la ligne du ticket (avant remise de carte, comme l'étiquette).
export function prixLigneTicket(ligne) {
  const brut = Number(ligne?.montant_brut);
  if (Number.isFinite(brut) && brut > 0) return arrondi2(brut);
  const pu = Number(ligne?.prix_unitaire);
  if (!Number.isFinite(pu) || pu <= 0) return null;
  const q = Number(ligne?.quantite) > 0 ? Number(ligne.quantite) : 1;
  return arrondi2(pu * q);
}

// « 1,49 », « 1.49 € », « 1,49€/kg » -> 1.49 ; null sinon.
export function lireNombre(texte) {
  const m = /(\d+(?:[.,]\d+)?)/.exec(String(texte ?? ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Même règle que la base (enregistrer_prix_etiquette_poids).
export function prixConcorde(calcule, ticket) {
  if (calcule == null || ticket == null) return false;
  return Math.abs(arrondi2(calcule) - ticket) <= Math.max(TOLERANCE_EUROS, ticket * TOLERANCE_RELATIVE) + 1e-9;
}

// Lecture de l'étiquette (poids_kg, prix_kg, prix_total : chacun peut manquer)
// -> poids et prix au kilo à enregistrer. Deux valeurs sur trois suffisent :
// la troisième se déduit (une division, rien d'inventé).
export function completerLecture(lecture) {
  let poids = Number(lecture?.poids_kg) > 0 ? Number(lecture.poids_kg) : null;
  let prixKg = Number(lecture?.prix_kg) > 0 ? Number(lecture.prix_kg) : null;
  const total = Number(lecture?.prix_total) > 0 ? Number(lecture.prix_total) : null;
  if (poids == null && prixKg != null && total != null) poids = arrondi3(total / prixKg);
  if (prixKg == null && poids != null && total != null) prixKg = arrondi2(total / poids);
  return { poids_kg: poids, prix_kg: prixKg, prix_total: total };
}

// Verdict affiché avant « Enregistrer » : le poids × le prix au kilo doit
// redonner le prix de la ligne du ticket.
export function verifierEtiquette({ poids_kg, prix_kg, ligne }) {
  const prixTicket = prixLigneTicket(ligne);
  if (!(poids_kg > 0) || !(prix_kg > 0)) {
    return { ok: false, raison: 'incomplet', prixTicket, prixCalcule: null, message: 'Il manque le poids ou le prix au kilo.' };
  }
  if (poids_kg < 0.005 || poids_kg > 30 || prix_kg < 0.05 || prix_kg > 300) {
    return { ok: false, raison: 'impossible', prixTicket, prixCalcule: null, message: 'Ce poids ou ce prix au kilo semble impossible.' };
  }
  const prixCalcule = arrondi2(poids_kg * prix_kg);
  if (prixTicket == null) return { ok: false, raison: 'sans_prix', prixTicket, prixCalcule, message: 'La ligne du ticket n\'a pas de prix.' };
  if (!prixConcorde(prixCalcule, prixTicket)) {
    return { ok: false, raison: 'ecart', prixTicket, prixCalcule, message: `Ça fait ${euros(prixCalcule)}, mais ton ticket dit ${euros(prixTicket)}. Est-ce la bonne étiquette ?` };
  }
  return { ok: true, raison: null, prixTicket, prixCalcule, message: null };
}

// Saisie à la main : seulement le prix au kilo ; le poids se déduit du prix
// du ticket.
export function depuisPrixKgTape(texte, ligne) {
  const prixKg = lireNombre(texte);
  const prixTicket = prixLigneTicket(ligne);
  if (prixKg == null || prixTicket == null) return { poids_kg: null, prix_kg: prixKg };
  return { poids_kg: arrondi3(prixTicket / prixKg), prix_kg: arrondi2(prixKg) };
}

export function euros(n) {
  return n == null ? '—' : `${Number(n).toFixed(2).replace('.', ',')} €`;
}

export function kilos(n) {
  if (n == null) return '—';
  return n < 1 ? `${Math.round(n * 1000)} g` : `${String(arrondi3(n)).replace('.', ',')} kg`;
}

// Ligne qui ressemble à un fruit ou un légume pesé, d'après le texte de
// caisse (« VRAC », « FQC » = filière qualité Carrefour, « KG »).
const MOTIF_VRAC = /(^|[^A-Z0-9])(VRAC|FQC|KG)([^A-Z]|$)/i;
export function ressembleAuPoids(ligne) {
  return MOTIF_VRAC.test(String(ligne?.libelle_ticket || ligne?.libelle || ''));
}

// Le bouton « ⚖️ Prix au kilo » : ligne au poids qui n'a pas encore son prix
// au kilo. `produit` = fiche reliée ({ type_unite }) ou null, `variante` =
// format relié ou null.
export function proposerEtiquette(ligne, produit = null, variante = null, pesee = null) {
  if (!ligne?.id || prixLigneTicket(ligne) == null) return false;
  // Chantier 260 — le ticket imprime le poids et le prix au kilo : on le propose.
  if (pesee && !produit) return true;
  if (produit) {
    if (produit.type_unite !== 'poids') return false;
    const auKilo = variante && Number(variante.quantite_nette) === 1 && String(variante.unite_quantite || '').toLowerCase() === 'kg';
    return !auKilo;
  }
  return ligne.sans_code_barres === true || ressembleAuPoids(ligne);
}

// Codes d'erreur de la base -> phrase.
export function messageErreurBase(rep) {
  switch (rep?.code) {
    case 'INCOHERENT': return `Le poids et le prix au kilo donnent ${euros(rep.prix_calcule)}, le ticket dit ${euros(rep.prix_ticket)}.`;
    case 'PAS_AU_POIDS': return 'Ce produit n\'est pas vendu au poids : choisis le fruit ou le légume en vrac.';
    case 'VALEURS_IMPOSSIBLES': return 'Ce poids ou ce prix au kilo semble impossible.';
    default: return rep?.message || 'Enregistrement impossible pour le moment, réessaie.';
  }
}

// Chantier 285 (19/12/2026) — constat François sur ses entrecôtes : l'étiquette
// est lue, le calcul tombe juste, mais le bouton reste gris parce que la case
// « Produit » est vide et que rien ne le dit. On propose donc le produit
// d'après ce qui est écrit sur le ticket puis sur l'étiquette.
// Rend les mots à essayer dans le catalogue, du plus sûr au plus large.
const MOTS_VIDES = new Set(['les', 'des', 'aux', 'avec', 'pour', 'sans', 'cuire', 'griller', 'viande', 'bovine', 'porcine', 'origine', 'france', 'francais', 'frais', 'fraiche', 'barquette', 'piece', 'lot']);
function motsUtiles(texte) {
  return String(texte ?? '')
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b\d+\s*x(?=[a-z])/g, ' ')      // « 1XENTRECOTE » : le « 1X » de la caisse
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(m => m.length >= 3 && !MOTS_VIDES.has(m));
}
export function pistesProduit(libelleTicket, libelleEtiquette) {
  const pistes = [];
  const ajouter = (p) => { if (p && !pistes.includes(p)) pistes.push(p); };
  for (const texte of [libelleTicket, libelleEtiquette]) {
    const mots = motsUtiles(texte);
    if (mots.length >= 2) ajouter(`${mots[0]} ${mots[1]}`);
    if (mots.length >= 1) ajouter(mots[0]);
  }
  return pistes;
}

// Essaie les pistes l'une après l'autre ; s'arrête à la première qui trouve.
export async function proposerProduits(chercher, libelleTicket, libelleEtiquette, max = 4) {
  for (const piste of pistesProduit(libelleTicket, libelleEtiquette)) {
    let r = [];
    try { r = (await chercher(piste)) || []; } catch { r = []; }
    if (r.length > 0) return r.slice(0, max);
  }
  return [];
}

// Chantier 313 (31/12/2026) — constat François : sole et langoustines, « Aucun
// produit trouvé » et bouton gris, parce que la fiche n'existe pas. Nom de la
// fiche à créer d'après ce qui est tapé (sinon l'étiquette, sinon le ticket) :
// sans chiffre ni poids, une majuscule au début. null si rien d'utilisable.
export function nomNouveauProduit(...textes) {
  for (const texte of textes) {
    const propre = String(texte ?? '')
      .replace(/\d+([.,]\d+)?\s*(kg|g|gr|cl|ml|l)?\b/gi, ' ')
      .replace(/[^\p{L}'’\- ]/gu, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 60).trim();
    if ((propre.match(/\p{L}/gu) || []).length < 3) continue;
    const bas = propre === propre.toUpperCase() ? propre.toLowerCase() : propre;
    return bas.charAt(0).toUpperCase() + bas.slice(1);
  }
  return null;
}

// Rayons rangés par catégorie pour une liste déroulante :
// [{ categorie, rayons: [{ id, nom }] }].
export function rayonsParCategorie(rayons) {
  const groupes = [];
  for (const r of Array.isArray(rayons) ? rayons : []) {
    if (!r?.id || !r?.nom) continue;
    let g = groupes.find(x => x.categorie === (r.categorie || ''));
    if (!g) { g = { categorie: r.categorie || '', rayons: [] }; groupes.push(g); }
    g.rayons.push({ id: String(r.id), nom: String(r.nom) });
  }
  return groupes;
}
