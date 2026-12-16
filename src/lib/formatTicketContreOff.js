// Chantier 279 (16/12/2026) — le format imprimé sur le ticket contre la
// quantité d'Open Food Facts, à la création d'une fiche au scan.
//
// Constat sur le ticket Carrefour de François (16/12) :
//   - « 4 350G EMMENTAL RAPE » : Open Food Facts donnait 52 g pour ce code ->
//     format créé en 52 g, soit 54,81 €/kg au lieu de 8,14 €/kg ;
//   - foie gras : quantité Open Food Facts « 100 g⏎2 à 3 personnes », recopiée
//     telle quelle comme libellé du format.
//
// Règles (logique pure, ne lève jamais) :
//   1. Le libellé du format est nettoyé : première ligne seulement, espaces
//      resserrés ; s'il reste long ou sans chiffre, on écrit la quantité lue
//      (« 100 g »).
//   2. Le ticket imprime UN format (« 350G ») et Open Food Facts en donne un
//      autre, de la même nature (poids ou volume) : le TICKET gagne — c'est le
//      texte du magasin pour l'article passé en caisse.
//      Exceptions, où l'on ne touche à rien :
//        - le ticket annonce un lot (« 3X400G ») : la règle des lots s'en occupe ;
//        - l'un est un multiple entier de l'autre (yaourts « 125G » vendus par
//          4, Open Food Facts « 500 g ») : c'est un paquet décrit de deux
//          façons, pas une erreur ;
//        - écart de moins de 5 % (arrondis, poids net / égoutté).
//   3. Open Food Facts muet : rien à faire ici, la base complète déjà le format
//      avec le ticket (chantier 151).
import { lireLotTicket, quantiteOff, enUniteDeBase, formatUnite } from './lotTicket';

const MOTIF_FORMAT = /(?:^|[^0-9.,A-Z])(\d+(?:[.,]\d+)?)\s*(KG|GR|G|CL|ML|L)(?![A-Z])/gi;
export const ECART_TOLERE = 0.05;
export const LIBELLE_FORMAT_MAX = 24;

// « 4 350G EMMENTAL RAPE » -> { quantite: 350, unite: 'g' }. null si le ticket
// n'imprime pas de format, en imprime plusieurs, ou annonce un lot.
export function lireFormatSeulTicket(libelle) {
  try {
    const texte = String(libelle || '');
    if (!texte.trim() || lireLotTicket(texte)) return null;
    const trouves = [...texte.matchAll(MOTIF_FORMAT)];
    if (trouves.length !== 1) return null;
    const quantite = Number(trouves[0][1].replace(',', '.'));
    const brute = trouves[0][2].toLowerCase();
    const unite = brute === 'gr' ? 'g' : brute;
    return Number.isFinite(quantite) && quantite > 0 ? { quantite, unite } : null;
  } catch {
    return null;
  }
}

// Libellé de format propre à partir du texte « quantity » d'Open Food Facts.
export function nettoyerLibelleFormat(texte, lue = null) {
  const premiere = String(texte ?? '').split(/[\r\n]+/)[0].replace(/\s+/g, ' ').trim();
  const canonique = lue ? formatUnite(lue.quantite, lue.unite) : null;
  if (!premiere) return canonique;
  if (canonique && (premiere.length > LIBELLE_FORMAT_MAX || !/\d/.test(premiere))) return canonique;
  return premiere;
}

const presqueEntier = (r) => r >= 1.99 && Math.abs(r - Math.round(r)) <= 0.01 * r;

// Rend { off, ecart } : `off` prêt pour la fiche et la création ; `ecart` (ou
// null) dit ce qui a été écarté, pour l'écran et la file de relecture.
export function accorderOffAuTicket(off, libelleTicket) {
  try {
    if (!off || typeof off !== 'object' || Object.keys(off).length === 0) return { off: off || {}, ecart: null };
    const lueOff = quantiteOff(off);
    let sortie = off;
    if (off.quantity != null) {
      const propre = nettoyerLibelleFormat(off.quantity, lueOff);
      if (propre && propre !== off.quantity) sortie = { ...sortie, quantity: propre };
    }
    const ticket = lireFormatSeulTicket(libelleTicket);
    if (!ticket || !lueOff) return { off: sortie, ecart: null };
    const t = enUniteDeBase(ticket.quantite, ticket.unite);
    const o = enUniteDeBase(lueOff.quantite, lueOff.unite);
    if (!t || !o || t.famille !== o.famille) return { off: sortie, ecart: null };
    const grand = Math.max(t.valeur, o.valeur), petit = Math.min(t.valeur, o.valeur);
    if ((grand - petit) / grand <= ECART_TOLERE || presqueEntier(grand / petit)) return { off: sortie, ecart: null };
    // Le ticket gagne. Quantité écrite en grammes ou en millilitres, comme le fait Open Food Facts.
    const unite = t.famille === 'poids' ? 'g' : 'ml';
    const ecart = { ticket: formatUnite(ticket.quantite, ticket.unite), off: formatUnite(lueOff.quantite, lueOff.unite) };
    return {
      off: { ...sortie, product_quantity: t.valeur, product_quantity_unit: unite, quantity: ecart.ticket, format_ecarte: ecart },
      ecart,
    };
  } catch (e) {
    console.error('[C279] accord du format ticket / Open Food Facts', e);
    return { off: off || {}, ecart: null };
  }
}
