// ── BARCODE SCANNER SHEET (Chantier "Scan code-barres", bout 1) ────────────
// Caméra arrière + décodage EAN-13/EAN-8/UPC-A via @zxing/browser
// (BarcodeDetector natif absent d'iOS Safari — cette lib décode en JS pur à
// partir du flux vidéo, éprouvée sur iOS). Ferme la caméra dès qu'un code est
// lu ou à la fermeture manuelle ; ne laisse jamais un flux caméra ouvert.
//
// Chantier 101 — composant SORTI de App.jsx tel quel (même config : formats
// EAN-13/EAN-8/UPC-A/UPC-E, autofocus continu, TRY_HARDER) pour être partagé
// entre CorrigerProduitSheet (App.jsx) et l'écran admin « À valider »
// (AValiderSheet). Aucun changement de comportement.

import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { creerConfirmateur, codeTape } from '../lib/lectureCodeBarres';

// Chantier 119 — trois ajouts OPTIONNELS, sans effet sur les appelants
// existants (qui ne les passent pas) :
//   - entete : contenu affiché à la place du titre « 📷 Scanner le code-barres » ;
//   - onDetected reçoit en 3e argument l'image FIGÉE au moment de la lecture
//     (data URL JPEG, ou null) : la caméra « se fige » pendant la recherche ;
//   - onErreurCamera(message) : prévenu quand la caméra ne s'ouvre pas.
function figerImage(video) {
  try {
    if (!video || !video.videoWidth) return null;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    return c.toDataURL('image/jpeg', 0.7);
  } catch {
    return null;
  }
}

export default function BarcodeScannerSheet({ onDetected, onClose, entete = null, onErreurCamera = null }) {
  const videoRef = useRef(null);
  const [erreur, setErreur] = useState(null);
  const [pret, setPret] = useState(false);
  // Chantier 281 — un code n'est accepté que lu plusieurs fois de suite à
  // l'identique ; et il peut être tapé à la main (emballage froissé).
  const [saisie, setSaisie] = useState(null); // null = caméra ; texte = clavier ouvert
  const [enVue, setEnVue] = useState(false);
  const arretRef = useRef(null);

  useEffect(() => {
    let annule = false;
    let controls = null;
    (async () => {
      try {
        const hints = new Map();
        // Formats : EAN/UPC courants + UPC-E (sûr). Code 128 / ITF volontairement
        // EXCLUS pour l'instant (faux positifs). TRY_HARDER = décodage plus robuste
        // (codes mats, petits, légèrement bombés) pour lire les vrais emballages.
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints);
        const confirmateur = creerConfirmateur();
        controls = await reader.decodeFromConstraints(
          // Contraintes en IDEAL (souples, jamais 'exact' -> pas d'OverconstrainedError) :
          // meilleure résolution pour résoudre les fines barres + autofocus continu
          // (best-effort, ignoré si l'appareil ne le supporte pas).
          { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, advanced: [{ focusMode: 'continuous' }] } },
          videoRef.current,
          (result) => {
            if (annule || !result) return;
            const confirme = confirmateur.voir(result.getText(), BarcodeFormat[result.getBarcodeFormat()]);
            if (!confirme) { setEnVue(true); return; } // lu une fois : on attend la même lecture encore
            const imageFigee = figerImage(videoRef.current);
            annule = true;
            controls?.stop();
            // Remonte le texte ET le format détecté (nom lisible via BarcodeFormat).
            onDetected(confirme.code, confirme.format, imageFigee);
          }
        );
        arretRef.current = () => { annule = true; controls?.stop(); };
        if (!annule) setPret(true);
      } catch (e) {
        if (annule) return;
        console.error('[BarcodeScannerSheet] ouverture caméra :', e);
        const message = e?.name === 'NotAllowedError'
          ? "Accès à la caméra refusé — autorise-le dans Réglages > Safari > Caméra, puis réessaie."
          : "Impossible d'ouvrir la caméra sur cet appareil.";
        setErreur(message);
        try { onErreurCamera?.(message); } catch { /* jamais bloquant */ }
      }
    })();
    return () => { annule = true; controls?.stop(); };
    // onErreurCamera volontairement hors dépendances : une nouvelle identité ne
    // doit jamais rouvrir la caméra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDetected]);

  return (
    <div style={{ position:"fixed", inset:0, background:"#000", zIndex:600, display:"flex", flexDirection:"column" }}>
      <div style={{ padding:"14px 16px calc(14px + env(safe-area-inset-top, 0px))", display:"flex", alignItems:"center", justifyContent:"space-between", flexShrink:0 }}>
        {entete ?? <span style={{ color:"#fff", fontFamily:"'Nunito',sans-serif", fontWeight:800, fontSize:14 }}>📷 Scanner le code-barres</span>}
        <button onClick={onClose} style={{ background:"rgba(255,255,255,0.2)", border:"none", borderRadius:99, width:30, height:30, color:"#fff", fontSize:15, cursor:"pointer" }}>✕</button>
      </div>
      <div style={{ flex:1, position:"relative", display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden" }}>
        <video ref={videoRef} style={{ width:"100%", height:"100%", objectFit:"cover" }} muted playsInline autoPlay />
        {!pret && !erreur && (
          <div style={{ position:"absolute", color:"#fff", fontFamily:"'Nunito',sans-serif", fontSize:13 }}>Ouverture de la caméra...</div>
        )}
        {erreur && (
          <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center", padding:24, textAlign:"center", background:"rgba(0,0,0,0.7)" }}>
            <div style={{ color:"#fff", fontFamily:"'Nunito',sans-serif", fontSize:14 }}>{erreur}</div>
          </div>
        )}
        {pret && !erreur && (
          <div style={{ position:"absolute", width:"72%", maxWidth:320, aspectRatio:"2/1", border:`3px solid ${enVue ? "#FFD27A" : "#00B341"}`, borderRadius:12, pointerEvents:"none" }} />
        )}
        {pret && !erreur && enVue && saisie === null && (
          <div style={{ position:"absolute", bottom:18, left:16, right:16, textAlign:"center", color:"#fff", fontFamily:"'Nunito',sans-serif", fontWeight:800, fontSize:14, textShadow:"0 1px 4px #000" }}>Code en vue… ne bouge plus, à plat et bien éclairé</div>
        )}
      </div>
      {saisie === null ? (
        <div style={{ padding:"12px 16px calc(14px + env(safe-area-inset-bottom, 0px))", flexShrink:0 }}>
          <button onClick={() => setSaisie('')} style={{ width:"100%", padding:"13px 14px", borderRadius:14, border:"1.5px solid rgba(255,255,255,0.45)", background:"transparent", color:"#fff", fontFamily:"'Nunito',sans-serif", fontWeight:800, fontSize:15, cursor:"pointer" }}>
            ⌨️ Le code ne passe pas ? Tape-le
          </button>
        </div>
      ) : (() => {
        const lu = codeTape(saisie);
        return (
          <div style={{ padding:"12px 16px calc(14px + env(safe-area-inset-bottom, 0px))", flexShrink:0, background:"#121417" }}>
            <div style={{ color:"#fff", fontFamily:"'Nunito',sans-serif", fontWeight:800, fontSize:14, marginBottom:8 }}>Tape les chiffres imprimés sous les barres</div>
            <input autoFocus inputMode="numeric" pattern="[0-9 ]*" value={saisie} onChange={(ev) => setSaisie(ev.target.value.replace(/[^0-9 ]/g, '').slice(0, 17))} placeholder="3 240931 546933"
              aria-label="Code-barres" style={{ width:"100%", boxSizing:"border-box", padding:"13px 12px", borderRadius:12, border:"none", fontFamily:"'Nunito',sans-serif", fontWeight:900, fontSize:22, letterSpacing:"0.06em" }} />
            {lu.erreur && <div style={{ color:"#FFD27A", fontFamily:"'Nunito',sans-serif", fontWeight:800, fontSize:13, marginTop:6 }}>{lu.erreur}</div>}
            <button disabled={!lu.code} onClick={() => { arretRef.current?.(); onDetected(lu.code, lu.format, null); }}
              style={{ width:"100%", marginTop:10, padding:"14px", borderRadius:14, border:"none", background: lu.code ? "#00B341" : "#555", color:"#fff", fontFamily:"'Nunito',sans-serif", fontWeight:900, fontSize:16, cursor: lu.code ? "pointer" : "default" }}>
              Valider ce code
            </button>
            <button onClick={() => setSaisie(null)} style={{ width:"100%", marginTop:6, padding:8, border:"none", background:"none", color:"rgba(255,255,255,0.7)", fontFamily:"'Nunito',sans-serif", fontWeight:800, fontSize:13, textDecoration:"underline", cursor:"pointer" }}>Revenir à l'appareil photo</button>
          </div>
        );
      })()}
    </div>
  );
}
