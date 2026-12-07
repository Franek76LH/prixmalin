// Chantier 261 (07/12/2026) — ESSAI « étiquettes de rayon », réservé à
// François. Pendant les courses : une photo d'un rayon -> réponse en quelques
// secondes (prix lus, ou « trop loin / flou / reflet » pour la reprendre sur
// place). RIEN n'est ajouté aux prix de l'app : les lectures vont dans la
// table d'essai, pour mesurer si c'est fiable.
//
// deps : lire({ images, magasinId, mesures }) -> lecture (fonction en ligne
//        lire-etiquettes-rayon). preparer(fichier) -> { images, mesures }
//        (remplaçable sur le banc d'essai).
import { useRef, useState } from 'react';
import { T } from './v2/theme';
import {
  planDecoupage, tailleEnvoi, mesurerGris, rgbaVersGris, problemeLocal,
  titreResultat, conseilResultat, euros, prixUnite, bilanSeance, MESSAGES_VERDICT,
} from '../lib/etiquettesRayon';

function chargerImage(fichier) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Impossible de lire la photo')); };
    img.src = url;
  });
}

// Photo -> parties JPEG (base64) + mesures de netteté et de lumière.
async function preparerPhoto(fichier) {
  const img = await chargerImage(fichier);
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // Mesures sur une image réduite (rapide).
  const k = Math.min(1, 512 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const donnees = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const mesures = { ...mesurerGris(rgbaVersGris(donnees, canvas.width, canvas.height), canvas.width, canvas.height), largeur: w, hauteur: h };

  const images = planDecoupage(w, h).map(p => {
    const t = tailleEnvoi(p.l, p.h);
    canvas.width = t.l; canvas.height = t.h;
    ctx.drawImage(img, p.x, p.y, p.l, p.h, 0, 0, t.l, t.h);
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  });
  return { images, mesures };
}

function Bouton({ children, onClick, plein = true, couleur = T.rouge, desactive = false }) {
  return (
    <button onClick={onClick} disabled={desactive} style={{
      width: '100%', padding: '15px', borderRadius: 14, marginTop: 10, cursor: desactive ? 'default' : 'pointer',
      border: plein ? 'none' : `2px solid ${couleur}`, background: plein ? (desactive ? '#ccc' : couleur) : '#fff',
      color: plein ? '#fff' : couleur, fontFamily: T.police, fontWeight: 900, fontSize: 16,
    }}>{children}</button>
  );
}

function LigneEtiquette({ e }) {
  const unite = prixUnite(e);
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 0', borderBottom: `1px solid ${T.trait}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: T.police, fontWeight: 800, fontSize: 14, color: T.texte }}>
          {e.libelle}{e.marque && !e.libelle.toLowerCase().includes(e.marque.toLowerCase()) ? ` · ${e.marque}` : ''}
        </div>
        <div style={{ fontFamily: T.police, fontSize: 12, color: T.texteDoux }}>
          {[e.format, unite, e.code_barres ? `code ${e.code_barres}` : null].filter(Boolean).join(' · ') || 'format non lu'}
        </div>
        {e.promo && <div style={{ fontFamily: T.police, fontSize: 12, fontWeight: 800, color: '#9A5B00' }}>🏷️ {e.promo}</div>}
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 15, color: T.texte }}>{e.prix != null ? euros(e.prix) : '—'}{e.certain ? '' : ' ?'}</div>
        <div style={{ fontFamily: T.police, fontSize: 11, fontWeight: 800, color: e.controle === 'ok' ? T.vert : e.controle === 'ecart' ? '#B3261E' : T.texteLeger }}>
          {e.controle === 'ok' ? '✓ €/kg cohérent' : e.controle === 'ecart' ? '⚠️ €/kg incohérent' : 'non vérifiable'}
        </div>
      </div>
    </div>
  );
}

// Chantier 265 — `article` : photo demandée depuis un article des courses
// (on sait alors de quel produit il s'agit) ; `onLu(article)` après une lecture.
export default function EssaiEtiquettesSheet({ magasin = null, article = null, deps, onLu = null, onFermer }) {
  const [etape, setEtape] = useState('accueil'); // accueil | alerte | lecture | resultat | erreur
  const [prepa, setPrepa] = useState(null);
  const [lecture, setLecture] = useState(null);
  const [alerte, setAlerte] = useState(null);
  const [resultats, setResultats] = useState([]);
  const refFichier = useRef(null);

  const prendrePhoto = () => refFichier.current?.click();

  async function envoyer(p) {
    setEtape('lecture');
    try {
      // L'article des courses voyage avec les mesures (rangées telles quelles
      // dans la table d'essai) : il dira de quel produit est l'étiquette.
      const contexte = article ? { article: { cle: article.cle ?? null, produit_id: article.produit_id ?? null, variante_produit_id: article.variante_produit_id ?? null, nom: article.nom_affiche ?? null } } : {};
      const lu = await deps.lire({ images: p.images, magasinId: magasin?.magasin_id ?? null, mesures: { ...p.mesures, ...contexte } });
      if (lu?.error) throw new Error(lu.error);
      onLu?.(article);
      setLecture(lu);
      setResultats(r => [...r, lu]);
      setEtape('resultat');
    } catch {
      setEtape('erreur');
    }
  }

  async function photoChoisie(ev) {
    const fichier = ev.target.files?.[0];
    ev.target.value = '';
    if (!fichier) return;
    setLecture(null);
    setEtape('lecture');
    let p;
    try { p = await (deps.preparer || preparerPhoto)(fichier); } catch { setEtape('erreur'); return; }
    setPrepa(p);
    const pb = problemeLocal(p.mesures);
    if (pb) { setAlerte(pb); setEtape('alerte'); return; }
    envoyer(p);
  }

  const bilan = bilanSeance(resultats);

  return (
    <div onClick={onFermer} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', zIndex: 300 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Essai étiquettes de rayon" style={{
        background: T.fond, borderRadius: '22px 22px 0 0', width: '100%', maxWidth: 430, margin: '0 auto', maxHeight: '92vh', overflowY: 'auto',
        padding: '16px 16px calc(24px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box',
      }}>
        <input ref={refFichier} type="file" accept="image/*" capture="environment" onChange={photoChoisie} style={{ display: 'none' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 19, color: T.texte }}>🏷️ Essai étiquettes</div>
          <button onClick={onFermer} aria-label="Fermer" style={{ border: 'none', background: T.trait, color: T.texteDoux, width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', fontSize: 16 }}>✕</button>
        </div>
        <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux, margin: '4px 0 12px' }}>
          Réservé à toi · rien n'est ajouté aux prix de l'app.{' '}
          {magasin?.nom ? <>Magasin : <b>{magasin.nom}</b>.</> : 'Pas de courses en cours : le magasin ne sera pas noté.'}
        </div>

        {etape === 'accueil' && (
          <>
            <div style={{ background: T.carte, borderRadius: T.rayon, boxShadow: T.ombre, padding: 14, fontFamily: T.police, fontSize: 14, color: T.texte, lineHeight: 1.45 }}>
              {article ? (
                <>Étiquette de <b>{article.nom_affiche}</b> : prends-la <b>de près</b>, avec ses voisines si tu veux.</>
              ) : (
                <>Prends en photo les <b>étiquettes de prix</b> au bord des étagères.<br />
                Essaie différentes distances : tout le rayon, une ou deux étagères, quelques étiquettes.</>
              )}
            </div>
            <Bouton onClick={prendrePhoto}>📷 Prendre une photo</Bouton>
          </>
        )}

        {etape === 'alerte' && (
          <>
            <div style={{ background: T.jaunePale, borderRadius: T.rayon, padding: 14, fontFamily: T.police, fontSize: 14.5, color: T.texte }}>
              <b>{alerte === 'sombre' ? '🌙 Photo trop sombre' : '🌫️ Photo floue'}</b><br />{MESSAGES_VERDICT[alerte]}
            </div>
            <Bouton onClick={prendrePhoto}>📷 Reprendre la photo</Bouton>
            <Bouton plein={false} couleur={T.texteDoux} onClick={() => envoyer(prepa)}>Envoyer quand même</Bouton>
          </>
        )}

        {etape === 'lecture' && (
          <div style={{ textAlign: 'center', padding: '28px 0' }}>
            <div style={{ fontSize: 34 }}>🔎</div>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 16, color: T.texte, marginTop: 6 }}>Lecture des étiquettes…</div>
            <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux }}>Quelques secondes</div>
          </div>
        )}

        {etape === 'erreur' && (
          <>
            <div style={{ background: T.rougePale, borderRadius: T.rayon, padding: 14, fontFamily: T.police, fontSize: 14.5, color: T.texte }}>
              <b>Lecture impossible</b><br />Le réseau du magasin est peut-être faible. Ta photo est gardée : réessaie dans un instant.
            </div>
            {prepa && <Bouton onClick={() => envoyer(prepa)}>↻ Réessayer</Bouton>}
            <Bouton plein={false} onClick={prendrePhoto}>📷 Nouvelle photo</Bouton>
          </>
        )}

        {etape === 'resultat' && lecture && (
          <>
            <div style={{ background: lecture.etiquettes?.length ? T.vertPale : T.jaunePale, borderRadius: T.rayon, padding: 14 }}>
              <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 18, color: T.texte }}>{titreResultat(lecture)}</div>
              {conseilResultat(lecture) && <div style={{ fontFamily: T.police, fontSize: 14, color: T.texte, marginTop: 4 }}>{conseilResultat(lecture)}</div>}
              <div style={{ fontFamily: T.police, fontSize: 11.5, color: T.texteDoux, marginTop: 6 }}>
                {lecture.etiquettes_visibles} étiquette{lecture.etiquettes_visibles > 1 ? 's' : ''} vue{lecture.etiquettes_visibles > 1 ? 's' : ''} · lu en {String(Math.round((lecture.duree_ms || 0) / 100) / 10).replace('.', ',')} s
              </div>
            </div>
            <Bouton onClick={prendrePhoto}>📷 Photo suivante</Bouton>
            {lecture.etiquettes?.length > 0 && (
              <div style={{ background: T.carte, borderRadius: T.rayon, boxShadow: T.ombre, padding: '2px 14px', marginTop: 12 }}>
                {lecture.etiquettes.map((e, i) => <LigneEtiquette key={i} e={e} />)}
              </div>
            )}
            <div style={{ fontFamily: T.police, fontSize: 12, color: T.texteDoux, textAlign: 'center', marginTop: 12 }}>
              Depuis l'ouverture : {bilan.photos} photo{bilan.photos > 1 ? 's' : ''} · {bilan.lus} prix lus · {bilan.controles} vérifiés au kilo
            </div>
            <Bouton plein={false} couleur={T.texteDoux} onClick={onFermer}>Terminer</Bouton>
          </>
        )}
      </div>
    </div>
  );
}
