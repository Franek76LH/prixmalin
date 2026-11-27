// Chantier 231 — un mot tapé dans « Ma liste » qui correspond exactement à UNE
// seule fiche du catalogue est relié tout seul (comme au micro depuis le 157),
// en « toutes marques, tous formats ». Décision de François du 27/11 (15h59).
//
// Ce module ne fait que décider QUELLES lignes relier ; l'écriture reste celle
// de « Ma liste » (relierArticle). Ce n'est pas un choix de l'utilisateur :
// rien n'est écrit dans son carnet personnel (memoire_liste).
//
// « Annuler » sur la ligne remet le mot tapé et range ce mot dans une liste de
// refus (sur cet appareil) : l'app ne le reliera plus jamais seule.
import { motsUtiles } from './liaisonAutoListe';

const CLE_REFUS = 'prixmalin_liaisonAutoRefusee_v1';

export function cleTexte(texte) {
  return motsUtiles(texte).join(' ');
}

// items : lignes de la liste ; parLigne : { [idLigne]: propositions[] } (hook
// useLiaisonsProposees) ; dejaTraites : Set d'ids déjà tentés ; refus : Set de
// clés de texte refusées. Rend [{ item, proposition }].
export function liaisonsAutomatiques(items, parLigne, dejaTraites = new Set(), refus = new Set()) {
  const resultat = [];
  for (const item of items || []) {
    if (!item?.id || item.produit_id || item.checked) continue;
    if (dejaTraites.has(item.id)) continue;
    const cle = cleTexte(item.product);
    if (!cle || refus.has(cle)) continue;
    const propositions = parLigne?.[item.id];
    if (!Array.isArray(propositions) || propositions.length !== 1) continue;
    const [p] = propositions;
    if (!p?.exacte || !p.produit_id) continue;
    resultat.push({ item, proposition: p });
  }
  return resultat;
}

// Liste de refus : jamais bloquante (stockage absent ou plein -> liste vide).
export function lireRefus(stockage = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    const brut = stockage?.getItem(CLE_REFUS);
    const liste = brut ? JSON.parse(brut) : [];
    return new Set(Array.isArray(liste) ? liste.filter(x => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function ajouterRefus(texte, stockage = typeof window !== 'undefined' ? window.localStorage : null) {
  const cle = cleTexte(texte);
  if (!cle) return;
  try {
    const refus = lireRefus(stockage);
    refus.add(cle);
    stockage?.setItem(CLE_REFUS, JSON.stringify([...refus].slice(-200)));
  } catch { /* sans effet : au pire, le mot sera reproposé */ }
}
