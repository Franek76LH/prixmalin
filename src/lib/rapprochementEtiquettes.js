// Chantier 269 (08/12/2026) — LOT 1, À BLANC : « voici ce qui serait
// enregistré » à partir d'une photo d'étiquettes de rayon. Logique pure :
// RIEN n'est écrit dans les prix. Décisions de François du 08/12 :
// - on juge étiquette par étiquette (pas la photo entière) ;
// - poids non lu -> aucun prix, le nom est seulement retenu ;
// - produit inconnu de la base -> file « à ranger » (jamais de fiche créée
//   sur place).
// Rattachement, du plus sûr au moins sûr : code-barres déjà connu, puis
// mémoire d'enseigne EXACTE (la même que pour les tickets). Une simple
// ressemblance n'est jamais un rattachement : elle part « à ranger ».

export const STATUTS = ['pret', 'trop_loin', 'a_ranger', 'ecarte'];
const TOLERANCE_FORMAT = 0.02;

const versNombre = (t) => {
  const n = parseFloat(String(t).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const FACTEURS = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], cl: ['ml', 10], ml: ['ml', 1] };

// Ramène une quantité à sa base (grammes ou millilitres). null si l'unité ne
// se pèse pas (« pièce »…).
export function enBase(quantite, unite) {
  const q = versNombre(quantite);
  const f = FACTEURS[String(unite || '').trim().toLowerCase()];
  if (q == null || !f) return null;
  return { total: Math.round(q * f[1] * 100) / 100, unite: f[0] };
}

// Lit le format imprimé sur une étiquette : « 187G », « 1,5 L », « 6x33cl »,
// « 2 X 125 G ». Un simple « x30 » (un nombre sans poids) ne donne PAS de
// format pesable : on ne peut pas en tirer un prix au kilo.
export function lireFormat(texte) {
  if (!texte) return null;
  const t = String(texte).toLowerCase().replace(/\s+/g, '');
  const m = t.match(/^(?:(\d+)[x×*])?(\d+(?:[.,]\d+)?)(kg|g|ml|cl|l)$/);
  if (m) {
    const nombre = m[1] ? parseInt(m[1], 10) : 1;
    const base = enBase(m[2], m[3]);
    if (!base || !(nombre > 0)) return null;
    return { total: Math.round(base.total * nombre * 100) / 100, unite: base.unite, nombre };
  }
  // « x4 250g » : 4 pièces. Selon les enseignes, 250 g est le poids du paquet
  // entier ou d'une pièce : on garde les deux lectures (`autreTotal`), le
  // rattachement ne se fait de toute façon que sur un produit déjà reconnu.
  const m2 = String(texte).toLowerCase().trim().match(/^x\s?(\d{1,2})\s+(\d+(?:[.,]\d+)?)\s?(kg|g|ml|cl|l)$/);
  if (!m2) return null;
  const nombre = parseInt(m2[1], 10);
  const base = enBase(m2[2], m2[3]);
  if (!base || !(nombre > 0)) return null;
  return { total: base.total, autreTotal: Math.round(base.total * nombre * 100) / 100, unite: base.unite, nombre };
}

const proche = (a, b) => Math.abs(a - b) <= Math.max(a, b) * TOLERANCE_FORMAT;

// Le format lu correspond-il à ce format de la base ? On accepte la quantité
// seule ou multipliée par le nombre d'unités (les lots ne sont pas tous saisis
// de la même façon). null = le format de la base ne permet pas de trancher.
export function memeFormat(format, variante) {
  if (!format || !variante) return null;
  const base = enBase(variante.quantite_nette, variante.unite_quantite);
  if (!base) return null;
  if (base.unite !== format.unite) return false;
  const n = Number(variante.nombre_unites) > 1 ? Number(variante.nombre_unites) : 1;
  const lus = [format.total, format.autreTotal].filter(x => x > 0);
  return lus.some(t => proche(base.total, t) || proche(base.total * n, t));
}

// Classe UNE étiquette lue.
// indices = { parCode: { code: variante }, reconnaissance: { methode, produit_id,
//             variante_id } | null, variantesParProduit: { produit_id: [variantes] } }
// variante = { id, produit_id, nom, quantite_nette, unite_quantite, nombre_unites }
export function classerEtiquette(e, indices = {}) {
  const base = { statut: 'a_ranger', motif: 'produit pas encore reconnu', produit_id: null, variante_id: null, nom: null, methode: null, nouveauFormat: false };
  if (!e || e.prix == null || !(Number(e.prix) > 0) || e.certain === false) {
    return { ...base, statut: 'ecarte', motif: 'prix pas sûr' };
  }
  if (e.controle === 'ecart') return { ...base, statut: 'ecarte', motif: 'prix au kilo incohérent' };
  const format = lireFormat(e.format);
  if (!format) return { ...base, statut: 'trop_loin', motif: 'poids non lu' };

  // a) code-barres déjà connu : le format exact.
  const parCode = e.code_barres ? indices.parCode?.[e.code_barres] : null;
  if (parCode) {
    if (memeFormat(format, parCode) === false) {
      return { ...base, motif: 'le code-barres connu ne colle pas au poids lu', produit_id: parCode.produit_id, nom: parCode.nom ?? null };
    }
    return { ...base, statut: 'pret', motif: 'code-barres connu', methode: 'code_barres', produit_id: parCode.produit_id, variante_id: parCode.id, nom: parCode.nom ?? null };
  }

  // c) mémoire d'enseigne EXACTE.
  const r = indices.reconnaissance;
  if (r && r.methode === 'memoire_exacte' && r.produit_id) {
    const variantes = indices.variantesParProduit?.[r.produit_id] || [];
    const nom = variantes[0]?.nom ?? null;
    const exacte = r.variante_id ? variantes.find(v => v.id === r.variante_id) : null;
    if (exacte && memeFormat(format, exacte) !== false) {
      return { ...base, statut: 'pret', motif: 'déjà vu dans cette enseigne', methode: 'memoire', produit_id: r.produit_id, variante_id: exacte.id, nom };
    }
    const memes = variantes.filter(v => memeFormat(format, v) === true);
    if (memes.length === 1) {
      return { ...base, statut: 'pret', motif: 'déjà vu dans cette enseigne', methode: 'memoire', produit_id: r.produit_id, variante_id: memes[0].id, nom };
    }
    // Produit reconnu mais format absent (ou plusieurs marques au même poids) :
    // on ne devine pas, Claude range ensuite.
    return { ...base, motif: memes.length > 1 ? 'plusieurs formats possibles' : 'produit reconnu, format nouveau', produit_id: r.produit_id, nom, nouveauFormat: memes.length === 0 };
  }
  if (r && r.methode === 'suggestion' && r.produit_id) {
    const nom = indices.variantesParProduit?.[r.produit_id]?.[0]?.nom ?? null;
    return { ...base, motif: 'ressemble à un produit connu, à confirmer', produit_id: r.produit_id, nom };
  }
  return base;
}

// Jamais deux fois le même produit dans la même photo : la seconde étiquette
// rattachée au même format part « à ranger ».
export function rapprocherEtiquettes(etiquettes = [], indicesParIndex = []) {
  const vus = new Set();
  return etiquettes.map((e, i) => {
    const c = classerEtiquette(e, indicesParIndex[i] || {});
    if (c.statut === 'pret') {
      if (vus.has(c.variante_id)) return { ...c, statut: 'a_ranger', motif: 'même produit lu deux fois', variante_id: null };
      vus.add(c.variante_id);
    }
    return c;
  });
}

export function bilanRapprochement(lignes = []) {
  const b = { pret: 0, trop_loin: 0, a_ranger: 0, ecarte: 0 };
  for (const l of lignes) if (l && b[l.statut] != null) b[l.statut] += 1;
  return b;
}

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

// Phrase de fin, à lire devant le rayon. Au lot 1 : conditionnel partout.
export function messageRapprochement(b) {
  if (!b) return '';
  const morceaux = [];
  morceaux.push(b.pret > 0 ? `${pluriel(b.pret, 'prix serait enregistré', 'prix seraient enregistrés')}` : 'Aucun prix ne serait enregistré');
  if (b.a_ranger > 0) morceaux.push(`${pluriel(b.a_ranger, 'produit à ranger', 'produits à ranger')}`);
  if (b.trop_loin > 0) morceaux.push(`${b.trop_loin} trop loin pour être sûr${b.trop_loin > 1 ? 's' : ''} — rapproche-toi pour ${b.trop_loin > 1 ? 'ceux-là' : 'celui-là'}`);
  if (b.ecarte > 0) morceaux.push(`${pluriel(b.ecarte, 'prix écarté', 'prix écartés')}`);
  return morceaux.join(' · ');
}

export const LIBELLES_STATUT = {
  pret: 'serait enregistré',
  a_ranger: 'à ranger',
  trop_loin: 'trop loin',
  ecarte: 'écarté',
};

// Lecture des indices en base (lecture seule). client = supabase.
// Toute panne -> indices vides : l'étiquette part « à ranger », jamais de
// rattachement inventé.
export async function chargerIndices(client, magasinId, etiquettes = []) {
  const vide = etiquettes.map(() => ({}));
  try {
    const versVariante = (v) => v && ({ id: v.id, produit_id: v.produit_id, nom: v.produits?.nom_reference ?? null, quantite_nette: v.quantite_nette, unite_quantite: v.unite_quantite, nombre_unites: v.nombre_unites });
    const champs = 'id, produit_id, quantite_nette, unite_quantite, nombre_unites, produits(nom_reference)';
    const codes = [...new Set(etiquettes.map(e => e?.code_barres).filter(Boolean))];
    const parCode = {};
    if (codes.length > 0) {
      const { data } = await client.from('codes_barres_variante').select(`code_barres, variantes_produit(${champs})`).in('code_barres', codes);
      for (const l of data || []) { const v = versVariante(l.variantes_produit); if (v) parCode[l.code_barres] = v; }
    }
    let reco = [];
    if (magasinId) {
      const p_lignes = etiquettes.map((e, i) => ({ i, libelle_brut: e?.libelle || '', libelle_ticket: e?.libelle || '' }));
      const { data, error } = await client.rpc('previsualiser_reconnaissance_ticket', { p_magasin_id: magasinId, p_lignes });
      if (!error && Array.isArray(data)) reco = data;
    }
    const recoParIndex = {};
    for (const r of reco) if (r && r.i != null) recoParIndex[r.i] = { methode: r.methode ?? null, produit_id: r.produit_id ?? null, variante_id: r.variante_id ?? null };
    const idsProduits = [...new Set(Object.values(recoParIndex).map(r => r.produit_id).filter(Boolean))];
    const variantesParProduit = {};
    if (idsProduits.length > 0) {
      const { data } = await client.from('variantes_produit').select(champs).in('produit_id', idsProduits);
      for (const l of data || []) { const v = versVariante(l); (variantesParProduit[v.produit_id] ||= []).push(v); }
    }
    return etiquettes.map((_, i) => ({ parCode, reconnaissance: recoParIndex[i] || null, variantesParProduit }));
  } catch {
    return vide;
  }
}
