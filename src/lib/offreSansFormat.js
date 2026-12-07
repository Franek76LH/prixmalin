// Chantier 263 (07/12/2026) — article « tous formats » : quelle offre retenir
// dans UN magasin ?
// Constat de François (pain de mie chez Netto) : l'app retenait un vieux prix
// « 1 pièce » de mai (1,14 €/pièce) plutôt que son pain Netto 550 g du 03/12
// (2,16 €/kg), parce qu'elle comparait des €/pièce et des €/kg comme une seule
// unité, et qu'elle gardait le relevé le moins cher plutôt que le plus récent.
// Règles :
//  1. pour un même format (variante) dans ce magasin, seul le relevé le plus
//     récent compte ;
//  2. on ne compare que des prix dans la même unité : dès qu'une offre a un prix
//     au kilo ou au litre, les offres « à la pièce » ne concourent plus (et si
//     kilo et litre coexistent, l'unité la plus fréquente l'emporte) ;
//  3. la moins chère dans cette unité ; sans aucun prix unitaire calculable,
//     le paquet le moins cher (comme avant).
import { offresPrioritaires, calculerPrixUnitaire } from './catalogueCore';

const temps = (p) => {
  const t = p?.observe_le ? new Date(p.observe_le).getTime() : NaN;
  return Number.isFinite(t) ? t : -Infinity;
};

// Relevé le plus récent par format. Une ligne sans format garde sa place à part
// (clé sur l'identifiant du prix : jamais confondue avec un autre format).
export function plusRecentParFormat(lignes) {
  const parFormat = new Map();
  (Array.isArray(lignes) ? lignes : []).forEach((p, i) => {
    const cle = p?.variante_produit_id ?? `sans-format-${p?.prix_id ?? i}`;
    const e = parFormat.get(cle);
    if (!e || temps(p) > temps(e)) parFormat.set(cle, p);
  });
  return [...parFormat.values()];
}

export function choisirOffreSansFormat(lignesMagasin) {
  const recentes = plusRecentParFormat(lignesMagasin);
  if (recentes.length === 0) return null;
  const candidates = offresPrioritaires(recentes);
  const enrichies = candidates
    .map(p => ({ p, unitaire: calculerPrixUnitaire({ prix: p.prix_total }, p) }))
    .filter(e => e.unitaire);
  if (enrichies.length === 0) {
    return candidates.reduce((a, b) => (Number(a.prix_total) <= Number(b.prix_total) ? a : b));
  }
  const compte = {};
  enrichies.forEach(e => { compte[e.unitaire.libelleUnite] = (compte[e.unitaire.libelleUnite] || 0) + 1; });
  const mesurables = Object.keys(compte).filter(u => u !== '€/pièce');
  const unite = mesurables.length > 0
    ? mesurables.reduce((a, b) => (compte[a] >= compte[b] ? a : b))
    : '€/pièce';
  return enrichies
    .filter(e => e.unitaire.libelleUnite === unite)
    .reduce((a, b) => (a.unitaire.valeur <= b.unitaire.valeur ? a : b)).p;
}

// ── Chantier 264 (07/12/2026) — total d'un article « tous formats » ramené au
// FORMAT LE PLUS COURANT du produit (décision de François, 07/12).
// Avant : le total additionnait le prix du PAQUET retenu dans chaque magasin
// (un pack de 6 × 1,5 L à 6 € « perdait » contre une bouteille de 1,5 L à
// 1,60 €, alors qu'il est bien moins cher au litre).
// Maintenant : chaque magasin est compté au prix de SON offre la moins chère au
// kilo / litre / pièce, multiplié par une même quantité de référence = le
// format vendu dans le plus de magasins (puis le plus relevé, puis le plus
// petit). Sans format courant mesurable : 1 kg, 1 L ou 1 pièce.

const UNITES_BASE = { '€/kg': 'kg', '€/L': 'L', '€/pièce': 'pièce' };

// Quantité totale en unité de base (kg, L, pièce) d'une ligne de prix.
export function quantiteBase(p) {
  const q = Number(p?.quantite_nette);
  const n = Number(p?.nombre_unites) || 1;
  const u = String(p?.unite_quantite || '').trim().toLowerCase();
  if (!Number.isFinite(q) || q <= 0) return null;
  const f = { g: 0.001, kg: 1, ml: 0.001, cl: 0.01, l: 1, 'pièce': 1, piece: 1 }[u];
  return f ? Math.round(q * n * f * 100000) / 100000 : null;
}

export function libelleQuantite(quantite, unite) {
  const nb = (x) => String(Math.round(x * 1000) / 1000).replace('.', ',');
  if (unite === 'kg') return quantite < 1 ? `${nb(quantite * 1000)} g` : `${nb(quantite)} kg`;
  if (unite === 'L') return quantite < 1 ? `${nb(quantite * 100)} cl` : `${nb(quantite)} L`;
  return `${nb(quantite)} pièce${quantite > 1 ? 's' : ''}`;
}

// Unité dominante parmi des lignes enrichies (kilo/litre avant la pièce).
function uniteDominante(enrichies) {
  const compte = {};
  enrichies.forEach(e => { compte[e.unitaire.libelleUnite] = (compte[e.unitaire.libelleUnite] || 0) + 1; });
  const mesurables = Object.keys(compte).filter(u => u !== '€/pièce');
  if (mesurables.length > 0) return mesurables.reduce((a, b) => (compte[a] >= compte[b] ? a : b));
  return compte['€/pièce'] ? '€/pièce' : null;
}

// Format de référence d'un produit à partir de TOUTES ses offres (tous magasins).
// Rend { libelleUnite, unite, quantite, libelle } ou null.
export function formatDeReference(lignes) {
  const parMagasin = new Map();
  (Array.isArray(lignes) ? lignes : []).forEach(p => {
    const m = p?.magasin_id ?? '?';
    if (!parMagasin.has(m)) parMagasin.set(m, []);
    parMagasin.get(m).push(p);
  });
  const enrichies = [];
  parMagasin.forEach((ls, m) => {
    offresPrioritaires(plusRecentParFormat(ls)).forEach(p => {
      const unitaire = calculerPrixUnitaire({ prix: p.prix_total }, p);
      const q = quantiteBase(p);
      if (unitaire && q) enrichies.push({ p, m, unitaire, q });
    });
  });
  const libelleUnite = uniteDominante(enrichies);
  if (!libelleUnite) return null;
  const unite = UNITES_BASE[libelleUnite];
  const parQuantite = new Map();
  enrichies.filter(e => e.unitaire.libelleUnite === libelleUnite).forEach(e => {
    const s = parQuantite.get(e.q) || { magasins: new Set(), releves: 0 };
    s.magasins.add(e.m); s.releves += 1;
    parQuantite.set(e.q, s);
  });
  const [quantite] = [...parQuantite.entries()].sort((a, b) =>
    (b[1].magasins.size - a[1].magasins.size) || (b[1].releves - a[1].releves) || (a[0] - b[0]))[0]
    ?? [1];
  return { libelleUnite, unite, quantite, libelle: libelleQuantite(quantite, unite) };
}

// Offre retenue dans un magasin, ramenée au format de référence.
// Rend une ligne de prix enrichie : prix_total = prix du PAQUET (inchangé, sert
// aux courses), prix_compare = prix ramené (sert au total et au classement),
// ramene = { libelle, unitaire, libelleUnite }. null si le magasin n'a aucune
// offre dans l'unité de référence (on ne mélange jamais kilo et pièce).
export function offreRameneeAuFormat(lignesMagasin, reference) {
  if (!reference) {
    const choisi = choisirOffreSansFormat(lignesMagasin);
    return choisi ? { ...choisi } : null;
  }
  const enrichies = offresPrioritaires(plusRecentParFormat(lignesMagasin))
    .map(p => ({ p, unitaire: calculerPrixUnitaire({ prix: p.prix_total }, p) }))
    .filter(e => e.unitaire && e.unitaire.libelleUnite === reference.libelleUnite);
  if (enrichies.length === 0) return null;
  const meilleure = enrichies.reduce((a, b) => (a.unitaire.valeur <= b.unitaire.valeur ? a : b));
  const prixCompare = Math.round(meilleure.unitaire.valeur * reference.quantite * 100) / 100;
  return {
    ...meilleure.p,
    prix_compare: prixCompare,
    ramene: { libelle: reference.libelle, unitaire: meilleure.unitaire.valeur, libelleUnite: reference.libelleUnite },
  };
}
