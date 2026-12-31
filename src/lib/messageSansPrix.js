// Chantier 317 (31/12/2026) — constat François : « Langoustines » tapé à la
// main, comparateur à 10 km d'Aix : gros cadre « Aucun prix correspondant »
// alors que le prix existe ; il fallait d'abord toucher la proposition du
// cadre bleu « à préciser » juste au-dessus. Quand il reste un produit à
// préciser, le cadre dit donc quoi faire au lieu de dire qu'il n'y a rien.
export function messageSansPrix(nbAPreciser = 0) {
  const n = Number(nbAPreciser) || 0;
  if (n <= 0) {
    return {
      icone: '💰', aPreciser: false,
      titre: 'Aucun prix correspondant',
      texte: 'Pas encore de prix relevé pour ta liste dans ta zone. Scanne ton prochain ticket : ses prix serviront à toute la communauté.',
    };
  }
  return {
    icone: '👆', aPreciser: true,
    titre: n > 1 ? 'Choisis d\'abord tes produits ci-dessus' : 'Choisis d\'abord ton produit ci-dessus',
    texte: n > 1
      ? 'Touche le bon produit pour chaque ligne du cadre bleu : leurs prix s\'afficheront ici.'
      : 'Touche le bon produit dans le cadre bleu : ses prix s\'afficheront ici.',
  };
}
