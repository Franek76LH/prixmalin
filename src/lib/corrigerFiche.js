// Chantier 283 (19/12/2026) — écran de vérification SANS IMPASSE.
//
// Constat de François (ticket Leclerc du 18/12) : un produit que personne ne
// connaît s'affichait « marque inconnue », « quantité à préciser »… sans aucun
// moyen de les saisir, alors que tout est écrit sur l'emballage (mises en
// bouche Mix Buffet, 160 g = 4 × 40 g). « Créer quand même » donnait une fiche
// sans poids ni marque, donc un prix impossible à comparer.
//
// Ici : la lecture de ce que l'utilisateur tape (« 160 g », « 4 x 40 g »,
// « 1,5 L », « 50 cl ») et son report dans la fiche qui sera créée. Logique
// pure ; rien n'est écrit avant « ✓ ».
import { RECHERCHE_INCONNU } from './scanDepuisHistorique';

const UNITES = { kg: 'kg', g: 'g', ml: 'ml', cl: 'cl', l: 'L' };
const nombreFr = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');

// « 160 g », « 4 x 40 g », « 6×1,15 l », « 50cl » -> { total, unite, n, parUnite, libelle }.
// null si ce n'est pas une quantité claire (jamais devinée).
export function lireQuantiteTapee(texte) {
  const m = String(texte ?? '').trim().toLowerCase().match(/^(?:(\d{1,2})\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)$/);
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : 1;
  const parUnite = Number(m[2].replace(',', '.'));
  if (!(parUnite > 0) || !(n >= 1 && n <= 48)) return null;
  const unite = m[3];
  const total = Math.round(n * parUnite * 1000) / 1000;
  const u = UNITES[unite];
  const libelle = n > 1 ? `${nombreFr(total)} ${u} (${n} x ${nombreFr(parUnite)} ${u})` : `${nombreFr(parUnite)} ${u}`;
  return { total, unite, n, parUnite, libelle };
}

// Message sous le champ pendant la saisie (null = rien à dire).
export function aideQuantite(texte) {
  const t = String(texte ?? '').trim();
  if (!t) return null;
  if (lireQuantiteTapee(t)) return null;
  return 'Écris le poids comme sur l\'emballage : 160 g, 4 x 40 g, 1,5 L, 50 cl';
}

const propre = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Reporte les corrections dans la recherche d'un produit INCONNU : la fiche
// montrée et la fiche créée partent des mêmes valeurs. Un champ laissé vide
// ne change rien. Une recherche d'un autre type est rendue telle quelle.
export function appliquerCorrections(recherche, { nom = null, marque = null, quantite = null } = {}) {
  if (!recherche || recherche.statut !== RECHERCHE_INCONNU) return recherche;
  const off = { ...(recherche.off || {}) };
  const fiche = { ...(recherche.fiche || {}) };
  const faites = { ...(recherche.corrections || {}) };
  const n = propre(nom, 80);
  if (n) { off.product_name = n; off.product_name_fr = n; fiche.nom = n; faites.nom = n; }
  const mq = propre(marque, 60);
  if (mq) { off.brands = mq; fiche.marque = mq; faites.marque = mq; }
  let lot = recherche.lot;
  const q = lireQuantiteTapee(quantite);
  if (q) {
    off.quantity = q.libelle; off.product_quantity = q.total; off.product_quantity_unit = q.unite;
    fiche.format = q.libelle; fiche.lot = false; delete fiche.formatDuTicket;
    faites.quantite = q.libelle;
    lot = null; // la quantité tapée est celle du paquet entier : plus de lot déduit du ticket
  }
  if (Object.keys(faites).length === 0) return recherche;
  return { ...recherche, off, fiche, lot, corrections: faites };
}

// Ce qu'il manque encore pour que le prix soit comparable (affiché en clair).
export function manquesFiche(fiche) {
  const m = [];
  if (!fiche?.format) m.push('le poids');
  if (!fiche?.marque) m.push('la marque');
  return m;
}
