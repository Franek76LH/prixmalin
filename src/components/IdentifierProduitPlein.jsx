// Chantier 119 — écran PLEIN « Identifier ce produit » (SHADOW, François seul).
//
// Une ligne de ticket à la fois : caméra -> recherche (rien d'écrit) -> fiche
// de vérification avec photo -> l'utilisateur confirme lui-même. Toute la
// logique vit dans lib/parcoursIdentification (testée) ; ce composant ne fait
// qu'afficher l'état et relayer les gestes.
//
// Jamais de plantage : caméra refusée -> message + retour ; RPC absente ->
// « Indisponible pour le moment » sur la fiche ; photo en échec -> cadre gris.
import { useCallback, useEffect, useState } from 'react';
import BarcodeScannerSheet from './BarcodeScannerSheet';
import { cloudinaryFetch } from '../lib/photosProduits';
import {
  creerParcoursIdentification, PHRASE_ENGAGEMENT, AVERTISSEMENT_AUCUNE_INFO, doubleLectureRequise, avertissementLigneDifferente,
  PHASE_CAMERA, PHASE_RECHERCHE, PHASE_VERIFICATION, PHASE_REFUS, PHASE_ECRITURE, PHASE_SUCCES, PHASE_FIN,
} from '../lib/parcoursIdentification';
import { aideQuantite, manquesFiche } from '../lib/corrigerFiche';
import EtiquettePoidsSheet from './EtiquettePoidsSheet';
import { DUREE_ANNULATION_MS, SOURCE_BASE, SOURCE_OFF, SCAN_POIDS_VARIABLE, SCAN_ARCHIVE, RECHERCHE_INCONNU, MESSAGE_PROPOSE, DETAIL_PROPOSE } from '../lib/scanDepuisHistorique';

const F = "'Nunito',sans-serif";
const FOND = '#121417';
const VERT = '#00B341';
const BLEU = '#2E7BFF';
const GRIS_TEXTE = 'rgba(255,255,255,0.65)';

const euros = (n) => (n == null || !Number.isFinite(Number(n)) ? '' : `${Number(n).toFixed(2).replace('.', ',')} €`);
const libelleSource = (s) => (s === SOURCE_BASE ? 'notre base' : s === SOURCE_OFF ? 'Open Food Facts' : 'aucune info');

const STYLE_ANIM = `
@keyframes c119-pop { 0% { transform: scale(0.3); opacity: 0 } 55% { transform: scale(1.15); opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
@keyframes c119-spin { to { transform: rotate(360deg) } }
`;

// Photo : Cloudinary fetch sur l'image OFF ; absente ou en échec -> cadre gris.
function PhotoVerification({ urlOff }) {
  const url = urlOff ? cloudinaryFetch(urlOff, 'large') : null;
  const [echec, setEchec] = useState(false);
  if (!url || echec) {
    return (
      <div style={{ width: '100%', aspectRatio: '1 / 1', maxHeight: '38vh', borderRadius: 16, background: '#3A3F46', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, boxSizing: 'border-box', textAlign: 'center', fontFamily: F, fontWeight: 800, fontSize: 14, color: '#C9CED6' }}>
        Pas de photo disponible — vérifie bien le nom
      </div>
    );
  }
  return (
    <div style={{ width: '100%', aspectRatio: '1 / 1', maxHeight: '38vh', borderRadius: 16, background: '#fff', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <img src={url} alt="" onError={() => setEchec(true)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </div>
  );
}

function GrosBouton({ children, onClick, couleur, desactive = false }) {
  return (
    <button onClick={onClick} disabled={desactive}
      style={{ width: '100%', padding: '18px 16px', border: 'none', borderRadius: 16, background: desactive ? '#555' : couleur, color: '#fff', fontFamily: F, fontWeight: 900, fontSize: 19, cursor: desactive ? 'default' : 'pointer', boxShadow: '0 6px 18px rgba(0,0,0,0.35)' }}>
      {children}
    </button>
  );
}

function LienDiscret({ children, onClick }) {
  return (
    <button onClick={onClick} style={{ background: 'none', border: 'none', color: GRIS_TEXTE, fontFamily: F, fontWeight: 800, fontSize: 13, textDecoration: 'underline', cursor: 'pointer', padding: '10px' }}>
      {children}
    </button>
  );
}

// Chantier 151 — liste des rayons, ouverte seulement si l'utilisateur touche la
// ligne « Rayon ». Aucune étape imposée : fermer = garder le rayon proposé.
function ChoixRayon({ rayons, actuel = null, onChoisir, onFermer }) {
  const liste = rayons || [];
  return (
    <div role="dialog" aria-label="Choisir le rayon" style={{ position: 'fixed', inset: 0, zIndex: 640, background: FOND, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: 'calc(14px + env(safe-area-inset-top, 0px)) 18px 12px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: F, fontWeight: 900, fontSize: 18, color: '#fff' }}>Changer de rayon</div>
          <div style={{ fontFamily: F, fontSize: 12, color: GRIS_TEXTE, marginTop: 2 }}>{actuel ? `Rayon proposé : ${actuel}. Touche un autre rayon pour le changer.` : 'Touche le rayon de ce produit.'}</div>
        </div>
        <button onClick={onFermer} aria-label="Fermer" style={{ background: 'rgba(255,255,255,0.12)', border: 'none', borderRadius: 99, width: 36, height: 36, color: '#fff', fontSize: 18, cursor: 'pointer' }}>✕</button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '8px 18px calc(18px + env(safe-area-inset-bottom, 0px))' }}>
        {rayons === null && <div style={{ fontFamily: F, fontSize: 14, color: GRIS_TEXTE, padding: '16px 0' }}>Chargement des rayons…</div>}
        {rayons && rayons.length === 0 && <div style={{ fontFamily: F, fontSize: 14, color: GRIS_TEXTE, padding: '16px 0' }}>Rayons indisponibles pour le moment. Le produit sera rangé plus tard.</div>}
        {liste.map((r, i) => {
          const titre = i === 0 || liste[i - 1].categorie !== r.categorie ? r.categorie : null;
          return (
            <div key={r.id}>
              {titre && <div style={{ fontFamily: F, fontSize: 11, fontWeight: 900, color: GRIS_TEXTE, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '14px 0 6px' }}>{titre}</div>}
              <button onClick={() => onChoisir(r)} aria-pressed={r.nom === actuel}
                style={{ width: '100%', textAlign: 'left', padding: '13px 14px', marginBottom: 6, borderRadius: 12, border: r.nom === actuel ? `2px solid ${VERT}` : '1px solid rgba(255,255,255,0.14)', background: r.nom === actuel ? 'rgba(0,179,65,0.18)' : 'rgba(255,255,255,0.06)', color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
                {r.nom === actuel ? `✓ ${r.nom} (rayon actuel)` : r.nom}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Chantier 283 — feuille « Corriger d'après l'emballage » : nom, marque, poids.
function CorrigerFiche({ fiche, onValider, onFermer }) {
  const [nom, setNom] = useState(fiche?.nom || '');
  const [marque, setMarque] = useState(fiche?.marque || '');
  const [quantite, setQuantite] = useState('');
  const aide = aideQuantite(quantite);
  const champ = { width: '100%', boxSizing: 'border-box', padding: '13px 12px', borderRadius: 12, border: 'none', fontFamily: F, fontWeight: 800, fontSize: 17, color: '#16181D' };
  const titre = { fontFamily: F, fontSize: 12, fontWeight: 900, color: GRIS_TEXTE, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '14px 0 6px' };
  return (
    <div role="dialog" aria-label="Corriger d'après l'emballage" style={{ position: 'fixed', inset: 0, background: FOND, zIndex: 640, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
      <div style={{ padding: 'calc(14px + env(safe-area-inset-top, 0px)) 18px 12px', display: 'flex', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ flex: 1, fontFamily: F, fontWeight: 900, fontSize: 18, color: '#fff' }}>Corrige d'après l'emballage</div>
        <button onClick={onFermer} aria-label="Fermer" style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 99, width: 30, height: 30, color: '#fff', fontSize: 15, cursor: 'pointer' }}>✕</button>
      </div>
      <div style={{ padding: '4px 18px calc(18px + env(safe-area-inset-bottom, 0px))' }}>
        <div style={titre}>Poids ou volume</div>
        <input aria-label="Poids ou volume" value={quantite} onChange={(ev) => setQuantite(ev.target.value)} placeholder={fiche?.format || '160 g, 4 x 40 g, 1,5 L, 50 cl'} autoCapitalize="none" autoCorrect="off" style={champ} />
        {aide && <div style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: '#FFD27A', marginTop: 6 }}>{aide}</div>}
        <div style={titre}>Marque</div>
        <input aria-label="Marque" value={marque} onChange={(ev) => setMarque(ev.target.value)} placeholder="Écrite sur l'emballage" style={champ} />
        <div style={titre}>Nom du produit</div>
        <input aria-label="Nom du produit" value={nom} onChange={(ev) => setNom(ev.target.value)} style={champ} />
        <div style={{ fontFamily: F, fontSize: 12.5, color: GRIS_TEXTE, margin: '12px 0 16px', lineHeight: 1.4 }}>Rien n'est enregistré maintenant : tu vérifies la fiche juste après.</div>
        <GrosBouton couleur={VERT} desactive={!!aide} onClick={() => onValider({ nom, marque, quantite })}>Voir la fiche corrigée</GrosBouton>
      </div>
    </div>
  );
}

// Chantier 283 — « ✗ Ce n'est pas ça » ne renvoie plus à l'appareil photo sans
// rien dire : on choisit ce qu'on veut faire.
function MenuPasCa({ inconnu, onCorriger, onAutreCode, onPasser, onFermer }) {
  const ligne = (emoji, titre, detail, onClick) => (
    <button onClick={onClick} style={{ width: '100%', textAlign: 'left', padding: '14px 14px', marginBottom: 8, borderRadius: 14, border: '1px solid rgba(255,255,255,0.16)', background: 'rgba(255,255,255,0.07)', color: '#fff', fontFamily: F, cursor: 'pointer' }}>
      <div style={{ fontWeight: 900, fontSize: 16 }}>{emoji} {titre}</div>
      <div style={{ fontWeight: 700, fontSize: 13, color: GRIS_TEXTE, marginTop: 3, lineHeight: 1.35 }}>{detail}</div>
    </button>
  );
  return (
    <div role="dialog" aria-label="Ce n'est pas ça" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 635, display: 'flex', alignItems: 'flex-end' }} onClick={onFermer}>
      <div onClick={(ev) => ev.stopPropagation()} style={{ width: '100%', background: '#1B1E23', borderRadius: '18px 18px 0 0', padding: '16px 16px calc(16px + env(safe-area-inset-bottom, 0px))' }}>
        <div style={{ fontFamily: F, fontWeight: 900, fontSize: 18, color: '#fff', marginBottom: 12 }}>Qu'est-ce qui ne va pas ?</div>
        {inconnu
          ? ligne('✏️', 'Le nom, la marque ou le poids', 'Corrige-les d\'après l\'emballage, puis valide.', onCorriger)
          : ligne('⚠️', 'Le poids ou la marque affichés sont faux', 'Cette fiche sert à tout le monde : elle ne se corrige pas ici. Passe l\'article, rien ne sera enregistré de faux.', onPasser)}
        {ligne('📷', 'Ce n\'est pas le bon produit', 'Scanne un autre code, ou tape-le.', onAutreCode)}
        {ligne('⏭', 'Passer cet article', 'Tu ne l\'as plus, ou tu verras plus tard. Rien n\'est enregistré.', onPasser)}
        <button onClick={onFermer} style={{ width: '100%', padding: 12, border: 'none', background: 'none', color: GRIS_TEXTE, fontFamily: F, fontWeight: 800, fontSize: 14, textDecoration: 'underline', cursor: 'pointer' }}>Revenir à la fiche</button>
      </div>
    </div>
  );
}

export default function IdentifierProduitPlein({ lignes, ligneDepartId, deps, confiance = null, onFermer, onRetourAccueil, depsEtiquette = null, uneParUne = false }) {
  const [etat, setEtat] = useState(null);
  // Un seul parcours pour toute la vie de l'écran (initialisation paresseuse).
  const [p] = useState(() => creerParcoursIdentification({ lignes, ligneDepartId, deps, confiance, uneParUne, onChange: (x) => setEtat(x) }));
  const e = etat || p.etat();
  const [imageFigee, setImageFigee] = useState(null);
  const [erreurCamera, setErreurCamera] = useState(null);
  // Chantier 151 — choix du rayon : fermé par défaut, rayons chargés au premier besoin.
  const [choixRayonOuvert, setChoixRayonOuvert] = useState(false);
  // Chantier 283 — plus d'impasse : menu « Ce n'est pas ça », correction
  // d'après l'emballage, photo de l'étiquette d'une barquette pesée.
  const [menuPasCa, setMenuPasCa] = useState(false);
  const [correction, setCorrection] = useState(false);
  const [etiquette, setEtiquette] = useState(null);
  const [rayons, setRayons] = useState(null);
  const ouvrirChoixRayon = () => {
    setChoixRayonOuvert(true);
    if (rayons === null && typeof deps?.chargerRayons === 'function') {
      Promise.resolve(deps.chargerRayons()).then(r => setRayons(Array.isArray(r) ? r : [])).catch(() => setRayons([]));
    } else if (rayons === null) {
      setRayons([]);
    }
  };

  // Chantier 291 — un produit à la fois : le produit traité, retour à la liste
  // (avec le nom du produit rangé, pour le bandeau de confirmation).
  const libelleRange = e.annulable?.libelle || e.propose?.libelle || null;
  const [dernierRange, setDernierRange] = useState(null);
  if (libelleRange && libelleRange !== dernierRange) setDernierRange(libelleRange);
  const finUneParUne = uneParUne && e.phase === PHASE_FIN;
  useEffect(() => {
    if (finUneParUne) onFermer?.({ range: dernierRange });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finUneParUne]);

  // « ↩ Annuler » : 8 s puis disparition.
  const idAnnulable = e.annulable?.ligneId ?? null;
  useEffect(() => {
    if (!idAnnulable) return;
    const t = setTimeout(() => p.expirerAnnulation(), DUREE_ANNULATION_MS);
    return () => clearTimeout(t);
  }, [idAnnulable, p]);

  // Identité stable (le lecteur garde onDetected en dépendance d'effet).
  const onDetected = useCallback((code, _format, image) => {
    setImageFigee(image || null);
    // Chantier 281 : le lecteur ne rend qu'un code lu plusieurs fois à l'identique, ou tapé.
    p.codeLu(code, { confirme: true });
  }, [p]);
  const onErreurCamera = useCallback((message) => setErreurCamera(message), []);

  // La croix : fermer ≠ passer — rien n'est marqué ni écrit.
  const fermer = () => onFermer?.(p.fermer());
  const LIBELLE_SANS_CODE = 'Pas de code-barres (fruits, légumes, vrac, boucherie…)';

  const { rang, total } = p.position();
  const ligne = e.ligne;

  // ── En-tête : ligne du ticket en gros + phrase d'engagement ──────────────
  const entete = (avecFermer) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: F, fontSize: 11, fontWeight: 900, color: GRIS_TEXTE, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          {/* Un produit à la fois (291) : « Ligne 1 / 1 » ne dit rien, on ne compte que s'il y en a plusieurs. */}
          {ligne && total > 1 ? `Ligne ${rang} / ${total}` : 'Identifier ce produit'}
        </span>
        {e.annulable && (
          <button onClick={() => p.annuler()}
            style={{ marginLeft: 'auto', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.35)', borderRadius: 99, padding: '4px 10px', color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 12, cursor: 'pointer' }}>
            ↩ Annuler
          </button>
        )}
        {avecFermer && (
          <button onClick={fermer} aria-label="Fermer"
            style={{ marginLeft: e.annulable ? 0 : 'auto', background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 99, width: 30, height: 30, color: '#fff', fontSize: 15, cursor: 'pointer', flexShrink: 0 }}>✕</button>
        )}
      </div>
      {ligne && (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
          <div style={{ flex: 1, minWidth: 0, fontFamily: F, fontWeight: 900, fontSize: 21, color: '#fff', lineHeight: 1.2, wordBreak: 'break-word' }}>{p.texteCaisse()}</div>
          <div style={{ fontFamily: F, fontWeight: 900, fontSize: 19, color: '#FFB020', whiteSpace: 'nowrap' }}>{euros(p.prixLigne())}</div>
        </div>
      )}
      <div style={{ fontFamily: F, fontSize: 12, fontWeight: 700, color: '#9FE3B4', marginTop: 6, lineHeight: 1.35 }}>{PHRASE_ENGAGEMENT}</div>
      {e.message && e.phase === PHASE_CAMERA && (
        <div style={{ fontFamily: F, fontSize: 12, fontWeight: 800, color: '#FFD27A', marginTop: 6 }}>{e.message}</div>
      )}
      {/* Sur la caméra aussi : une banane n'a pas de code à viser. */}
      {!avecFermer && ligne && (
        <button onClick={() => p.sansCodeBarres()}
          style={{ marginTop: 10, width: '100%', background: '#fff', border: 'none', borderRadius: 12, padding: '12px 14px', color: '#16181D', fontFamily: F, fontWeight: 900, fontSize: 14, cursor: 'pointer' }}>
          {/* Chantier 169 — constat François (21/11) : la petite pastille n'était pas vue ; persil, oignons et clémentines restaient « à identifier ». */}
          🥕 {LIBELLE_SANS_CODE}
        </button>
      )}
      {!avecFermer && ligne && (
        <button onClick={() => p.passer()}
          style={{ marginTop: 6, width: '100%', background: 'none', border: 'none', padding: '6px 0', color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 13, textDecoration: 'underline', cursor: 'pointer' }}>
          ⏭ Passer cet article (je ne l'ai plus, ou plus tard)
        </button>
      )}
    </div>
  );

  // ── Caméra plein écran (lecteur existant) ────────────────────────────────
  if (e.phase === PHASE_CAMERA && !erreurCamera) {
    return (
      <BarcodeScannerSheet key={ligne?.id} onDetected={onDetected} onClose={fermer} onErreurCamera={onErreurCamera} entete={entete(false)} />
    );
  }

  let corps;
  if (erreurCamera) {
    corps = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18, textAlign: 'center' }}>
        <div style={{ fontSize: 46 }}>📷</div>
        <div style={{ fontFamily: F, fontWeight: 800, fontSize: 16, color: '#fff', lineHeight: 1.45 }}>{erreurCamera}</div>
        <GrosBouton couleur={BLEU} onClick={fermer}>Retour à la liste</GrosBouton>
      </div>
    );
  } else if (e.phase === PHASE_RECHERCHE) {
    corps = (
      <div style={{ flex: 1, position: 'relative', borderRadius: 16, overflow: 'hidden', background: '#000', minHeight: 260 }}>
        {imageFigee && <img src={imageFigee} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.45 }} />}
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <div style={{ width: 42, height: 42, borderRadius: '50%', border: '4px solid rgba(255,255,255,0.25)', borderTopColor: '#fff', animation: 'c119-spin 0.8s linear infinite' }} />
          <div style={{ fontFamily: F, fontWeight: 900, fontSize: 18, color: '#fff' }}>Recherche…</div>
        </div>
      </div>
    );
  } else if (e.phase === PHASE_REFUS) {
    const statut = e.recherche?.statut;
    corps = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
        <div style={{ fontSize: 50 }}>{statut === SCAN_POIDS_VARIABLE ? '⚖️' : statut === SCAN_ARCHIVE ? '🗄️' : '⚠️'}</div>
        <div style={{ fontFamily: F, fontWeight: 900, fontSize: 20, color: '#fff', lineHeight: 1.3 }}>
          {statut === SCAN_POIDS_VARIABLE ? 'Ce code vient de la balance du magasin' : statut === SCAN_ARCHIVE ? 'Produit archivé' : (e.message || 'Recherche impossible')}
        </div>
        <div style={{ fontFamily: F, fontSize: 13, color: GRIS_TEXTE, lineHeight: 1.45 }}>
          {statut === SCAN_POIDS_VARIABLE ? 'Il donne le poids et le prix de CE paquet, pas le produit. Pour comparer, on a besoin du poids et du prix au kilo : photographie l\'étiquette du paquet. Rien n\'a été enregistré.'
            : statut === SCAN_ARCHIVE ? 'Ce code n\'est plus utilisable. Scanne un autre code de l\'emballage. Rien n\'a été enregistré.'
              : 'Rien n\'a été enregistré.'}
          {e.recherche?.code ? <><br />Code : {e.recherche.code}</> : null}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
          {statut === SCAN_POIDS_VARIABLE && depsEtiquette && (
            <GrosBouton couleur={VERT} onClick={() => setEtiquette({ ligne: e.ligne })}>⚖️ Photographier l'étiquette du paquet</GrosBouton>
          )}
          <GrosBouton couleur={BLEU} onClick={() => p.scannerAutre()}>📷 Scanner un autre code</GrosBouton>
          <LienDiscret onClick={() => p.passer()}>⏭ Passer cet article</LienDiscret>
          <LienDiscret onClick={() => p.sansCodeBarres()}>{LIBELLE_SANS_CODE}</LienDiscret>
        </div>
      </div>
    );
  } else if (e.phase === PHASE_VERIFICATION || e.phase === PHASE_ECRITURE) {
    const f = e.recherche?.fiche || {};
    const ecriture = e.phase === PHASE_ECRITURE;
    // Cas « aucune info » : code inconnu de notre base ET d'Open Food Facts.
    // Pas de gros ✓ vert : création possible seulement après une seconde
    // lecture identique du code (correctif du 09/11, 11128663 lu sur le rumsteck).
    const aucuneInfo = doubleLectureRequise(e.recherche);
    const relu = aucuneInfo && e.doubleLecture?.relu === true;
    // Chantier 142 — produit sans rapport apparent avec la ligne du ticket.
    const ligneDifferente = aucuneInfo ? null : avertissementLigneDifferente(p.texteCaisse(), f, e.ligne?.libelle_brut || null);
    corps = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <PhotoVerification key={e.recherche?.code || 'x'} urlOff={f.photoOff} />
        <div>
          <div style={{ fontFamily: F, fontWeight: 900, fontSize: 24, color: '#fff', lineHeight: 1.2, wordBreak: 'break-word' }}>{f.nom}</div>
          <div style={{ fontFamily: F, fontWeight: 800, fontSize: 16, color: f.marque ? '#fff' : GRIS_TEXTE, marginTop: 4 }}>{f.marque || 'marque inconnue'}</div>
          <div style={{ fontFamily: F, fontWeight: 700, fontSize: 15, color: f.format ? '#fff' : '#FFD27A', marginTop: 2 }}>{f.lot ? '📦 ' : ''}{f.format || 'quantité à préciser'}</div>
          {/* Chantier 283 — produit que l'app ne connaît pas : tout se corrige d'après l'emballage. */}
          {e.recherche?.statut === RECHERCHE_INCONNU && (
            <button onClick={() => setCorrection(true)} disabled={ecriture}
              style={{ display: 'block', width: '100%', marginTop: 10, padding: '12px 14px', borderRadius: 12, border: `1.5px solid ${manquesFiche(f).length ? '#FFD27A' : 'rgba(255,255,255,0.35)'}`, background: manquesFiche(f).length ? 'rgba(255,176,32,0.14)' : 'transparent', color: '#fff', fontFamily: F, fontWeight: 900, fontSize: 15, textAlign: 'left', cursor: 'pointer' }}>
              ✏️ {manquesFiche(f).length ? `Ajoute ${manquesFiche(f).join(' et ')} (écrit sur l'emballage)` : 'Corriger le nom, la marque ou le poids'}
            </button>
          )}
          {/* Chantier 254 — lot annoncé par le ticket : déduit, affiché, corrigeable en un appui. */}
          {e.recherche?.lot && (
            <div style={{ fontFamily: F, fontSize: 13, fontWeight: 700, color: GRIS_TEXTE, marginTop: 4 }}>
              {e.recherche.lot.actif ? 'D\'après ton ticket. ' : 'Ton ticket parle d\'un lot. '}
              <button onClick={() => p.basculerLot()} disabled={ecriture}
                style={{ border: 'none', background: 'none', padding: 0, color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 13, textDecoration: 'underline', cursor: 'pointer' }}>
                {e.recherche.lot.actif ? 'Non, une seule boîte' : `Si, un lot de ${e.recherche.lot.n}`}
              </button>
            </div>
          )}
          {/* Chantier 151 — rayon de la fiche qui va être créée. Une ligne, pas une étape : on peut la toucher pour corriger. */}
          {e.recherche?.statut === RECHERCHE_INCONNU && (!aucuneInfo || f.rayon) && (
            <button onClick={ouvrirChoixRayon} disabled={ecriture}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, padding: '6px 10px', borderRadius: 99, border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.08)', color: f.rayon ? '#fff' : GRIS_TEXTE, fontFamily: F, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>
              Rayon : {f.rayon || (e.recherche?.rangement === undefined && e.recherche?.rangementEnCours ? 'recherche…' : 'à ranger plus tard')} <span aria-hidden="true" style={{ opacity: 0.7 }}>✏️</span>
            </button>
          )}
          {/* Lot 2 — le nom sous lequel le produit sera rangé (fiche existante ou nom générique). Information, pas une étape. */}
          {e.recherche?.statut === RECHERCHE_INCONNU && f.range && (
            <div style={{ fontFamily: F, fontSize: 13, fontWeight: 700, color: GRIS_TEXTE, marginTop: 6 }}>Rangé avec : <span style={{ color: '#fff' }}>{f.range}</span></div>
          )}
          {aucuneInfo ? (
            <div style={{ fontFamily: F, fontWeight: 900, fontSize: 26, color: '#fff', letterSpacing: '0.08em', marginTop: 10 }}>{e.recherche?.code}</div>
          ) : null}
          <div style={{ fontFamily: F, fontSize: 11, color: GRIS_TEXTE, marginTop: 6 }}>Code : {e.recherche?.code} · source : {libelleSource(f.source)}</div>
        </div>
        {aucuneInfo && (
          <div style={{ fontFamily: F, fontSize: 14, fontWeight: 800, color: '#FFD27A', background: 'rgba(255,176,32,0.12)', border: '1px solid rgba(255,176,32,0.4)', borderRadius: 12, padding: '10px 12px', lineHeight: 1.4 }}>
            ⚠ {AVERTISSEMENT_AUCUNE_INFO}
            {relu && <div style={{ marginTop: 6, color: '#9FE3B4' }}>✓ Code relu à l'identique.</div>}
          </div>
        )}
        {/* Chantier 289 — ce produit est déjà rangé sur une autre ligne du ticket. */}
        {e.doublon && !e.doublonAccepte && (
          <div role="alert" style={{ background: 'rgba(214,69,69,0.22)', border: '2px solid #FF6B6B', borderRadius: 14, padding: '14px 14px', fontFamily: F, color: '#fff' }}>
            <div style={{ fontWeight: 900, fontSize: 17, marginBottom: 6 }}>✋ Même produit que tout à l'heure</div>
            <div style={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.4 }}>{e.doublon.message}</div>
          </div>
        )}
        {ligneDifferente && (
          <div role="alert" style={{ fontFamily: F, fontSize: 14, fontWeight: 800, color: '#FFD27A', background: 'rgba(255,176,32,0.12)', border: '1px solid rgba(255,176,32,0.4)', borderRadius: 12, padding: '10px 12px', lineHeight: 1.4 }}>
            ⚠ {ligneDifferente}
          </div>
        )}
        {e.message && (
          <div style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: '#FFB4B4', background: 'rgba(255,80,80,0.12)', borderRadius: 10, padding: '8px 12px' }}>{e.message}</div>
        )}
        {aucuneInfo ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 'auto' }}>
            {relu && <GrosBouton couleur={VERT} onClick={() => p.confirmer()} desactive={ecriture}>{ecriture ? 'Enregistrement…' : '✓ Créer ce produit'}</GrosBouton>}
            <GrosBouton couleur="#7A2E2E" onClick={() => setMenuPasCa(true)} desactive={ecriture}>✗ Ce n'est pas ça</GrosBouton>
            {!relu && <GrosBouton couleur={BLEU} onClick={() => p.rescannerPourConfirmer()} desactive={ecriture}>📷 Rescanner pour confirmer</GrosBouton>}
            <button onClick={() => p.confirmer()} disabled={!relu || ecriture} hidden={relu}
              style={{ width: '100%', padding: '14px 16px', borderRadius: 14, border: '1.5px solid rgba(255,255,255,0.35)', background: 'transparent', color: relu ? '#fff' : 'rgba(255,255,255,0.35)', fontFamily: F, fontWeight: 800, fontSize: 15, cursor: relu && !ecriture ? 'pointer' : 'default' }}>
              {ecriture ? 'Enregistrement…' : 'Créer quand même ce produit'}
            </button>
            {!relu && <div style={{ fontFamily: F, fontSize: 12, color: GRIS_TEXTE, textAlign: 'center' }}>Rescanne le même code pour pouvoir créer ce produit.</div>}
            {!ecriture && <LienDiscret onClick={() => p.sansCodeBarres()}>{LIBELLE_SANS_CODE}</LienDiscret>}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 'auto' }}>
            {e.doublon && !e.doublonAccepte ? (
              <>
                <GrosBouton couleur={BLEU} onClick={() => p.refuser()}>📷 Oups — scanner le bon produit</GrosBouton>
                <button onClick={() => p.accepterDoublon()}
                  style={{ width: '100%', padding: '14px 16px', borderRadius: 14, border: '1.5px solid rgba(255,255,255,0.35)', background: 'transparent', color: '#fff', fontFamily: F, fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
                  Non, j'ai bien acheté ce produit deux fois
                </button>
              </>
            ) : (
              <GrosBouton couleur={VERT} onClick={() => p.confirmer()} desactive={ecriture}>{ecriture ? 'Enregistrement…' : '✓ C\'est bien ça'}</GrosBouton>
            )}
            <GrosBouton couleur="#7A2E2E" onClick={() => setMenuPasCa(true)} desactive={ecriture}>✗ Ce n'est pas ça</GrosBouton>
            {!ecriture && <LienDiscret onClick={() => p.sansCodeBarres()}>{LIBELLE_SANS_CODE}</LienDiscret>}
          </div>
        )}
      </div>
    );
  } else if (e.phase === PHASE_SUCCES) {
    corps = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center' }}>
        <div style={{ width: 130, height: 130, borderRadius: '50%', background: VERT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: e.propose ? 64 : 74, color: '#fff', animation: 'c119-pop 0.5s ease-out both', boxShadow: '0 10px 30px rgba(0,179,65,0.45)' }}>{e.propose ? '🙏' : '✓'}</div>
        {e.propose ? (
          <>
            <div style={{ fontFamily: F, fontWeight: 900, fontSize: 20, color: '#fff' }}>{MESSAGE_PROPOSE}</div>
            <div style={{ fontFamily: F, fontWeight: 800, fontSize: 15, color: '#fff' }}>{e.propose.libelle}</div>
            <div style={{ fontFamily: F, fontSize: 13.5, color: GRIS_TEXTE, lineHeight: 1.45, maxWidth: 300 }}>{DETAIL_PROPOSE}</div>
          </>
        ) : (
          <>
            <div style={{ fontFamily: F, fontWeight: 900, fontSize: 18, color: '#fff' }}>{e.annulable?.libelle || 'Enregistré'}</div>
            {e.identiquesReliees > 0 && (
              <div style={{ fontFamily: F, fontWeight: 800, fontSize: 15, color: '#fff', background: 'rgba(255,255,255,0.15)', borderRadius: 12, padding: '8px 14px' }}>
                {e.identiquesReliees + 1} articles identiques reliés d'un coup
              </div>
            )}
          </>
        )}
      </div>
    );
  } else if (e.phase === PHASE_FIN) {
    corps = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
        <div style={{ fontSize: 58 }}>{e.complet ? '🎉' : '👍'}</div>
        <div style={{ fontFamily: F, fontWeight: 900, fontSize: 24, color: '#fff' }}>{e.complet ? 'Ticket complet 🎉' : 'C\'est tout pour ce ticket'}</div>
        <div style={{ fontFamily: F, fontSize: 15, color: GRIS_TEXTE, lineHeight: 1.45 }}>
          {(e.confirmes > 0 || !e.proposes) && <>{e.confirmes} produit{e.confirmes > 1 ? 's' : ''} confirmé{e.confirmes > 1 ? 's' : ''}</>}
          {e.proposes > 0 && <>{e.confirmes > 0 && <br />}{e.proposes} produit{e.proposes > 1 ? 's' : ''} envoyé{e.proposes > 1 ? 's' : ''} pour vérification 🙏</>}
          {e.sansCode > 0 && <><br />{e.sansCode} sans code-barres (vrac, boucherie…)</>}
          {e.passees > 0 && <><br />{e.passees} ligne{e.passees > 1 ? 's' : ''} non marquée{e.passees > 1 ? 's' : ''} — elle{e.passees > 1 ? 's restent' : ' reste'} à identifier dans « Mes tickets »</>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
          <GrosBouton couleur={VERT} onClick={() => onRetourAccueil?.({ confirmes: e.confirmes })}>Retour à l'accueil</GrosBouton>
          <LienDiscret onClick={fermer}>Revoir le ticket</LienDiscret>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: FOND, zIndex: 620, display: 'flex', flexDirection: 'column', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
      <style>{STYLE_ANIM}</style>
      {menuPasCa && e.phase === PHASE_VERIFICATION && (
        <MenuPasCa inconnu={e.recherche?.statut === RECHERCHE_INCONNU}
          onCorriger={() => { setMenuPasCa(false); setCorrection(true); }}
          onAutreCode={() => { setMenuPasCa(false); p.refuser(); }}
          onPasser={() => { setMenuPasCa(false); p.passer(); }}
          onFermer={() => setMenuPasCa(false)} />
      )}
      {correction && e.phase === PHASE_VERIFICATION && (
        <CorrigerFiche fiche={e.recherche?.fiche} onFermer={() => setCorrection(false)}
          onValider={(c) => { p.corriger(c); setCorrection(false); }} />
      )}
      {etiquette && depsEtiquette && (
        <EtiquettePoidsSheet ligne={etiquette.ligne} produitInitial={null} peseeTicket={null} deps={depsEtiquette}
          onFermer={() => setEtiquette(null)}
          onEnregistre={() => { setEtiquette(null); p.regleeAutrement(); }} />
      )}
      {choixRayonOuvert && (
        <ChoixRayon rayons={rayons} actuel={e.recherche?.fiche?.rayon || null} onFermer={() => setChoixRayonOuvert(false)}
          onChoisir={(r) => { p.choisirRayon(r); setChoixRayonOuvert(false); }} />
      )}
      <div style={{ padding: 'calc(14px + env(safe-area-inset-top, 0px)) 18px 14px', display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
        {entete(true)}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '16px 18px calc(18px + env(safe-area-inset-bottom, 0px))' }}>
        {corps}
      </div>
    </div>
  );
}
