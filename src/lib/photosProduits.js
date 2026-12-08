// Chantier 83 « Photos produits » — SHADOW.
// Récupère la photo d'un produit via son code-barres (EAN) : Open Food Facts
// (API v2 publique, CORS OK) pour l'URL, Cloudinary en mode "fetch" pour
// l'optimisation/redimensionnement. Aucune clé, aucun SDK, aucune écriture.
//
// Règle d'or : ne JAMAIS casser l'app. Toute erreur réseau / absence de donnée
// renvoie null → l'appelant garde son placeholder/fallback existant.
import { supabase } from './supabase';
// Chantier 105 — vocabulaire des statuts OFF, défini une seule fois dans le
// module de garde-fou pour qu'il ne puisse pas dériver entre les deux fichiers.
import { OFF_TROUVE, OFF_INCONNU, OFF_INDISPONIBLE } from './coherenceCodeBarres';

// Cloud name Cloudinary public (ok en dur).
export const CLOUDINARY_CLOUD_NAME = 'dur9hgqr';

const offUrl = (ean) =>
  `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json?fields=image_front_small_url,image_front_url`;

// Caches mémoire (par session) : évitent de rappeler OFF ou la base deux fois.
const cacheOff = new Map(); // ean -> { small: url|null, large: url|null }
const cacheEan = new Map(); // varianteId -> ean|null

// Construit l'URL Cloudinary fetch (optimise une image distante OFF).
// taille : 'thumb' (vignette 160x160 pad), 'large' (fiche 600 large pad) ou
// 'vignette' (cadre LARGE des vignettes du catalogue : proportions gardées,
// aucune marge blanche ajoutée — un paquet de spaghetti photographié couché,
// 200 x 55, devenait un trait dans un carré blanc ; constat du 08/12).
export const TRANSFOS_CLOUDINARY = {
  thumb: 'f_auto,q_auto,w_160,h_160,c_pad,b_white',
  large: 'f_auto,q_auto,w_600,c_pad,b_white',
  vignette: 'f_auto,q_auto,w_400,h_200,c_limit',
};
export function cloudinaryFetch(urlOff, taille) {
  if (!urlOff) return null;
  const transfo = TRANSFOS_CLOUDINARY[taille] || TRANSFOS_CLOUDINARY.thumb;
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/fetch/${transfo}/${encodeURIComponent(urlOff)}`;
}

// EAN d'une variante : la base gère des codes-barres MULTIPLES par variante
// (table codes_barres_variante). On prend le premier disponible, le "principal"
// en priorité. null si aucun code-barres (→ pas d'appel réseau côté appelant).
export async function eanDeVariante(varianteId) {
  if (!varianteId) return null;
  if (cacheEan.has(varianteId)) return cacheEan.get(varianteId);
  let ean = null;
  try {
    const { data, error } = await supabase
      .from('codes_barres_variante')
      .select('code_barres, est_principal')
      .eq('variante_produit_id', varianteId)
      .order('est_principal', { ascending: false })
      .limit(1);
    if (!error && data && data[0]?.code_barres) ean = data[0].code_barres;
  } catch {
    ean = null;
  }
  cacheEan.set(varianteId, ean);
  return ean;
}

// Photos OFF (URLs brutes) d'un EAN. status==1 + champ image présent → URLs,
// sinon { small:null, large:null } (status!=1, champ absent, ou erreur réseau).
export async function photosOFF(ean) {
  if (!ean) return { small: null, large: null };
  if (cacheOff.has(ean)) return cacheOff.get(ean);
  let res = { small: null, large: null };
  try {
    const r = await fetch(offUrl(ean));
    if (r.ok) {
      const j = await r.json();
      if (j && j.status === 1 && j.product) {
        res = {
          small: j.product.image_front_small_url || null,
          large: j.product.image_front_url || null,
        };
      }
    }
  } catch {
    /* réseau KO → fallback (res reste { null, null }) */
  }
  cacheOff.set(ean, res);
  return res;
}

// URL finale (Cloudinary) pour une variante + taille. null si pas de code-barres
// ou pas de photo OFF : l'appelant garde alors son fallback (emoji / carré).
export async function urlPhotoVariante(varianteId, taille) {
  const ean = await eanDeVariante(varianteId);
  if (!ean) return null;
  const off = await photosOFF(ean);
  // Vignette depuis small, fiche depuis large ; repli sur l'autre si absent.
  // (la vignette du catalogue s'affiche plus large que 200 px sur un écran
  // dense : elle part aussi de la grande photo.)
  const source = taille === 'thumb' ? (off.small || off.large) : (off.large || off.small);
  return cloudinaryFetch(source, taille);
}

// Chantier 83 (ajustement) — agrandi/lightbox de la fiche produit.
// URL OFF brute "large" (image_front_url, repli small) d'une variante, null si
// aucune photo. Sert de base à la version pleine résolution ci-dessous.
export async function offLargeSource(varianteId) {
  const ean = await eanDeVariante(varianteId);
  if (!ean) return null;
  const off = await photosOFF(ean);
  return off.large || off.small || null;
}

// Pleine résolution OFF : remplace le segment de taille final (.100/.200/.400)
// par .full.jpg (la version .full existe et est nette). Inchangé si le motif
// n'est pas trouvé.
export function offFullUrl(offUrl) {
  if (!offUrl) return null;
  return offUrl.replace(/\.(100|200|400)\.jpg$/, '.full.jpg');
}

// Chantier 103 « Assistant OpenFoodFacts au scan » — SHADOW, admin seulement.
// Même API OFF v2 publique que les photos (CORS OK, aucune clé), mais on
// demande EN PLUS l'identité du produit (nom, marque, quantité) : quand un
// code-barres est inconnu de notre base, c'est OFF qui dit à quoi il
// correspond, et la PHOTO sert de preuve visuelle avant toute écriture.
//
// Règle d'or identique : ne JAMAIS casser le flux. Absence de produit, réponse
// mal formée, réseau KO ou trop lent -> null, et l'appelant reprend son
// comportement habituel (dépôt en file).
const offFicheUrl = (ean) =>
  `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(ean)}.json`
  + '?fields=product_name,product_name_fr,brands,quantity,image_front_url,image_front_small_url';

// ean -> { fiche, statut }. On mémorise aussi les "OFF ne connaît pas" (réponse
// obtenue), mais JAMAIS un échec réseau ou un abandon sur délai : rescanner le
// même article après une coupure doit pouvoir retenter.
const cacheFicheOff = new Map();

const texteOuNull = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// Chantier 105 — MÊME appel réseau et MÊME cache que ficheOFF, mais on renvoie
// en plus POURQUOI il n'y a pas de fiche. Le 103 confondait en un seul `null`
// deux situations qui n'appellent pas du tout la même réaction :
//   - OFF a répondu et ne connaît pas ce code (OFF_INCONNU) : il n'y a rien à
//     comparer, mais l'utilisateur doit le savoir — sinon on lui laisse croire
//     que le code a été vérifié.
//   - OFF est injoignable ou trop lent (OFF_INDISPONIBLE) : ce n'est pas une
//     information sur le produit, on ne montre rien du tout.
//
// { fiche, statut }. La fiche a exactement la même forme qu'avant.
export async function ficheOFFAvecStatut(ean, { delaiMax = 6000 } = {}) {
  if (!ean) return { fiche: null, statut: OFF_INDISPONIBLE };
  if (cacheFicheOff.has(ean)) return cacheFicheOff.get(ean);
  let fiche = null;
  let reponseObtenue = false;
  try {
    // AbortController + setTimeout : AbortSignal.timeout n'existe pas sur les
    // Safari iOS un peu anciens, et ce code tourne d'abord sur iPhone.
    const ctrl = new AbortController();
    const minuterie = setTimeout(() => ctrl.abort(), delaiMax);
    let r;
    try {
      r = await fetch(offFicheUrl(ean), { signal: ctrl.signal });
    } finally {
      clearTimeout(minuterie);
    }
    if (r.ok) {
      const j = await r.json();
      reponseObtenue = true;
      const p = j && j.status === 1 ? j.product : null;
      if (p) {
        const nom = texteOuNull(p.product_name_fr) || texteOuNull(p.product_name);
        const imageLarge = texteOuNull(p.image_front_url);
        const imageSmall = texteOuNull(p.image_front_small_url);
        if (nom || imageLarge || imageSmall) {
          fiche = {
            nom,
            marque: texteOuNull(p.brands),
            quantite: texteOuNull(p.quantity),
            imageSmall,
            imageLarge,
          };
        }
      }
    }
  } catch {
    /* réseau KO, abandon sur délai, JSON illisible -> fiche reste null */
  }
  const resultat = {
    fiche,
    statut: fiche ? OFF_TROUVE : (reponseObtenue ? OFF_INCONNU : OFF_INDISPONIBLE),
  };
  if (reponseObtenue) cacheFicheOff.set(ean, resultat);
  return resultat;
}

// Fiche OFF d'un EAN : { nom, marque, quantite, imageSmall, imageLarge } ou
// null. On considère qu'il n'y a "rien d'exploitable" si OFF ne donne ni nom ni
// photo — montrer une carte vide serait pire que le comportement actuel.
// delaiMax : au-delà, on abandonne (un OFF lent ne doit pas bloquer un scan).
//
// Conservée à l'identique pour les appelants du 103 : même signature, même
// valeur de retour, même cache (partagé avec ficheOFFAvecStatut, donc appeler
// les deux sur le même EAN ne déclenche qu'UN appel réseau).
export async function ficheOFF(ean, options) {
  const { fiche } = await ficheOFFAvecStatut(ean, options);
  return fiche;
}

// Cloudinary pour l'agrandi : c_limit (n'agrandit jamais au-delà de la source),
// pas de fond blanc forcé. URL OFF passée en encodeURIComponent.
export function cloudinaryAgrandi(offUrl) {
  if (!offUrl) return null;
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/fetch/f_auto,q_auto,c_limit,w_1000/${encodeURIComponent(offUrl)}`;
}
