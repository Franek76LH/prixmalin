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

// Rang d'un groupe pour ce qui a été tapé :
//   0 = le nom commence par la recherche (« viande h » → « Viande hachée ») ;
//   1 = chaque mot tapé commence un mot du nom (« jambon » → « Dés de jambon ») ;
//   2 = trouvé par autre chose que le nom (marque, famille, voisin lointain).
export function rangRecherche(nom, requete) {
  const n = normaliserTexte(nom).trim();
  const q = normaliserTexte(requete).trim();
  if (!q) return 1;
  if (n.startsWith(q)) return 0;
  const motsNom = motsDe(nom);
  const motsRequete = motsDe(requete);
  if (motsRequete.length > 0 && motsRequete.every(mq => motsNom.some(mn => mn.startsWith(mq)))) return 1;
  return 2;
}

// Sépare les groupes en « directs » (rang 0 puis 1, ordre d'entrée conservé à
// rang égal) et « proches » (rang 2). Si RIEN n'est direct (recherche par
// marque : « Herta », « Coca »), tout est direct : on ne relègue personne.
export function classerGroupes(groupes, requete) {
  const avecRang = (groupes || []).map((g, index) => ({
    g, index,
    rang: Math.min(...g.membres.map(m => rangRecherche(m.nom_reference, requete))),
    rangBase: rangRecherche(g.base.nom_reference, requete),
  }));
  const directs = avecRang.filter(x => x.rang < 2)
    .sort((a, b) => a.rangBase - b.rangBase || a.index - b.index).map(x => x.g);
  const proches = avecRang.filter(x => x.rang >= 2).map(x => x.g);
  if (directs.length === 0) return { directs: proches, proches: [] };
  return { directs, proches };
}

// Résumé de prix affiché sur une carte repliée, à partir des lignes de
// prix_comparables des fiches du groupe.
//   meilleur  : plus petit prix au kilo / litre SÛR (jamais une quantité inventée) ;
//   unite     : 'kg' ou 'L' ;
//   nbEnseignes, nbPrix : sur tous les relevés du groupe ;
//   mddSeulement : la fiche de base n'a que des marques distributeurs.
export function resumerPrixGroupe(lignes, idsMembres, idBase = null) {
  const ids = new Set(idsMembres || []);
  const miennes = (lignes || []).filter(l => l && ids.has(l.produit_id));
  const enseignes = new Set();
  const parUnite = new Map();
  let nationaleBase = false, mddBase = false;
  for (const l of miennes) {
    enseignes.add(l.slug_enseigne || l.nom_enseigne || l.magasin_id);
    if (idBase != null && l.produit_id === idBase) {
      if (l.est_mdd === true) mddBase = true; else nationaleBase = true;
    }
    if (!prixEstFiable(l)) continue;
    const ref = calculerPrixReferenceParUnite(l);
    if (!ref) continue;
    const e = parUnite.get(ref.unite) || { min: Infinity, nb: 0 };
    e.nb += 1;
    if (ref.valeur < e.min) e.min = ref.valeur;
    parUnite.set(ref.unite, e);
  }
  // Unité la plus relevée (jamais un mélange kilo / litre).
  let unite = null;
  for (const [u, e] of parUnite) if (!unite || e.nb > parUnite.get(unite).nb) unite = u;
  return {
    meilleur: unite ? parUnite.get(unite).min : null,
    unite,
    nbEnseignes: enseignes.size,
    nbPrix: miennes.length,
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
