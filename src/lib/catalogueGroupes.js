// Chantier 266 (étape A) — catalogue « une question → une réponse ».
//
// Constat du 08/12 : un même produit est éclaté en plusieurs fiches (« Viande
// hachée », « Viande hachée 15% », « Viande hachée 5% MG Férial »…). Tant que
// la base n'est pas rangée (étape B, feu vert de François), on les RAPPROCHE À
// L'AFFICHAGE : une seule carte par produit de base, ses fiches jumelles
// dedans. Rien n'est écrit en base, rien n'est fusionné : chaque fiche garde
// ses prix, ses formats et son identifiant.
//
// Logique pure (ni React, ni Supabase) pour être vérifiable en test.
import { calculerPrixReferenceParUnite } from './unitesCore';
import { prixEstFiable } from './catalogueCore';

const MOTS_VIDES = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'a', 'au', 'aux', 'en', 'et']);

export function normaliserTexte(texte) {
  return String(texte ?? '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

// Racine très simple d'un mot : pluriel et « e » finaux retirés, pour que
// « haché », « hachée » et « hachés » soient le même mot.
function racine(mot) {
  const r = mot.replace(/[sx]$/, '').replace(/e+$/, '');
  return r.length >= 2 ? r : mot;
}

function motsDe(texte) {
  return normaliserTexte(texte).split(/[^a-z0-9]+/).filter(Boolean);
}

// Les mots qui comptent d'un nom de fiche, sous forme de racines.
export function jetonsNom(nom) {
  return [...new Set(motsDe(nom).filter(m => !MOTS_VIDES.has(m)).map(racine))];
}

// Ce qui distingue une fiche jumelle de sa fiche de base, tel que l'utilisateur
// le lira : « Viande hachée 5% MG Férial » sous « Viande hachée » → « 5% MG Férial ».
export function precisionDe(nom, jetonsBase) {
  const restants = new Set(jetonsBase);
  const gardes = [];
  for (const mot of String(nom ?? '').trim().split(/\s+/)) {
    const cles = motsDe(mot).map(racine);
    const cle = cles.find(c => restants.has(c));
    if (cles.length > 0 && cle) { restants.delete(cle); continue; }
    gardes.push(mot);
  }
  const texte = gardes.join(' ').trim();
  if (!texte) return String(nom ?? '');
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// Regroupe des fiches en « produits de base ».
//
// Règle (volontairement prudente) : une fiche B rejoint la fiche A si elles
// sont dans le MÊME rayon et si tous les mots du nom de A se retrouvent dans
// le nom de B. A est alors la fiche de base, B une précision de A.
// L'ordre d'entrée est conservé : un groupe prend la place de sa première fiche.
//
// Retour : [{ cle, base, membres, libelles }] — `libelles` (Map id → texte)
// donne l'intertitre de chaque fiche à l'intérieur de la carte.
export function regrouperFiches(fiches) {
  const liste = (Array.isArray(fiches) ? fiches : []).filter(f => f && f.id != null);
  const infos = liste.map((f, index) => ({ f, index, jetons: jetonsNom(f.nom_reference) }));

  const utilisable = (i) => i.jetons.length > 0 && i.jetons.some(j => /[a-z]{3,}/.test(j));
  const contient = (grand, petit) => petit.every(j => grand.includes(j));

  const racineDe = new Map();
  for (const b of infos) {
    let meilleure = null;
    for (const a of infos) {
      if (a === b || !utilisable(a)) continue;
      if ((a.f.sous_categorie_id ?? null) !== (b.f.sous_categorie_id ?? null)) continue;
      if (!contient(b.jetons, a.jetons)) continue;
      const memesMots = a.jetons.length === b.jetons.length;
      if (memesMots && a.index > b.index) continue; // noms équivalents : la première fiche est la base
      if (!meilleure
        || a.jetons.length < meilleure.jetons.length
        || (a.jetons.length === meilleure.jetons.length && a.index < meilleure.index)) {
        meilleure = a;
      }
    }
    racineDe.set(b.f.id, meilleure ? meilleure : b);
  }

  const groupes = new Map();
  const ordre = [];
  for (const i of infos) {
    const base = racineDe.get(i.f.id);
    // La base d'une base : on remonte (la relation est transitive, mais deux
    // bases de même taille peuvent se croiser — on borne la remontée).
    let sommet = base;
    for (let n = 0; n < 5; n++) {
      const plusHaut = racineDe.get(sommet.f.id);
      if (!plusHaut || plusHaut === sommet) break;
      sommet = plusHaut;
    }
    if (!groupes.has(sommet.f.id)) {
      groupes.set(sommet.f.id, { cle: String(sommet.f.id), base: sommet.f, jetonsBase: sommet.jetons, membres: [] });
      ordre.push(sommet.f.id);
    }
    groupes.get(sommet.f.id).membres.push(i.f);
  }

  return ordre.map(id => {
    const g = groupes.get(id);
    // La fiche de base en tête, les précisions ensuite (ordre d'entrée).
    const membres = [g.base, ...g.membres.filter(m => m.id !== g.base.id)];
    const libelles = new Map();
    for (const m of membres) {
      libelles.set(m.id, m.id === g.base.id ? (g.base.nom_reference || 'Produit') : precisionDe(m.nom_reference, g.jetonsBase));
    }
    return { cle: g.cle, base: g.base, membres, libelles };
  });
}

// Mots d'un texte en minuscules, ACCENTS GARDÉS (« pâtes » ≠ « pâtés »).
function motsAccentues(texte) {
  return String(texte ?? '').toLowerCase().replace(/œ/g, 'oe').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
const sansAccent = (mot) => mot.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Un mot tapé commence-t-il un mot du texte ? Si la personne a tapé un accent,
// on le respecte (« pâtes » ne trouve pas « pâté ») ; sans accent tapé
// (« pates »), on ne peut pas savoir : les deux conviennent.
function motCommence(motTape, motsTexte) {
  const accentTape = sansAccent(motTape) !== motTape;
  return motsTexte.some(mt => (accentTape ? mt : sansAccent(mt)).startsWith(motTape));
}
function tousLesMotsCommencent(texte, requete) {
  const motsTexte = motsAccentues(texte);
  const motsRequete = motsAccentues(requete);
  return motsRequete.length > 0 && motsTexte.length > 0 && motsRequete.every(mq => motCommence(mq, motsTexte));
}

// Rang d'un NOM pour ce qui a été tapé :
//   0 = le nom commence par la recherche (« viande h » → « Viande hachée ») ;
//   1 = chaque mot tapé commence un mot du nom (« jambon » → « Dés de jambon ») ;
//   2 = trouvé par autre chose que le nom (marque, voisin lointain).
export function rangRecherche(nom, requete) {
  const motsRequete = motsAccentues(requete);
  if (motsRequete.length === 0) return 1;
  const motsNom = motsAccentues(nom);
  const debut = motsRequete.every((mq, i) => motsNom[i] != null && motCommence(mq, [motsNom[i]])
    && (i === motsRequete.length - 1 || (sansAccent(mq) !== mq ? motsNom[i] : sansAccent(motsNom[i])) === mq));
  if (debut) return 0;
  return tousLesMotsCommencent(nom, requete) ? 1 : 2;
}

// Rang d'une FICHE : son nom, ou à défaut son rayon / sa famille. « pâtes » doit
// trouver les coquillettes et les penne (rayon « Pâtes ») AVANT les pâtés et la
// pâte à tartiner (retour de François du 08/12 : les pâtés passaient devant).
export function rangFiche(fiche, requete) {
  const parNom = rangRecherche(fiche?.nom_reference, requete);
  if (parNom < 2) return parNom;
  const rayon = fiche?.sous_categories?.nom;
  const lieux = [rayon, fiche?.famille, fiche?.sous_famille].filter(Boolean).map(contenuDuLieu);
  return lieux.some(l => tousLesMotsCommencent(l, requete)) ? 1.5 : 2;
}

// Ce qu'un rayon ou une famille CONTIENT, sans ce à quoi il SERT : dans
// « Sauces tomate & pour pâtes », « pâtes » dit l'usage des sauces, pas leur
// nature. Sans cela, « pâtes » rangeait « Sauce » et « Pulpe de tomates » parmi
// les résultats directs (constat du 08/12). Les mots qui suivent « pour » sont
// retirés, jusqu'à la virgule ou au « & » suivant ; les sauces restent
// trouvées, sous « Résultats proches ».
export function contenuDuLieu(nomLieu) {
  return String(nomLieu ?? '').split(/[,&/]|\s+et\s+/i)
    .map(morceau => morceau.replace(/(^|\s)pour\s.*$/i, ' '))
    .join(' , ');
}

// Sépare les groupes en « directs » (le nom d'abord, puis le rayon ou la
// famille ; ordre d'entrée conservé à rang égal) et « proches » (rang 2). Si
// RIEN n'est direct (recherche par marque : « Herta », « Coca »), tout est
// direct : on ne relègue personne.
export function classerGroupes(groupes, requete) {
  const avecRang = (groupes || []).map((g, index) => ({
    g, index,
    rang: Math.min(...g.membres.map(m => rangFiche(m, requete))),
    rangBase: rangFiche(g.base, requete),
  }));
  // Chantier 274 — façon drive : quand le mot tapé désigne un RAYON (la base le
  // dit, fiche par fiche : `dans_rayon`), tout le rayon passe en tête, dans
  // l'ordre de la base (les plus relevés d'abord). « pâtes » -> penne,
  // coquillettes, spaghetti… avant « Pâte à pizza ».
  const duRayon = avecRang.filter(x => x.g.membres.some(m => m?.dans_rayon === true));
  if (duRayon.length > 0) {
    const ids = new Set(duRayon);
    const autres = avecRang.filter(x => !ids.has(x));
    return { directs: duRayon.map(x => x.g), proches: autres.map(x => x.g) };
  }
  const directs = avecRang.filter(x => x.rang < 2)
    .sort((a, b) => Math.min(a.rangBase, a.rang + 0.25) - Math.min(b.rangBase, b.rang + 0.25) || a.index - b.index).map(x => x.g);
  const proches = avecRang.filter(x => x.rang >= 2).map(x => x.g);
  if (directs.length === 0) return { directs: proches, proches: [] };
  return { directs, proches };
}

// Résumé de prix affiché sur la vignette d'un type de produit, à partir des
// lignes de prix_comparables des fiches du groupe.
//   moyenne   : prix au kilo / litre MOYEN, toutes marques (demande de François,
//               08/12) — moyenne des produits, chaque produit (format) comptant
//               une fois quel que soit son nombre de relevés ;
//   meilleur  : plus petit prix au kilo / litre ;
//   (les deux ne lisent que des prix SÛRS, jamais une quantité inventée)
//   unite     : 'kg' ou 'L' ;
//   nbMarques : marques différentes (toutes les marques distributeurs = une) ;
//   nbEnseignes, nbPrix : sur tous les relevés du groupe ;
//   varianteVitrine : format le moins cher d'une marque nommée (pour la photo ;
//               jamais une marque distributeur : on ne désigne pas une enseigne) ;
//   mddSeulement : la fiche de base n'a que des marques distributeurs.
export function resumerPrixGroupe(lignes, idsMembres, idBase = null) {
  const ids = new Set(idsMembres || []);
  const miennes = (lignes || []).filter(l => l && ids.has(l.produit_id));
  const enseignes = new Set();
  const marques = new Set();
  const parUnite = new Map();
  let nationaleBase = false, mddBase = false;
  for (const l of miennes) {
    enseignes.add(l.slug_enseigne || l.nom_enseigne || l.magasin_id);
    if (l.est_mdd === true) marques.add('\u0000mdd');
    else if (l.nom_marque && String(l.nom_marque).trim()) marques.add(normaliserTexte(l.nom_marque).trim());
    if (idBase != null && l.produit_id === idBase) {
      if (l.est_mdd === true) mddBase = true; else nationaleBase = true;
    }
    if (!prixEstFiable(l)) continue;
    const ref = calculerPrixReferenceParUnite(l);
    if (!ref) continue;
    const e = parUnite.get(ref.unite) || { min: Infinity, nb: 0, parVariante: new Map(), vitrine: null, minVitrine: Infinity };
    e.nb += 1;
    if (ref.valeur < e.min) e.min = ref.valeur;
    const cle = l.variante_produit_id ?? `sans-${l.produit_id}`;
    const v = e.parVariante.get(cle) || { somme: 0, nb: 0 };
    v.somme += ref.valeur; v.nb += 1;
    e.parVariante.set(cle, v);
    if (l.est_mdd !== true && l.variante_produit_id && l.nom_marque && ref.valeur < e.minVitrine) {
      e.minVitrine = ref.valeur; e.vitrine = l.variante_produit_id;
    }
    parUnite.set(ref.unite, e);
  }
  // Unité la plus relevée (jamais un mélange kilo / litre).
  let unite = null;
  for (const [u, e] of parUnite) if (!unite || e.nb > parUnite.get(unite).nb) unite = u;
  const retenu = unite ? parUnite.get(unite) : null;
  let moyenne = null;
  if (retenu) {
    const moyennes = [...retenu.parVariante.values()].map(v => v.somme / v.nb);
    moyenne = moyennes.reduce((t, x) => t + x, 0) / moyennes.length;
  }
  return {
    moyenne,
    meilleur: retenu ? retenu.min : null,
    unite,
    nbMarques: marques.size,
    nbEnseignes: enseignes.size,
    nbPrix: miennes.length,
    varianteVitrine: retenu ? retenu.vitrine : null,
    mddSeulement: mddBase && !nationaleBase,
  };
}

// Découpe une liste d'identifiants en lots (adresse de requête trop longue et
// plafond de lignes par réponse au-delà d'une centaine de fiches).
export function decouperEnLots(ids, taille = 60) {
  const propres = [...new Set((ids || []).filter(id => id != null))];
  const lots = [];
  for (let i = 0; i < propres.length; i += taille) lots.push(propres.slice(i, i + taille));
  return lots;
}

// Chantier 266 (retouche du 08/12, retour de François) — intertitres d'une
// carte à plusieurs fiches : la PRÉCISION seule (« 5 % MG », « 15 % MG »),
// jamais la marque (« 5% MG Férial » se lisait comme une catégorie : la marque
// est déjà dite par la ligne de marque en dessous).
//  - les mots de la marque de la fiche sont retirés de son intertitre ;
//  - « 15% », « 15% mg », « 15 % MG » s'écrivent pareil, donc deux fiches
//    jumelles de même précision tombent sous le même intertitre ;
//  - la fiche de base (aucune précision) s'appelle « Sans précision ».
// `lignes` : lignes de prix_comparables (pour connaître la marque des fiches).
export const LIBELLE_SANS_PRECISION = 'Sans précision';
const MOTIF_MG = /(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+)?(?:mg\b|m\.g\.?|mat(?:i[eè]res?)?\.?\s*gr(?:asses?)?\.?)/i;
const MOTIF_POURCENT_SEUL = /^(\d+(?:[.,]\d+)?)\s*%$/;

export function libellesAffichage(groupe, lignes) {
  const sortie = new Map();
  if (!groupe) return sortie;
  if (groupe.membres.length <= 1) return new Map(groupe.libelles);

  const marquesParFiche = new Map();
  for (const l of lignes || []) {
    if (!l?.nom_marque) continue;
    if (!marquesParFiche.has(l.produit_id)) marquesParFiche.set(l.produit_id, new Set());
    for (const mot of motsDe(l.nom_marque)) marquesParFiche.get(l.produit_id).add(mot);
  }

  const bruts = new Map();
  for (const m of groupe.membres) {
    if (m.id === groupe.base.id) { bruts.set(m.id, ''); continue; }
    const motsMarque = marquesParFiche.get(m.id) || new Set();
    const gardes = String(groupe.libelles.get(m.id) || '').split(/\s+/).filter(mot => {
      const cles = motsDe(mot);
      return !(cles.length > 0 && cles.every(c => motsMarque.has(c)));
    });
    let texte = gardes.join(' ').trim();
    const mg = texte.match(MOTIF_MG);
    if (mg) texte = texte.replace(MOTIF_MG, `${mg[1]} % MG`);
    bruts.set(m.id, texte.replace(/\s+/g, ' ').trim());
  }
  // « 15% » tout seul dans une carte où d'autres fiches disent « N % MG » :
  // c'est la même précision, écrite plus court.
  const parleDeMg = [...bruts.values()].some(t => /\d\s% MG/.test(t));
  for (const m of groupe.membres) {
    let texte = bruts.get(m.id);
    const seul = texte.match(MOTIF_POURCENT_SEUL);
    if (seul) texte = parleDeMg ? `${seul[1]} % MG` : `${seul[1]} %`;
    if (!texte) texte = LIBELLE_SANS_PRECISION;
    sortie.set(m.id, texte.charAt(0).toUpperCase() + texte.slice(1));
  }
  return sortie;
}

// Chantier 266 (comparateur) — un article ajouté « toutes marques, tous
// formats » compte TOUTES les fiches de son type, celles que la vignette du
// catalogue réunit (« Viande hachée » = sans précision + 5 % MG + 15 % MG).
// `fichesRayon` : les fiches actives du ou des rayons concernés, triées par nom
// (le même ordre que l'écran du rayon, pour retrouver les mêmes types).
// Retour : Map id de la fiche de BASE → ids de toutes les fiches du type.
// Une fiche qui n'est pas une base (« Viande hachée 15 % MG » ajoutée telle
// quelle) n'y figure pas : elle ne compte qu'elle-même, la précision est voulue.
export function typesParFicheDeBase(fichesRayon) {
  const sortie = new Map();
  for (const g of regrouperFiches(fichesRayon)) {
    if (g.membres.length > 1) sortie.set(g.base.id, g.membres.map(m => m.id));
  }
  return sortie;
}
