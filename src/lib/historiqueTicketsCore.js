// Chantier 118 — accès base de l'historique des tickets Core. SHADOW.
//
// Lectures seules ici, sauf les trois RPC d'écriture branchées dans
// `depsScanLigne` (rattachement par code connu, création depuis un code
// inconnu) et `confirmerSuggestion`. Aucune fonction ne throw : chacune
// renvoie { data, error } ou une valeur neutre, et l'écran garde son état.
//
// La RLS restreint déjà tickets / lignes_ticket au propriétaire ; on filtre
// QUAND MÊME par utilisateur_id : un compte administrateur peut avoir une
// politique plus large, et l'historique doit rester celui de l'utilisateur.
import { supabase } from './supabase';
import { associerPesees, peseesDeLecture } from './articlesPesesTicket';
import { chercherOffPourCreation, estProduitACompleter, SOUS_CATEGORIE_A_RECLASSER_ID } from './scanDepuisHistorique';

const TAILLE_LOT = 150; // incident du 16/07 : un .in() trop long échoue (URL)

function enLots(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += TAILLE_LOT) out.push(ids.slice(i, i + TAILLE_LOT));
  return out;
}

export async function chargerTicketsUtilisateur(userId) {
  try {
    if (!userId) return { data: [], error: null };
    const { data, error } = await supabase
      .from('tickets')
      .select('id, date_ticket, montant_total, cree_le, magasin_id, magasins(nom, adresse, code_postal, ville)')
      .eq('utilisateur_id', userId)
      .order('date_ticket', { ascending: false, nullsFirst: false })
      .order('cree_le', { ascending: false })
      .limit(200);
    return { data: Array.isArray(data) ? data : [], error };
  } catch (error) {
    return { data: [], error };
  }
}

// Lignes NON validées de tous les tickets de l'utilisateur (pour les compteurs).
// Chantier 119 — les lignes « sans code-barres » en sont exclues. Le filtre est
// `IS NOT TRUE` (et pas `= false`) pour ne jamais perdre une ligne à NULL ;
// si la colonne n'existait pas encore, on retombe sur la requête d'avant.
export async function chargerLignesAIdentifier(userId) {
  try {
    if (!userId) return { data: [], error: null };
    const base = (colonnes) => supabase
      .from('lignes_ticket')
      .select(colonnes)
      .eq('tickets.utilisateur_id', userId)
      .eq('type_ligne', 'produit')
      .neq('statut_validation_produit', 'valide');
    let { data, error } = await base('id, ticket_id, statut_validation_produit, produit_suggere_ia_id, sans_code_barres, tickets!inner(utilisateur_id)')
      .not('sans_code_barres', 'is', true);
    if (error) ({ data, error } = await base('id, ticket_id, statut_validation_produit, produit_suggere_ia_id, tickets!inner(utilisateur_id)'));
    return { data: Array.isArray(data) ? data : [], error };
  } catch (error) {
    return { data: [], error };
  }
}

// Pastille de l'accueil — le DERNIER ticket enregistré (le plus récemment
// scanné, donc celui des courses qu'on range) et son nombre de lignes à
// identifier. null = inconnu (erreur) : la pastille ne s'affiche pas plutôt
// que d'annoncer un faux chiffre.
export async function chargerDernierTicketAIdentifier(userId) {
  try {
    if (!userId) return null;
    const { data: ticket, error } = await supabase
      .from('tickets')
      .select('id, date_ticket, montant_total, cree_le, magasin_id, magasins(nom, adresse, code_postal, ville)')
      .eq('utilisateur_id', userId)
      .order('cree_le', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return null;
    if (!ticket) return { ticket: null, n: 0 };
    const compter = () => supabase
      .from('lignes_ticket')
      .select('id', { count: 'exact', head: true })
      .eq('ticket_id', ticket.id)
      .eq('type_ligne', 'produit')
      .neq('statut_validation_produit', 'valide');
    // Chantier 119 — les lignes « sans code-barres » ne comptent pas : un
    // ticket dont il ne reste que du vrac est complet, la pastille s'éteint.
    let { count, error: e2 } = await compter().not('sans_code_barres', 'is', true);
    if (e2) ({ count, error: e2 } = await compter());
    if (e2 || count == null) return null;
    return { ticket, n: count };
  } catch {
    return null;
  }
}

const COLONNES_LIGNE = 'id, ticket_id, libelle_brut, libelle_ticket, quantite, prix_unitaire, statut_validation_produit, produit_id, variante_produit_id, produit_suggere_ia_id, variante_suggeree_ia_id, cree_le';

// Lignes d'un ticket + noms des produits/variantes (rattachés ET suggérés).
export async function chargerDetailTicket(ticketId) {
  try {
    const requete = (colonnes) => supabase
      .from('lignes_ticket')
      .select(colonnes)
      .eq('ticket_id', ticketId)
      .eq('type_ligne', 'produit')
      .order('cree_le', { ascending: true });
    // numero_ligne donne l'ordre du ticket, sans_code_barres (chantier 119) le
    // marquage « Pas de code-barres » ; si l'une est refusée, on fait sans.
    // Chantier 120 — montant_brut / montant_remise / montant_net (remise de
    // ligne calculée par la base) : affichés quand il y a une remise.
    let { data, error } = await requete(`${COLONNES_LIGNE}, numero_ligne, sans_code_barres, montant_brut, montant_remise, montant_net`);
    if (error) ({ data, error } = await requete(`${COLONNES_LIGNE}, numero_ligne, sans_code_barres`));
    if (error) ({ data, error } = await requete(`${COLONNES_LIGNE}, numero_ligne`));
    if (error) ({ data, error } = await requete(COLONNES_LIGNE));
    if (error) return { lignes: [], produits: {}, variantes: {}, error };
    const lignes = Array.isArray(data) ? data : [];

    const idsProduits = [...new Set(lignes.flatMap(l => [l.produit_id, l.produit_suggere_ia_id]).filter(Boolean))];
    const idsVariantes = [...new Set(lignes.flatMap(l => [l.variante_produit_id, l.variante_suggeree_ia_id]).filter(Boolean))];

    const produits = {};
    const variantes = {};
    // Noms : best effort. Une erreur ici laisse le texte de caisse à l'écran.
    for (const lot of enLots(idsProduits)) {
      const { data: p } = await supabase.from('produits').select('id, nom_reference, type_unite').in('id', lot);
      for (const x of p || []) produits[x.id] = x;
    }
    for (const lot of enLots(idsVariantes)) {
      const { data: v } = await supabase
        .from('variantes_produit')
        .select('id, actif, libelle, quantite_nette, unite_quantite, nombre_unites, marques(nom)')
        .in('id', lot);
      for (const x of v || []) variantes[x.id] = x;
    }
    // Chantier 260 — poids et prix au kilo imprimés sur le ticket (lecture
    // conservée) : proposés d'office dans la feuille « ⚖️ Prix au kilo ».
    let pesees = new Map();
    try {
      const { data: t } = await supabase.from('tickets').select('texte_ocr_brut').eq('id', ticketId).maybeSingle();
      const lecture = t?.texte_ocr_brut ? JSON.parse(t.texte_ocr_brut) : null;
      pesees = associerPesees(peseesDeLecture(lecture), lignes);
    } catch { pesees = new Map(); }
    return { lignes, produits, variantes, pesees, error: null };
  } catch (error) {
    return { lignes: [], produits: {}, variantes: {}, error };
  }
}

// ✓ sur une suggestion : la RPC existante, avec le produit/variante suggérés.
export async function confirmerSuggestion(ligne) {
  try {
    return await supabase.rpc('corriger_association_ligne_ticket', {
      p_ligne_ticket_id: ligne.id,
      p_produit_id: ligne.produit_suggere_ia_id,
      p_variante_produit_id: ligne.variante_suggeree_ia_id ?? null,
    });
  } catch (error) {
    return { data: null, error };
  }
}

export async function chargerVarianteAffichage(varianteId) {
  try {
    if (!varianteId) return null;
    const { data } = await supabase
      .from('variantes_produit')
      .select('id, libelle, quantite_nette, unite_quantite, nombre_unites, produits(nom_reference), marques(nom)')
      .eq('id', varianteId)
      .maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

// Chantier 214 (143-A) — le compte connecté peut-il valider ses scans lui-même ?
// La base fait foi (peut_valider_soi_meme). true / false, ou null si on ne
// sait pas (réseau, fonction absente) : le scan essaie alors d'écrire et la
// base bascule d'elle-même sur la proposition (VERIFICATION_REQUISE).
export async function chargerConfiance() {
  try {
    const { data, error } = await supabase.rpc('peut_valider_soi_meme');
    if (error || typeof data !== 'boolean') return null;
    return data;
  } catch {
    return null;
  }
}

// Filet « ↩ Annuler » — RPC dédiée (base), injectée dans annulerScanLigne.
export function annulerScanLigneRpc(ligneId) {
  return supabase.rpc('annuler_scan_ligne_ticket', { p_ligne_ticket_id: ligneId });
}

// Chantier 170 — « Ce n'est pas ça » sur une ligne déjà rattachée.
export function detacherLigneRpc(ligneId) {
  return supabase.rpc('detacher_ligne_ticket', { p_ligne_ticket_id: ligneId });
}

// Chantier 119 — « Pas de code-barres » / « Finalement j'ai un code ».
export function marquerLigneSansCodeBarresRpc(ligneId, valeur = true) {
  return supabase.rpc('marquer_ligne_sans_code_barres', { p_ligne_ticket_id: ligneId, p_valeur: valeur });
}

// Accès injectés dans traiterScanLigne (src/lib/scanDepuisHistorique.js).
export const depsScanLigne = {
  async chercherVarianteParCode(candidats) {
    try {
      const { data: cbv, error } = await supabase
        .from('codes_barres_variante')
        .select('variante_produit_id')
        .in('code_barres', candidats)
        .limit(1);
      if (error) return { error };
      if (!cbv || !cbv[0]) return { connu: false, variante: null };
      // Pas de filtre actif ici : une variante désactivée doit être VUE pour
      // être refusée (« produit archivé »), pas confondue avec un code inconnu
      // — ce qui déclencherait une création en double.
      const { data: v, error: e2 } = await supabase
        .from('variantes_produit')
        .select('id, produit_id, actif, libelle, quantite_nette, unite_quantite, nombre_unites, produits(nom_reference), marques(nom)')
        .eq('id', cbv[0].variante_produit_id)
        .maybeSingle();
      if (e2) return { error: e2 };
      return { connu: true, variante: v ?? null };
    } catch (error) {
      return { error };
    }
  },
  relier({ ligneId, produitId, varianteId, libelleAlias }) {
    return supabase.rpc('relier_variante_scan_code_barres', {
      p_ligne_ticket_id: ligneId,
      p_produit_id: produitId,
      p_variante_produit_id: varianteId,
      p_libelle_alias: libelleAlias,
    });
  },
  chercherOff(ean) {
    return chercherOffPourCreation(ean);
  },
  // Chantier 254 — format « N × … » (lot) de la variante scannée : trouvé, ou
  // créé par la base pour un compte de confiance. id ou null.
  async varianteLot({ varianteId, n }) {
    const { data, error } = await supabase.rpc('variante_lot_scan', { p_variante_unite: varianteId, p_nombre_unites: n });
    if (error) throw error;
    return data || null;
  },
  // Chantier 214 (143-B) — compte sous le seuil : propositions au lieu
  // d'écritures (fonctions de base des chantiers 210 et 211).
  proposerLiaison({ ligneId, produitId, varianteId, code, libelleAlias }) {
    return supabase.rpc('proposer_liaison_scan', {
      p_ligne_ticket_id: ligneId,
      p_produit_id: produitId,
      p_variante_produit_id: varianteId ?? null,
      p_code_barres: code,
      p_libelle_alias: libelleAlias,
    });
  },
  proposerCreation({ ligneId, code, off }) {
    return supabase.rpc('proposer_creation_scan', {
      p_ligne_ticket_id: ligneId,
      p_code_barres: code,
      p_off: off && typeof off === 'object' && Object.keys(off).length ? off : null,
    });
  },
  creerDepuisCode({ ligneId, code, off }) {
    return supabase.rpc('creer_produit_depuis_code_barres', {
      p_ligne_ticket_id: ligneId,
      p_code_barres: code,
      p_off: off || {},
    });
  },
  // Chantier 151 — rayon déduit des catégories Open Food Facts (lecture seule).
  // { id, nom } ou null ; fonction absente ou en échec : null.
  async devinerRayon(tags) {
    try {
      const { data, error } = await supabase.rpc('deviner_rayon_off', { p_tags: Array.isArray(tags) ? tags : [] });
      return error ? null : (data || null);
    } catch {
      return null;
    }
  },
  // Chantier 151, lot 2 — proposition de rangement (rayon, nom générique, fiche
  // à rejoindre, marque) par la fonction en ligne ranger-produit. Seuls des
  // textes sur le PRODUIT partent. null en cas d'échec : la création se fait sans.
  async rangerProduit({ off, libelleTicket }) {
    try {
      const o = off && typeof off === 'object' ? off : {};
      const body = {
        libelle_ticket: libelleTicket || '',
        off: {
          product_name: o.product_name ?? null, product_name_fr: o.product_name_fr ?? null, generic_name_fr: o.generic_name_fr ?? null,
          brands: o.brands ?? null, quantity: o.quantity ?? null, categories_tags: Array.isArray(o.categories_tags) ? o.categories_tags : [],
        },
      };
      const { data, error } = await supabase.functions.invoke('ranger-produit', { body });
      return error ? null : (data || null);
    } catch {
      return null;
    }
  },
  // Chantier 151 — les rayons proposés quand l'utilisateur veut corriger :
  // [{ id, nom, categorie }], triés par catégorie puis par nom. [] en cas d'échec.
  async chargerRayons() {
    try {
      const { data, error } = await supabase
        .from('sous_categories')
        .select('id, nom, categories(nom, visible)')
        .eq('actif', true);
      if (error) return [];
      return rayonsPourChoix(data);
    } catch {
      return [];
    }
  },
};

// Pure — rayons proposables : catégorie visible, hors « À reclasser », triés.
export function rayonsPourChoix(lignes) {
  return (Array.isArray(lignes) ? lignes : [])
    .filter(r => r?.id && r?.nom && r.id !== SOUS_CATEGORIE_A_RECLASSER_ID && r.categories?.visible !== false)
    .map(r => ({ id: String(r.id), nom: String(r.nom), categorie: String(r.categories?.nom || '') }))
    .sort((a, b) => a.categorie.localeCompare(b.categorie, 'fr') || a.nom.localeCompare(b.nom, 'fr'));
}

// Étape 4 (lecture seule) — produits créés au scan restés incomplets : voir
// estProduitACompleter (code source 'scan' ET (quantité non fiable OU fiche
// « À reclasser »)), rattachés à au moins une ligne d'un ticket de
// l'utilisateur. Une entrée par variante, avec le premier ticket qui l'a fait
// naître.
export async function chargerProduitsACompleter(userId) {
  try {
    if (!userId) return { data: [], error: null };
    const { data: lignes, error } = await supabase
      .from('lignes_ticket')
      .select('id, libelle_ticket, libelle_brut, variante_produit_id, cree_le, tickets!inner(utilisateur_id, date_ticket, magasins(nom))')
      .eq('tickets.utilisateur_id', userId)
      .eq('type_ligne', 'produit')
      .not('variante_produit_id', 'is', null)
      .order('cree_le', { ascending: true });
    if (error) return { data: [], error };

    const premiereLigne = new Map();
    for (const l of lignes || []) if (!premiereLigne.has(l.variante_produit_id)) premiereLigne.set(l.variante_produit_id, l);
    const ids = [...premiereLigne.keys()];

    // D'abord les codes appris au scan (filtre le plus sélectif)…
    const codes = new Map();
    for (const lot of enLots(ids)) {
      const { data: c, error: e } = await supabase
        .from('codes_barres_variante')
        .select('variante_produit_id, code_barres, source')
        .in('variante_produit_id', lot)
        .eq('source', 'scan');
      if (e) return { data: [], error: e };
      for (const x of c || []) if (!codes.has(x.variante_produit_id)) codes.set(x.variante_produit_id, x);
    }

    // … puis l'état de leurs fiches.
    const variantes = new Map();
    for (const lot of enLots([...codes.keys()])) {
      const { data: v, error: e } = await supabase
        .from('variantes_produit')
        .select('id, quantite_fiable, produits(nom_reference, sous_categorie_id)')
        .in('id', lot);
      if (e) return { data: [], error: e };
      for (const x of v || []) variantes.set(x.id, x);
    }

    const data = [];
    for (const [varianteId, code] of codes) {
      const v = variantes.get(varianteId);
      if (!estProduitACompleter(v, code.source)) continue;
      const l = premiereLigne.get(varianteId);
      data.push({
        varianteId,
        ean: code.code_barres,
        nom: v?.produits?.nom_reference || l?.libelle_ticket || l?.libelle_brut || '—',
        libelleTicket: l?.libelle_ticket || null,
        aReclasser: v?.produits?.sous_categorie_id === SOUS_CATEGORIE_A_RECLASSER_ID,
        quantiteNonFiable: v?.quantite_fiable === false,
        dateTicket: l?.tickets?.date_ticket || null,
        magasin: l?.tickets?.magasins?.nom || null,
      });
    }
    return { data, error: null };
  } catch (error) {
    return { data: [], error };
  }
}

// Chantier 259 — fruits et légumes au poids : lecture de l'étiquette de la
// balance (fonction en ligne lire-etiquette-poids), recherche d'un produit,
// enregistrement du prix au kilo (fonction de base enregistrer_prix_etiquette_poids).
export const depsEtiquettePoids = {
  async lireEtiquette(imageBase64) {
    const { data, error } = await supabase.functions.invoke('lire-etiquette-poids', { body: { imageBase64 } });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(data.error);
    return data;
  },
  async chercherProduits(terme) {
    const { data, error } = await supabase.rpc('rechercher_produits_catalogue_v2', { p_terme: terme });
    if (error) throw error;
    return (data || []).slice(0, 8).map(r => ({ id: r.produit_id, nom: r.nom_reference, formats: r.formats || null, marques: r.marques || null }));
  },
  async enregistrer({ ligneId, produitId, poidsKg, prixKg }) {
    const { data, error } = await supabase.rpc('enregistrer_prix_etiquette_poids', {
      p_ligne_ticket_id: ligneId, p_produit_id: produitId, p_poids_kg: poidsKg, p_prix_kg: prixKg,
    });
    if (error) throw error;
    return data;
  },
  // Chantier 313 — le produit n'existe pas : rayon proposé par la fonction en
  // ligne ranger-produit (seul le nom du produit part), liste des rayons, puis
  // création de la fiche ET du prix en une fois par la base (tout ou rien).
  async proposerRayon({ nom, libelleTicket }) {
    const r = await depsScanLigne.rangerProduit({ off: { product_name: nom, product_name_fr: nom }, libelleTicket });
    return r?.rayon?.id ? { id: String(r.rayon.id), nom: String(r.rayon.nom || '') } : null;
  },
  chargerRayons: () => depsScanLigne.chargerRayons(),
  async enregistrerNouveau({ ligneId, nom, rayonId, poidsKg, prixKg }) {
    const { data, error } = await supabase.rpc('creer_produit_et_prix_etiquette_poids', {
      p_ligne_ticket_id: ligneId, p_nom: nom, p_sous_categorie_id: rayonId, p_poids_kg: poidsKg, p_prix_kg: prixKg,
    });
    if (error) throw error;
    return data;
  },
};
