// Chantier 254 — « Tu as acheté un lot ? » (ticket Carrefour de François,
// 06/12 : « 3X400G POLPA FINE » à 2,55 €, code-barres scanné = UNE boîte de
// 400 g -> prix rangé sur la boîte seule, €/kg trois fois trop cher ; même
// chose pour « 3X20CL CREME »). Quand le texte du ticket annonce un lot de N
// unités dont chacune a exactement le format du produit scanné, l'app range
// le prix sur le format « N × … » (à trouver ou créer en base), et le dit.
// Logique PURE (aucun accès réseau).

// Code de rayon Carrefour en tête (« 4* », « 6x ») : déjà retiré par la base
// (chantier 113) ; on le retire aussi ici pour ne pas le prendre pour un lot.
const PREFIXE_RAYON = /^\s*\d+[*xX](?=\s*\d)/;
const MOTIF_LOT = /(?:^|[^0-9.,])(\d{1,2})\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*(KG|G|CL|ML|L)(?![A-Z])/i;

export const LOT_MIN = 2;
export const LOT_MAX = 24;

// Quantité ramenée en grammes ou en millilitres. null si l'unité est inconnue.
export function enUniteDeBase(quantite, unite) {
  const q = Number(String(quantite ?? '').replace(',', '.'));
  if (!Number.isFinite(q) || q <= 0) return null;
  switch (String(unite || '').trim().toLowerCase()) {
    case 'g': return { famille: 'poids', valeur: q };
    case 'kg': return { famille: 'poids', valeur: q * 1000 };
    case 'ml': return { famille: 'volume', valeur: q };
    case 'cl': return { famille: 'volume', valeur: q * 10 };
    case 'l': return { famille: 'volume', valeur: q * 1000 };
    default: return null;
  }
}

// « 3X400G POLPA FINE » -> { n: 3, quantite: 400, unite: 'g' } ; null sinon.
export function lireLotTicket(libelle) {
  const texte = String(libelle || '').replace(PREFIXE_RAYON, '');
  const m = MOTIF_LOT.exec(texte);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isInteger(n) || n < LOT_MIN || n > LOT_MAX) return null;
  const quantite = Number(m[2].replace(',', '.'));
  if (!Number.isFinite(quantite) || quantite <= 0) return null;
  return { n, quantite, unite: m[3].toLowerCase() };
}

// Format lisible d'une unité : « 400 g », « 20 cl », « 1,5 L ».
export function formatUnite(quantite, unite) {
  const q = Number(quantite);
  const u = String(unite || '').toLowerCase();
  const nombre = Number.isInteger(q) ? String(q) : String(Math.round(q * 1000) / 1000).replace('.', ',');
  return `${nombre} ${u === 'l' ? 'L' : u}`;
}

// Lot à appliquer quand on relie la ligne à CETTE variante (celle du code
// scanné), ou null. Conditions : la variante est une unité seule (nombre
// d'unités 1), et son format est exactement celui d'une unité du lot (même
// famille poids/volume, écart ≤ 0,5 %).
export function lotPourVariante(libelleTicket, variante) {
  const lot = lireLotTicket(libelleTicket);
  if (!lot || !variante) return null;
  const nb = variante.nombre_unites == null ? 1 : Number(variante.nombre_unites);
  if (nb !== 1) return null;
  const unite = enUniteDeBase(lot.quantite, lot.unite);
  const v = enUniteDeBase(variante.quantite_nette, variante.unite_quantite);
  if (!unite || !v || unite.famille !== v.famille) return null;
  if (Math.abs(unite.valeur - v.valeur) > unite.valeur * 0.005) return null;
  const libelleUnite = formatUnite(lot.quantite, lot.unite);
  return { n: lot.n, libelleUnite, libelle: `Lot de ${lot.n} × ${libelleUnite}` };
}
