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
