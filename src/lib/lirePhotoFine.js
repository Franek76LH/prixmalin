// Chantier 273 — lecture FINE d'une photo gardée entière (rafale, pellicule) :
// les 4 quarts habituels, puis les bandes de tuiles en taille réelle, quelques
// appels à la fois ; le tout fusionné en une seule lecture (lectureFine.js).
// `invoquer(corps)` appelle la fonction en ligne et rend sa réponse (ou lève
// une erreur si le réseau ne répond pas : la photo reste alors dans la file).
import { planFin, fusionnerLectures } from './lectureFine';
import { chargerImage, decouperSource, decouperRects } from './preparerPhotoEtiquettes';

// Lecture en détail EN PAUSE depuis le 09/12 (15 centimes par photo sans lire
// le prix au kilo) : une photo gardée entière est lue comme une photo
// ordinaire, en 4 quarts, au tarif habituel.
export async function lirePhotoSimple({ photo, magasinId = null, mesures = null }, invoquer, { charger = chargerImage, quarts = decouperSource } = {}) {
  const img = await charger(photo);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const lu = await invoquer({ images: quarts(img, w, h), magasinId, mesures: { ...(mesures || {}), largeur: w, hauteur: h } });
  if (lu?.error) throw new Error(lu.error);
  return lu;
}

export async function lirePhotoFine({ photo, magasinId = null, mesures = null }, invoquer, { paralleles = 3, charger = chargerImage, quarts = decouperSource, tuiles = decouperRects } = {}) {
  const debut = Date.now();
  const img = await charger(photo);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const lot = `${debut}-${Math.random().toString(36).slice(2, 8)}`;
  const taches = [{ mode: 'classique', images: () => quarts(img, w, h) }, ...planFin(w, h).map(bande => ({ mode: 'fin', images: () => tuiles(img, bande) }))];
  const reponses = new Array(taches.length);
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < taches.length) {
      const i = suivant++;
      const t = taches[i];
      const lu = await invoquer({ images: t.images(), magasinId, mode: t.mode, mesures: { ...(mesures || {}), largeur: w, hauteur: h, lot: { id: lot, partie: i + 1, sur: taches.length, mode: t.mode } } });
      if (lu?.error) throw new Error(lu.error);
      reponses[i] = lu;
    }
  };
  await Promise.all(Array.from({ length: Math.min(paralleles, taches.length) }, ouvrier));
  return { ...fusionnerLectures(reponses), duree_ms: Date.now() - debut };
}
