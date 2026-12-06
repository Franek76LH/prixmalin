// Chantier "Scan code-barres", bout 3B — console de validation admin.
// Liste les propositions_liaison_scan en attente (RPC
// lister_propositions_liaison_scan_en_attente, SECURITY DEFINER : la lecture
// directe de lignes_ticket d'un autre utilisateur est bloquée par sa RLS
// "lecture propre", donc pas d'embedding PostgREST possible ici — voir la
// migration 20260726150000). Confirmer rejoue relier_variante_scan_code_barres
// via valider_proposition_scan ; refuser ne touche à aucune donnée produit.
// Une fois traitée, une proposition disparaît de la liste (pas d'onglet
// "traitées" à ce stade).

import { Component, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { nomComposeVariante } from '../../lib/nomProduit';
import RechercheProduitSheet from './RechercheProduitSheet';
import { SuspendreCompteFenetre, ComptesSuspendusPanneau } from './SuspensionCompte';
import { rangementPropose, texteFormat, comparerMagasinTicket, fonctionAbsente } from '../../lib/rangementPropositionScan';

const F = "'Nunito',sans-serif";

class LigneErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { crashed: false }; }
  static getDerivedStateFromError() { return { crashed: true }; }
  componentDidCatch(error) { console.error('[ValidationScanSheet] rendu d\'une proposition en échec :', error); }
  render() {
    if (this.state.crashed) {
      return (
        <div style={{ background: '#fff', borderRadius: 14, padding: '14px 16px', marginBottom: 10, fontFamily: F, fontSize: 12, color: '#CC0000' }}>
          ⚠️ Erreur d'affichage pour cette proposition (donnée inattendue) — le reste de la liste n'est pas affecté.
        </div>
      );
    }
    return this.props.children;
  }
}

function formatDateFr(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function messageErreurRpc(error) {
  if (/not find the function|schema cache/i.test(error?.message || '')) {
    return "Fonction introuvable côté API — cache de schéma PostgREST à recharger.";
  }
  return error?.message || "Action impossible, réessaie.";
}

// Chantier 244 — bloc « rangement proposé » d'une proposition SANS produit :
// la fiche (ou la nouvelle fiche) et le format déduits, le garde-fou magasin,
// et le bouton « Ranger et confirmer » en un appui. Ne s'affiche que si
// infos_off.ia ET un format lisible sont là (sinon : écran d'avant, inchangé).
function BlocRangement({ rangement, magasin, etatMagasin, indisponible, enCours, onRanger }) {
  const alerte = magasin?.alerte === true;
  let bouton = null;
  if (!alerte) {
    if (indisponible || etatMagasin === 'absente') {
      bouton = { texte: 'Bientôt disponible', actif: false };
    } else if (etatMagasin === 'chargement') {
      bouton = { texte: 'Vérification du magasin…', actif: false };
    } else if (etatMagasin !== 'ok') {
      bouton = { texte: 'Magasin non vérifié pour le moment', actif: false };
    } else {
      bouton = { texte: enCours ? '...' : '✅ Ranger et confirmer', actif: !enCours };
    }
  }
  const format = texteFormat(rangement);
  return (
    <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 10, background: '#F0F7FF' }}>
      <div style={{ fontFamily: F, fontWeight: 900, fontSize: 13, color: '#1a1a1a' }}>
        {rangement.mode === 'fiche'
          ? <>Rangement proposé : {rangement.nomFiche}</>
          : <>Nouvelle fiche proposée : {rangement.nomGenerique} <span style={{ fontWeight: 700, color: '#666' }}>({rangement.rayon})</span></>}
      </div>
      {format && <div style={{ fontFamily: F, fontSize: 12.5, color: '#444', marginTop: 3 }}>{format}</div>}
      {alerte && (
        <div style={{ fontFamily: F, fontSize: 12, fontWeight: 800, color: '#B8860B', marginTop: 8, lineHeight: 1.4 }}>
          ⚠️ Magasin à vérifier : ticket lu « {magasin.texteLu} », rattaché à « {magasin.texteRattache} »
        </div>
      )}
      {bouton && (
        <button onClick={bouton.actif ? onRanger : undefined} disabled={!bouton.actif}
          style={{ width: '100%', padding: 10, marginTop: 10, borderRadius: 8, border: 'none', background: bouton.actif ? '#00B341' : '#ccc', color: '#fff', fontFamily: F, fontWeight: 900, fontSize: 14, cursor: bouton.actif ? 'pointer' : 'default' }}>
          {bouton.texte}
        </button>
      )}
    </div>
  );
}

function PropositionCard({ p, enCours, erreurAction, onConfirmer, onRefuser, onAssigner, onSuspendre, rangement = null, magasin = null, etatMagasin = 'chargement', rangementIndisponible = false, onRanger = null }) {
  // Réutilise le helper d'affichage produit du bout 1 (nomComposeVariante),
  // à partir des colonnes à plat renvoyées par la RPC (elle ne peut pas
  // renvoyer les objets imbriqués marques/produits d'un embed PostgREST
  // puisqu'elle interroge la base en SECURITY DEFINER, pas via PostgREST).
  const nomAffiche = nomComposeVariante({
    marques: { nom: p.nom_marque },
    libelle: p.libelle_variante,
    quantite_nette: p.quantite_nette,
    unite_quantite: p.unite_quantite,
    produits: { nom_reference: p.nom_produit },
  });

  // Chantier 101 — une proposition peut arriver SANS produit (code-barres
  // inconnu scanné sur une ligne elle-même non rattachée) : la RPC renvoie
  // produit_id/nom_produit à null. Tant qu'un produit n'a pas été assigné,
  // valider_proposition_scan lève une exception -> bouton Confirmer bloqué.
  const aAssigner = !p.produit_id;

  return (
    <div style={{ background: '#fff', borderRadius: 14, padding: '14px 16px', marginBottom: 10, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
      <div style={{ fontFamily: F, fontSize: 11, color: '#999' }}>
        {formatDateFr(p.cree_le)} · proposé par {p.propose_par_pseudo || 'un utilisateur'}
        {/* Chantier 214 (143-E) — le filet, pour François seul (écran admin). */}
        {p.propose_par && onSuspendre && (
          <button onClick={onSuspendre} style={{ marginLeft: 8, background: 'none', border: 'none', padding: 0, color: '#999', fontFamily: F, fontSize: 11, fontWeight: 800, textDecoration: 'underline', cursor: 'pointer' }}>
            ⏸️ Mettre ce compte en pause
          </button>
        )}
      </div>
      <div style={{ fontFamily: F, fontWeight: 900, fontSize: 14, color: '#1a1a1a', marginTop: 4 }}>
        « {p.libelle_ticket || '(libellé vide)'} »
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, paddingTop: 10, borderTop: '1px solid #eee' }}>
        {p.url_image && (
          <img src={p.url_image} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', background: '#F5F6F8', flexShrink: 0 }} />
        )}
        <div>
          {aAssigner ? (
            <div style={{ fontFamily: F, fontWeight: 900, fontSize: 13, color: '#B8860B' }}>⚠️ Produit à assigner</div>
          ) : (
            <div style={{ fontFamily: F, fontWeight: 800, fontSize: 13, color: '#1a1a1a' }}>{nomAffiche}</div>
          )}
          {p.code_barres && (
            <div style={{ fontFamily: F, fontSize: 11, color: '#999', marginTop: 2 }}>
              {aAssigner ? `Code-barres scanné : ${p.code_barres}` : p.code_barres}
            </div>
          )}
        </div>
      </div>

      {aAssigner && rangement && onRanger && (
        <BlocRangement rangement={rangement} magasin={magasin} etatMagasin={etatMagasin}
          indisponible={rangementIndisponible} enCours={enCours} onRanger={onRanger} />
      )}

      {/* Chantier 101 — « Changer le produit » : une assignation erronée doit
          pouvoir être reprise. Sans ce bouton, une proposition mal assignée ne
          laissait que Confirmer (donc écrire une fausse liaison) ou Refuser
          (donc tout reperdre). Même RPC dans les deux cas : l'assignation
          écrase simplement produit_id / variante_produit_id. */}
      <button
        onClick={onAssigner}
        disabled={enCours}
        style={{ width: '100%', padding: 9, marginTop: 10, borderRadius: 8, border: `1.5px dashed ${aAssigner ? '#0066FF' : '#999'}`, background: 'transparent', color: aAssigner ? '#0066FF' : '#666', fontFamily: F, fontWeight: 800, fontSize: 13, cursor: enCours ? 'default' : 'pointer', opacity: enCours ? 0.6 : 1 }}
      >
        {/* Chantier 244 — avec un rangement proposé, le parcours manuel reste là. */}
        {aAssigner ? (rangement && onRanger ? '🔎 Choisir un autre produit' : '🔎 Assigner le produit') : '🔄 Changer le produit'}
      </button>

      {erreurAction && <div style={{ fontFamily: F, fontSize: 12, color: '#CC0000', marginTop: 8 }}>⚠️ {erreurAction}</div>}

      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button onClick={onConfirmer} disabled={enCours || aAssigner} title={aAssigner ? "Assigne d'abord un produit à cette proposition" : undefined} style={{ flex: 1, padding: 9, borderRadius: 8, border: 'none', background: (enCours || aAssigner) ? '#ccc' : '#00B341', color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 13, cursor: (enCours || aAssigner) ? 'default' : 'pointer' }}>
          {enCours ? '...' : '✓ Confirmer'}
        </button>
        <button onClick={onRefuser} disabled={enCours} style={{ flex: 1, padding: 9, borderRadius: 8, border: 'none', background: enCours ? '#eee' : '#F5F6F8', color: '#CC0000', fontFamily: F, fontWeight: 800, fontSize: 13, cursor: enCours ? 'default' : 'pointer' }}>
          Refuser
        </button>
      </div>
    </div>
  );
}

export default function ValidationScanSheet({ onClose, onCountChange }) {
  const [propositions, setPropositions] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(null);
  const [enCoursParId, setEnCoursParId] = useState({});
  const [erreurActionParId, setErreurActionParId] = useState({});
  const [message, setMessage] = useState(null);
  // Chantier 101 — proposition dont on est en train de choisir le produit.
  const [assignationPour, setAssignationPour] = useState(null);
  // Chantier 214 (143-E) — compte à mettre en pause, et liste des comptes en pause.
  const [suspensionPour, setSuspensionPour] = useState(null);
  const [voirSuspendus, setVoirSuspendus] = useState(false);
  // Chantier 244 — compléments chargés à part, en tâche de fond (jamais bloquants) :
  // infos_off et noms (fiche, rayon) pour le rangement proposé, magasin lu / rattaché
  // pour le garde-fou. etatMagasin : 'chargement' | 'ok' | 'absente' (fonction pas
  // encore en base) | 'erreur'.
  const [complements, setComplements] = useState({ infos: new Map(), fiches: new Map(), rayons: new Map(), magasins: new Map() });
  const [etatMagasin, setEtatMagasin] = useState('chargement');
  const [rangementIndisponible, setRangementIndisponible] = useState(false);
  const monte = useRef(true);
  useEffect(() => () => { monte.current = false; }, []);

  // Chantier 244 — lectures directes autorisées à l'admin (RLS) + une fonction
  // de lecture pour le magasin du ticket. Chaque morceau peut échouer seul :
  // l'écran garde alors son parcours actuel pour les cartes concernées.
  const chargerComplements = async (liste) => {
    const sansProduit = (liste || []).filter(p => p && !p.produit_id && p.id);
    if (sansProduit.length === 0) return;
    const infos = new Map();
    try {
      const { data, error } = await supabase.from('propositions_liaison_scan').select('id, infos_off').in('id', sansProduit.map(p => p.id));
      if (!error && Array.isArray(data)) data.forEach(r => { if (r?.infos_off && typeof r.infos_off === 'object') infos.set(r.id, r.infos_off); });
    } catch (e) { console.error('[ValidationScanSheet] infos_off :', e); }
    const idsFiches = [...new Set([...infos.values()].map(o => o?.ia?.produit_id).filter(x => typeof x === 'string'))];
    const idsRayons = [...new Set([...infos.values()].map(o => o?.ia?.sous_categorie_id).filter(x => typeof x === 'string'))];
    const fiches = new Map();
    const rayons = new Map();
    try {
      if (idsFiches.length) {
        const { data, error } = await supabase.from('produits').select('id, nom_reference, actif').in('id', idsFiches);
        if (!error && Array.isArray(data)) data.forEach(r => fiches.set(r.id, { nom: r.nom_reference, actif: r.actif }));
      }
      if (idsRayons.length) {
        const { data, error } = await supabase.from('sous_categories').select('id, nom, actif').in('id', idsRayons);
        if (!error && Array.isArray(data)) data.forEach(r => rayons.set(r.id, { nom: r.nom, actif: r.actif }));
      }
    } catch (e) { console.error('[ValidationScanSheet] fiches / rayons :', e); }
    if (!monte.current) return;
    setComplements(prev => ({ ...prev, infos, fiches, rayons }));
    try {
      const { data, error } = await supabase.rpc('infos_magasin_propositions_scan');
      if (!monte.current) return;
      if (error) { setEtatMagasin(fonctionAbsente(error) ? 'absente' : 'erreur'); return; }
      const magasins = new Map();
      (Array.isArray(data) ? data : []).forEach(r => magasins.set(r.proposition_id, comparerMagasinTicket(
        { store: r.store_lu, address: r.adresse_lue },
        { nom: r.magasin_nom, ville: r.magasin_ville, codePostal: r.magasin_code_postal, enseigne: r.enseigne_nom },
      )));
      setComplements(prev => ({ ...prev, magasins }));
      setEtatMagasin('ok');
    } catch (e) {
      console.error('[ValidationScanSheet] magasin du ticket :', e);
      if (monte.current) setEtatMagasin('erreur');
    }
  };

  const rangementDe = (p) => rangementPropose({
    proposition: p, infosOff: complements.infos.get(p.id), fiches: complements.fiches, rayons: complements.rayons,
  });

  // Chantier 101 — chargement sorti de l'effet pour être rejoué après une
  // assignation (la liste doit alors afficher le vrai nom du produit, sa
  // marque et son image, telles que la RPC les compose).
  // conserverSiErreur : sur un simple rafraîchissement, un échec réseau ne doit
  // pas vider la liste déjà affichée.
  const charger = async ({ avecSpinner = true, conserverSiErreur = false } = {}) => {
    if (avecSpinner) setChargement(true);
    setErreur(null);
    try {
      const { data, error } = await supabase.rpc('lister_propositions_liaison_scan_en_attente');
      if (!monte.current) return;
      if (error) {
        if (conserverSiErreur) { console.error('[ValidationScanSheet] rafraîchissement :', error); return; }
        setErreur(messageErreurRpc(error));
        setPropositions([]);
        onCountChange?.(0);
      } else {
        const liste = Array.isArray(data) ? data : [];
        setPropositions(liste);
        onCountChange?.(liste.length);
        chargerComplements(liste).catch(e => console.error('[ValidationScanSheet] compléments :', e));
      }
    } catch (e) {
      if (!monte.current) return;
      console.error('[ValidationScanSheet] chargement :', e);
      if (!conserverSiErreur) {
        setErreur("Impossible de charger les propositions.");
        setPropositions([]);
      }
    } finally {
      if (monte.current && avecSpinner) setChargement(false);
    }
  };

  useEffect(() => {
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const afficherMessage = (texte) => {
    setMessage(texte);
    setTimeout(() => setMessage(m => (m === texte ? null : m)), 3500);
  };

  const traiter = async (id, rpc, texteSucces) => {
    setEnCoursParId(prev => ({ ...prev, [id]: true }));
    setErreurActionParId(prev => ({ ...prev, [id]: null }));
    try {
      const { error } = await supabase.rpc(rpc, { p_proposition_id: id });
      if (error) {
        setErreurActionParId(prev => ({ ...prev, [id]: messageErreurRpc(error) }));
        return;
      }
      const restantes = propositions.filter(p => p.id !== id);
      setPropositions(restantes);
      onCountChange?.(restantes.length);
      afficherMessage(texteSucces);
    } catch (e) {
      console.error(`[ValidationScanSheet] ${rpc} :`, e);
      setErreurActionParId(prev => ({ ...prev, [id]: "Action impossible, réessaie." }));
    } finally {
      setEnCoursParId(prev => ({ ...prev, [id]: false }));
    }
  };

  // Chantier 101 — affecte un produit (et sa variante quand elle est
  // déterminée) à une proposition arrivée sans produit. La proposition reste en
  // attente : elle devient seulement confirmable. On patche l'affichage tout de
  // suite, puis on rejoue la RPC de liste pour récupérer le libellé composé
  // exact (marque, quantité, image) — rafraîchissement best effort.
  const assignerProduit = async (proposition, { produitId, varianteId, nomProduit }) => {
    setEnCoursParId(prev => ({ ...prev, [proposition.id]: true }));
    setErreurActionParId(prev => ({ ...prev, [proposition.id]: null }));
    try {
      const { error } = await supabase.rpc('assigner_produit_proposition_scan', {
        p_proposition_id: proposition.id,
        p_produit_id: produitId,
        p_variante_produit_id: varianteId ?? null,
      });
      if (error) {
        const message = messageErreurRpc(error);
        setErreurActionParId(prev => ({ ...prev, [proposition.id]: message }));
        return { ok: false, message };
      }
      setPropositions(prev => prev.map(p => (
        p.id === proposition.id
          ? { ...p, produit_id: produitId, variante_produit_id: varianteId ?? null, nom_produit: nomProduit }
          : p
      )));
      afficherMessage(`Produit assigné : « ${nomProduit} » — vérifie le format, puis Confirmer`);
      charger({ avecSpinner: false, conserverSiErreur: true });
      return { ok: true };
    } catch (e) {
      console.error('[ValidationScanSheet] assigner_produit_proposition_scan :', e);
      const message = "Assignation impossible, réessaie.";
      setErreurActionParId(prev => ({ ...prev, [proposition.id]: message }));
      return { ok: false, message };
    } finally {
      setEnCoursParId(prev => ({ ...prev, [proposition.id]: false }));
    }
  };

  // Chantier 244 — « Ranger et confirmer » : UNE fonction de base fait tout
  // (fiche, marque, variante, assignation, validation) dans une transaction.
  // Fonction pas encore en base -> « Bientôt disponible », parcours manuel inchangé.
  const rangerEtConfirmer = async (p, rangement) => {
    if (!rangement?.format) return;
    setEnCoursParId(prev => ({ ...prev, [p.id]: true }));
    setErreurActionParId(prev => ({ ...prev, [p.id]: null }));
    try {
      const { error } = await supabase.rpc('ranger_et_valider_proposition_scan', {
        p_proposition_id: p.id,
        p_produit_id: rangement.mode === 'fiche' ? rangement.produitId : null,
        p_nom_generique: rangement.mode === 'nouvelle' ? rangement.nomGenerique : null,
        p_sous_categorie_id: rangement.mode === 'nouvelle' ? rangement.sousCategorieId : null,
        p_marque: rangement.marque,
        p_quantite_nette: rangement.format.quantite_nette,
        p_unite_quantite: rangement.format.unite_quantite,
        p_nombre_unites: rangement.format.nombre_unites,
        p_libelle: rangement.format.libelle,
      });
      if (error) {
        if (fonctionAbsente(error)) { setRangementIndisponible(true); return; }
        setErreurActionParId(prev => ({ ...prev, [p.id]: messageErreurRpc(error) }));
        return;
      }
      const restantes = propositions.filter(x => x.id !== p.id);
      setPropositions(restantes);
      onCountChange?.(restantes.length);
      afficherMessage(`✓ Rangé et confirmé : « ${p.libelle_ticket || 'cet article'} »`);
    } catch (e) {
      console.error('[ValidationScanSheet] ranger_et_valider_proposition_scan :', e);
      setErreurActionParId(prev => ({ ...prev, [p.id]: 'Action impossible, réessaie.' }));
    } finally {
      setEnCoursParId(prev => ({ ...prev, [p.id]: false }));
    }
  };

  const confirmer = (p) => traiter(p.id, 'valider_proposition_scan', `✓ Liaison créée pour « ${p.libelle_ticket || 'cet article'} »`);
  const refuser = (p) => traiter(p.id, 'refuser_proposition_scan', `Proposition refusée pour « ${p.libelle_ticket || 'cet article'} »`);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#F5F6F8', zIndex: 400, display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: '#1a1a1a', color: '#fff', padding: '16px 20px calc(12px + env(safe-area-inset-top, 0px))', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <div style={{ fontFamily: F, fontWeight: 900, fontSize: 16 }}>🧾 Validation scan</div>
          <div style={{ fontFamily: F, fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>
            {propositions.length} en attente
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => setVoirSuspendus(true)} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 99, padding: '6px 10px', color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 11, cursor: 'pointer' }}>⏸️ Comptes en pause</button>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 99, width: 30, height: 30, color: '#fff', fontSize: 15, cursor: 'pointer' }}>✕</button>
        </div>
      </div>

      {message && (
        <div style={{ background: '#00B341', color: '#fff', padding: '10px 20px', fontFamily: F, fontWeight: 800, fontSize: 12, textAlign: 'center', flexShrink: 0 }}>
          {message}
        </div>
      )}

      <div style={{ overflowY: 'auto', WebkitOverflowScrolling: 'touch', flex: 1, padding: '14px 14px calc(14px + env(safe-area-inset-bottom, 0px))' }}>
        {chargement && (
          <div style={{ textAlign: 'center', padding: '30px 0', fontFamily: F, fontSize: 13, color: '#888' }}>Chargement...</div>
        )}
        {erreur && (
          <div style={{ fontFamily: F, fontSize: 13, color: '#CC0000', padding: '12px 0' }}>⚠️ {erreur}</div>
        )}
        {!chargement && !erreur && propositions.length === 0 && (
          <div style={{ textAlign: 'center', padding: '30px 0', fontFamily: F, fontSize: 13, color: '#888' }}>
            Aucune proposition en attente.
          </div>
        )}

        {propositions.map(p => {
          const rangement = rangementDe(p);
          return (
          <LigneErrorBoundary key={p.id}>
            <PropositionCard
              p={p}
              rangement={rangement}
              magasin={complements.magasins.get(p.id) ?? null}
              etatMagasin={etatMagasin}
              rangementIndisponible={rangementIndisponible}
              onRanger={rangement ? () => rangerEtConfirmer(p, rangement) : null}
              enCours={!!enCoursParId[p.id]}
              erreurAction={erreurActionParId[p.id]}
              onConfirmer={() => confirmer(p)}
              onRefuser={() => refuser(p)}
              onAssigner={() => setAssignationPour(p)}
              onSuspendre={() => setSuspensionPour({ id: p.propose_par, pseudo: p.propose_par_pseudo })}
            />
          </LigneErrorBoundary>
          );
        })}
      </div>

      {/* Chantier 101 — même recherche produit + choix de variante que la
          correction d'une ligne de ticket.
          Chantier 106 Lot A (retouche) — enseigneId n'est PAS passé ici, faute
          de donnée : lister_propositions_liaison_scan_en_attente ne renvoie ni
          magasin ni enseigne, et la ligne de ticket d'origine appartient à un
          autre utilisateur, donc sa RLS « lecture propre » interdit de
          remonter jusqu'au ticket depuis le client. Le signal « déjà vu ici »
          reste donc muet sur cet écran ; il faudrait pour l'obtenir ajouter
          enseigne_id à cette RPC. Sans enseigneId, le comportement est celui
          d'avant, rien n'est cassé. */}
      {suspensionPour && (
        <SuspendreCompteFenetre
          compteId={suspensionPour.id}
          pseudo={suspensionPour.pseudo}
          onClose={() => setSuspensionPour(null)}
          onFait={(texte) => { setSuspensionPour(null); afficherMessage(texte); charger({ avecSpinner: false, conserverSiErreur: true }); }}
        />
      )}
      {voirSuspendus && <ComptesSuspendusPanneau onClose={() => setVoirSuspendus(false)} onMessage={afficherMessage} />}
      {assignationPour && (
        <RechercheProduitSheet
          titre={assignationPour.produit_id ? 'Changer le produit' : 'Assigner le produit'}
          sousTitre={`« ${assignationPour.libelle_ticket || 'article sans libellé'} »${assignationPour.code_barres ? ` · ${assignationPour.code_barres}` : ''}`}
          onClose={() => setAssignationPour(null)}
          onChoisir={(choix) => assignerProduit(assignationPour, choix)}
        />
      )}
    </div>
  );
}
