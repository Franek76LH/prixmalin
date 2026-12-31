// Chantier 307 — « Déjà acheté », en détail.
//
// Demande de François du 21/12 : « déjà acheté » ne dit rien ; pour le jambon,
// il regarde d'abord la MARQUE, puis la variante, puis la quantité. Sous un
// besoin noté (« Jambon »), on montre donc les paquets qu'il a réellement
// achetés : marque, produit, format, magasin, date, prix payé — un appui
// reprend ce paquet sur la même ligne. Tout vient de SES tickets (la base ne
// montre à chacun que les siens). Ici : le tri et le choix, testés seuls.
import { motsUtiles } from './liaisonAutoListe';
import { formatQuantiteEtiquette } from './nomProduit';

export const MAX_ACHATS_PROPOSES = 3;

function nombre(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Chantier 315 (31/12/2026) — constat François : « Langoustine cuite · 1 kg ·
// 4,39 € » alors que 4,39 € est le prix payé pour 276 g. Un format « 1 kg »
// sans marque est la convention des produits PESÉS (le prix rangé dessus est
// un prix au kilo) : ce n'est pas un paquet d'un kilo. On l'affiche donc
// « au poids », et le montant comme ce qui a été payé ce jour-là.
export function estFormatAuKilo(v) {
  return !!v && !v.marque_id && !v.marques?.nom
    && Number(v.quantite_nette) === 1 && String(v.unite_quantite || '').toLowerCase() === 'kg'
    && Number(v.nombre_unites ?? 1) === 1;
}

// Chantier 316 — le poids acheté, quand l'étiquette de la balance l'a donné.
// « 276 g », « 1,25 kg » ; null si le poids est inconnu ou impossible.
export function libellePoids(kg) {
  const n = nombre(kg);
  if (n == null || n <= 0 || n > 30) return null;
  if (n < 1) return `${Math.round(n * 1000)} g`;
  return `${String(Number(n.toFixed(2))).replace('.', ',')} kg`;
}

// Les lignes de ticket d'un produit pesé (celles dont on ira lire le poids).
export function lignesPesees(lignes, variantes) {
  const pesees = new Set((Array.isArray(variantes) ? variantes : []).filter(estFormatAuKilo).map(v => v.id));
  return (Array.isArray(lignes) ? lignes : []).filter(l => l?.id && pesees.has(l.variante_produit_id)).map(l => l.id);
}

// lignes : lignes de ticket ({ produit_id, variante_produit_id, prix_unitaire,
// montant_net, quantite, tickets: { date_ticket, magasins: { nom } } }) ;
// variantes : fiches de format ({ id, produit_id, quantite_nette, …,
// marques: { nom, est_mdd }, produits: { nom_reference } }).
// Rend un achat par format, le plus récent d'abord, avec le nombre de fois.
// poids : Map id de ligne → poids en kg (facultatif ; sans lui : « au poids »).
export function resumerAchats(lignes, variantes, poids = null) {
  const parId = new Map((Array.isArray(variantes) ? variantes : []).map(v => [v.id, v]));
  const achats = new Map();
  for (const l of Array.isArray(lignes) ? lignes : []) {
    const v = parId.get(l?.variante_produit_id);
    const nom = v?.produits?.nom_reference;
    if (!v || !nom) continue;
    const date = l.tickets?.date_ticket || null;
    const qte = nombre(l.quantite);
    const net = nombre(l.montant_net);
    const auPoids = estFormatAuKilo(v);
    // Produit pesé : ce qui a été payé pour la barquette (la « quantité » du ticket n'y change rien).
    const prix = auPoids ? (net ?? nombre(l.prix_unitaire)) : (nombre(l.prix_unitaire) ?? (net != null && qte ? net / qte : null));
    const format = auPoids ? (libellePoids(poids?.get?.(l.id)) || 'au poids') : (formatQuantiteEtiquette(v) || null);
    const deja = achats.get(v.id);
    if (deja) {
      deja.nb += 1;
      if (!date || (deja.date && date <= deja.date)) continue;
      Object.assign(deja, { date, magasin: l.tickets?.magasins?.nom || null, prix }, auPoids ? { format } : {});
      continue;
    }
    achats.set(v.id, {
      variante_id: v.id, produit_id: v.produit_id, produit_nom: nom,
      marque: v.marques?.nom || null, est_mdd: v.marques?.est_mdd === true,
      format, auPoids, variante: v,
      date, magasin: l.tickets?.magasins?.nom || null, prix, nb: 1,
    });
  }
  return [...achats.values()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

// Les paquets déjà achetés qui répondent à un besoin noté. Deux preuves :
//   - le nom du produit COMMENCE par les mots du besoin (« jambon » ->
//     « Jambon cuit à l'étouffée », mais pas « Gnocchi jambon fromage ») ;
//   - Ma liste propose déjà cette fiche pour ce besoin (« fromage râpé » ->
//     « Emmental râpé »).
// Les plus récents d'abord, MAX_ACHATS_PROPOSES au plus.
export function achatsPourBesoin(texte, achats, propositions = []) {
  const mots = motsUtiles(texte);
  if (mots.length === 0) return [];
  const proposes = new Set((propositions || []).map(p => p?.produit_id).filter(Boolean));
  return (achats || []).filter(a => {
    if (proposes.has(a.produit_id)) return true;
    const nom = motsUtiles(a.produit_nom);
    return mots.every((m, i) => nom[i] === m);
  }).slice(0, MAX_ACHATS_PROPOSES);
}

// « UTILE Aix-en-Provence · 20/11 · 2,77 € » (ce qui est connu seulement).
export function libelleDernierAchat(achat) {
  const d = typeof achat?.date === 'string' ? achat.date.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
  const prix = nombre(achat?.prix);
  return [
    achat?.magasin || null,
    d ? `${d[3]}/${d[2]}` : null,
    prix != null && prix > 0 ? `${prix.toFixed(2).replace('.', ',')} €${achat?.auPoids ? ' payés' : ''}` : null,
  ].filter(Boolean).join(' · ');
}
