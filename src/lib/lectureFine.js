// Chantier 273 (09/12/2026) — LECTURE FINE des photos d'étiquettes.
//
// Constat du 09/12 : l'app lit le nom et le gros prix, jamais la petite
// colonne (marque, poids, prix au kilo). Cause : le modèle réduit chaque image
// à ~1,15 million de points ; un quart de photo d'iPhone arrive donc à ~57 %
// de sa taille, et les petites lettres (12 points) deviennent illisibles.
//
// Lecture fine (photos lues après coup : rafale, pellicule) :
//  - niveau 1 : les 4 quarts habituels (étiquettes prises de près) ;
//  - niveau 2 : des TUILES en taille réelle, par bandes horizontales de gauche
//    à droite, qui se recouvrent assez pour qu'une étiquette prise de loin
//    soit ENTIÈRE dans au moins une tuile ;
//  - puis fusion : une même étiquette lue plusieurs fois n'en fait qu'une, en
//    gardant la lecture la plus complète.
// Logique pure (sans écran, sans réseau).

export const TUILE_L = 1344;   // 1344 × 848 ≈ 1,14 million de points : pas de réduction par le modèle
export const TUILE_H = 848;
export const PAS_MAX_X = 840;  // recouvrement ≥ 504 points : une étiquette de loin tient entière
export const PAS_MAX_Y = 594;  // recouvrement ≥ 254 points

function positions(long, tuile, pasMax) {
  if (long <= tuile) return [0];
  const n = Math.ceil((long - tuile) / pasMax) + 1;
  const pas = (long - tuile) / (n - 1);
  return Array.from({ length: n }, (_, i) => Math.round(i * pas));
}

// Bandes horizontales de tuiles {x, y, l, h} en taille réelle. Une photo déjà
// petite (une seule tuile suffit) ne donne rien : les quarts suffisent.
export function planFin(w, h) {
  if (!(w > 0 && h > 0)) return [];
  const xs = positions(w, TUILE_L, PAS_MAX_X);
  const ys = positions(h, TUILE_H, PAS_MAX_Y);
  if (xs.length * ys.length <= 1) return [];
  return ys.map(y => xs.map(x => ({ x, y, l: Math.min(TUILE_L, w), h: Math.min(TUILE_H, h) })));
}

const normaliser = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

function distance(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m + n;
  let ligne = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const suivante = [i];
    for (let j = 1; j <= n; j++) {
      suivante[j] = Math.min(ligne[j] + 1, suivante[j - 1] + 1, ligne[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ligne = suivante;
  }
  return ligne[n];
}

// Deux lectures de la MÊME étiquette : même prix, et un nom identique, ou
// contenu dans l'autre (étiquette coupée), ou à une ou deux lettres près.
export function memeEtiquette(a, b) {
  if ((a.prix ?? null) !== (b.prix ?? null)) return false;
  if (a.prix == null && normaliser(a.promo) !== normaliser(b.promo)) return false;
  const la = normaliser(a.libelle), lb = normaliser(b.libelle);
  if (!la || !lb) return false;
  if (la === lb) return true;
  const [court, long] = la.length <= lb.length ? [la, lb] : [lb, la];
  if (court.length >= 6 && long.includes(court)) return true;
  // Étiquette coupée par le bord d'une tuile : presque tout le nom court est
  // la fin (ou le début) du nom long.
  let fin = 0; while (fin < court.length && court[court.length - 1 - fin] === long[long.length - 1 - fin]) fin++;
  let debut = 0; while (debut < court.length && court[debut] === long[debut]) debut++;
  if (court.length >= 8 && Math.max(fin, debut) >= court.length * 0.85) return true;
  return distance(la, lb) <= Math.min(2, Math.floor(long.length * 0.15));
}

const richesse = (e) => (e.controle === 'ok' ? 8 : 0) + (e.prix_unite != null ? 2 : 0) + (e.format ? 2 : 0) + (e.marque ? 1 : 0) + (e.code_barres ? 1 : 0) + (e.certain ? 1 : 0);

// La plus complète l'emporte ; ce qui lui manque est pris à l'autre, sauf si
// son contrôle prix ÷ poids est déjà bon (on ne mélange pas un trio vérifié).
function reunir(a, b) {
  const [m, autre] = richesse(b) > richesse(a) || (richesse(b) === richesse(a) && normaliser(b.libelle).length > normaliser(a.libelle).length) ? [b, a] : [a, b];
  if (m.controle === 'ok') return { ...m, marque: m.marque ?? autre.marque ?? null, code_barres: m.code_barres ?? autre.code_barres ?? null };
  const r = { ...m };
  // Un poids LU vaut mieux qu'un poids calculé.
  if (r.format_deduit && autre.format && !autre.format_deduit) { r.format = autre.format; delete r.format_deduit; }
  for (const c of ['marque', 'format', 'prix_unite', 'unite', 'code_barres', 'promo']) if (r[c] == null && autre[c] != null) r[c] = autre[c];
  return r;
}

export function fusionnerEtiquettes(listes) {
  const sortie = [];
  for (const e of listes.flat()) {
    if (!e || !e.libelle) continue;
    const i = sortie.findIndex(s => memeEtiquette(s, e));
    if (i < 0) sortie.push(e); else sortie[i] = reunir(sortie[i], e);
  }
  return sortie;
}

// Plusieurs réponses de la lecture (quarts + bandes) -> une seule lecture.
export function fusionnerLectures(lectures) {
  const bonnes = lectures.filter(l => l && !l.error);
  const etiquettes = fusionnerEtiquettes(bonnes.map(l => l.etiquettes || []));
  const somme = (c) => bonnes.reduce((s, l) => s + (l[c] || 0), 0);
  const quarts = bonnes[0];
  const visibles = Math.max(quarts?.etiquettes_visibles || 0, etiquettes.length);
  return {
    verdict: etiquettes.length ? ((quarts?.verdict && quarts.verdict !== 'pas_d_etiquette' && etiquettes.length / Math.max(1, visibles) < 0.4) ? quarts.verdict : 'ok') : (quarts?.verdict || 'pas_d_etiquette'),
    etiquettes_visibles: visibles,
    etiquettes,
    appels: bonnes.length,
    jetons_entree: somme('jetons_entree'),
    jetons_sortie: somme('jetons_sortie'),
    modele: quarts?.modele ?? null,
    essai_id: quarts?.essai_id ?? null,
  };
}

// Bilan d'une lecture fine, en clair.
export function bilanFin(lecture) {
  const e = lecture?.etiquettes || [];
  const complets = e.filter(x => x.prix != null && x.format && x.prix_unite != null).length;
  return { lus: e.length, complets, verifies: e.filter(x => x.controle === 'ok').length };
}
