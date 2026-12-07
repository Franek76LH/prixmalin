// Chantier 261 (07/12/2026) — ESSAI « étiquettes de rayon » (réservé à
// François). Logique pure côté téléphone :
// - découpage de la photo en 1 à 3 parties (le modèle réduit chaque image à
//   ~1 568 px de côté : découper garde les petits caractères lisibles) ;
// - contrôle instantané et gratuit de la photo (netteté, lumière) AVANT l'envoi ;
// - messages du verdict, à lire devant le rayon.

export const COTE_MAX_PARTIE = 1568;
export const CHEVAUCHEMENT = 0.08;

// Seuils volontairement prudents (non calibrés) : on n'arrête que les photos
// franchement ratées. Les mesures sont gardées dans la table d'essai pour
// régler ces seuils sur de vraies photos.
export const SEUIL_SOMBRE = 35;     // luminosité moyenne sur 255
export const SEUIL_FLOU = 12;       // variance du laplacien sur l'image réduite

// Plan de découpage d'une photo w × h : liste de rectangles {x, y, l, h}.
// Petite photo (déjà lisible en un morceau) -> 1 seule partie. Grande photo
// (iPhone : 4032 × 3024) -> 4 quarts qui se chevauchent un peu : chaque quart
// garde ~2 fois plus de détails qu'une photo envoyée entière.
export function planDecoupage(w, h) {
  if (!(w > 0 && h > 0)) return [];
  if (Math.max(w, h) <= COTE_MAX_PARTIE * 1.15) return [{ x: 0, y: 0, l: w, h }];
  const coupes = (long) => {
    const marge = Math.round(long * CHEVAUCHEMENT / 2);
    const milieu = Math.round(long / 2);
    return [[0, milieu + marge], [milieu - marge, long]];
  };
  const parties = [];
  for (const [y0, y1] of coupes(h)) {
    for (const [x0, x1] of coupes(w)) parties.push({ x: x0, y: y0, l: x1 - x0, h: y1 - y0 });
  }
  return parties;
}

// Taille d'envoi d'une partie (côté le plus long ramené à COTE_MAX_PARTIE).
export function tailleEnvoi(l, h) {
  const k = Math.min(1, COTE_MAX_PARTIE / Math.max(l, h));
  return { l: Math.max(1, Math.round(l * k)), h: Math.max(1, Math.round(h * k)) };
}

// Mesures d'une image en niveaux de gris (Uint8 de largeur × hauteur) :
// luminosité moyenne et netteté (variance du laplacien 4-voisins).
export function mesurerGris(gris, largeur, hauteur) {
  const n = largeur * hauteur;
  if (!gris || n < 9 || gris.length < n) return { luminosite: null, nettete: null };
  let somme = 0;
  for (let i = 0; i < n; i++) somme += gris[i];
  let s = 0, s2 = 0, k = 0;
  for (let y = 1; y < hauteur - 1; y++) {
    for (let x = 1; x < largeur - 1; x++) {
      const i = y * largeur + x;
      const lap = gris[i - 1] + gris[i + 1] + gris[i - largeur] + gris[i + largeur] - 4 * gris[i];
      s += lap; s2 += lap * lap; k++;
    }
  }
  const moy = s / k;
  return { luminosite: Math.round(somme / n), nettete: Math.round((s2 / k - moy * moy) * 10) / 10 };
}

// RGBA -> gris.
export function rgbaVersGris(rgba, largeur, hauteur) {
  const gris = new Uint8Array(largeur * hauteur);
  for (let i = 0, j = 0; j < gris.length; i += 4, j++) gris[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
  return gris;
}

// Problème évident vu par le téléphone, sans rien envoyer. null = rien à dire.
export function problemeLocal(mesures) {
  if (!mesures) return null;
  if (mesures.luminosite != null && mesures.luminosite < SEUIL_SOMBRE) return 'sombre';
  if (mesures.nettete != null && mesures.nettete < SEUIL_FLOU) return 'flou';
  return null;
}

export const MESSAGES_VERDICT = {
  ok: null,
  trop_loin: 'Rapproche-toi pour n\'avoir qu\'une ou deux étagères dans la photo.',
  flou: 'Tiens le téléphone bien immobile et touche l\'écran sur les étiquettes pour faire la mise au point.',
  reflet: 'Penche un peu le téléphone, ou décale-toi d\'un pas.',
  sombre: 'Évite ton ombre sur les étiquettes, ou rapproche-toi de la lumière.',
  pas_d_etiquette: 'Je ne vois pas d\'étiquette de prix : vise le bord des étagères.',
};

// Titre du résultat, à lire en une seconde.
export function titreResultat({ verdict, etiquettes = [] }) {
  const n = etiquettes.length;
  if (verdict === 'ok' || (n > 0 && verdict !== 'flou')) return n > 0 ? `✓ ${n} prix lu${n > 1 ? 's' : ''}` : 'Aucun prix lu';
  return {
    trop_loin: '🔭 Trop loin', flou: '🌫️ Photo floue', reflet: '✨ Reflets', sombre: '🌙 Trop sombre', pas_d_etiquette: '🏷️ Pas d\'étiquette',
  }[verdict] || 'Aucun prix lu';
}

// Conseil à afficher sous le titre (null quand tout va bien).
export function conseilResultat({ verdict }) {
  if (verdict === 'ok') return null;
  return MESSAGES_VERDICT[verdict] ?? null;
}

export function euros(n) {
  return n == null ? '—' : `${Number(n).toFixed(2).replace('.', ',')} €`;
}

export function prixUnite(e) {
  if (e?.prix_unite == null) return null;
  const u = e.unite === 'L' ? 'L' : e.unite === 'piece' ? 'pièce' : 'kg';
  return `${Number(e.prix_unite).toFixed(2).replace('.', ',')} €/${u}`;
}

// Bilan de la séance d'essai (plusieurs photos).
export function bilanSeance(resultats) {
  const lus = resultats.reduce((s, r) => s + (r?.etiquettes?.length || 0), 0);
  const controles = resultats.reduce((s, r) => s + (r?.etiquettes || []).filter(e => e.controle === 'ok').length, 0);
  return { photos: resultats.length, lus, controles };
}
