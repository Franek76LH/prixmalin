// Chantier 244 — écran « Validation scan » : proposer le rangement et valider
// en UN appui. Fonctions pures (aucune ne throw, aucune ne touche au réseau) :
//   - formatDepuisOff     : format d'une variante déduit d'Open Food Facts
//                           (« 400g », « 5 x 28 g », 200 g + ticket « 8X25G ») ;
//   - marqueProposee      : marque à retenir (ia.marque, sinon 1re de « brands ») ;
//   - rangementPropose    : fiche proposée (existante active) ou nouvelle fiche ;
//   - comparerMagasinTicket : garde-fou « magasin à vérifier » (leçon du ticket
//     de Vero du 29/11 : rangé au Leclerc de Sormiou, ticket d'un U Express d'Aix).
// Mêmes conventions que la base (creer_produit_depuis_code_barres) : quantité
// en kg ou en l (g -> kg, ml/cl -> l), libellé lisible « 400 g » / « 5 × 28 g ».
import { extraireCodePostal, normaliserVille, villeSansAdresse } from './nouveauMagasinTicket';

const FACTEURS = {
  g: ['kg', 1 / 1000],
  kg: ['kg', 1],
  ml: ['l', 1 / 1000],
  cl: ['l', 1 / 100],
  l: ['l', 1],
};

const arrondi = (n) => Math.round(n * 1e6) / 1e6;
const nombreFr = (n) => String(arrondi(n)).replace('.', ',');
const uniteAffichee = (u) => (u === 'l' ? 'L' : u);

function nombre(v) {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function texteQuantite(t) {
  return String(t ?? '').toLowerCase().replace(/×/g, 'x').replace(/(\d),(\d)/g, '$1.$2');
}

// « 5 x 28 g », « 8x25g » -> { n: 5, q: 28, u: 'g' } (lot de 2 à 200 unités).
export function lireLot(texte) {
  const m = texteQuantite(texte).match(/(\d{1,3})\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  const q = Number(m[2]);
  if (!Number.isInteger(n) || n < 2 || n > 200 || !(q > 0)) return null;
  return { n, q, u: m[3] };
}

// « 400g », « 75 cl », « 1,5 L » -> { q: 400, u: 'g' }.
export function lireQuantiteSimple(texte) {
  const m = texteQuantite(texte).match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/);
  if (!m) return null;
  const q = Number(m[1]);
  return q > 0 ? { q, u: m[2] } : null;
}

function format({ n = 1, q, u }) {
  const [unite, facteur] = FACTEURS[u] || [];
  if (!unite) return null;
  const quantite = arrondi(q * facteur);
  if (!(quantite > 0)) return null;
  const libelle = n > 1 ? `${n} × ${nombreFr(q)} ${uniteAffichee(u)}` : `${nombreFr(q)} ${uniteAffichee(u)}`;
  return { quantite_nette: quantite, unite_quantite: unite, nombre_unites: n, libelle };
}

// Format d'une variante depuis infos_off (et le texte de caisse, qui ne sert
// qu'à DÉCOUPER un total déjà donné par Open Food Facts : 200 g + « 8X25G »
// -> 8 × 25 g). null si le format n'est pas lisible : l'écran garde alors son
// parcours actuel.
export function formatDepuisOff(infosOff, libelleTicket = null) {
  try {
    const off = infosOff && typeof infosOff === 'object' ? infosOff : {};
    // 1) lot écrit dans la quantité OFF (« 5 x 28 g »)
    const lotOff = lireLot(off.quantity);
    if (lotOff) return format(lotOff);
    // 2) quantité totale : champs structurés, sinon texte
    const pq = nombre(off.product_quantity);
    const pqu = String(off.product_quantity_unit ?? '').toLowerCase().trim();
    const total = pq && FACTEURS[pqu] ? { q: pq, u: pqu } : lireQuantiteSimple(off.quantity);
    if (!total) return null;
    // 3) découpage lu sur le ticket, s'il redonne le même total (à 1,1 % près)
    const lotTicket = lireLot(libelleTicket);
    if (lotTicket && FACTEURS[lotTicket.u] && FACTEURS[lotTicket.u][0] === FACTEURS[total.u][0]) {
      const totalTicket = lotTicket.n * lotTicket.q * FACTEURS[lotTicket.u][1];
      const totalOff = total.q * FACTEURS[total.u][1];
      if (Math.abs(totalTicket - totalOff) <= 0.011 * totalOff) return format(lotTicket);
    }
    return format(total);
  } catch {
    return null;
  }
}

// Marque : celle proposée par l'IA, sinon la première d'Open Food Facts.
export function marqueProposee(infosOff) {
  try {
    const off = infosOff && typeof infosOff === 'object' ? infosOff : {};
    const ia = String(off.ia?.marque ?? '').trim().slice(0, 60);
    if (ia) return ia;
    const premiere = String(off.brands ?? '').split(',')[0].trim().slice(0, 60);
    return premiere || null;
  } catch {
    return null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Rangement proposé pour une proposition SANS produit.
//   fiches : Map(produit_id -> { nom, actif }) ; rayons : Map(sous_categorie_id -> { nom, actif })
// Rend { mode: 'fiche' | 'nouvelle', produitId, nomFiche, nomGenerique,
// sousCategorieId, rayon, marque, format } ou null (rien à proposer).
export function rangementPropose({ proposition, infosOff, fiches = new Map(), rayons = new Map() }) {
  try {
    if (!proposition || proposition.produit_id) return null;
    const ia = infosOff?.ia;
    if (!ia || typeof ia !== 'object') return null;
    const fmt = formatDepuisOff(infosOff, proposition.libelle_ticket);
    if (!fmt) return null;
    const marque = marqueProposee(infosOff);
    const produitId = typeof ia.produit_id === 'string' && UUID.test(ia.produit_id) ? ia.produit_id : null;
    const fiche = produitId ? fiches.get(produitId) : null;
    if (fiche && fiche.actif !== false && String(fiche.nom || '').trim()) {
      return { mode: 'fiche', produitId, nomFiche: fiche.nom.trim(), nomGenerique: null, sousCategorieId: null, rayon: null, marque, format: fmt };
    }
    const nomGenerique = String(ia.nom_generique ?? '').trim().slice(0, 60);
    const sousCategorieId = typeof ia.sous_categorie_id === 'string' && UUID.test(ia.sous_categorie_id) ? ia.sous_categorie_id : null;
    const rayon = sousCategorieId ? rayons.get(sousCategorieId) : null;
    if (nomGenerique && rayon && rayon.actif !== false && String(rayon.nom || '').trim()) {
      return { mode: 'nouvelle', produitId: null, nomFiche: null, nomGenerique, sousCategorieId, rayon: rayon.nom.trim(), marque, format: fmt };
    }
    return null;
  } catch {
    return null;
  }
}

// Texte du format affiché : « Granola · 5 × 28 g ».
export function texteFormat({ marque, format: f }) {
  return [marque, f?.libelle].filter(Boolean).join(' · ');
}

// ── Garde-fou magasin ──────────────────────────────────────────────────────
// Familles d'enseignes : « Carrefour City » et « Carrefour Market » sont la
// même famille (pas d'alerte entre elles) ; « U Express » et « Super U » aussi.
const FAMILLES = [
  ['leclerc', ['leclerc']],
  ['carrefour', ['carrefour']],
  ['auchan', ['auchan']],
  ['intermarche', ['intermarche', 'intermarch']],
  ['u', ['super u', 'hyper u', 'u express', 'systeme u', 'magasins u', 'u']],
  ['lidl', ['lidl']],
  ['aldi', ['aldi']],
  ['netto', ['netto']],
  ['casino', ['casino', 'geant']],
  ['monoprix', ['monoprix', 'monop']],
  ['franprix', ['franprix']],
  ['spar', ['spar']],
  ['vival', ['vival']],
  ['utile', ['utile']],
  ['leader price', ['leader price']],
  ['picard', ['picard']],
  ['cora', ['cora']],
  ['grand frais', ['grand frais']],
  ['biocoop', ['biocoop']],
  ['naturalia', ['naturalia']],
  ['la vie claire', ['la vie claire']],
  ['colruyt', ['colruyt']],
];

function normaliser(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function famillesEnseigne(texte) {
  const t = ` ${normaliser(texte)} `;
  const trouvees = new Set();
  if (t.trim() === '') return trouvees;
  for (const [famille, mots] of FAMILLES) {
    if (mots.some(m => t.includes(` ${m} `))) trouvees.add(famille);
  }
  return trouvees;
}

// Ville lue sur le ticket : ce qui suit le code postal, sinon une ville seule.
export function villeLue(adresse) {
  const a = String(adresse ?? '');
  const m = a.match(/\b\d{5}\b\s*,?\s*([^,\d]+)/);
  if (m) {
    const v = normaliserVille(m[1]);
    if (v) return v;
  }
  return villeSansAdresse(a);
}

function memeVille(a, b) {
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);
}

// lu : { store, address } (lecture du ticket) ; rattache : { nom, enseigne,
// ville, codePostal } (magasin rattaché au ticket). Rend { alerte, raisons,
// texteLu, texteRattache }. Rien de lisible d'un côté ou de l'autre -> pas d'alerte.
export function comparerMagasinTicket(lu, rattache) {
  const sans = { alerte: false, raisons: [], texteLu: null, texteRattache: null };
  try {
    const store = String(lu?.store ?? '').trim();
    const address = String(lu?.address ?? '').trim();
    const nom = String(rattache?.nom ?? '').trim();
    const ville = String(rattache?.ville ?? '').trim();
    if ((!store && !address) || (!nom && !ville)) return sans;
    const raisons = [];
    // Enseigne : seulement quand les deux côtés en nomment une, et qu'elles diffèrent.
    const fLu = famillesEnseigne(store);
    const fRattache = famillesEnseigne(`${nom} ${rattache?.enseigne ?? ''}`);
    if (fLu.size > 0 && fRattache.size > 0 && ![...fLu].some(f => fRattache.has(f))) raisons.push('enseigne');
    // Ville : comparée sur le nom ; sans ville lue, sur le département du code postal.
    const vLu = villeLue(address);
    const vRattache = normaliserVille(ville);
    if (vLu && vRattache) {
      if (!memeVille(vLu, vRattache)) raisons.push('ville');
    } else {
      const cpLu = extraireCodePostal(address);
      const cpRattache = extraireCodePostal(rattache?.codePostal);
      if (cpLu && cpRattache && cpLu.slice(0, 2) !== cpRattache.slice(0, 2)) raisons.push('ville');
    }
    return {
      alerte: raisons.length > 0,
      raisons,
      texteLu: [store, address].filter(Boolean).join(', '),
      texteRattache: [nom, ville].filter(Boolean).join(', '),
    };
  } catch {
    return sans;
  }
}

// La fonction de base n'existe pas encore (migration pas appliquée).
export function fonctionAbsente(error) {
  return error?.code === 'PGRST202' || /could not find the function|schema cache/i.test(String(error?.message ?? ''));
}
