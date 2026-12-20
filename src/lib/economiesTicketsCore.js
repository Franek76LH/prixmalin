// Chantier 298 — l'économie de chaque ticket, calculée À L'OUVERTURE de
// « Mes tickets » avec les prix du moment (demande de François, 20/12 :
// « Mes économies » faisait doublon avec « Mes tickets » et n'affichait que
// des tirets). Avant, l'économie était calculée une seule fois, à la seconde
// où le ticket était validé — avant que ses produits soient rangés — et
// restait donc à 0 pour toujours.
// Règle inchangée (chantier 131) : on ne compare QUE la même fiche (même
// marque, même poids) dans un AUTRE magasin. Rien n'est écrit en base.
import { supabase } from './supabase';
import { enrichirAvecReferenceMarche } from './economiesCoreConfirmees';

const cents = (n) => Math.round(n * 100) / 100;
const jourDe = (d) => String(d || '').substring(0, 10);

// lignes : [{ libelle, quantite, prixPaye, reference }] (reference = prix moyen
// ailleurs, ou null). Rend le bilan du ticket ; l'écart d'une ligne tient
// compte de la quantité achetée.
export function economieDuTicket(lignes, nbLignes = null) {
  const propres = (Array.isArray(lignes) ? lignes : []).filter(l => Number.isFinite(Number(l?.prixPaye)) && Number(l.prixPaye) > 0);
  const comparees = propres.filter(l => l.reference != null && Number.isFinite(Number(l.reference))).map(l => {
    const quantite = Math.max(1, Math.round(Number(l.quantite) || 1));
    return { libelle: l.libelle || 'Produit', quantite, prixPaye: cents(Number(l.prixPaye)), reference: cents(Number(l.reference)), ecart: cents((Number(l.reference) - Number(l.prixPaye)) * quantite) };
  });
  return {
    nbLignes: nbLignes ?? propres.length,
    nbComparees: comparees.length,
    economie: comparees.length ? cents(comparees.reduce((s, l) => s + l.ecart, 0)) : null,
    lignes: comparees,
  };
}

// « 0,88 € de moins que la moyenne » / « 0,74 € de plus que la moyenne ».
export function phraseEcart(ecart) {
  if (ecart == null) return '';
  const e = Number(ecart);
  if (Math.abs(e) < 0.005) return 'au prix moyen';
  return `${Math.abs(e).toFixed(2).replace('.', ',')} € de ${e > 0 ? 'moins' : 'plus'} que la moyenne`;
}

// « 4 produits comparés sur 25 »
export function phraseCompares(eco) {
  if (!eco) return '';
  if (eco.nbComparees === 0) return 'Aucun produit comparable pour l\'instant';
  return `${eco.nbComparees} produit${eco.nbComparees > 1 ? 's' : ''} comparé${eco.nbComparees > 1 ? 's' : ''} sur ${eco.nbLignes}`;
}

// Rattache chaque ticket de la base à sa ligne de « Mes tickets » : même jour
// ET même total (à 5 centimes). À défaut, s'il n'y a qu'un ticket et qu'une
// ligne ce jour-là. Un ticket ne sert qu'une fois ; dans le doute, rien.
export function associerAuxArchives(archives, tickets) {
  const resultat = new Map();
  const restants = [...(Array.isArray(tickets) ? tickets : [])];
  const liste = (Array.isArray(archives) ? archives : []).filter(a => a?.id != null);
  const joursTicket = (t) => [jourDe(t.date), jourDe(t.creeLe)].filter(Boolean);
  const prendre = (arc, i) => { resultat.set(arc.id, restants[i].eco); restants.splice(i, 1); };
  for (const arc of liste) {
    const jour = jourDe(arc.date);
    const total = Number(arc.total);
    const i = restants.findIndex(t => joursTicket(t).includes(jour) && Number.isFinite(total) && Number.isFinite(Number(t.total)) && Math.abs(Number(t.total) - total) <= 0.05);
    if (i >= 0) prendre(arc, i);
  }
  for (const arc of liste) {
    if (resultat.has(arc.id)) continue;
    const jour = jourDe(arc.date);
    const candidats = restants.map((t, i) => (joursTicket(t).includes(jour) ? i : -1)).filter(i => i >= 0);
    const memeJour = liste.filter(a => !resultat.has(a.id) && jourDe(a.date) === jour);
    if (candidats.length === 1 && memeJour.length === 1) prendre(arc, candidats[0]);
  }
  return resultat;
}

// Le total affiché en haut de « Mes tickets ».
export function bilanEconomiesTickets(economies) {
  const liste = economies instanceof Map ? [...economies.values()] : [];
  const comparees = liste.reduce((s, e) => s + (e?.nbComparees || 0), 0);
  return {
    nbComparees: comparees,
    nbLignes: liste.reduce((s, e) => s + (e?.nbLignes || 0), 0),
    economie: comparees ? cents(liste.reduce((s, e) => s + (e?.economie || 0), 0)) : null,
  };
}

const parPaquets = (liste, taille) => Array.from({ length: Math.ceil(liste.length / taille) }, (_, i) => liste.slice(i * taille, (i + 1) * taille));

// Lecture seule : mes tickets, leurs lignes, les prix rangés, et le prix moyen
// ailleurs pour chacun. Rend [{ id, date, creeLe, total, eco }].
export async function chargerEconomiesTickets() {
  const { data: { user } = {} } = await supabase.auth.getUser();
  if (!user) return [];
  const { data: tickets, error } = await supabase.from('tickets')
    .select('id, date_ticket, cree_le, montant_total').eq('utilisateur_id', user.id).order('cree_le', { ascending: false }).limit(200);
  if (error || !tickets?.length) return [];
  const lignes = [];
  for (const paquet of parPaquets(tickets.map(t => t.id), 60)) {
    const { data } = await supabase.from('lignes_ticket').select('id, ticket_id, libelle_ticket, libelle_brut, quantite').in('ticket_id', paquet);
    lignes.push(...(data || []));
  }
  const parLigne = new Map(lignes.map(l => [l.id, l]));
  const enrichies = [];
  for (const paquet of parPaquets(lignes.map(l => l.id), 100)) {
    const { data: prix } = await supabase.from('prix')
      .select('produit_id, variante_produit_id, magasin_id, prix_total, ligne_ticket_id').in('ligne_ticket_id', paquet).eq('archive', false);
    if (prix?.length) enrichies.push(...await enrichirAvecReferenceMarche(prix));
  }
  const parTicket = new Map();
  for (const e of enrichies) {
    const ligne = parLigne.get(e.ligneTicketId);
    if (!ligne) continue;
    const liste = parTicket.get(ligne.ticket_id) || [];
    liste.push({ libelle: ligne.libelle_ticket || ligne.libelle_brut, quantite: ligne.quantite, prixPaye: e.prixPaye, reference: e.prixReferenceMarche });
    parTicket.set(ligne.ticket_id, liste);
  }
  return tickets.map(t => ({
    id: t.id, date: t.date_ticket, creeLe: t.cree_le, total: t.montant_total,
    eco: economieDuTicket(parTicket.get(t.id) || [], lignes.filter(l => l.ticket_id === t.id).length),
  }));
}
