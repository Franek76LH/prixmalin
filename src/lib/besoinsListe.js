// Chantier 305 — « noter ce qu'il me faut », ouvert à tous, sans IA.
//
// Réflexion de François du 20/12 : le micro (réservé) laisse garder « jambon »
// sur la liste, alors qu'un utilisateur au clavier devait d'abord trouver un
// produit dans le catalogue — impasse dès qu'une fiche manque. Désormais le
// chemin ne décide plus de ce qu'on a le droit de noter :
//   - on tape « jambon, fromage râpé, yaourts » -> trois lignes ;
//   - dans les rayons, un produit qui répond à un besoin déjà noté le PRÉCISE
//     (même ligne, même quantité) au lieu d'en créer une deuxième.
// Ce module ne fait que décider ; les écritures restent celles de Ma liste.
import { motsUtiles } from './liaisonAutoListe';

export const MAX_BESOINS = 30;
const LONGUEUR_MAX = 60;

function cle(texte) {
  return motsUtiles(texte).join(' ');
}

// « jambon, fromage râpé ; yaourts\nsopalin » -> ['Jambon', 'Fromage râpé',
// 'Yaourts', 'Sopalin']. Séparateurs : virgule, point-virgule, retour à la
// ligne. Pas de découpe sur « et » (« chips sel et vinaigre »). Les mots sont
// gardés tels que tapés (première lettre en majuscule), les doublons retirés.
export function decouperBesoins(texte) {
  const vus = new Set();
  const besoins = [];
  for (const morceau of String(texte ?? '').split(/[,;\n\r]+/)) {
    const propre = morceau.replace(/\s+/g, ' ').replace(/^[\s\-•*·.]+|[\s.]+$/g, '').slice(0, LONGUEUR_MAX).trim();
    if (!propre) continue;
    const c = cle(propre) || propre.toLowerCase();
    if (vus.has(c)) continue;
    vus.add(c);
    besoins.push(propre.charAt(0).toUpperCase() + propre.slice(1));
    if (besoins.length >= MAX_BESOINS) break;
  }
  return besoins;
}

// Le besoin déjà noté (ligne en texte libre, pas encore prise) auquel répond le
// produit qu'on s'apprête à ajouter depuis les rayons. Deux preuves possibles :
//   - Ma liste propose déjà cette fiche pour ce besoin (« Tu veux dire : … ») ;
//   - tous les mots du besoin sont dans le nom du produit (« jambon » dans
//     « Jambon cuit »).
// Rend la ligne, ou null. Une simple ressemblance ne suffit jamais, et c'est
// l'utilisateur qui tranche (« Choisir pour … » ou « Ajouter séparément »).
export function besoinPourProduit(items, produit, propositionsParLigne = {}) {
  if (!produit?.produit_id) return null;
  const motsProduit = new Set(motsUtiles(produit.product));
  let parNom = null;
  for (const item of items || []) {
    if (!item?.id || item.produit_id || item.checked) continue;
    const propositions = propositionsParLigne?.[item.id];
    if (Array.isArray(propositions) && propositions.some(p => p?.produit_id === produit.produit_id)) return item;
    if (parNom) continue;
    const mots = motsUtiles(item.product);
    if (mots.length > 0 && mots.every(m => motsProduit.has(m))) parNom = item;
  }
  return parNom;
}
