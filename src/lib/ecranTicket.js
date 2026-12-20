// Chantier 290 (20/12/2026) — écran d'un ticket dans « Mes tickets ».
// Constat de François : « on a du mal à comprendre ce qui reste à scanner, et
// ce qui l'est ». Les lignes à faire et les lignes faites étaient mêlées, avec
// des boutons différents sur chaque carte, et une proposition « Est-ce bien
// Jambon cuit ? » avec un gros « ✓ Oui » vert sur des gnocchi.
// Ici : le tri en deux groupes et le filtre des propositions. Logique pure.
import { etatLigne, ETAT_RECONNU, ETAT_SUGGERE } from './scanDepuisHistorique';
import { avertissementLigneDifferente } from './parcoursIdentification';

// « À faire » d'abord (dans l'ordre du ticket), « Déjà fait » ensuite.
export function rangerLignesTicket(lignes) {
  const aFaire = [], faites = [];
  for (const l of Array.isArray(lignes) ? lignes : []) (etatLigne(l) === ETAT_RECONNU ? faites : aFaire).push(l);
  return { aFaire, faites };
}

// Une proposition n'est montrée avec son « ✓ Oui » que si le produit proposé
// ressemble au texte IMPRIMÉ sur le ticket. On ne regarde pas le nom compris
// par le lecteur : c'est lui qui a pu se tromper (« GAP EXTRA JBN FRO » compris
// « Jambon cuit »). Sinon la ligne redevient une simple ligne à scanner.
export function propositionFiable(ligne, produit, variante = null) {
  if (etatLigne(ligne) !== ETAT_SUGGERE || !produit?.nom_reference) return false;
  const texte = String(ligne?.libelle_ticket || '').trim();
  if (!texte) return false;
  return avertissementLigneDifferente(texte, { nom: produit.nom_reference, marque: variante?.marques?.nom || null }, null) == null;
}

// « 21 sur 25 » — pour la barre d'avancement.
export function avancementTicket(lignes) {
  const { aFaire, faites } = rangerLignesTicket(lignes);
  const total = aFaire.length + faites.length;
  return { faits: faites.length, total, pourcent: total ? Math.round((faites.length / total) * 100) : 0 };
}
