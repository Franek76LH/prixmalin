// Chantier 118 — Historique des tickets + identification des lignes par scan
// de code-barres (flux « zéro saisie »). SHADOW (monté pour François seul).
//
// Trois vues dans le même écran plein cadre :
//   - liste      : tickets de l'utilisateur, plus récents en premier, avec
//                  date, magasin, total et « N produits à identifier » ;
//   - detail     : lignes du ticket, chacune ✓ reconnu / ? suggéré / ✗ inconnu,
//                  les « à identifier » en haut ;
//   - a_completer: produits créés au scan dont la fiche est incomplète
//                  (LECTURE SEULE — la demande de photo est hors périmètre).
//
// Rien n'est bloquant : on peut fermer à tout moment, les lignes vrac restent
// « inconnu » sans gêner. Toute erreur = message court, état inchangé.
import { useCallback, useEffect, useRef, useState } from 'react';
import BarcodeScannerSheet from './BarcodeScannerSheet';
// Chantier 119 — écran plein « Identifier ce produit » (validation consciente).
import IdentifierProduitPlein from './IdentifierProduitPlein';
import { chercherOffIdentification } from '../lib/scanDepuisHistorique';
import { rangerLignesTicket, propositionFiable, avancementTicket } from '../lib/ecranTicket';
import { affichageRemise } from '../lib/importTicketFichier';
import { formaterAdresseMagasin } from '../lib/selecteurMagasinCore';
import {
  etatLigne, ETAT_RECONNU, ETAT_SUGGERE, estAIdentifier, estSansCodeBarres, marquerSansCodeBarres,
  compterAIdentifierParTicket, trierLignesTicket, ligneSuivanteAIdentifier,
  titreLigneInconnue, pisteLigneInconnue, formatVariante, prixArticle,
  traiterScanLigne, estFonctionAbsente, MESSAGE_INDISPONIBLE,
  SCAN_RECONNU, SCAN_CREE, issueScan,
  annulerScanLigne, appliquerAnnulation, resumeAnnulation, DUREE_ANNULATION_MS,
} from '../lib/scanDepuisHistorique';
import {
  chargerTicketsUtilisateur, chargerLignesAIdentifier, chargerDetailTicket,
  confirmerSuggestion, chargerVarianteAffichage, depsScanLigne, chargerProduitsACompleter,
  annulerScanLigneRpc, marquerLigneSansCodeBarresRpc, detacherLigneRpc,
  chargerConfiance, depsEtiquettePoids,
} from '../lib/historiqueTicketsCore';
import { motsQuiClochent, phraseMotsQuiClochent } from '../lib/motsQuiClochent';
// Chantier 259 — fruits et légumes au poids : prix au kilo par l'étiquette de la balance.
import EtiquettePoidsSheet from './EtiquettePoidsSheet';
import { proposerEtiquette } from '../lib/etiquettePoids';

const F = "'Nunito',sans-serif";
const ROUGE = '#CC0000';
const BLEU = '#0066FF';
const VERT = '#00A03C';
const GRIS = '#888';
const TEXTE = '#1a1a1a';

const euros = (n) => (n == null || !Number.isFinite(Number(n)) ? '—' : `${Number(n).toFixed(2).replace('.', ',')} €`);

function dateFr(iso) {
  if (!iso) return 'Date inconnue';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Date inconnue';
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function Pastille({ n }) {
  if (!n) return null;
  return (
    <span style={{ fontFamily: F, fontSize: 11, fontWeight: 900, color: '#B25900', background: '#FFE7C2', borderRadius: 99, padding: '3px 9px', whiteSpace: 'nowrap' }}>
      {n} produit{n > 1 ? 's' : ''} à identifier
    </span>
  );
}

function BoutonScanner({ onClick, gros = false, desactive = false }) {
  return (
    <button onClick={onClick} disabled={desactive}
      style={{ padding: gros ? '12px 16px' : '9px 12px', border: 'none', borderRadius: 10, background: desactive ? '#ccc' : BLEU, color: '#fff', fontFamily: F, fontWeight: 900, fontSize: gros ? 14 : 13, cursor: desactive ? 'default' : 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}>
      📷 Scanner
    </button>
  );
}

// ticketInitial : ticket à ouvrir directement (pastille « dernier ticket » de
// l'accueil) ; « ← » ramène alors à la liste complète.
// Chantier 119 — le 📷 d'une ligne ouvre l'écran plein (recherche -> fiche ->
// « ✓ C'est bien ça » -> écriture). À false, on retrouve EXACTEMENT le
// comportement du 118 (écriture dès la lecture + « ↩ Annuler » 8 s), dont le
// code est conservé tel quel ci-dessous.
const IDENTIFICATION_PLEIN_ECRAN = true;

// Accès de l'écran plein : ceux du 118, OFF élargi (nom français, grande
// photo), et la RPC d'annulation.
const depsIdentification = {
  ...depsScanLigne,
  chercherOff: (ean) => chercherOffIdentification(ean),
  annuler: (ligneId) => annulerScanLigneRpc(ligneId),
  marquer: (ligneId, valeur) => marquerLigneSansCodeBarresRpc(ligneId, valeur),
};

export default function HistoriqueTicketsSheet({ userId, onClose, onCompteChange, ticketInitial = null, ligneInitiale = null, onRetourAccueil = null }) {
  const [vue, setVue] = useState(ticketInitial ? 'detail' : 'liste');
  // Chantier 214 (143-B) — règle de confiance lue une fois (la base fait foi).
  // null = inconnu : le scan essaie d'écrire, la base bascule sur la proposition.
  const [confiance, setConfiance] = useState(null);
  useEffect(() => {
    let actif = true;
    chargerConfiance().then(c => { if (actif) setConfiance(c); });
    return () => { actif = false; };
  }, [userId]);
  const [tickets, setTickets] = useState(null);
  const [comptes, setComptes] = useState(() => new Map());
  const [erreurListe, setErreurListe] = useState(null);
  const [aCompleter, setACompleter] = useState(null); // null = pas encore chargé

  const [ticketOuvert, setTicketOuvert] = useState(ticketInitial);
  const [detail, setDetail] = useState(null); // { lignes, produits, variantes }
  const [erreurDetail, setErreurDetail] = useState(null);
  const [enCours, setEnCours] = useState(null); // texte d'attente
  const [retour, setRetour] = useState(null); // { ton, titre, detail, aCompleter }
  // Chantier 192 — ouvert depuis une ligne de « Mes tickets » : elle est en évidence.
  const [enEvidence, setEnEvidence] = useState(ligneInitiale);
  const [scanOuvert, setScanOuvert] = useState(false);
  const scanCibleRef = useRef(null);
  const refsLignes = useRef({});
  // Filet « ↩ Annuler » : { ligneId, libelle } pendant 8 s après un scan
  // réussi. Disparaît au bout du délai, au scan suivant, ou en quittant le
  // ticket.
  const [annulable, setAnnulable] = useState(null);
  const minuterieAnnulationRef = useRef(null);
  const fermerAnnulation = useCallback(() => {
    if (minuterieAnnulationRef.current) clearTimeout(minuterieAnnulationRef.current);
    minuterieAnnulationRef.current = null;
    setAnnulable(null);
  }, []);
  const ouvrirAnnulation = useCallback((ligneId, libelle) => {
    if (minuterieAnnulationRef.current) clearTimeout(minuterieAnnulationRef.current);
    setAnnulable({ ligneId, libelle });
    minuterieAnnulationRef.current = setTimeout(() => {
      minuterieAnnulationRef.current = null;
      setAnnulable(null);
    }, DUREE_ANNULATION_MS);
  }, []);
  useEffect(() => () => { if (minuterieAnnulationRef.current) clearTimeout(minuterieAnnulationRef.current); }, []);

  const rechargerListe = useCallback(async () => {
    setErreurListe(null);
    const [t, l] = await Promise.all([chargerTicketsUtilisateur(userId), chargerLignesAIdentifier(userId)]);
    if (t.error) { setErreurListe("Impossible de charger tes tickets, vérifie ta connexion."); setTickets(prev => prev ?? []); return; }
    setTickets(t.data);
    if (!l.error) {
      setComptes(compterAIdentifierParTicket(l.data));
      onCompteChange?.(l.data.length);
    }
    const ac = await chargerProduitsACompleter(userId);
    if (!ac.error) setACompleter(ac.data);
  }, [userId, onCompteChange]);

  useEffect(() => { rechargerListe(); }, [rechargerListe]);

  // Seule la DERNIÈRE relecture demandée s'affiche : un « ↩ Annuler » tapé
  // pendant la relecture d'après-scan ne doit pas être écrasé par celle-ci,
  // qui peut revenir après (elle montrerait encore la ligne rattachée).
  const seqDetailRef = useRef(0);
  const rechargerDetail = useCallback(async (ticketId) => {
    const seq = ++seqDetailRef.current;
    const r = await chargerDetailTicket(ticketId);
    if (seq !== seqDetailRef.current) return null;
    if (r.error) { setErreurDetail("Impossible de charger ce ticket, vérifie ta connexion."); return null; }
    setErreurDetail(null);
    const d = { lignes: trierLignesTicket(r.lignes), produits: r.produits, variantes: r.variantes };
    setDetail(d);
    return d;
  }, []);

  // Ouverture directe sur le ticket demandé (une seule fois, au montage).
  useEffect(() => {
    if (ticketInitial?.id) rechargerDetail(ticketInitial.id).then(d => {
      if (d && ligneInitiale) setTimeout(() => refsLignes.current[ligneInitiale]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 60);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ouvrirTicket = (t) => {
    setTicketOuvert(t);
    setDetail(null);
    setRetour(null);
    setEnEvidence(null);
    setVue('detail');
    rechargerDetail(t.id);
  };

  const retourListe = () => {
    fermerAnnulation();
    setVue('liste');
    setTicketOuvert(null);
    setDetail(null);
    setRetour(null);
    rechargerListe();
  };

  // Après une ligne traitée : relecture de la base (vérité), puis mise en
  // évidence de la ligne suivante à identifier.
  const apresTraitement = async (ligneId) => {
    if (!ticketOuvert) return;
    const d = await rechargerDetail(ticketOuvert.id);
    const suivante = d ? ligneSuivanteAIdentifier(d.lignes, ligneId) : null;
    setEnEvidence(suivante);
    if (suivante) setTimeout(() => refsLignes.current[suivante]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 60);
    chargerLignesAIdentifier(userId).then(l => { if (!l.error) { setComptes(compterAIdentifierParTicket(l.data)); onCompteChange?.(l.data.length); } });
  };

  const confirmer = async (ligne) => {
    setRetour(null);
    setEnCours('Enregistrement…');
    try {
      const { data, error } = await confirmerSuggestion(ligne);
      if (error || (data && typeof data === 'object' && data.succes === false)) {
        setRetour({ ton: 'erreur', titre: estFonctionAbsente(error) ? MESSAGE_INDISPONIBLE : 'Confirmation impossible, réessaie.', detail: data?.message || null });
        return;
      }
      setRetour({ ton: 'succes', titre: `✓ Confirmé : ${detail?.produits?.[ligne.produit_suggere_ia_id]?.nom_reference || 'produit suggéré'}` });
      await apresTraitement(ligne.id);
    } finally {
      setEnCours(null);
    }
  };

  const annuler = async () => {
    const cible = annulable;
    if (!cible || !ticketOuvert) return;
    setEnCours('Annulation…');
    try {
      const r = await annulerScanLigne({ ligneId: cible.ligneId, deps: { annuler: annulerScanLigneRpc } });
      if (!r.ok) {
        // État inchangé : on affiche le message de la base, rien d'autre.
        setRetour({ ton: 'erreur', titre: r.message });
        return;
      }
      fermerAnnulation();
      // Affichage immédiat (la ligne remonte, le compteur aussi), puis
      // relecture de la base qui fait foi.
      setDetail(prev => (prev ? { ...prev, lignes: appliquerAnnulation(prev.lignes, cible.ligneId) } : prev));
      setComptes(prev => { const m = new Map(prev); m.set(ticketOuvert.id, (m.get(ticketOuvert.id) || 0) + 1); return m; });
      setRetour({ ton: 'attente', titre: `↩ Annulé : ${cible.libelle}`, detail: [resumeAnnulation(r.bilan), 'La ligne est de nouveau à identifier.'].filter(Boolean).join(' ') });
      setEnEvidence(cible.ligneId);
      const d = await rechargerDetail(ticketOuvert.id);
      if (d) setTimeout(() => refsLignes.current[cible.ligneId]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 60);
      chargerLignesAIdentifier(userId).then(l => { if (!l.error) { setComptes(compterAIdentifierParTicket(l.data)); onCompteChange?.(l.data.length); } });
    } finally {
      setEnCours(null);
    }
  };

  const boutonAnnuler = (
    <button onClick={annuler} disabled={!!enCours}
      style={{ padding: '8px 12px', border: `1.5px solid ${TEXTE}`, borderRadius: 9, background: '#fff', color: TEXTE, fontFamily: F, fontWeight: 900, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}>
      ↩ Annuler
    </button>
  );

  // « Rattaché : … ↩ Annuler » sur la ligne scannée, quel que soit l'état
  // affiché : pendant le rechargement, la ligne peut encore apparaître
  // « inconnu » ou « suggéré » — le bouton doit être là quand même.
  const blocAnnulable = (l) => (annulable?.ligneId === l.id ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, padding: '8px 10px', background: '#DFF7E8', borderRadius: 10 }}>
      <div style={{ flex: 1, minWidth: 0, fontFamily: F, fontSize: 12, fontWeight: 800, color: TEXTE }}>Rattaché : {annulable.libelle}</div>
      {boutonAnnuler}
    </div>
  ) : null);

  // Chantier 119 — { ligneDepartId } quand l'écran plein est ouvert.
  const [identification, setIdentification] = useState(null);
  // Chantier 119 — rubrique « Sans code-barres (N) », repliée par défaut.
  const [sansCodeOuvert, setSansCodeOuvert] = useState(false);
  // Chantier 290 — « Déjà fait » replié tant qu'il reste des produits à faire.
  const [faitesOuvert, setFaitesOuvert] = useState(false);
  // Chantier 259 — { ligne, produit } de la feuille « ⚖️ Prix au kilo » ouverte.
  const [etiquette, setEtiquette] = useState(null);

  // « Finalement j'ai un code » : la ligne revient dans les compteurs, puis
  // l'écran plein de scan s'ouvre dessus. Échec -> message, rien ne bouge.
  const finalementUnCode = async (ligne) => {
    if (!ticketOuvert) return;
    setRetour(null);
    setEnCours('Un instant…');
    try {
      const r = await marquerSansCodeBarres({ ligneId: ligne.id, valeur: false, deps: depsIdentification });
      if (!r.ok) { setRetour({ ton: 'erreur', titre: r.message }); return; }
      const d = await rechargerDetail(ticketOuvert.id);
      chargerLignesAIdentifier(userId).then(l => { if (!l.error) { setComptes(compterAIdentifierParTicket(l.data)); onCompteChange?.(l.data.length); } });
      if (d) setIdentification({ ligneDepartId: ligne.id });
    } finally {
      setEnCours(null);
    }
  };

  // Chantier 169 — « Pas de code-barres » directement depuis la liste du ticket
  // (constat François, 21/11 : persil, oignon, clémentines — le bouton n'était
  // visible qu'après avoir ouvert la caméra). Échec -> message, rien ne bouge.
  // Chantier 292 — même geste pour « Je n'ai plus le produit » : la ligne est
  // mise de côté, rien n'est enregistré au catalogue ni au comparateur.
  const pasDeCode = async (ligne, raison = null) => {
    if (!ticketOuvert) return;
    setRetour(null);
    setEnCours('Un instant…');
    try {
      const r = await marquerSansCodeBarres({ ligneId: ligne.id, valeur: true, deps: depsIdentification });
      if (!r.ok) { setRetour({ ton: 'erreur', titre: r.message }); return; }
      if (raison) setRetour({ ton: 'succes', titre: `Mis de côté : ${titreLigneInconnue(ligne)}`, detail: 'Rien n\'a été enregistré. Tu le retrouves en bas, dans « Mis de côté ».' });
      await rechargerDetail(ticketOuvert.id);
      chargerLignesAIdentifier(userId).then(l => { if (!l.error) { setComptes(compterAIdentifierParTicket(l.data)); onCompteChange?.(l.data.length); } });
    } finally {
      setEnCours(null);
    }
  };

  // Chantier 170 — « Ce n'est pas ça ? » sur une ligne déjà rattachée :
  // 1er appui -> demande de confirmation dans la ligne ; « Oui, détacher » ->
  // RPC detacher_ligne_ticket (prix, alias et mémoire d'enseigne défaits),
  // la ligne redevient « à identifier ». Échec -> message, rien ne bouge.
  const [aDetacher, setADetacher] = useState(null);
  const detacher = async (ligne, nom) => {
    if (!ticketOuvert) return;
    setRetour(null);
    setEnCours('Un instant…');
    try {
      let rep;
      try { rep = await detacherLigneRpc(ligne.id); } catch (e) { rep = { error: e || true }; }
      const d = rep?.data;
      if (rep?.error || !d || d.succes !== true) {
        setRetour({ ton: 'erreur', titre: rep?.error ? (estFonctionAbsente(rep.error) ? MESSAGE_INDISPONIBLE : 'Impossible de détacher la ligne pour le moment.') : (d?.message || 'Détachement refusé.') });
        return;
      }
      setADetacher(null);
      setRetour({ ton: 'attente', titre: `↩ Détaché : ${nom}`, detail: 'La ligne est de nouveau à identifier : scanne le bon code-barres.' });
      setEnEvidence(ligne.id);
      const dd = await rechargerDetail(ticketOuvert.id);
      if (dd) setTimeout(() => refsLignes.current[ligne.id]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 60);
      chargerLignesAIdentifier(userId).then(l => { if (!l.error) { setComptes(compterAIdentifierParTicket(l.data)); onCompteChange?.(l.data.length); } });
    } finally {
      setEnCours(null);
    }
  };

  // Retour de l'écran plein : relecture du ticket et des compteurs EN BASE
  // (qui fait foi), ligne suivante à identifier mise en évidence.
  const finIdentification = async (fin = null) => {
    setIdentification(null);
    // Chantier 291 — retour à la liste après UN produit : on dit ce qui vient d'être rangé.
    setRetour(fin?.range ? { ton: 'succes', titre: `✓ Rangé : ${fin.range}`, detail: 'Une erreur ? Ouvre « Déjà rangés », puis « Ce n\'est pas ça ? ».' } : null);
    if (!ticketOuvert) return;
    const d = await rechargerDetail(ticketOuvert.id);
    const suivante = d?.lignes?.find(estAIdentifier)?.id ?? null;
    setEnEvidence(suivante);
    chargerLignesAIdentifier(userId).then(l => { if (!l.error) { setComptes(compterAIdentifierParTicket(l.data)); onCompteChange?.(l.data.length); } });
  };

  const scanner = (ligne) => {
    fermerAnnulation(); // le scan suivant clôt la fenêtre d'annulation
    if (IDENTIFICATION_PLEIN_ECRAN) {
      setRetour(null);
      setIdentification({ ligneDepartId: ligne.id });
      return;
    }
    scanCibleRef.current = ligne;
    setRetour(null);
    setScanOuvert(true);
  };

  // Identité stable : le lecteur @zxing garde onDetected en dépendance d'effet,
  // une nouvelle fonction à chaque rendu rouvrirait la caméra en boucle.
  const onCodeDetecte = useCallback(async (codeBrut) => {
    const ligne = scanCibleRef.current;
    scanCibleRef.current = null;
    setScanOuvert(false);
    if (!ligne) return;
    setEnCours('Lecture du code-barres…');
    try {
      const r = await traiterScanLigne({
        ligne,
        codeBrut,
        confiance,
        deps: {
          ...depsScanLigne,
          chercherOff: async (ean) => { setEnCours('Recherche sur Open Food Facts…'); return depsScanLigne.chercherOff(ean); },
        },
      });
      const succes = r.ecrit === true && (r.statut === SCAN_RECONNU || r.statut === SCAN_CREE);
      const v = succes ? (r.variante || (r.varianteId ? await chargerVarianteAffichage(r.varianteId) : null)) : null;
      const issue = issueScan(r, { ligne, variante: v, prix: prixArticle(ligne) });
      setRetour(issue.retour);
      if (issue.annulable) {
        // Correctif du 09/11 : l'écran d'attente se lève AVANT le rechargement
        // du ticket. Avant, la fenêtre de 8 s courait derrière le voile
        // « Lecture du code-barres… » pendant les allers-retours réseau, et
        // pouvait expirer avant d'être vue.
        setEnCours(null);
        ouvrirAnnulation(issue.annulable.ligneId, issue.annulable.libelle);
        console.info('[C118] scan réussi —', issue.annulable.chemin, '— « ↩ Annuler » ouvert 8 s');
        await apresTraitement(ligne.id);
      }
    } catch (e) {
      console.error('[C118] scan depuis l\'historique :', e);
      setRetour({ ton: 'erreur', titre: 'Scan impossible, réessaie.' });
    } finally {
      setEnCours(null);
    }
    // apresTraitement lit ticketOuvert : on suit sa valeur courante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketOuvert, confiance]);

  const fermerScanner = useCallback(() => { scanCibleRef.current = null; setScanOuvert(false); }, []);

  const totalAIdentifier = [...comptes.values()].reduce((a, n) => a + n, 0);

  // ── Rendu ────────────────────────────────────────────────────────────────
  const entete = (titre, onRetour) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px 12px', borderBottom: '1px solid #eee', background: '#fff', position: 'sticky', top: 0, zIndex: 2 }}>
      <button onClick={onRetour} style={{ background: 'none', border: 'none', fontFamily: F, fontWeight: 900, fontSize: 15, color: BLEU, cursor: 'pointer', padding: 0 }}>←</button>
      <div style={{ flex: 1, fontFamily: F, fontWeight: 900, fontSize: 17, color: TEXTE }}>{titre}</div>
      <button onClick={onClose} aria-label="Fermer" style={{ background: '#f0f0f0', border: 'none', borderRadius: 99, width: 30, height: 30, fontSize: 14, cursor: 'pointer' }}>✕</button>
    </div>
  );

  const bandeauRetour = retour && (
    <div style={{ margin: '12px 16px 0', padding: '12px 14px', borderRadius: 12, fontFamily: F,
      background: retour.ton === 'succes' ? '#DFF7E8' : retour.ton === 'attente' ? '#FFF4E0' : '#FFE5E5',
      border: `1.5px solid ${retour.ton === 'succes' ? VERT : retour.ton === 'attente' ? '#F5A623' : ROUGE}` }}>
      <div style={{ fontWeight: 900, fontSize: 14, color: TEXTE, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {retour.titre}
        {retour.aCompleter && (
          <span style={{ fontSize: 10, fontWeight: 900, color: '#7A6000', background: '#FFF1B8', borderRadius: 99, padding: '2px 8px' }}>à compléter</span>
        )}
      </div>
      {retour.detail && <div style={{ fontSize: 12, color: '#555', marginTop: 3 }}>{retour.detail}</div>}
      {annulable && <div style={{ marginTop: 8 }}>{boutonAnnuler}</div>}
      {retour.ligneId && retour.ton === 'attente' && (
        <button onClick={() => { const l = detail?.lignes?.find(x => x.id === retour.ligneId); if (l) scanner(l); }}
          style={{ marginTop: 8, padding: '8px 12px', border: 'none', borderRadius: 9, background: BLEU, color: '#fff', fontFamily: F, fontWeight: 900, fontSize: 12, cursor: 'pointer' }}>
          📷 Scanner un autre code
        </button>
      )}
    </div>
  );

  let contenu;
  if (vue === 'a_completer') {
    contenu = (
      <>
        {entete('Produits à compléter', () => setVue('liste'))}
        <div style={{ padding: '12px 16px 40px' }}>
          <div style={{ fontFamily: F, fontSize: 12, color: GRIS, marginBottom: 12, lineHeight: 1.5 }}>
            Produits créés au scan dont la fiche est incomplète : quantité non fiable ou fiche « À reclasser » (Open Food Facts n'avait pas tout). Lecture seule pour l'instant.
          </div>
          {(aCompleter || []).length === 0 ? (
            <div style={{ fontFamily: F, fontSize: 13, color: GRIS, textAlign: 'center', padding: '30px 0' }}>Rien à compléter 🎉</div>
          ) : aCompleter.map(p => (
            <div key={p.varianteId} style={{ background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '12px 14px', marginBottom: 8 }}>
              <div style={{ fontFamily: F, fontWeight: 900, fontSize: 14, color: TEXTE }}>{p.nom}</div>
              {p.libelleTicket && p.libelleTicket !== p.nom && <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 2 }}>Ticket : {p.libelleTicket}</div>}
              <div style={{ fontFamily: F, fontSize: 12, color: '#555', marginTop: 4 }}>
                EAN {p.ean}{[p.quantiteNonFiable ? 'quantité à préciser' : null, p.aReclasser ? 'à reclasser' : null].filter(Boolean).map(t => ` · ${t}`).join('')}
              </div>
              <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 2 }}>{[p.magasin, p.dateTicket ? dateFr(p.dateTicket) : null].filter(Boolean).join(' · ')}</div>
            </div>
          ))}
        </div>
      </>
    );
  } else if (vue === 'detail' && ticketOuvert) {
    const toutes = detail?.lignes || [];
    // Chantier 119 — les lignes « sans code-barres » quittent la liste
    // principale et les compteurs ; elles restent visibles plus bas.
    const lignes = toutes.filter(l => !estSansCodeBarres(l));
    const sansCode = toutes.filter(estSansCodeBarres);
    const nb = toutes.filter(estAIdentifier).length;
    // Chantier 290 — deux groupes bien séparés : « À faire », puis « Déjà fait ».
    const { aFaire, faites } = rangerLignesTicket(lignes);
    const avancement = avancementTicket(lignes);
    const titreGroupe = (texte, couleur, fond) => (
      <div style={{ fontFamily: F, fontWeight: 900, fontSize: 15, color: couleur, background: fond, borderRadius: 10, padding: '9px 12px', margin: '4px 0 10px' }}>{texte}</div>
    );
    // Chantier 259 — « ⚖️ Prix au kilo » sur une ligne pesée sans prix au kilo.
    const boutonEtiquette = (l, p = null, v = null, discret = false) => (proposerEtiquette(l, p, v, detail?.pesees?.get?.(l.id) || null) ? (
      <button onClick={() => setEtiquette({ ligne: l, produit: p ? { id: l.produit_id, nom: p.nom_reference } : null, pesee: detail?.pesees?.get?.(l.id) || null })} disabled={!!enCours}
        style={discret
          ? { background: 'none', border: 'none', padding: 0, marginTop: 2, marginLeft: 12, fontFamily: F, fontWeight: 800, fontSize: 11, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }
          : { width: '100%', marginTop: 8, padding: '11px', border: `2px solid ${enCours ? '#ccc' : VERT}`, borderRadius: 10, background: '#fff', color: enCours ? '#999' : VERT, fontFamily: F, fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
        ⚖️ {discret ? 'Prix au kilo' : 'Prix au kilo : photo de l\'étiquette de la balance'}
      </button>
    ) : null);
    contenu = (
      <>
        {entete(ticketOuvert.magasins?.nom || 'Ticket', retourListe)}
        <div style={{ padding: '10px 16px 0', fontFamily: F }}>
          <div style={{ fontSize: 12, color: GRIS }}>{dateFr(ticketOuvert.date_ticket)} · total {euros(ticketOuvert.montant_total)}</div>
          {detail && (
            <div style={{ marginTop: 6 }}>
              {nb > 0 ? <Pastille n={nb} /> : <span style={{ fontSize: 12, fontWeight: 900, color: VERT }}>{sansCode.length > 0 ? '✓ Ticket complet 🎉' : '✓ Tout est identifié'}</span>}
              {/* Chantier 290 — où on en est, d'un coup d'œil. */}
              {avancement.total > 0 && (
                <div style={{ marginTop: 8 }} aria-label="Avancement du ticket">
                  <div style={{ height: 8, borderRadius: 99, background: '#E6E8EC', overflow: 'hidden' }}>
                    <div style={{ width: `${avancement.pourcent}%`, height: '100%', background: VERT }} />
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: GRIS, marginTop: 4 }}>{avancement.faits} sur {avancement.total} produits rangés</div>
                </div>
              )}
            </div>
          )}
        </div>
        {bandeauRetour}
        <div style={{ padding: '12px 16px 40px' }}>
          {erreurDetail && <div style={{ fontFamily: F, fontSize: 13, color: ROUGE, marginBottom: 10 }}>{erreurDetail}</div>}
          {!detail && !erreurDetail && <div style={{ fontFamily: F, fontSize: 13, color: GRIS }}>Chargement…</div>}
          {(() => { const carte = (l) => {
            // Chantier 290 — une proposition qui ne ressemble pas au texte imprimé
            // (« Jambon cuit » pour des gnocchi) n'a plus de « ✓ Oui » : simple ligne à scanner.
            const etatBrut = etatLigne(l);
            const etat = etatBrut === ETAT_SUGGERE && !propositionFiable(l, detail.produits[l.produit_suggere_ia_id], detail.variantes[l.variante_suggeree_ia_id]) ? 'a_scanner' : etatBrut;
            const prix = prixArticle(l);
            const qte = Number(l.quantite) > 1 ? ` × ${Number(l.quantite)}` : '';
            const evidence = enEvidence === l.id;
            const cadre = { background: '#fff', borderRadius: 12, padding: '12px 14px', marginBottom: 8, border: evidence ? `2px solid ${BLEU}` : '1px solid #eee', boxShadow: evidence ? '0 0 0 4px rgba(0,102,255,0.12)' : 'none' };
            // Chantier 120 — remise de ligne : « 4,29 € → 2,14 € (−2,15 €) ».
            const remiseTxt = Number(l.montant_remise) > 0
              ? affichageRemise(Number(l.montant_brut) > 0 ? Number(l.montant_brut) : (prix ?? 0) * (Number(l.quantite) || 1), Number(l.montant_remise))
              : null;
            const prixTxt = remiseTxt
              ? <div style={{ fontFamily: F, fontWeight: 900, fontSize: 12, color: VERT, whiteSpace: 'nowrap', textAlign: 'right' }}>{remiseTxt}</div>
              : <div style={{ fontFamily: F, fontWeight: 900, fontSize: 14, color: ROUGE, whiteSpace: 'nowrap' }}>{euros(prix)}{qte}</div>;

            if (etat === ETAT_RECONNU) {
              const p = detail.produits[l.produit_id];
              const v = detail.variantes[l.variante_produit_id];
              return (
                <div key={l.id} ref={el => { refsLignes.current[l.id] = el; }} style={{ ...cadre, opacity: annulable?.ligneId === l.id ? 1 : 0.85 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: F, fontWeight: 900, fontSize: 14, color: TEXTE }}>
                        <span style={{ color: VERT }}>✓ </span>{p?.nom_reference || titreLigneInconnue(l)}
                      </div>
                      <div style={{ fontFamily: F, fontSize: 12, color: GRIS, marginTop: 2 }}>
                        {[v?.marques?.nom, formatVariante(v)].filter(Boolean).join(' · ') || 'Sans marque'}
                      </div>
                      {l.libelle_ticket && (
                        <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 2 }}>Ticket : {l.libelle_ticket}</div>
                      )}
                      {(() => {
                        const phrase = phraseMotsQuiClochent(motsQuiClochent(l.libelle_ticket, p?.nom_reference), p?.nom_reference || '');
                        return phrase ? <div style={{ fontFamily: F, fontSize: 12, fontWeight: 800, color: '#9A5B00', marginTop: 4 }}>⚠️ {phrase}</div> : null;
                      })()}
                    </div>
                    {prixTxt}
                  </div>
                  {aDetacher === l.id ? (
                    <div style={{ marginTop: 10, padding: '10px 12px', background: '#FFF4E0', borderRadius: 10 }}>
                      <div style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: TEXTE, marginBottom: 8 }}>Détacher « {p?.nom_reference || 'ce produit'} » de cette ligne ? Son prix sera retiré, et tu pourras scanner le bon produit.</div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button onClick={() => detacher(l, p?.nom_reference || 'produit')} disabled={!!enCours}
                          style={{ flex: 1, padding: '10px', border: 'none', borderRadius: 10, background: ROUGE, color: '#fff', fontFamily: F, fontWeight: 900, fontSize: 14, cursor: 'pointer' }}>
                          Oui, détacher
                        </button>
                        <button onClick={() => setADetacher(null)} disabled={!!enCours}
                          style={{ flex: 1, padding: '10px', border: '1.5px solid #ccc', borderRadius: 10, background: '#fff', color: TEXTE, fontFamily: F, fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
                          Annuler
                        </button>
                      </div>
                    </div>
                  ) : annulable?.ligneId !== l.id && (
                    <button onClick={() => setADetacher(l.id)} disabled={!!enCours}
                      style={{ marginTop: 6, background: 'none', border: 'none', padding: 0, fontFamily: F, fontSize: 12, fontWeight: 800, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }}>
                      Ce n'est pas ça ?
                    </button>
                  )}
                  {annulable?.ligneId !== l.id && boutonEtiquette(l, p, v, true)}
                  {blocAnnulable(l)}
                </div>
              );
            }

            if (etat === ETAT_SUGGERE) {
              const p = detail.produits[l.produit_suggere_ia_id];
              const v = detail.variantes[l.variante_suggeree_ia_id];
              const nomSuggere = [p?.nom_reference || 'ce produit', v?.marques?.nom, formatVariante(v)].filter(Boolean).join(' · ');
              // Chantier 170 — le mot du ticket qui manque à la fiche proposée.
              const phraseDoute = phraseMotsQuiClochent(motsQuiClochent(l.libelle_ticket, p?.nom_reference), p?.nom_reference || '');
              return (
                <div key={l.id} ref={el => { refsLignes.current[l.id] = el; }} style={cadre}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: F, fontWeight: 900, fontSize: 14, color: TEXTE }}><span style={{ color: BLEU }}>? </span>{titreLigneInconnue(l)}</div>
                      <div style={{ fontFamily: F, fontSize: 13, color: '#333', marginTop: 4 }}>Est-ce bien <b>{nomSuggere}</b> ?</div>
                      {phraseDoute && <div style={{ fontFamily: F, fontSize: 12.5, fontWeight: 800, color: '#9A5B00', background: '#FFF4E0', borderRadius: 8, padding: '7px 9px', marginTop: 6 }}>⚠️ {phraseDoute}</div>}
                    </div>
                    {prixTxt}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button onClick={() => confirmer(l)} disabled={!!enCours}
                      style={{ flex: 1, padding: '10px', border: phraseDoute ? '2px solid #9A5B00' : 'none', borderRadius: 10, background: phraseDoute ? '#fff' : VERT, color: phraseDoute ? '#9A5B00' : '#fff', fontFamily: F, fontWeight: 900, fontSize: 14, cursor: 'pointer' }}>
                      {phraseDoute ? 'Oui quand même' : '✓ Oui'}
                    </button>
                    <BoutonScanner onClick={() => scanner(l)} desactive={!!enCours} />
                  </div>
                  {blocAnnulable(l)}
                </div>
              );
            }

            // Proposition écartée : on ne montre pas non plus la « piste » du lecteur, c'est la même erreur.
            const piste = etatBrut === ETAT_SUGGERE ? null : pisteLigneInconnue(l);
            return (
              <div key={l.id} ref={el => { refsLignes.current[l.id] = el; }} style={cadre}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: F, fontWeight: 900, fontSize: 14, color: TEXTE }}><span style={{ color: ROUGE }}>✗ </span>{titreLigneInconnue(l)}</div>
                    {piste && <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 2 }}>piste : {piste}</div>}
                  </div>
                  {prixTxt}
                </div>
                <div style={{ marginTop: 10 }}>
                  <button onClick={() => scanner(l)} disabled={!!enCours}
                    style={{ width: '100%', padding: '13px', border: 'none', borderRadius: 10, background: enCours ? '#ccc' : BLEU, color: '#fff', fontFamily: F, fontWeight: 900, fontSize: 15, cursor: 'pointer' }}>
                    📷 Scanner le code-barres
                  </button>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button onClick={() => pasDeCode(l, 'plus_le_produit')} disabled={!!enCours}
                      style={{ flex: 1, padding: '10px 6px', border: '1.5px solid #C9CDD3', borderRadius: 10, background: '#fff', color: enCours ? '#999' : '#444', fontFamily: F, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>
                      Je n'ai plus le produit
                    </button>
                    <button onClick={() => pasDeCode(l, 'pas_de_code')} disabled={!!enCours}
                      style={{ flex: 1, padding: '10px 6px', border: '1.5px solid #C9CDD3', borderRadius: 10, background: '#fff', color: enCours ? '#999' : '#444', fontFamily: F, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>
                      Pas de code-barres
                    </button>
                  </div>
                  {boutonEtiquette(l)}
                </div>
                {blocAnnulable(l)}
              </div>
            );
          };
          const ouvert = faitesOuvert || aFaire.length === 0 || faites.some(l => l.id === enEvidence || l.id === annulable?.ligneId || l.id === aDetacher);
          return (
            <>
              {aFaire.length > 0 && titreGroupe(`📷 À scanner — ${aFaire.length} produit${aFaire.length > 1 ? 's' : ''}`, '#B25900', '#FFE7C2')}
              {aFaire.map(carte)}
              {faites.length > 0 && aFaire.length > 0 && (
                <button onClick={() => setFaitesOuvert(o => !o)} aria-expanded={ouvert}
                  style={{ width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: F, fontWeight: 900, fontSize: 15, color: '#0A7A33', background: '#DDF5E5', borderRadius: 10, padding: '9px 12px', margin: '14px 0 10px' }}>
                  {ouvert ? '▾' : '▸'} ✓ Déjà rangés — {faites.length} produit{faites.length > 1 ? 's' : ''} <span style={{ float: 'right', fontSize: 12, fontWeight: 800 }}>{ouvert ? 'Masquer' : 'Voir'}</span>
                </button>
              )}
              {faites.length > 0 && aFaire.length === 0 && titreGroupe(`✓ Déjà rangés — ${faites.length} produit${faites.length > 1 ? 's' : ''}`, '#0A7A33', '#DDF5E5')}
              {ouvert && faites.map(carte)}
            </>
          );
          })()}
          {sansCode.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <button onClick={() => setSansCodeOuvert(o => !o)}
                style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', borderTop: '1px solid #e4e4e4', padding: '12px 2px', fontFamily: F, fontWeight: 800, fontSize: 13, color: '#555', cursor: 'pointer' }}>
                {sansCodeOuvert ? '▾' : '▸'} Mis de côté ({sansCode.length}) <span style={{ fontWeight: 700, color: GRIS }}>— sans code-barres, ou produit que tu n'as plus</span>
              </button>
              {sansCodeOuvert && sansCode.map(l => (
                <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', marginBottom: 6, background: '#fff', border: '1px solid #eee', borderRadius: 10, opacity: 0.85 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: F, fontWeight: 800, fontSize: 13, color: TEXTE }}>{titreLigneInconnue(l)}</div>
                    <button onClick={() => finalementUnCode(l)} disabled={!!enCours}
                      style={{ background: 'none', border: 'none', padding: 0, marginTop: 2, fontFamily: F, fontWeight: 800, fontSize: 11, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }}>
                      Finalement je peux le scanner
                    </button>
                    {boutonEtiquette(l, l.produit_id ? detail?.produits?.[l.produit_id] : null, l.variante_produit_id ? detail?.variantes?.[l.variante_produit_id] : null, true)}
                  </div>
                  <div style={{ fontFamily: F, fontWeight: 900, fontSize: 13, color: GRIS, whiteSpace: 'nowrap' }}>{euros(prixArticle(l))}{Number(l.quantite) > 1 ? ` × ${Number(l.quantite)}` : ''}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </>
    );
  } else {
    contenu = (
      <>
        {entete('Mes tickets', onClose)}
        <div style={{ padding: '12px 16px 40px' }}>
          {totalAIdentifier > 0 && (
            <div style={{ fontFamily: F, fontSize: 13, color: '#7A4A00', background: '#FFF4E0', borderRadius: 12, padding: '10px 12px', marginBottom: 12, lineHeight: 1.45 }}>
              <b>{totalAIdentifier} produit{totalAIdentifier > 1 ? 's' : ''} à identifier.</b> Ouvre un ticket et scanne le code-barres de chaque produit en rangeant tes courses.
            </div>
          )}
          <button onClick={() => setVue('a_completer')} disabled={aCompleter == null}
            style={{ width: '100%', textAlign: 'left', background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '11px 14px', marginBottom: 12, fontFamily: F, fontWeight: 800, fontSize: 13, color: TEXTE, cursor: 'pointer' }}>
            🧩 Produits à compléter ({aCompleter == null ? '…' : aCompleter.length}) <span style={{ float: 'right', color: GRIS }}>›</span>
          </button>
          {erreurListe && <div style={{ fontFamily: F, fontSize: 13, color: ROUGE, marginBottom: 10 }}>{erreurListe}</div>}
          {tickets == null && !erreurListe && <div style={{ fontFamily: F, fontSize: 13, color: GRIS }}>Chargement…</div>}
          {tickets && tickets.length === 0 && !erreurListe && (
            <div style={{ fontFamily: F, fontSize: 13, color: GRIS, textAlign: 'center', padding: '30px 0' }}>Aucun ticket enregistré pour l'instant.</div>
          )}
          {(tickets || []).map(t => {
            const n = comptes.get(t.id) || 0;
            const adresse = formaterAdresseMagasin(t.magasins);
            return (
              <div key={t.id} onClick={() => ouvrirTicket(t)}
                style={{ background: '#fff', border: '1px solid #eee', borderRadius: 14, padding: '13px 14px', marginBottom: 8, cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: F, fontWeight: 900, fontSize: 15, color: TEXTE }}>{t.magasins?.nom || 'Magasin inconnu'}</div>
                    {adresse && <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{adresse}</div>}
                    <div style={{ fontFamily: F, fontSize: 12, color: '#555', marginTop: 3 }}>{dateFr(t.date_ticket)}</div>
                  </div>
                  <div style={{ fontFamily: F, fontWeight: 900, fontSize: 15, color: BLEU, whiteSpace: 'nowrap' }}>{euros(t.montant_total)}</div>
                </div>
                {n > 0 && <div style={{ marginTop: 8 }}><Pastille n={n} /></div>}
              </div>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, background: '#F6F7F9', zIndex: 560, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {contenu}
      </div>
      {scanOuvert && <BarcodeScannerSheet onDetected={onCodeDetecte} onClose={fermerScanner} />}
      {identification && detail && (
        <IdentifierProduitPlein
          lignes={detail.lignes}
          ligneDepartId={identification.ligneDepartId}
          deps={depsIdentification}
          confiance={confiance}
          depsEtiquette={depsEtiquettePoids}
          uneParUne
          onFermer={finIdentification}
          onRetourAccueil={() => { setIdentification(null); (onRetourAccueil || onClose)?.(); }}
        />
      )}
      {etiquette && (
        <EtiquettePoidsSheet
          ligne={etiquette.ligne}
          produitInitial={etiquette.produit}
          peseeTicket={etiquette.pesee}
          deps={depsEtiquettePoids}
          onFermer={() => setEtiquette(null)}
          onEnregistre={() => { setEtiquette(null); if (ticketOuvert?.id) rechargerDetail(ticketOuvert.id); }}
        />
      )}
      {enCours && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 605, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#fff', borderRadius: 12, padding: '16px 22px', fontFamily: F, fontSize: 13, fontWeight: 800, color: TEXTE, maxWidth: '80%', textAlign: 'center' }}>{enCours}</div>
        </div>
      )}
    </>
  );
}
