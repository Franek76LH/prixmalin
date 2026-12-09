// Chantier 274 — recherche façon drive : on tape (ou on dicte) souvent la
// quantité avec le produit : « 1 kg de pâtes », « 2 bouteilles de lait »,
// « 6 œufs ». La quantité n'aide pas à trouver le rayon : on la retire avant de
// chercher. S'il ne reste rien, on garde ce qui a été tapé.
const UNITES = 'kg|kilos?|g|grammes?|l|litres?|cl|ml|paquets?|bo[iî]tes?|bouteilles?|packs?|sachets?|pots?|tranches?|barquettes?|briques?|canettes?|douzaines?';
const QUANTITE_DEVANT = new RegExp(`^\\s*\\d+(?:[.,]\\d+)?(?:\\s*(?:${UNITES})\\b\\s*|\\s+)(?:(?:de|du|des)\\s+|d['’]\\s*)?`, 'i');
const QUANTITE_DERRIERE = new RegExp(`\\s+\\d+(?:[.,]\\d+)?\\s*(?:${UNITES})\\s*$`, 'i');

export function termeSansQuantite(terme) {
  const brut = String(terme ?? '').trim();
  const sans = brut.replace(QUANTITE_DEVANT, '').replace(QUANTITE_DERRIERE, '').trim();
  return sans.length >= 2 && /[a-zà-ÿœ]/i.test(sans) ? sans : brut;
}
