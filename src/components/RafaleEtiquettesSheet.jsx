// Chantier 272 (09/12/2026) — MODE RAFALE des photos d'étiquettes (François).
// L'appareil photo reste ouvert : on déclenche, la photo est contrôlée sur le
// téléphone (floue ? sombre ?) puis gardée dans la file d'attente. AUCUNE
// lecture ni envoi pendant la rafale : la lecture se fait plus tard.
//
// deps : file (file d'attente locale), ouvrirAppareil() -> flux vidéo et
//        preparer(source, l, h) -> { images, mesures } (remplaçables au banc).
import { useEffect, useRef, useState } from 'react';
import { T } from './v2/theme';
import { reglagesAppareil, verdictRafale, texteCompteur, finesse, messageAppareilRefuse, DUREE_VERDICT_MS } from '../lib/rafaleEtiquettes';
import { mesurerSource, canevasVersBlob } from '../lib/preparerPhotoEtiquettes';
import { nomPhotoRayon } from '../lib/envoiPhotosRayon';

const ouvrirParDefaut = () => navigator.mediaDevices.getUserMedia(reglagesAppareil());

// Chantier 278 — `envoi` : les photos partent à l'équipe (espace privé) au lieu
// d'être lues par la fonction payante ; `onChangerEnvoi` affiche le réglage.
export default function RafaleEtiquettesSheet({ magasin = null, deps, onPhotoParPhoto = null, onFermer, envoi = false, onChangerEnvoi = null }) {
  const [etat, setEtat] = useState('ouverture'); // ouverture | pret | traitement | verdict | refus | panne
  const [verdict, setVerdict] = useState(null);
  const [gardees, setGardees] = useState(0);
  const [panne, setPanne] = useState(null);
  const [souci, setSouci] = useState(null);       // photo non gardée (mémoire du téléphone)
  const refVideo = useRef(null);
  const refFlux = useRef(null);
  const refPrise = useRef(null);                  // { canevas, l, h, mesures } de la photo en cours
  const refGardees = useRef(0);
  const monte = useRef(true);
  const minuterie = useRef(null);

  const couper = () => { refFlux.current?.getTracks?.().forEach(t => t.stop()); refFlux.current = null; };
  async function allumer() {
    couper();
    try {
      const flux = await (deps.ouvrirAppareil || ouvrirParDefaut)();
      if (!monte.current) { flux.getTracks?.().forEach(t => t.stop()); return; }
      refFlux.current = flux;
      const v = refVideo.current;
      if (v) { v.srcObject = flux; await v.play().catch(() => {}); }
      if (monte.current) setEtat('pret');
    } catch (e) {
      if (monte.current) { setPanne(messageAppareilRefuse(e)); setEtat('panne'); }
    }
  }

  useEffect(() => {
    monte.current = true;
    Promise.resolve().then(allumer);
    // Téléphone verrouillé ou app en arrière-plan : on éteint l'appareil
    // (batterie) ; il se rallume au retour. Les photos gardées restent.
    const surVisibilite = () => {
      if (document.visibilityState === 'hidden') couper();
      else if (!refFlux.current) { setEtat(e => (e === 'panne' ? e : 'ouverture')); allumer(); }
    };
    document.addEventListener('visibilitychange', surVisibilite);
    return () => { monte.current = false; clearTimeout(minuterie.current); document.removeEventListener('visibilitychange', surVisibilite); couper(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reprendre = () => { refPrise.current = null; setVerdict(null); refVideo.current?.play?.().catch(() => {}); setEtat('pret'); };

  async function garder() {
    const prise = refPrise.current;
    if (!prise) return reprendre();
    try {
      // Chantier 273 — la photo est gardée ENTIÈRE : elle sera découpée
      // finement au moment de la lecture (petite colonne des étiquettes).
      const photo = await (deps.versPhoto || canevasVersBlob)(prise.canevas);
      const mesures = { ...prise.mesures, source: 'rafale', finesse: finesse(prise.l, prise.h) };
      // Chantier 278 — photo à ENVOYER : nom fixé maintenant ; elle part dès que
      // le réseau le permet (pas « différée » : un envoi ne coûte rien).
      const args = envoi
        ? { photo, magasinId: magasin?.magasin_id ?? null, mesures, envoi: true, nom: nomPhotoRayon() }
        : { photo, magasinId: magasin?.magasin_id ?? null, mesures };
      await deps.file.ajouter(args, Date.now(), { differee: !envoi });
      refGardees.current += 1;
      if (!monte.current) return;
      setSouci(null); setGardees(refGardees.current);
      setVerdict({ ok: true, titre: '✓ Gardée', conseil: null }); setEtat('verdict');
      minuterie.current = setTimeout(() => { if (monte.current) reprendre(); }, DUREE_VERDICT_MS);
    } catch {
      if (!monte.current) return;
      setSouci('Photo non gardée : la mémoire du téléphone est peut-être pleine.');
      reprendre();
    }
  }

  function declencher() {
    const v = refVideo.current;
    if (etat !== 'pret' || !v || !(v.videoWidth > 0)) return;
    const l = v.videoWidth, h = v.videoHeight;
    v.pause(); // l'image se fige : on voit la photo prise
    setEtat('traitement'); // le déclencheur est neutralisé jusqu'au verdict
    const canevas = document.createElement('canvas');
    canevas.width = l; canevas.height = h;
    canevas.getContext('2d').drawImage(v, 0, 0, l, h);
    let mesures = { luminosite: null, nettete: null, largeur: l, hauteur: h };
    try { mesures = (deps.mesurer || mesurerSource)(canevas, l, h); } catch { /* sans mesure, on garde */ }
    refPrise.current = { canevas, l, h, mesures };
    const vd = verdictRafale(mesures);
    if (vd.ok) { garder(); return; }
    setVerdict(vd); setEtat('refus');
  }

  const terminer = () => onFermer(refGardees.current);
  const rond = { width: 78, height: 78, borderRadius: '50%', border: '5px solid #fff', background: etat === 'pret' ? T.rouge : '#777', cursor: etat === 'pret' ? 'pointer' : 'default' };
  const texte = { fontFamily: T.police, color: '#fff' };

  return (
    <div role="dialog" aria-label="Rafale d'étiquettes" style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 320, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px' }}>
        <div style={{ ...texte, fontWeight: 900, fontSize: 16 }} aria-live="polite">📥 {texteCompteur(gardees)}</div>
        {onChangerEnvoi && (
          <button onClick={() => onChangerEnvoi(!envoi)} aria-pressed={envoi} style={{ ...texte, border: '1.5px solid rgba(255,255,255,0.7)', background: envoi ? '#19A34A' : 'transparent', borderRadius: 999, padding: '7px 12px', fontWeight: 800, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0, marginLeft: 10 }}>
            {envoi ? '📤 Envoi équipe : oui' : '📤 Envoi équipe : non'}
          </button>
        )}
      </div>

      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <video ref={refVideo} playsInline muted autoPlay style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />
        {etat === 'pret' && (
          <div style={{ position: 'absolute', inset: '14% 6%', border: '2px dashed rgba(255,255,255,0.85)', borderRadius: 14, pointerEvents: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            <div style={{ ...texte, fontWeight: 800, fontSize: 13.5, background: 'rgba(0,0,0,0.55)', borderRadius: 10, padding: '5px 10px', marginBottom: 8, textAlign: 'center' }}>4 à 6 étiquettes dans le cadre, de près</div>
          </div>
        )}
        {etat === 'ouverture' && <div style={{ ...texte, position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 15 }}>Ouverture de l'appareil photo…</div>}
        {etat === 'verdict' && verdict && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
            <div style={{ ...texte, fontWeight: 900, fontSize: 26, background: 'rgba(20,130,60,0.92)', borderRadius: 16, padding: '12px 22px' }}>{verdict.titre} ({gardees})</div>
          </div>
        )}
        {etat === 'refus' && verdict && (
          <div style={{ position: 'absolute', left: 14, right: 14, bottom: 14, background: '#fff', borderRadius: 16, padding: 14 }}>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 18, color: T.texte }}>{verdict.titre}</div>
            <div style={{ fontFamily: T.police, fontSize: 14, color: T.texte, marginTop: 2 }}>{verdict.conseil}</div>
            <button onClick={reprendre} style={{ width: '100%', marginTop: 10, padding: 14, border: 'none', borderRadius: 14, background: T.rouge, color: '#fff', fontFamily: T.police, fontWeight: 900, fontSize: 16, cursor: 'pointer' }}>📷 Reprendre</button>
            <button onClick={garder} style={{ width: '100%', marginTop: 8, padding: 10, border: 'none', background: 'none', color: T.texteDoux, fontFamily: T.police, fontWeight: 800, fontSize: 14, textDecoration: 'underline', cursor: 'pointer' }}>Garder quand même</button>
          </div>
        )}
        {etat === 'panne' && (
          <div style={{ position: 'absolute', left: 14, right: 14, top: '25%', background: '#fff', borderRadius: 16, padding: 16 }}>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 17, color: T.texte }}>Appareil photo indisponible</div>
            <div style={{ fontFamily: T.police, fontSize: 14, color: T.texte, marginTop: 4 }}>{panne}</div>
            {onPhotoParPhoto && <button onClick={onPhotoParPhoto} style={{ width: '100%', marginTop: 12, padding: 14, border: 'none', borderRadius: 14, background: T.rouge, color: '#fff', fontFamily: T.police, fontWeight: 900, fontSize: 16, cursor: 'pointer' }}>📷 Prendre mes photos une par une</button>}
          </div>
        )}
      </div>

      <div style={{ padding: '12px 14px calc(18px + env(safe-area-inset-bottom, 0px))', textAlign: 'center' }}>
        {souci && <div style={{ ...texte, fontSize: 13, fontWeight: 800, color: '#FFD27A', marginBottom: 8 }}>{souci}</div>}
        <button onClick={declencher} disabled={etat !== 'pret'} aria-label="Prendre la photo" style={rond} />
        <div style={{ ...texte, fontSize: 12, opacity: 0.8, marginTop: 6 }}>{envoi ? "Rien n'est lu automatiquement : les photos partent à l'équipe PrixMalin" : "Rien n'est lu maintenant : les photos sont gardées sur ton téléphone"}{magasin?.nom ? ` · ${magasin.nom}` : ''}.</div>
        {/* Retour de François (09/12) : bouton de fin en bas, au milieu, bien visible. */}
        <button onClick={terminer} style={{ display: 'block', width: '100%', maxWidth: 340, margin: '10px auto 0', border: 'none', background: '#19A34A', color: '#fff', borderRadius: 16, padding: '14px 18px', fontFamily: T.police, fontWeight: 900, fontSize: 17, cursor: 'pointer' }}>
          ✓ Terminé{gardees > 0 ? ` — ${texteCompteur(gardees)}` : ''}
        </button>
      </div>
    </div>
  );
}
