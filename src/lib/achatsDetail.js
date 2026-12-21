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

// lignes : lignes de ticket ({ produit_id, variante_produit_id, prix_unitaire,
// montant_net, quantite, tickets: { date_ticket, magasins: { nom } } }) ;
// variantes : fiches de format ({ id, produit_id, quantite_nette, …,
// marques: { nom, est_mdd }, produits: { nom_reference } }).
// Rend un achat par format, le plus récent d'abord, avec le nombre de fois.
export function resumerAchats(lignes, variantes) {
  const parId = new Map((Array.isArray(variantes) ? variantes : []).map(v => [v.id, v]));
  const achats = new Map();
  for (const l of Array.isArray(lignes) ? lignes : []) {
    const v = parId.get(l?.variante_produit_id);
    const nom = v?.produits?.nom_reference;
    if (!v || !nom) continue;
    const date = l.tickets?.date_ticket || null;
    const qte = nombre(l.quantite);
    const net = nombre(l.montant_net);
    const prix = nombre(l.prix_unitaire) ?? (net != null && qte ? net / qte : null);
    const deja = achats.get(v.id);
    if (deja) {
      deja.nb += 1;
      if (!date || (deja.date && date <= deja.date)) continue;
      Object.assign(deja, { date, magasin: l.tickets?.magasins?.nom || null, prix });
      continue;
    }
    achats.set(v.id, {
      variante_id: v.id, produit_id: v.produit_id, produit_nom: nom,
      marque: v.marques?.nom || null, est_mdd: v.marques?.est_mdd === true,
      format: formatQuantiteEtiquette(v) || null, variante: v,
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
    prix != null && prix > 0 ? `${prix.toFixed(2).replace('.', ',')} €` : null,
  ].filter(Boolean).join(' · ');
}
