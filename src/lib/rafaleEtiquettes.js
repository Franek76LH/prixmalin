// Chantier 272 (09/12/2026) — mode « rafale » des photos d'étiquettes de rayon.
//
// Demande de François (courses du 09/12, batterie faible) : photographier sans
// attendre la lecture. L'appareil reste ouvert ; chaque photo est contrôlée
// sur le téléphone (floue ? sombre ?), gardée dans la file d'attente, et lue
// PLUS TARD. Rien n'est envoyé pendant la rafale.
//
// Logique pure (sans écran) : réglages de l'appareil, verdict, textes.
import { problemeLocal } from './etiquettesRayon';

// Durée d'affichage du « ✓ Gardée » avant de rendre l'appareil.
export const DUREE_VERDICT_MS = 1000;

// On demande la plus grande image possible à l'appareil arrière : la petite
// ligne des étiquettes (marque, poids, prix au kilo) a besoin de détails.
export function reglagesAppareil() {
  return { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } } };
}

// Une photo d'iPhone fait 4032 points de large ; en dessous de ~2500, la
// petite ligne des étiquettes devient difficile à lire.
export const LARGEUR_FINE = 2500;
export function finesse(largeur, hauteur) {
  const grand = Math.max(largeur || 0, hauteur || 0);
  if (!grand) return 'inconnue';
  return grand >= LARGEUR_FINE ? 'fine' : 'moyenne';
}

// Verdict instantané après le déclenchement.
export function verdictRafale(mesures) {
  const pb = problemeLocal(mesures);
  if (pb === 'sombre') return { ok: false, motif: 'sombre', titre: '🌙 Trop sombre', conseil: 'Reprends-la avec plus de lumière.' };
  if (pb === 'flou') return { ok: false, motif: 'flou', titre: '🌫️ Floue', conseil: 'Reprends-la sans bouger.' };
  return { ok: true, motif: null, titre: '✓ Gardée', conseil: null };
}

export function texteCompteur(n) {
  if (!(n > 0)) return 'Aucune photo pour l\'instant';
  return `${n} photo${n > 1 ? 's' : ''} gardée${n > 1 ? 's' : ''}`;
}

// Message une fois la rafale terminée (null = rien à dire).
export function messageFinRafale(n, coursesEnCours) {
  if (!(n > 0)) return null;
  const s = n > 1 ? 's' : '';
  return `📥 ${n} photo${s} gardée${s} — ` + (coursesEnCours
    ? `${n > 1 ? 'elles seront lues' : 'elle sera lue'} quand tes courses seront finies`
    : `lecture en cours`);
}

// Pourquoi l'appareil ne s'ouvre pas, en clair.
export function messageAppareilRefuse(erreur) {
  const nom = erreur?.name || '';
  if (nom === 'NotAllowedError' || nom === 'SecurityError') return 'L\'app n\'a pas le droit d\'utiliser l\'appareil photo. Autorise-le, ou prends tes photos une par une.';
  if (nom === 'NotFoundError' || nom === 'OverconstrainedError') return 'Aucun appareil photo trouvé sur ce téléphone.';
  return 'L\'appareil photo ne s\'ouvre pas. Prends tes photos une par une.';
}
