// Chantier 261 (07/12/2026) — ESSAI « étiquettes de rayon », réservé à
// François. Pendant les courses : une photo d'un rayon -> réponse en quelques
// secondes (prix lus, ou « trop loin / flou / reflet » pour la reprendre sur
// place). RIEN n'est ajouté aux prix de l'app : les lectures vont dans la
// table d'essai, pour mesurer si c'est fiable.
//
// deps : lire({ images, magasinId, mesures }) -> lecture (fonction en ligne
//        lire-etiquettes-rayon). preparer(fichier) -> { images, mesures }
//        (remplaçable sur le banc d'essai).
// Chantier 267 — deps.file (file d'attente locale) et deps.viderFile() : sans
// réseau, la photo est mise de côté et lue plus tard ; on n'attend jamais plus
// d'une minute, et on peut passer à la photo suivante sans attendre.
import { useEffect, useRef, useState } from 'react';
import { T } from './v2/theme';
import {
  problemeLocal,
  titreResultat, conseilResultat, euros, prixUnite, bilanSeance, MESSAGES_VERDICT,
} from '../lib/etiquettesRayon';
import { avecDelai } from '../lib/fileEtiquettes';
import { preparerSource, chargerImage } from '../lib/preparerPhotoEtiquettes';
import { bilanRapprochement, messageRapprochement, LIBELLES_STATUT } from '../lib/rapprochementEtiquettes';

// Photo -> parties JPEG (base64) + mesures de netteté et de lumière.
async function preparerPhoto(fichier) {
  const img = await chargerImage(fichier);
  return preparerSource(img, img.naturalWidth, img.naturalHeight);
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

const COULEURS_STATUT = { pret: T.vert, a_ranger: '#9A5B00', trop_loin: T.texteLeger, ecarte: '#B3261E' };

// Chantier 269 (lot 1, à blanc) — `r` : ce que deviendrait cette étiquette.
function LigneEtiquette({ e, r = null }) {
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
        {r && (
          <div style={{ fontFamily: T.police, fontSize: 12, fontWeight: 800, color: COULEURS_STATUT[r.statut] || T.texteDoux, marginTop: 2 }}>
            {r.statut === 'pret' ? '✓ ' : ''}{LIBELLES_STATUT[r.statut]}{r.nom ? ` → ${r.nom}` : ''} <span style={{ fontWeight: 600, color: T.texteLeger }}>({r.motif})</span>
          </div>
        )}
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
// Chantier 272 — `onRafale` : ouvre le mode rafale (appareil qui reste ouvert).
export default function EssaiEtiquettesSheet({ magasin = null, article = null, deps, onLu = null, onRafale = null, onFermer }) {
  const [etape, setEtape] = useState('accueil'); // accueil | alerte | lecture | resultat | attente | erreur
  const [enAttente, setEnAttente] = useState(0);  // photos gardées sur le téléphone, pas encore lues
  const [luesEnFond, setLuesEnFond] = useState(0); // lues pendant qu'on prenait la suivante
  const [vidage, setVidage] = useState(false);
  const jeton = useRef(0);                         // la lecture qu'on est en train de regarder
  const monte = useRef(true);
  useEffect(() => { monte.current = true; return () => { monte.current = false; }; }, []);
  const recompter = async () => { try { const n = await deps.file?.compter(); if (monte.current && n != null) setEnAttente(n); return n ?? 0; } catch { return null; /* compteur seulement */ } };
  useEffect(() => { recompter(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [prepa, setPrepa] = useState(null);
  const [lecture, setLecture] = useState(null);
  const [alerte, setAlerte] = useState(null);
  const [resultats, setResultats] = useState([]);
  // Chantier 269 (lot 1) — « voici ce qui serait enregistré » : null = pas calculé.
  const [rappro, setRappro] = useState(null);
  const refFichier = useRef(null);
  const refPellicule = useRef(null);
  const refPlusieurs = useRef(null);

  const prendrePhoto = () => refFichier.current?.click();
  // Chantier 267 — une photo déjà prise avec l'appareil du téléphone (quand
  // l'app était bloquée sans réseau) peut être lue après coup.
  const choisirPhoto = () => refPellicule.current?.click();

  // Met la photo de côté sur le téléphone ; false si même ça échoue.
  async function mettreDeCote(args) {
    if (!deps.file) return false;
    try { await deps.file.ajouter(args); await recompter(); return true; } catch { return false; }
  }

  async function envoyer(p) {
    // L'article des courses voyage avec les mesures (rangées telles quelles
    // dans la table d'essai) : il dira de quel produit est l'étiquette.
    const contexte = article ? { article: { cle: article.cle ?? null, produit_id: article.produit_id ?? null, variante_produit_id: article.variante_produit_id ?? null, nom: article.nom_affiche ?? null } } : {};
    const args = { images: p.images, magasinId: magasin?.magasin_id ?? null, mesures: { ...p.mesures, ...contexte } };
    const articleVise = article;

    // Le téléphone dit lui-même qu'il n'a pas de réseau : inutile d'attendre.
    if (deps.file && typeof navigator !== 'undefined' && navigator.onLine === false) {
      setEtape((await mettreDeCote(args)) ? 'attente' : 'erreur');
      return;
    }

    const moi = ++jeton.current;
    const auPremierPlan = () => monte.current && jeton.current === moi;
    setEtape('lecture');
    try {
      const lu = await avecDelai(deps.lire(args));
      if (lu?.error) throw new Error(lu.error);
      onLu?.(articleVise);
      if (!monte.current) return;
      setResultats(r => [...r, lu]);
      if (auPremierPlan()) {
        setRappro(null); setLecture(lu); setEtape('resultat');
        // À blanc : lecture seule en base, jamais bloquant, rien n'est écrit.
        if (deps.rapprocher && lu?.etiquettes?.length) {
          deps.rapprocher(lu.etiquettes, args.magasinId).then(l => { if (auPremierPlan() && Array.isArray(l)) setRappro(l); }).catch(() => {});
        }
      }
      else setLuesEnFond(n => n + 1);
    } catch {
      const garde = await mettreDeCote(args);
      if (auPremierPlan()) setEtape(garde ? 'attente' : 'erreur');
    }
  }

  // « Ne pas attendre » : la lecture continue toute seule, on passe à la suite.
  const nePasAttendre = () => { jeton.current += 1; setLecture(null); setEtape('accueil'); };

  // Chantier 273 — plusieurs photos déjà prises (appareil normal du téléphone) :
  // gardées entières dans la file, puis lues finement l'une après l'autre.
  async function photosChoisies(ev) {
    const fichiers = [...(ev.target.files || [])];
    ev.target.value = '';
    if (!fichiers.length || !deps.file) return;
    const base = Date.now();
    try {
      for (let i = 0; i < fichiers.length; i++) {
        await deps.file.ajouter({ photo: fichiers[i], magasinId: magasin?.magasin_id ?? null, mesures: { source: 'pellicule' } }, base + i, { differee: true });
      }
    } catch { /* le compteur dira combien sont gardées */ }
    await recompter();
    lireMaintenant();
  }

  async function lireMaintenant() {
    if (!deps.viderFile || vidage) return;
    setVidage(true);
    let bilan = null;
    const suivi = setInterval(recompter, 4000); // le compteur descend pendant la lecture
    try { bilan = await deps.viderFile(); } catch { /* le compteur dira ce qui reste */ }
    clearInterval(suivi);
    const reste = await recompter();
    if (!monte.current) return;
    if (bilan?.lues > 0) setLuesEnFond(n => n + bilan.lues);
    // Tout est lu : le message « mise de côté » n'a plus lieu d'être.
    if (reste === 0) setEtape(e => (e === 'attente' ? 'accueil' : e));
    setVidage(false);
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
        <input ref={refPellicule} type="file" accept="image/*" onChange={photoChoisie} style={{ display: 'none' }} />
        <input ref={refPlusieurs} type="file" accept="image/*" multiple onChange={photosChoisies} style={{ display: 'none' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 19, color: T.texte }}>🏷️ Essai étiquettes</div>
          <button onClick={onFermer} aria-label="Fermer" style={{ border: 'none', background: T.trait, color: T.texteDoux, width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', fontSize: 16 }}>✕</button>
        </div>
        <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux, margin: '4px 0 12px' }}>
          Réservé à toi · rien n'est ajouté aux prix de l'app.{' '}
          {magasin?.nom ? <>Magasin : <b>{magasin.nom}</b>.</> : 'Pas de courses en cours : le magasin ne sera pas noté.'}
        </div>

        {(enAttente > 0 || luesEnFond > 0) && (
          <div style={{ background: T.jaunePale, borderRadius: T.rayon, padding: '10px 12px', marginBottom: 12, fontFamily: T.police, fontSize: 13, color: T.texte }}>
            {enAttente > 0 && <div><b>📥 {enAttente} photo{enAttente > 1 ? 's' : ''} gardée{enAttente > 1 ? 's' : ''} sur ton téléphone</b>, pas encore lue{enAttente > 1 ? 's' : ''}.</div>}
            {luesEnFond > 0 && <div>✓ {luesEnFond} photo{luesEnFond > 1 ? 's' : ''} lue{luesEnFond > 1 ? 's' : ''} pendant que tu continuais.</div>}
            {enAttente > 0 && deps.viderFile && (
              <button onClick={lireMaintenant} disabled={vidage} style={{ marginTop: 6, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: T.police, fontWeight: 900, fontSize: 13, color: T.rouge, textDecoration: 'underline' }}>
                {vidage ? 'Lecture en détail en cours (environ 30 secondes par photo)… garde l\'app ouverte' : '↻ Les lire maintenant'}
              </button>
            )}
          </div>
        )}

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
            {onRafale && !article && <Bouton onClick={onRafale}>📸 Rafale — plusieurs photos d'affilée</Bouton>}
            <Bouton plein={!(onRafale && !article)} onClick={prendrePhoto}>📷 Prendre une photo{onRafale && !article ? ' et la lire tout de suite' : ''}</Bouton>
            <Bouton plein={false} couleur={T.texteDoux} onClick={choisirPhoto}>🖼️ Choisir une photo déjà prise</Bouton>
            {deps.file && deps.viderFile && !article && <Bouton plein={false} couleur={T.texteDoux} onClick={() => refPlusieurs.current?.click()}>🗂️ Lire en détail plusieurs photos déjà prises</Bouton>}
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
            <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux }}>Une vingtaine de secondes</div>
            <Bouton plein={false} onClick={nePasAttendre}>📷 Ne pas attendre — photo suivante</Bouton>
            <div style={{ fontFamily: T.police, fontSize: 12, color: T.texteDoux, marginTop: 8 }}>La lecture continue toute seule. Sans réseau, la photo est gardée et lue plus tard.</div>
          </div>
        )}

        {etape === 'attente' && (
          <>
            <div style={{ background: T.jaunePale, borderRadius: T.rayon, padding: 14, fontFamily: T.police, fontSize: 14.5, color: T.texte }}>
              <b>📥 Photo mise de côté</b><br />Pas de réseau pour l'instant. Elle est gardée sur ton téléphone et sera lue toute seule dès qu'il revient. Tu peux continuer.
            </div>
            <Bouton onClick={prendrePhoto}>📷 Photo suivante</Bouton>
            <Bouton plein={false} couleur={T.texteDoux} onClick={onFermer}>Terminer</Bouton>
          </>
        )}

        {etape === 'erreur' && (
          <>
            <div style={{ background: T.rougePale, borderRadius: T.rayon, padding: 14, fontFamily: T.police, fontSize: 14.5, color: T.texte }}>
              <b>Lecture impossible</b><br />Le réseau du magasin est peut-être faible, et la photo n'a pas pu être mise de côté. Réessaie dans un instant.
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
            {rappro && (
              <div style={{ background: T.carte, borderRadius: T.rayon, boxShadow: T.ombre, padding: 14, marginTop: 12 }}>
                <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 13, color: T.texteDoux, textTransform: 'uppercase', letterSpacing: 0.4 }}>Essai à blanc — rien n'est enregistré</div>
                <div style={{ fontFamily: T.police, fontWeight: 800, fontSize: 15, color: T.texte, marginTop: 4 }}>{messageRapprochement(bilanRapprochement(rappro))}</div>
                {!magasin?.magasin_id && <div style={{ fontFamily: T.police, fontSize: 12, color: T.texteDoux, marginTop: 4 }}>Magasin inconnu : démarre tes courses avant la photo pour que l'app reconnaisse ce qu'elle a déjà vu dans l'enseigne.</div>}
              </div>
            )}
            <Bouton onClick={prendrePhoto}>📷 Photo suivante</Bouton>
            {lecture.etiquettes?.length > 0 && (
              <div style={{ background: T.carte, borderRadius: T.rayon, boxShadow: T.ombre, padding: '2px 14px', marginTop: 12 }}>
                {lecture.etiquettes.map((e, i) => <LigneEtiquette key={i} e={e} r={rappro?.[i] ?? null} />)}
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
