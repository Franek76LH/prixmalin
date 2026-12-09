// Préparation d'une photo d'étiquettes côté téléphone (chantiers 261 et 272) :
// mesures de netteté / lumière sur une image réduite, puis découpage en
// parties JPEG prêtes pour la lecture. `source` : image, canevas ou vidéo.
import { planDecoupage, tailleEnvoi, mesurerGris, rgbaVersGris } from './etiquettesRayon';

export function mesurerSource(source, w, h) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const k = Math.min(1, 512 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const donnees = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return { ...mesurerGris(rgbaVersGris(donnees, canvas.width, canvas.height), canvas.width, canvas.height), largeur: w, hauteur: h };
}

export function decouperSource(source, w, h) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  return planDecoupage(w, h).map(p => {
    const t = tailleEnvoi(p.l, p.h);
    canvas.width = t.l; canvas.height = t.h;
    ctx.drawImage(source, p.x, p.y, p.l, p.h, 0, 0, t.l, t.h);
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  });
}

export function preparerSource(source, w, h) {
  return { images: decouperSource(source, w, h), mesures: mesurerSource(source, w, h) };
}

// Chantier 273 — tuiles en taille réelle (aucune réduction) pour la lecture fine.
export function decouperRects(source, rects) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  return rects.map(p => {
    canvas.width = p.l; canvas.height = p.h;
    ctx.drawImage(source, p.x, p.y, p.l, p.h, 0, 0, p.l, p.h);
    return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
  });
}

// La photo entière, gardée telle quelle dans la file (découpée à la lecture).
export function canevasVersBlob(canevas, qualite = 0.92) {
  return new Promise((resoudre, rejeter) => {
    canevas.toBlob(b => (b ? resoudre(b) : rejeter(new Error('Photo impossible à garder'))), 'image/jpeg', qualite);
  });
}

export function chargerImage(fichier) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Impossible de lire la photo')); };
    img.src = url;
  });
}
