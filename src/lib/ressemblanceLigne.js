// Chantier 256 — garde-fou « Ce produit ne ressemble pas à la ligne du ticket »
// (chantier 142) trop sensible au scan d'un code-barres : les textes de caisse
// sont abrégés (« CONCE.TOM », « PETIL.CRIST », « RAPE ») ou dans une autre
// langue (« POLPA »), et le code-barres, lui, ne ment pas. Cas du 06/12
// (ticket Carrefour de François) : « 4*3X400G POLPA FINE » contre « Pulpe de
// tomates Mutti » -> alerte, alors que tout était juste.
//
// Tolérance AJOUTÉE (la règle d'avant reste la première à parler) :
//   1. côté ticket, on lit aussi le nom que le lecteur a compris pour la ligne
//      (`libelle_brut`, ex. « Sauce tomate ») ;
//   2. deux mots « se ressemblent » si l'un commence par l'autre (au moins 4
//      lettres : « conce » / « concentre », « tomate » / « tomates ») ou s'ils
//      partagent leurs 5 premières lettres.
// Les mots contenant un chiffre (formats « 400G », « 75CL ») sont ignorés :
// règle du 110, un format commun ne prouve rien.
// La bière scannée sur le chou-fleur du 09/11 reste signalée.

const sansAccent = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function motsPourRessemblance(texte) {
  const mots = new Set();
  for (const m of sansAccent(texte).split(/[^a-z0-9]+/)) {
    if (m.length >= 4 && !/\d/.test(m)) mots.add(m);
  }
  return mots;
}

export function motsSeRessemblent(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  if (court.length >= 4 && long.startsWith(court)) return true;
  return a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5);
}

// true si au moins un mot du ticket (texte de caisse ou nom compris par le
// lecteur) ressemble à un mot du produit (nom ou marque).
export function ligneRessembleAuProduit(textesTicket, texteProduit) {
  const ticket = new Set();
  for (const t of (Array.isArray(textesTicket) ? textesTicket : [textesTicket])) {
    for (const m of motsPourRessemblance(t)) ticket.add(m);
  }
  const produit = motsPourRessemblance(texteProduit);
  for (const a of ticket) for (const b of produit) if (motsSeRessemblent(a, b)) return true;
  return false;
}
