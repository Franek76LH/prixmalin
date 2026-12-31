// Chantier 259 (07/12/2026) — « ⚖️ Prix au kilo » d'un fruit ou d'un légume
// pesé : photo de l'étiquette de la balance (ou prix au kilo tapé), contrôle
// « poids × prix au kilo = prix du ticket », choix du produit si besoin, puis
// enregistrement. Rien n'est écrit avant « Enregistrer ».
//
// deps : lireEtiquette(base64), chercherProduits(terme), enregistrer({...})
//        (voir depsEtiquettePoids dans historiqueTicketsCore.js)
import { useEffect, useRef, useState } from 'react';
import {
  completerLecture, verifierEtiquette, depuisPrixKgTape, prixLigneTicket, lireNombre,
  euros, kilos, messageErreurBase, proposerProduits, nomNouveauProduit, rayonsParCategorie,
} from '../lib/etiquettePoids';
import { titreLigneInconnue } from '../lib/scanDepuisHistorique';

const F = "'Nunito',sans-serif";
const BLEU = '#0066FF';
const VERT = '#00A03C';
const ORANGE = '#9A5B00';
const GRIS = '#777';
const TEXTE = '#1a1a1a';

function Bouton({ children, onClick, couleur = BLEU, plein = true, desactive = false }) {
  return (
    <button onClick={onClick} disabled={desactive}
      style={{ width: '100%', padding: '14px', borderRadius: 12, border: plein ? 'none' : `2px solid ${desactive ? '#ccc' : couleur}`, background: plein ? (desactive ? '#ccc' : couleur) : '#fff', color: plein ? '#fff' : (desactive ? '#999' : couleur), fontFamily: F, fontWeight: 900, fontSize: 15, cursor: desactive ? 'default' : 'pointer', marginTop: 10 }}>
      {children}
    </button>
  );
}

function Champ({ libelle, valeur, onChange, suffixe }) {
  return (
    <label style={{ flex: 1, minWidth: 0, display: 'block' }}>
      <div style={{ fontFamily: F, fontSize: 12, fontWeight: 800, color: GRIS, marginBottom: 4 }}>{libelle}</div>
      <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid #ddd', borderRadius: 10, padding: '0 10px', background: '#fff' }}>
        <input inputMode="decimal" value={valeur} onChange={e => onChange(e.target.value)}
          style={{ flex: 1, minWidth: 0, width: '100%', border: 'none', outline: 'none', padding: '11px 0', fontFamily: F, fontWeight: 800, fontSize: 16, color: TEXTE, background: 'transparent' }} />
        <span style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: GRIS }}>{suffixe}</span>
      </div>
    </label>
  );
}

const texteNombre = (n, decimales) => (n == null ? '' : String(Number(n.toFixed(decimales))).replace('.', ','));

export default function EtiquettePoidsSheet({ ligne, produitInitial = null, peseeTicket = null, deps, convertirPhoto = null, onFermer, onEnregistre }) {
  // Chantier 260 — poids et prix au kilo déjà imprimés sur le ticket : on
  // arrive directement sur la vérification.
  const [etape, setEtape] = useState(peseeTicket ? 'verif' : 'photo'); // photo | lecture | verif | succes
  const [mode, setMode] = useState('photo'); // photo | main
  const [poids, setPoids] = useState(peseeTicket ? texteNombre(peseeTicket.poids_kg, 3) : '');
  const [prixKg, setPrixKg] = useState(peseeTicket ? texteNombre(peseeTicket.prix_kg, 2) : '');
  const [libelleLu, setLibelleLu] = useState(peseeTicket ? 'imprimé sur ton ticket' : null);
  const [produit, setProduit] = useState(produitInitial);
  const [terme, setTerme] = useState('');
  const [resultats, setResultats] = useState(null);
  const [message, setMessage] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const [resultat, setResultat] = useState(null);
  const refFichier = useRef(null);
  // Chantier 313 — produit absent du catalogue : { nom, rayon: { id, nom } | null, cherche }.
  const [nouveau, setNouveau] = useState(null);
  const [rayons, setRayons] = useState(null);
  const peutCreer = typeof deps?.enregistrerNouveau === 'function';
  const nomACreer = peutCreer ? nomNouveauProduit(terme) : null;

  function commencerCreation() {
    const nom = nomACreer;
    if (!nom) return;
    setNouveau({ nom, rayon: null, cherche: true });
    setResultats(null);
    setMessage(null);
    if (!rayons) Promise.resolve(deps.chargerRayons?.()).then(r => setRayons(r || [])).catch(() => setRayons([]));
    Promise.resolve(deps.proposerRayon?.({ nom, libelleTicket: ligne?.libelle_ticket }))
      .catch(() => null)
      .then(rayon => setNouveau(n => (n && n.nom === nom ? { ...n, cherche: false, rayon: n.rayon || rayon || null } : n)));
  }
  const prixTicket = prixLigneTicket(ligne);
  const titre = produitInitial?.nom || titreLigneInconnue(ligne);

  // Chantier 285 — propositions de produit d'après le ticket et l'étiquette,
  // pour ne pas laisser une case vide sans explication.
  const [propositions, setPropositions] = useState(null);
  useEffect(() => {
    if (produit || nouveau || etape !== 'verif' || typeof deps?.chercherProduits !== 'function') return undefined;
    let vivant = true;
    const lu = libelleLu === 'imprimé sur ton ticket' ? null : libelleLu;
    proposerProduits(deps.chercherProduits, ligne?.libelle_ticket, lu).then(r => { if (vivant) setPropositions(r); });
    return () => { vivant = false; };
  }, [etape, libelleLu, produit, nouveau, deps, ligne]);

  // Recherche de produit (ligne sans produit, ou « Changer »).
  useEffect(() => {
    if (produit || nouveau || terme.trim().length < 2 || typeof deps?.chercherProduits !== 'function') { setResultats(null); return undefined; }
    let vivant = true;
    const t = setTimeout(() => {
      Promise.resolve(deps.chercherProduits(terme.trim())).then(r => { if (vivant) setResultats(r || []); }).catch(() => { if (vivant) setResultats([]); });
    }, 300);
    return () => { vivant = false; clearTimeout(t); };
  }, [terme, produit, nouveau, deps]);

  const valeurs = mode === 'main'
    ? depuisPrixKgTape(prixKg, ligne)
    : { poids_kg: lireNombre(poids), prix_kg: lireNombre(prixKg) };
  const verdict = verifierEtiquette({ ...valeurs, ligne });

  async function photoChoisie(e) {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    setMessage(null);
    setEtape('lecture');
    try {
      const conv = convertirPhoto || (await import('../scanTicket')).imageFileToJpegBase64;
      const b64 = await conv(fichier);
      const lu = await deps.lireEtiquette(b64);
      const c = completerLecture(lu);
      setLibelleLu(lu?.libelle || null);
      setPoids(texteNombre(c.poids_kg, 3));
      setPrixKg(texteNombre(c.prix_kg, 2));
      setMode('photo');
      if (!lu?.lisible || (c.poids_kg == null && c.prix_kg == null)) setMessage('Étiquette illisible : reprends la photo de plus près, ou tape les chiffres.');
      setEtape('verif');
    } catch {
      setMessage('Lecture impossible pour le moment. Tu peux taper les chiffres de l\'étiquette.');
      setMode('photo');
      setEtape('verif');
    }
  }

  async function enregistrer() {
    if (!verdict.ok || enCours || !(produit?.id || nouveau?.rayon?.id)) return;
    setEnCours(true);
    setMessage(null);
    try {
      const rep = produit?.id
        ? await deps.enregistrer({ ligneId: ligne.id, produitId: produit.id, poidsKg: valeurs.poids_kg, prixKg: valeurs.prix_kg })
        : await deps.enregistrerNouveau({ ligneId: ligne.id, nom: nouveau.nom, rayonId: nouveau.rayon.id, poidsKg: valeurs.poids_kg, prixKg: valeurs.prix_kg });
      if (rep?.succes !== true) { setMessage(messageErreurBase(rep)); return; }
      setResultat({ ...rep, nom: produit?.nom || rep.nom || nouveau?.nom });
      setEtape('succes');
    } catch {
      setMessage('Enregistrement impossible pour le moment, réessaie.');
    } finally {
      setEnCours(false);
    }
  }

  const entete = (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: F, fontWeight: 900, fontSize: 19, color: TEXTE }}>⚖️ Prix au kilo</div>
        <div style={{ fontFamily: F, fontSize: 13, color: GRIS, marginTop: 2 }}>{titre} · ticket {euros(prixTicket)}</div>
        {ligne?.libelle_ticket && <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 1 }}>Ticket : {ligne.libelle_ticket}</div>}
      </div>
      <button onClick={() => (etape === 'succes' ? onEnregistre?.(resultat) : onFermer?.())} aria-label="Fermer"
        style={{ background: '#eee', border: 'none', borderRadius: 99, width: 36, height: 36, fontSize: 17, cursor: 'pointer', flexShrink: 0 }}>✕</button>
    </div>
  );

  let corps;
  if (etape === 'photo') {
    corps = (
      <>
        <div style={{ fontFamily: F, fontSize: 14, color: '#333', lineHeight: 1.5 }}>
          Ton ticket ne dit que le prix payé. L'<b>étiquette de la balance</b> collée sur le sachet donne le poids et le <b>prix au kilo</b> : c'est lui qui se compare d'un magasin à l'autre.
        </div>
        <Bouton onClick={() => refFichier.current?.click()}>📷 Photographier l'étiquette</Bouton>
        <Bouton plein={false} onClick={() => { setMode('main'); setEtape('verif'); }}>Taper le prix au kilo</Bouton>
      </>
    );
  } else if (etape === 'lecture') {
    corps = <div style={{ fontFamily: F, fontSize: 15, fontWeight: 800, color: TEXTE, textAlign: 'center', padding: '30px 0' }}>Lecture de l'étiquette…</div>;
  } else if (etape === 'succes') {
    corps = (
      <>
        <div style={{ fontFamily: F, fontSize: 17, fontWeight: 900, color: VERT, textAlign: 'center', padding: '14px 0 6px' }}>
          ✓ {resultat?.nom} : {euros(resultat?.prix_kg)}/kg
        </div>
        <div style={{ fontFamily: F, fontSize: 13, color: '#444', textAlign: 'center', lineHeight: 1.45 }}>
          {resultat?.valide ? 'Ce prix au kilo compte maintenant dans les comparaisons.' : 'Merci ! Ce prix au kilo sera vérifié avant de compter dans les comparaisons.'}
        </div>
        <Bouton couleur={VERT} onClick={() => onEnregistre?.(resultat)}>Terminé</Bouton>
      </>
    );
  } else {
    corps = (
      <>
        {/* Produit */}
        <div style={{ background: '#fff', border: '1px solid #eee', borderRadius: 12, padding: '10px 12px', marginBottom: 12 }}>
          <div style={{ fontFamily: F, fontSize: 12, fontWeight: 800, color: produit || nouveau ? GRIS : ORANGE }}>{produit ? 'Produit' : nouveau ? 'Nouveau produit' : '👉 C\'est quel produit ? Choisis-le pour enregistrer'}</div>
          {nouveau && !produit ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <div style={{ flex: 1, fontFamily: F, fontWeight: 900, fontSize: 15, color: TEXTE }}>{nouveau.nom}</div>
                <button onClick={() => setNouveau(null)} style={{ background: 'none', border: 'none', fontFamily: F, fontWeight: 800, fontSize: 12, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }}>Changer</button>
              </div>
              <div style={{ fontFamily: F, fontSize: 12, fontWeight: 800, color: nouveau.rayon || nouveau.cherche ? GRIS : ORANGE, marginTop: 8 }}>
                {nouveau.cherche ? 'Recherche du rayon…' : nouveau.rayon ? 'Rayon (touche pour changer)' : '👉 Dans quel rayon ?'}
              </div>
              <select aria-label="Rayon" value={nouveau.rayon?.id || ''} disabled={nouveau.cherche}
                onChange={e => { const id = e.target.value; const r = (rayons || []).find(x => x.id === id); setNouveau(n => (n ? { ...n, rayon: r ? { id: r.id, nom: r.nom } : null } : n)); }}
                style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, padding: '10px', border: '1.5px solid #ddd', borderRadius: 10, fontFamily: F, fontSize: 15, background: '#fff', color: TEXTE }}>
                <option value="">Choisir le rayon…</option>
                {nouveau.rayon && !(rayons || []).some(x => x.id === nouveau.rayon.id) && <option value={nouveau.rayon.id}>{nouveau.rayon.nom}</option>}
                {rayonsParCategorie(rayons).map(g => (
                  <optgroup key={g.categorie} label={g.categorie}>
                    {g.rayons.map(r => <option key={r.id} value={r.id}>{r.nom}</option>)}
                  </optgroup>
                ))}
              </select>
              <div style={{ fontFamily: F, fontSize: 11, color: GRIS, marginTop: 6 }}>Ce produit sera ajouté au catalogue, vendu au poids.</div>
            </>
          ) : produit ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <div style={{ flex: 1, fontFamily: F, fontWeight: 900, fontSize: 15, color: TEXTE }}>{produit.nom}</div>
              <button onClick={() => { setProduit(null); setTerme(''); }} style={{ background: 'none', border: 'none', fontFamily: F, fontWeight: 800, fontSize: 12, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }}>Changer</button>
            </div>
          ) : (
            <>
              {terme.trim().length < 2 && (propositions || []).map(r => (
                <button key={r.id} onClick={() => { setProduit(r); setResultats(null); }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6, padding: '12px 12px', background: '#E9F9EF', border: `1.5px solid ${VERT}`, borderRadius: 10, fontFamily: F, fontWeight: 900, fontSize: 16, color: TEXTE, cursor: 'pointer' }}>
                  👉 {r.nom}
                </button>
              ))}
              <input value={terme} onChange={e => setTerme(e.target.value)} placeholder={(propositions || []).length ? 'Autre produit ? Tape son nom' : 'Tape le nom : entrecôte, carotte…'}
                style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, padding: '10px', border: '1.5px solid #ddd', borderRadius: 10, fontFamily: F, fontSize: 15 }} />
              {(resultats || []).map(r => (
                <button key={r.id} onClick={() => { setProduit(r); setResultats(null); }}
                  style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6, padding: '12px 12px', background: '#E9F9EF', border: `1.5px solid ${VERT}`, borderRadius: 10, fontFamily: F, fontWeight: 900, fontSize: 16, color: TEXTE, cursor: 'pointer' }}>
                  👉 {r.nom}{r.formats ? <span style={{ fontWeight: 600, color: GRIS, fontSize: 12 }}> · {r.formats}</span> : null}
                </button>
              ))}
              {resultats && resultats.length === 0 && <div style={{ fontFamily: F, fontSize: 12, color: GRIS, marginTop: 6 }}>{nomACreer ? 'Ce produit n\'est pas encore dans le catalogue.' : 'Aucun produit trouvé.'}</div>}
              {resultats && nomACreer && (
                <button onClick={commencerCreation}
                  style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6, padding: '12px 12px', background: '#fff', border: `1.5px dashed ${BLEU}`, borderRadius: 10, fontFamily: F, fontWeight: 900, fontSize: 15, color: BLEU, cursor: 'pointer' }}>
                  ＋ Créer « {nomACreer} »
                </button>
              )}
            </>
          )}
        </div>

        {libelleLu && <div style={{ fontFamily: F, fontSize: 12, color: GRIS, marginBottom: 8 }}>{libelleLu === 'imprimé sur ton ticket' ? 'Poids et prix au kilo imprimés sur ton ticket' : `Étiquette lue : ${libelleLu}`}</div>}

        {mode === 'main' ? (
          <>
            <Champ libelle="Prix au kilo (sur l'étiquette ou en rayon)" valeur={prixKg} onChange={setPrixKg} suffixe="€/kg" />
            {valeurs.poids_kg != null && (
              <div style={{ fontFamily: F, fontSize: 13, color: '#444', marginTop: 8 }}>
                Soit environ <b>{kilos(valeurs.poids_kg)}</b> pour {euros(prixTicket)}.
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', gap: 10 }}>
            <Champ libelle="Poids" valeur={poids} onChange={setPoids} suffixe="kg" />
            <Champ libelle="Prix au kilo" valeur={prixKg} onChange={setPrixKg} suffixe="€/kg" />
          </div>
        )}

        {mode !== 'main' && verdict.ok && (
          <div style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: VERT, marginTop: 10 }}>
            ✓ {kilos(valeurs.poids_kg)} × {euros(valeurs.prix_kg)}/kg = {euros(verdict.prixCalcule)}, comme sur ton ticket.
          </div>
        )}
        {!verdict.ok && verdict.raison !== 'incomplet' && (
          <div style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: ORANGE, background: '#FFF4E0', borderRadius: 9, padding: '8px 10px', marginTop: 10 }}>⚠️ {verdict.message}</div>
        )}
        {message && <div style={{ fontFamily: F, fontSize: 13, fontWeight: 800, color: ORANGE, marginTop: 10 }}>{message}</div>}

        <Bouton couleur={VERT} desactive={!verdict.ok || enCours || !(produit || nouveau?.rayon)} onClick={enregistrer}>
          {enCours ? 'Enregistrement…' : (verdict.ok && nouveau && !produit && !nouveau.rayon ? '👆 Choisis d\'abord le rayon' : (!produit && !nouveau && verdict.ok ? '👆 Choisis d\'abord le produit' : '✓ Enregistrer le prix au kilo'))}
        </Bouton>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 12 }}>
          <button onClick={() => refFichier.current?.click()} style={{ background: 'none', border: 'none', fontFamily: F, fontWeight: 800, fontSize: 13, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }}>
            📷 {mode === 'main' || libelleLu === 'imprimé sur ton ticket' ? 'Photographier l\'étiquette' : 'Reprendre la photo'}
          </button>
          {mode !== 'main' && (
            <button onClick={() => { setMode('main'); setMessage(null); }} style={{ background: 'none', border: 'none', fontFamily: F, fontWeight: 800, fontSize: 13, color: BLEU, textDecoration: 'underline', cursor: 'pointer' }}>
              Taper seulement le prix au kilo
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 640, display: 'flex', alignItems: 'flex-end' }}>
      <div style={{ width: '100%', maxHeight: '92vh', overflowY: 'auto', background: '#F6F7F9', borderRadius: '18px 18px 0 0', padding: '18px 16px calc(22px + env(safe-area-inset-bottom))', boxSizing: 'border-box' }}>
        {entete}
        {corps}
        <input ref={refFichier} type="file" accept="image/*" capture="environment" onChange={photoChoisie} style={{ display: 'none' }} />
      </div>
    </div>
  );
}
