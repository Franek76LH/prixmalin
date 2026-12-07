// Chantier 260 (07/12/2026) — articles PESÉS lus sur le ticket.
// Quand le ticket imprime le poids et le prix au kilo d'un fruit ou d'un
// légume (« BANANE VRAC 0,55 » / « 0,276 kg x 1,99 €/kg »), le lecteur les
// rend (poids_kg, prix_kg, déjà contrôlés : poids × prix au kilo = montant).
// Après l'enregistrement du ticket, chaque ligne reconnue qui en a reçoit son
// prix au kilo, par la même fonction de base que l'étiquette de la balance
// (enregistrer_prix_etiquette_poids, chantier 259 : elle refuse un produit
// qui n'est pas vendu au poids, ou des chiffres qui ne redonnent pas le prix
// du ticket). Les lignes non reconnues gardent la lecture : la feuille
// « ⚖️ Prix au kilo » la propose d'office.
import { supabase } from './supabase';
import { doitRattacherTicketSession } from './sessionCoursesCore';

const norm = (t) => String(t ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
const nombre = (v) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

// Articles pesés de la lecture : [{ libelle, poids_kg, prix_kg }].
export function peseesDeLecture(lecture) {
  return (Array.isArray(lecture?.products) ? lecture.products : [])
    .map(p => ({ libelle: norm(p?.libelle_ticket), poids_kg: nombre(p?.poids_kg), prix_kg: nombre(p?.prix_kg) }))
    .filter(p => p.libelle && p.poids_kg != null && p.prix_kg != null);
}

// Lignes du ticket <- pesées, par texte de caisse identique, chaque pesée
// utilisée une seule fois, dans l'ordre. Map ligneId -> { poids_kg, prix_kg }.
export function associerPesees(pesees, lignes) {
  const restantes = [...(pesees || [])];
  const map = new Map();
  for (const l of lignes || []) {
    const t = norm(l?.libelle_ticket);
    if (!l?.id || !t) continue;
    const i = restantes.findIndex(p => p.libelle === t);
    if (i < 0) continue;
    const [p] = restantes.splice(i, 1);
    map.set(l.id, { poids_kg: p.poids_kg, prix_kg: p.prix_kg });
  }
  return map;
}

// Lignes à traiter tout de suite : reconnues (produit), pas déjà au kilo.
export function peseesAEnregistrer(map, lignes) {
  return (lignes || [])
    .filter(l => l?.produit_id && map.has(l.id))
    .map(l => ({ ligneId: l.id, produitId: l.produit_id, ...map.get(l.id) }));
}

// Après l'import : rend le nombre de prix au kilo enregistrés. Ne lève jamais.
export async function appliquerPeseesApresImport(ecritureCorePromise, lecture, { utilisateurId = null } = {}) {
  try {
    const pesees = peseesDeLecture(lecture);
    if (pesees.length === 0) return 0;
    const resultat = await ecritureCorePromise;
    if (!doitRattacherTicketSession(resultat)) return 0;
    let uid = utilisateurId;
    if (!uid) {
      const { data } = await supabase.auth.getSession();
      uid = data?.session?.user?.id ?? null;
    }
    if (!uid) return 0;
    const { data: ticket } = await supabase.from('tickets').select('id')
      .eq('utilisateur_id', uid).order('cree_le', { ascending: false }).limit(1).maybeSingle();
    if (!ticket?.id) return 0;
    const { data: lignes } = await supabase.from('lignes_ticket')
      .select('id, libelle_ticket, produit_id').eq('ticket_id', ticket.id).eq('type_ligne', 'produit')
      .order('cree_le', { ascending: true });
    let n = 0;
    for (const a of peseesAEnregistrer(associerPesees(pesees, lignes), lignes)) {
      const { data, error } = await supabase.rpc('enregistrer_prix_etiquette_poids', {
        p_ligne_ticket_id: a.ligneId, p_produit_id: a.produitId, p_poids_kg: a.poids_kg, p_prix_kg: a.prix_kg,
      });
      if (!error && data?.succes === true) n += 1;
    }
    if (n > 0) console.log('[C260] prix au kilo lus sur le ticket :', n);
    return n;
  } catch (e) {
    console.error('Prix au kilo du ticket (best effort) :', e);
    return 0;
  }
}
