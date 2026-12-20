// Chantier 119 — « Identifier ce produit » : parcours plein écran, ligne par
// ligne, avec VALIDATION CONSCIENTE. SHADOW.
//
// Le 118 écrivait dès la lecture du code puis offrait « ↩ Annuler » 8 s. Test
// iPhone du 09/11 : une bière scannée sur CHOU FLEUR PIECE a écrit un faux
// prix. Désormais : code lu -> RECHERCHE SEULE -> fiche de vérification (photo,
// nom, marque, format) -> écriture UNIQUEMENT sur « ✓ C'est bien ça ».
//
// Ce module porte TOUT l'enchaînement (sans React, sans Supabase en direct :
// les accès sont injectés), pour que les règles qui comptent soient testées :
// rien n'est écrit avant ✓, la bonne RPC selon le cas, refus du poids
// variable, enchaînement automatique puis « Ticket complet ».
//
// deps :
//   chercherVarianteParCode, chercherOff   -> lecture (rechercherScanLigne)
//   relier, creerDepuisCode                -> écriture (ecrireScanLigne)
//   annuler(ligneId)                       -> annuler_scan_ligne_ticket
//   marquer(ligneId, valeur)               -> marquer_ligne_sans_code_barres
// options :
//   attendre(ms) : pause du ✓ animé (1 s) — injectable pour les tests.
//   journal      : console par défaut ([C119] refus — <ean> — <ligne>).
import { ligneRessembleAuProduit } from './ressemblanceLigne';
import {
  estAIdentifier, trierLignesTicket, prixArticle, titreLigneInconnue,
  rechercherScanLigne, ecrireScanLigne, annulerScanLigne, ligneApresAnnulation,
  libelleProduitCree, RECHERCHE_CONNU, RECHERCHE_INCONNU, SOURCE_AUCUNE, normaliserCode, appliquerRangement,
  marquerSansCodeBarres,
} from './scanDepuisHistorique';
import { divergenceAssociation } from './coherenceAssociation';
import { appliquerCorrections } from './corrigerFiche';

export const PHASE_CAMERA = 'camera';
export const PHASE_RECHERCHE = 'recherche';
export const PHASE_VERIFICATION = 'verification';
export const PHASE_REFUS = 'refus';
export const PHASE_ECRITURE = 'ecriture';
export const PHASE_SUCCES = 'succes';
export const PHASE_FIN = 'fin';

export const DUREE_SUCCES_MS = 1000;

// Correctif du 09/11 (test iPhone) : sur V.BOVINE 1 X RUMSTEC le lecteur a
// rendu 11128663 — code partiel, inconnu de notre base ET d'Open Food Facts —
// alors que l'étiquette porte 2250328887977. « ✓ C'est bien ça » aurait créé
// une fiche fantôme. Quand personne ne connaît le code (« aucune info »), il
// faut donc une SECONDE LECTURE IDENTIQUE avant de pouvoir créer.
export const AVERTISSEMENT_AUCUNE_INFO = 'Produit inconnu partout. Vérifie que le code affiché est bien celui imprimé sous les barres du produit.';

// Chantier 142 — garde-fou « ce produit ne ressemble pas à la ligne ».
// Le code-barres prouve le PRODUIT, pas qu'il correspond à la LIGNE du ticket :
// le 09/11, une bière scannée en face de « CHOU FLEUR PIECE » a été acceptée.
// On compare donc le texte de caisse au nom et à la marque du produit trouvé
// (même comparaison que les chantiers 105, 107 et 110). Aucun mot en commun :
// on avertit, on n'interdit pas — une abréviation de caisse peut être très
// éloignée du vrai nom. Rien à comparer : on se tait (une absence n'est pas
// un désaccord).
export function avertissementLigneDifferente(texteCaisse, fiche, texteLecteur = null) {
  if (!fiche || !divergenceAssociation({ libelleTicket: texteCaisse, nomProduit: fiche.nom, marque: fiche.marque })) return null;
  // Chantier 256 — textes de caisse abrégés ou étrangers (« POLPA », « CONCE.TOM ») :
  // on lit aussi le nom compris par le lecteur, et on accepte un mot qui en
  // commence un autre. Le code-barres scanné, lui, ne ment pas.
  if (ligneRessembleAuProduit([texteCaisse, texteLecteur], `${fiche.nom || ''} ${fiche.marque || ''}`)) return null;
  return `Ce produit ne ressemble pas à la ligne du ticket « ${String(texteCaisse).trim()} ». Vérifie bien avant de confirmer.`;
}

// Chantier 289 (20/12/2026) — même code scanné sur DEUX lignes différentes du
// même ticket. François a scanné deux fois le paquet de lardons : une fois sur
// la ligne des lardons, une fois sur celle des mises en bouche (faux prix de
// 4,90 € au comparateur, fausse mémoire d'enseigne). Deux lignes au MÊME texte
// de caisse (deux entrecôtes) sont normales : on ne dit rien. Rend la ligne
// déjà rangée sur ce produit, ou null. Pure.
const texteLigne = (l) => String(l?.libelle_ticket || l?.libelle_brut || '').trim().toLowerCase().replace(/\s+/g, ' ');
export function ligneDejaSurCeProduit({ lignes, ligne, recherche, session = null }) {
  if (!ligne || !recherche) return null;
  const moi = texteLigne(ligne);
  const autre = (l) => l && l.id !== ligne.id && texteLigne(l) && texteLigne(l) !== moi;
  const parSession = session && recherche.code ? session.get(recherche.code) : null;
  if (autre(parSession)) return parSession;
  const idVariante = recherche.variante?.id;
  if (!idVariante) return null;
  return (Array.isArray(lignes) ? lignes : []).find((l) => autre(l) && l.variante_produit_id === idVariante) || null;
}
export function messageDejaSurCeProduit(autre) {
  if (!autre) return null;
  const prix = Number(autre.prix_unitaire);
  return `Tu as déjà rangé ce produit sur une autre ligne de ce ticket : « ${String(autre.libelle_ticket || autre.libelle_brut || '').trim()} »${Number.isFinite(prix) && prix > 0 ? ` (${prix.toFixed(2).replace('.', ',')} €)` : ''}. Tu as sûrement scanné deux fois le même paquet.`;
}

export function doubleLectureRequise(recherche) {
  return recherche?.statut === RECHERCHE_INCONNU && recherche?.fiche?.source === SOURCE_AUCUNE;
}
export const PHRASE_ENGAGEMENT = 'Vérifie bien : chaque produit confirmé aide tout le monde à comparer juste.';

// File des lignes à identifier, dans l'ordre du ticket, en commençant par la
// ligne choisie puis en bouclant (les lignes d'avant passent en dernier).
export function fileDepuis(lignes, ligneDepartId) {
  const aFaire = trierLignesTicket(lignes).filter(estAIdentifier);
  const i = aFaire.findIndex(l => l.id === ligneDepartId);
  return i <= 0 ? aFaire : [...aFaire.slice(i), ...aFaire.slice(0, i)];
}

// Chantier 239 (04/12) — deux paquets identiques sur le ticket (même texte de
// caisse, même prix unitaire) : UN SEUL scan les relie tous. Avant, François
// devait scanner ses deux paquets de pâtes Barilla l'un après l'autre.
// Prudence : texte NON VIDE et prix CONNU des deux côtés, sinon rien n'est
// regroupé (une ligne sans prix ou sans texte n'est jamais « identique »).
function cleTexteCaisse(ligne) {
  return String(ligne?.libelle_ticket || '').trim().toLowerCase().replace(/\s+/g, ' ');
}
export function lignesIdentiques(lignes, ligne) {
  const cle = cleTexteCaisse(ligne);
  const prix = prixArticle(ligne);
  if (!cle || prix == null) return [];
  return (lignes || []).filter(l => l && l.id !== ligne.id && estAIdentifier(l)
    && cleTexteCaisse(l) === cle && prixArticle(l) != null && Math.abs(prixArticle(l) - prix) < 0.005);
}

export function creerParcoursIdentification({
  lignes, ligneDepartId = null, deps, onChange = () => {},
  // Chantier 214 (143-B) — false : compte sous le seuil de confiance, ses
  // « ✓ C'est bien ça » deviennent des propositions (rien d'écrit au catalogue).
  confiance = null,
  attendre = (ms) => new Promise(r => setTimeout(r, ms)),
  journal = console,
  // Chantier 291 (20/12/2026) — UN produit à la fois : après le produit choisi,
  // on revient à la liste au lieu d'enchaîner sur la ligne suivante, appareil
  // photo ouvert. Constat de François : dans l'enchaînement on perd le fil, et
  // on range le paquet qu'on a en main sur la ligne suivante (les lardons sur
  // les mises en bouche, le 20/12).
  uneParUne = false,
}) {
  let file = fileDepuis(lignes, ligneDepartId);
  if (uneParUne) file = file.filter(l => l.id === ligneDepartId);
  // Chantier 289 — codes confirmés pendant cette séance : code -> ligne.
  const codesConfirmes = new Map();
  let etat = {
    phase: file.length ? PHASE_CAMERA : PHASE_FIN,
    ligne: file[0] || null,
    recherche: null,
    message: null,
    confirmes: 0,
    proposes: 0,           // chantier 214 : envoyés pour vérification (débutant), restent à identifier en base
    passees: 0,            // lignes laissées SANS marquage (RPC en échec) : restent à identifier
    sansCode: 0,           // lignes marquées « Pas de code-barres » : sortent des compteurs
    refus: 0,
    annulable: null,       // { ligneId, libelle } — 8 s, géré par l'écran
    complet: file.length === 0,
    // Cas « aucune info » : { code, relu } — relu = seconde lecture identique.
    doubleLecture: null,
    attenteRelecture: false, // caméra rouverte pour relire le même code
    // Chantier 289 — { message } quand ce produit est déjà rangé sur une AUTRE
    // ligne du ticket ; la confirmation exige alors un oui explicite.
    doublon: null,
    doublonAccepte: false,
  };
  // Incrémenté à chaque changement de ligne imposé (annulation) : une pause
  // de ✓ animé en cours ne doit pas ensuite faire avancer la mauvaise ligne.
  let version = 0;

  const publier = (patch) => {
    etat = { ...etat, ...patch };
    onChange(etat);
    return etat;
  };

  const restantes = () => file.length;
  // « LIGNE n / N » : N = lignes encore concernées par le scan (restantes +
  // déjà confirmées + laissées sans marquage). Une ligne marquée « Pas de
  // code-barres » en sort : elle n'est plus à identifier.
  const position = () => {
    const faites = etat.confirmes + etat.passees + etat.proposes;
    const total = file.length + faites;
    return { rang: Math.min(Math.max(1, faites + 1), Math.max(1, total)), total };
  };
  let marquageEnCours = false;

  // Ligne suivante, ou fin. complet = plus rien à identifier sur le ticket
  // (aucune ligne passée laissée en attente).
  const avancer = () => {
    if (file.length === 0) {
      return publier({ phase: PHASE_FIN, ligne: null, recherche: null, message: null, complet: etat.passees === 0 && etat.proposes === 0, doubleLecture: null, attenteRelecture: false, identiquesReliees: 0 });
    }
    return publier({ phase: PHASE_CAMERA, ligne: file[0], recherche: null, message: null, doubleLecture: null, attenteRelecture: false, identiquesReliees: 0 });
  };

  return {
    etat: () => etat,
    position,
    restantes,
    prixLigne: () => prixArticle(etat.ligne),
    texteCaisse: () => titreLigneInconnue(etat.ligne),

    // Code lu par la caméra : RECHERCHE SEULE.
    // Chantier 283 — `confirme` : le lecteur a déjà lu ce code plusieurs fois de
    // suite à l'identique (chantier 281) ou l'utilisateur l'a tapé : la
    // seconde lecture demandée pour un produit « inconnu partout » est acquise.
    async codeLu(codeBrut, { confirme = false } = {}) {
      if (etat.phase !== PHASE_CAMERA || !etat.ligne) return etat;
      const ligne = etat.ligne;
      // Relecture demandée : même code -> la création devient possible, sans
      // nouvel appel réseau ; code différent -> on repart sur la fiche du
      // nouveau code (recherche normale ci-dessous).
      if (etat.attenteRelecture && etat.recherche && etat.doubleLecture) {
        const identique = normaliserCode(codeBrut) === etat.doubleLecture.code;
        try { journal?.info?.(`[C119] double lecture — ${identique ? 'identique' : 'différente'} — ${etat.doubleLecture.code} / ${normaliserCode(codeBrut)}`); } catch { /* jamais bloquant */ }
        if (identique) {
          return publier({ phase: PHASE_VERIFICATION, attenteRelecture: false, doubleLecture: { ...etat.doubleLecture, relu: true }, message: null });
        }
      }
      publier({ phase: PHASE_RECHERCHE, message: null, annulable: null, attenteRelecture: false, doubleLecture: null, doublon: null, doublonAccepte: false });
      let recherche;
      try {
        recherche = await rechercherScanLigne({ ligne, codeBrut, deps, photoPourConnu: true });
      } catch {
        recherche = { statut: 'erreur', message: 'Recherche impossible, réessaie.' };
      }
      if (etat.ligne !== ligne) return etat; // ligne changée entre-temps
      if (recherche.statut === RECHERCHE_CONNU || recherche.statut === RECHERCHE_INCONNU) {
        const autreLigne = ligneDejaSurCeProduit({ lignes, ligne, recherche, session: codesConfirmes });
        const publie = publier({
          phase: PHASE_VERIFICATION,
          recherche,
          doublon: autreLigne ? { message: messageDejaSurCeProduit(autreLigne) } : null,
          doublonAccepte: false,
          doubleLecture: doubleLectureRequise(recherche) ? { code: recherche.code, relu: confirme === true } : null,
        });
        // Lot 2 — la proposition de rangement arrive après coup : elle complète
        // la fiche si c'est toujours CE code, sur CETTE ligne, encore affiché.
        if (recherche.statut === RECHERCHE_INCONNU && recherche.rangementEnCours) {
          Promise.resolve(recherche.rangementEnCours).then((rangement) => {
            const r = etat.recherche;
            if (etat.ligne !== ligne || !r || r.code !== recherche.code || r.rangementEnCours !== recherche.rangementEnCours || r.rangement !== undefined) return;
            if (etat.phase !== PHASE_VERIFICATION && etat.phase !== PHASE_ECRITURE) return;
            publier({ recherche: appliquerRangement(r, rangement) });
          }).catch(() => { /* jamais bloquant */ });
        }
        return publie;
      }
      return publier({ phase: PHASE_REFUS, recherche, message: recherche.message });
    },

    // Chantier 151 — l'utilisateur corrige le rayon proposé pour un produit
    // INCONNU (la fiche sera créée dans ce rayon). N'écrit rien. Sans effet
    // hors de la fiche de vérification, ou pour un produit déjà dans notre base.
    choisirRayon(rayon) {
      if (etat.phase !== PHASE_VERIFICATION || etat.recherche?.statut !== RECHERCHE_INCONNU) return etat;
      if (!rayon?.id || !rayon?.nom) return etat;
      const choisi = { id: String(rayon.id), nom: String(rayon.nom) };
      // Lot 2 — dans un autre rayon que celui proposé, la fiche existante proposée ne tient plus :
      // le produit sera rangé sous son nom générique, dans le rayon choisi.
      const prop = etat.recherche.rangement;
      const range = prop && prop.rayon?.id && prop.rayon.id !== choisi.id ? (prop.nom_generique || null) : (etat.recherche.fiche?.range ?? null);
      return publier({ recherche: { ...etat.recherche, rayonChoisi: choisi, fiche: { ...etat.recherche.fiche, rayon: choisi.nom, range } } });
    },

    // Chantier 283 — l'utilisateur complète ou corrige le nom, la marque ou le
    // poids d'un produit INCONNU, d'après l'emballage. N'écrit rien : la fiche
    // montrée et la fiche créée partiront de ces valeurs. Sans effet pour un
    // produit déjà dans notre base (une fiche partagée ne se corrige pas ici).
    corriger(corrections) {
      if (etat.phase !== PHASE_VERIFICATION || etat.recherche?.statut !== RECHERCHE_INCONNU) return etat;
      const recherche = appliquerCorrections(etat.recherche, corrections);
      return recherche === etat.recherche ? etat : publier({ recherche, message: null });
    },

    // Chantier 283 — la ligne a été réglée par un autre chemin que le scan
    // (photo de l'étiquette de la barquette : poids et prix au kilo). Elle sort
    // de la file comme un produit confirmé ; rien n'est écrit ici.
    regleeAutrement() {
      if (!etat.ligne || etat.phase === PHASE_ECRITURE || etat.phase === PHASE_SUCCES) return etat;
      const id = etat.ligne.id;
      file = file.filter(l => l.id !== id);
      publier({ confirmes: etat.confirmes + 1, annulable: null });
      return avancer();
    },

    // Chantier 254 — « Non, une seule boîte » / « Si, c'est un lot » : bascule
    // le lot annoncé par le ticket. N'écrit rien.
    basculerLot() {
      if (etat.phase !== PHASE_VERIFICATION || !etat.recherche?.lot) return etat;
      const r = etat.recherche;
      const actif = !r.lot.actif;
      return publier({ recherche: { ...r, lot: { ...r.lot, actif }, fiche: { ...r.fiche, format: actif ? r.lot.libelle : r.lot.formatUnite, lot: actif } } });
    },

    // « ✓ C'est bien ça » — SEUL geste qui écrit.
    // Chantier 289 — « oui, j'ai bien acheté ce produit deux fois ».
    accepterDoublon() {
      if (etat.phase !== PHASE_VERIFICATION || !etat.doublon) return etat;
      return publier({ doublonAccepte: true });
    },

    async confirmer() {
      if (etat.phase !== PHASE_VERIFICATION || !etat.recherche) return etat;
      // Chantier 289 — produit déjà rangé sur une autre ligne : pas d'écriture sans oui explicite.
      if (etat.doublon && !etat.doublonAccepte) return etat;
      // « aucune info » : PAS d'écriture sans seconde lecture identique.
      if (doubleLectureRequise(etat.recherche) && !(etat.doubleLecture?.relu === true && etat.doubleLecture.code === etat.recherche.code)) {
        return etat;
      }
      const ligne = etat.ligne;
      const recherche = etat.recherche;
      publier({ phase: PHASE_ECRITURE, message: null });
      let r;
      try {
        r = await ecrireScanLigne({ ligne, recherche, deps, confiance });
      } catch {
        r = { ecrit: false, message: 'Enregistrement impossible, réessaie.' };
      }
      // Chantier 214 — proposition envoyée : la ligne sort de la file comme un
      // succès, mais sans fenêtre d'annulation (aucun prix n'a été écrit).
      if (r?.propose === true) {
        file = file.filter(l => l.id !== ligne.id);
        const libelle = libelleProduitCree({ variante: r.variante || recherche.variante, off: recherche.off, ligne })
          || recherche.fiche?.nom || titreLigneInconnue(ligne);
        publier({ phase: PHASE_SUCCES, proposes: etat.proposes + 1, annulable: null, propose: { libelle }, dernierResultat: r });
        const v = version;
        await attendre(DUREE_SUCCES_MS);
        if (v !== version || etat.phase !== PHASE_SUCCES) return etat;
        publier({ propose: null });
        return avancer();
      }
      if (!r?.ecrit) {
        // Rien d'écrit : retour sur la même fiche, avec le message.
        return publier({ phase: PHASE_VERIFICATION, message: r?.message || 'Indisponible pour le moment.' });
      }
      if (recherche.code) codesConfirmes.set(recherche.code, ligne);
      // Chantier 239 — les lignes identiques encore à identifier sont reliées au
      // MÊME produit, par la même écriture que le scan d'une ligne connue.
      const cible = r.variante?.id && r.variante?.produit_id
        ? { produitId: r.variante.produit_id, varianteId: r.variante.id }
        : (r.produitId && r.varianteId ? { produitId: r.produitId, varianteId: r.varianteId } : null);
      const jumelles = cible && typeof deps.relier === 'function' ? lignesIdentiques(file, ligne) : [];
      const reliees = [];
      for (const j of jumelles) {
        try {
          const rep = await deps.relier({ ligneId: j.id, ...cible, libelleAlias: String(j.libelle_ticket || '').trim() || null });
          if (!rep?.error && !(rep?.data && typeof rep.data === 'object' && rep.data.succes === false)) reliees.push(j);
        } catch { /* une jumelle non reliée reste simplement à identifier */ }
      }
      file = file.filter(l => l.id !== ligne.id && !reliees.some(x => x.id === l.id));
      const libelle = libelleProduitCree({ variante: r.variante || recherche.variante, off: recherche.off, ligne })
        || recherche.fiche?.nom || titreLigneInconnue(ligne);
      publier({
        phase: PHASE_SUCCES,
        confirmes: etat.confirmes + 1 + reliees.length,
        annulable: { ligneId: ligne.id, libelle, ligne, jumelles: reliees },
        identiquesReliees: reliees.length,
        dernierResultat: r,
      });
      const v = version;
      await attendre(reliees.length > 0 ? DUREE_SUCCES_MS * 2 : DUREE_SUCCES_MS);
      if (v !== version || etat.phase !== PHASE_SUCCES) return etat;
      return avancer();
    },

    // « ✗ Ce n'est pas ça » — rien n'est écrit, caméra rouverte sur la MÊME ligne.
    refuser() {
      if (etat.phase !== PHASE_VERIFICATION) return etat;
      try {
        journal?.info?.(`[C119] refus — ${etat.recherche?.code ?? '?'} — ${titreLigneInconnue(etat.ligne)}`);
      } catch { /* jamais bloquant */ }
      return publier({ phase: PHASE_CAMERA, recherche: null, message: null, refus: etat.refus + 1, doubleLecture: null, attenteRelecture: false });
    },

    // « Rescanner pour confirmer » (cas « aucune info ») : caméra rouverte sur
    // la même ligne, en attente du MÊME code. Rien n'est écrit.
    rescannerPourConfirmer() {
      if (etat.phase !== PHASE_VERIFICATION || !etat.doubleLecture || etat.doubleLecture.relu) return etat;
      return publier({ phase: PHASE_CAMERA, attenteRelecture: true, message: `Relis le même code pour confirmer : ${etat.doubleLecture.code}` });
    },

    // Écran de refus (poids variable, archivé, erreur) : autre code, même ligne.
    scannerAutre() {
      if (etat.phase !== PHASE_REFUS && etat.phase !== PHASE_VERIFICATION) return etat;
      return publier({ phase: PHASE_CAMERA, recherche: null, message: null, doubleLecture: null, attenteRelecture: false });
    },

    // « Passer cette ligne » — rien d'écrit, ligne suivante.
    passer() {
      if (!etat.ligne || etat.phase === PHASE_ECRITURE || etat.phase === PHASE_SUCCES) return etat;
      const id = etat.ligne.id;
      file = file.filter(l => l.id !== id);
      publier({ passees: etat.passees + 1 });
      return avancer();
    },

    // « Pas de code-barres (vrac, boucherie…) » : marque la ligne en base puis
    // enchaîne. RPC en échec -> message court, on enchaîne QUAND MÊME, sans
    // marquer (la ligne reste à identifier, le ticket n'est donc pas complet).
    async sansCodeBarres() {
      if (!etat.ligne || marquageEnCours) return etat;
      if (![PHASE_CAMERA, PHASE_VERIFICATION, PHASE_REFUS].includes(etat.phase)) return etat;
      const ligne = etat.ligne;
      marquageEnCours = true;
      let r;
      try {
        r = await marquerSansCodeBarres({ ligneId: ligne.id, valeur: true, deps });
      } finally {
        marquageEnCours = false;
      }
      if (etat.ligne !== ligne) return etat;
      file = file.filter(l => l.id !== ligne.id);
      publier(r.ok ? { sansCode: etat.sansCode + 1 } : { passees: etat.passees + 1 });
      avancer();
      if (!r.ok) publier({ message: `Ligne non marquée (${r.message}) — elle reste à identifier.` });
      return etat;
    },

    // La croix : FERMER n'est pas PASSER. Aucun appel, aucun changement
    // d'état ; on rend seulement le bilan à l'écran appelant.
    fermer() {
      return { confirmes: etat.confirmes, sansCode: etat.sansCode, passees: etat.passees };
    },

    // Fin des 8 s : le bouton disparaît, rien d'autre.
    expirerAnnulation() {
      return etat.annulable ? publier({ annulable: null }) : etat;
    },

    // « ↩ Annuler » (en-tête) : annuler_scan_ligne_ticket. Succès -> la ligne
    // revient en tête de file et la caméra se rouvre dessus. Échec -> message,
    // rien ne bouge.
    async annuler() {
      const a = etat.annulable;
      if (!a) return { ok: false, message: null };
      const r = await annulerScanLigne({ ligneId: a.ligneId, deps: { annuler: deps.annuler } });
      if (!r.ok) {
        publier({ message: r.message });
        return r;
      }
      version += 1;
      // Chantier 239 — les lignes identiques reliées par le même scan sont
      // défaites aussi ; une jumelle impossible à défaire reste reliée.
      const defaites = [];
      for (const j of a.jumelles || []) {
        try {
          const rj = await annulerScanLigne({ ligneId: j.id, deps: { annuler: deps.annuler } });
          if (rj?.ok) defaites.push(ligneApresAnnulation(j));
        } catch { /* jamais bloquant */ }
      }
      const ligne = ligneApresAnnulation(a.ligne);
      file = [ligne, ...file.filter(l => l.id !== ligne.id && !defaites.some(d => d.id === l.id)), ...defaites];
      publier({
        annulable: null,
        identiquesReliees: 0,
        confirmes: Math.max(0, etat.confirmes - 1 - defaites.length),
        phase: PHASE_CAMERA,
        ligne,
        recherche: null,
        complet: false,
        doubleLecture: null,
        attenteRelecture: false,
        message: `↩ Annulé : ${a.libelle} — rescanne le bon produit.`,
      });
      return r;
    },
  };
}
