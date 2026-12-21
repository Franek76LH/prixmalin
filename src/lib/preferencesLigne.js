// Chantier 311 — « Préciser » un besoin : des préférences, pas des obligations.
//
// François, 21/12 : « pour le jambon je regarde en premier la marque, puis la
// variante, puis la quantité ; il me faut au minimum 4 tranches ; mais je
// prendrai peut-être une autre marque selon les promos ». Une ligne de liste
// peut donc porter « plutôt cette marque » (liste_courses.marque_preferee_id)
// et « au moins tant » (quantite_min + unite_min, en kg, l ou pièce).
// Ici : les choix proposés et les libellés, testés seuls. Lot A = on enregistre
// et on affiche ; le calcul du comparateur ne change pas encore.
import { motsUtiles } from './liaisonAutoListe';
import { formatQuantiteEtiquette } from './nomProduit';

export const MAX_FICHES = 12;
export const MAX_MINIMUMS = 6;

function nombre(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Quantité TOTALE d'un format, ramenée à kg, l ou pièce (6 × 33 cl -> 1,98 l).
// null si l'unité est inconnue ou la quantité absente.
export function quantiteTotale(variante) {
  const qte = nombre(variante?.quantite_nette);
  if (qte == null || qte <= 0) return null;
  const n = nombre(variante?.nombre_unites) || 1;
  const u = String(variante?.unite_quantite || '').toLowerCase().trim();
  const table = { kg: ['kg', 1], g: ['kg', 0.001], l: ['l', 1], cl: ['l', 0.01], ml: ['l', 0.001], 'pièce': ['pièce', 1], piece: ['pièce', 1] };
  const t = table[u];
  if (!t) return null;
  return { quantite: Math.round(qte * t[1] * n * 100000) / 100000, unite: t[0] };
}

// « 200 g », « 1,5 L », « 4 pièces ».
export function libelleMinimum(quantite, unite) {
  const q = nombre(quantite);
  if (q == null || q <= 0 || !unite) return null;
  return formatQuantiteEtiquette({ quantite_nette: q, unite_quantite: unite, nombre_unites: 1 });
}

// Ce que la ligne affiche sous son nom : « plutôt Herta · au moins 200 g ».
export function libellePreferences(item) {
  const min = libelleMinimum(item?.quantite_min, item?.unite_min);
  return [
    item?.marque_preferee_nom ? `plutôt ${item.marque_preferee_nom}` : null,
    min ? `au moins ${min}` : null,
  ].filter(Boolean).join(' · ');
}

// Les fiches entre lesquelles on peut préciser un besoin. `texte` = le besoin
// (« Jambon ») ou, pour une ligne déjà reliée, le nom de sa fiche : on garde
// les fiches trouvées dont le nom COMMENCE par le premier mot utile (« jambon »
// -> Jambon cuit, Jambon cru… ; pas « Cappelletti jambon »). La fiche actuelle
// de la ligne est toujours proposée, en tête.
export function fichesPourPreciser(texte, trouvees, ficheActuelle = null) {
  const premier = motsUtiles(texte)[0];
  const vues = new Set();
  const fiches = [];
  const ajouter = (id, nom) => { if (id && nom && !vues.has(id)) { vues.add(id); fiches.push({ produit_id: id, produit_nom: nom }); } };
  if (ficheActuelle?.produit_id) ajouter(ficheActuelle.produit_id, ficheActuelle.produit_nom);
  for (const f of Array.isArray(trouvees) ? trouvees : []) {
    if (fiches.length >= MAX_FICHES) break;
    if (premier && motsUtiles(f?.nom_reference)[0] === premier) ajouter(f.produit_id, f.nom_reference);
  }
  return fiches;
}

// Marques, variantes et minimums proposés, d'après les formats des fiches
// retenues. L'ordre est celui de François : la MARQUE d'abord (toutes celles
// des fiches candidates — vu en vrai le 21/12 : la fiche « Jambon cuit » n'a
// aucune marque, Herta est rangée sous « Jambon cuit à l'étouffée »), puis la
// variante (celles qui existent dans la marque choisie), puis la quantité
// (les formats de la marque et de la variante choisies).
// Les marques de distributeur ne sont jamais nommées une par une (règle du
// modèle produit) : elles ne sont pas proposées comme marque préférée. Les
// marques déjà achetées passent devant.
export function optionsPreciser(variantes, { produitChoisi = null, marqueChoisie = null, marquesAchetees = [] } = {}) {
  const toutes = Array.isArray(variantes) ? variantes : [];
  const achetees = new Set(marquesAchetees.map(m => String(m || '').toLowerCase()));
  const marques = new Map();
  for (const v of toutes) {
    const m = v.marques;
    if (m?.id && m.nom && m.est_mdd !== true && !marques.has(m.id)) marques.set(m.id, { id: m.id, nom: m.nom, dejaAchetee: achetees.has(m.nom.toLowerCase()) });
  }
  // Fiches où la marque choisie existe (null = pas de marque choisie : toutes).
  const fichesDeLaMarque = marqueChoisie ? new Set(toutes.filter(v => v.marques?.id === marqueChoisie).map(v => v.produit_id)) : null;
  // Formats pour le minimum : du plus précis au plus large, le premier non vide.
  const deLaFiche = (v) => !produitChoisi || v.produit_id === produitChoisi;
  const deLaMarque = (v) => !marqueChoisie || v.marques?.id === marqueChoisie;
  // « 1 pièce » n'apprend rien comme minimum (formats factices sans poids).
  const utile = (v) => { const t = quantiteTotale(v); return !!t && !(t.unite === 'pièce' && t.quantite <= 1); };
  // La marque passe avant la fiche : « Jambon cuit » + Herta -> les formats Herta.
  const retenues = [toutes.filter(v => deLaFiche(v) && deLaMarque(v)), marqueChoisie ? toutes.filter(deLaMarque) : [], toutes.filter(deLaFiche), toutes]
    .find(liste => liste.some(utile)) || [];
  const minimums = new Map();
  for (const v of retenues) {
    const t = utile(v) ? quantiteTotale(v) : null;
    if (t) minimums.set(`${t.unite}:${t.quantite}`, { ...t, libelle: libelleMinimum(t.quantite, t.unite) });
  }
  // Une seule famille d'unité pour le minimum : la plus représentée.
  const parUnite = {};
  for (const m of minimums.values()) parUnite[m.unite] = (parUnite[m.unite] || 0) + 1;
  const unite = Object.keys(parUnite).sort((a, b) => parUnite[b] - parUnite[a])[0] || null;
  const tous = [...minimums.values()].filter(m => m.unite === unite).sort((a, b) => a.quantite - b.quantite);
  // Trop de formats : on en garde MAX_MINIMUMS, bien répartis du plus petit au plus grand.
  const choisis = tous.length <= MAX_MINIMUMS ? tous
    : Array.from({ length: MAX_MINIMUMS }, (_, i) => tous[Math.round(i * (tous.length - 1) / (MAX_MINIMUMS - 1))]);
  return {
    marques: [...marques.values()].sort((a, b) => (Number(b.dejaAchetee) - Number(a.dejaAchetee)) || a.nom.localeCompare(b.nom, 'fr')),
    fichesDeLaMarque,
    minimums: [...new Map(choisis.map(m => [`${m.unite}:${m.quantite}`, m])).values()],
  };
}
