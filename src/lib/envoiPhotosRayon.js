// Chantier 278, étape 1 (16/12/2026) — photos de rayon ENVOYÉES à l'équipe au
// lieu d'être lues par la fonction payante.
//
// Idée de François : la lecture automatique coûte à chaque photo ; les photos
// partent dans un espace privé, Claude les lit en conversation et met la base à
// jour après feu vert (méthode du relevé du 11/12 : 22 photos -> 53 prix).
// Étape 1 : compte de François seulement (la base refuse les autres).
//
// La photo passe par la file d'attente existante (fileEtiquettes) : sans
// réseau elle reste sur le téléphone et part au retour du réseau.
//   - envoyée            -> { envoyee: true }  (retirée de la file)
//   - la base la refuse  -> { error }          (réessayée, abandonnée après 5 refus)
//   - réseau muet        -> exception          (tout reste en file)
import { supabase } from './supabase';

export const ESPACE_PHOTOS = 'photos-rayon';
export const TABLE_ENVOIS = 'envois_photos_rayon';
const CLE_MODE = 'prixmalin_rafale_envoi_v1';

// Réglage gardé sur le téléphone. Par défaut : OUI (envoyer, ne pas lire).
export function lireModeEnvoi(memoire = globalThis.localStorage) {
  try { return memoire?.getItem(CLE_MODE) !== 'non'; } catch { return true; }
}
export function ecrireModeEnvoi(valeur, memoire = globalThis.localStorage) {
  try { memoire?.setItem(CLE_MODE, valeur ? 'oui' : 'non'); } catch { /* réglage non gardé : sans gravité */ }
  return !!valeur;
}

// Nom de la photo, fixé à la prise : le même à chaque nouvel essai d'envoi,
// pour qu'une photo partie deux fois (réseau coupé au mauvais moment) ne
// compte qu'une fois.
export function nomPhotoRayon(maintenant = Date.now(), hasard = Math.random()) {
  return `${maintenant}-${hasard.toString(36).slice(2, 8)}`;
}

const dejaLa = (erreur) => /exist|duplicate|409/i.test(`${erreur?.message ?? ''} ${erreur?.error ?? ''} ${erreur?.statusCode ?? ''}`);
const reseauMuet = (erreur) => /failed to fetch|network|load failed|timeout|fetch/i.test(String(erreur?.message ?? erreur ?? ''));

export async function envoyerPhotoRayon({ photo, nom, magasinId = null, mesures = null } = {}, { client = supabase } = {}) {
  if (!photo || !nom) return { error: 'photo_absente' };
  const { data: seance } = await client.auth.getSession();
  const uid = seance?.session?.user?.id ?? null;
  if (!uid) return { error: 'non_connecte' };
  const chemin = `${uid}/${nom}.jpg`;

  const depot = await client.storage.from(ESPACE_PHOTOS).upload(chemin, photo, { contentType: 'image/jpeg', upsert: false });
  if (depot.error && !dejaLa(depot.error)) {
    if (reseauMuet(depot.error)) throw new Error('RESEAU');
    console.error('[C278] dépôt de la photo refusé', depot.error);
    return { error: 'depot_refuse' };
  }

  const ligne = {
    chemin,
    magasin_id: magasinId,
    largeur: Number.isFinite(mesures?.largeur) ? Math.round(mesures.largeur) : null,
    hauteur: Number.isFinite(mesures?.hauteur) ? Math.round(mesures.hauteur) : null,
    mesures: mesures ?? null,
  };
  const { error } = await client.from(TABLE_ENVOIS).upsert(ligne, { onConflict: 'chemin', ignoreDuplicates: true });
  if (error) {
    if (reseauMuet(error)) throw new Error('RESEAU');
    console.error('[C278] enregistrement de l\'envoi refusé', error);
    return { error: 'enregistrement_refuse' };
  }
  return { envoyee: true, chemin };
}

// Message à la fermeture de la rafale, en mode envoi (null = rien à dire).
export function messageFinRafaleEnvoi(n) {
  if (!(n > 0)) return null;
  const s = n > 1 ? 's' : '';
  return `📤 ${n} photo${s} gardée${s} : envoi à l'équipe dès que le réseau le permet. Rien n'est lu automatiquement.`;
}

// Message après un vidage de la file qui a fait partir des photos.
export function messageEnvoi(envoyees, restantes = 0) {
  if (!(envoyees > 0)) return null;
  const s = envoyees > 1 ? 's' : '';
  return `✓ ${envoyees} photo${s} de rayon envoyée${s} à l'équipe` + (restantes > 0 ? ` · ${restantes} encore en attente` : '');
}
