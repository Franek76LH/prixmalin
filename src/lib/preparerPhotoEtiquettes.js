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
