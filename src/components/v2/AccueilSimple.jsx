// Chantier 123 — nouvel accueil. Chantier 150 — rangé en trois zones, une
// seule porte par geste :
//   1. le catalogue (bandeau rouge : chercher, ou parcourir les rayons) ;
//   2. ma liste (un aperçu, un seul gros bouton) ;
//   3. ce qui me concerne (seulement s'il y a du nouveau), puis la communauté.
// « Scanner » vit dans le bouton rouge du bas, « Dicter » à côté de la
// recherche du catalogue, « Mes économies » dans l'espace « Moi ».
// L'écran ne décide rien : ce qu'il montre vient de lib/accueilCore.js.
//
// Chantier 160 (20/11) — en haut, trois gestes visibles : « Rechercher un
// produit », « Parcourir les rayons », « Dicter mes courses » (comptes qui ont
// le micro). Des courses en cours passent AVANT ces gestes (« Reprendre mes
// courses »). « Comparer » a quitté cette carte (il est dans la barre du bas,
// comme « Scanner »). Carte « Économies estimées » avec la référence du calcul.
import { useState } from 'react';
import { T } from './theme';
import { IconeLoupe, IconeChevron, IconeMicro } from './Icones';
import DefiCommunaute from './DefiCommunaute';
import { alertesBaisse, lignesAlerteBaisse, titreAlerteBaisse } from '../../lib/evolutionPrixCore';
import {
  apercuListe, actionPrincipale, montrerModeDemploi, carteEconomies,
  ACTION_COMMENCER_LISTE,
} from '../../lib/accueilCore';

const euros = (n) => `${Number(n).toFixed(2).replace('.', ',')} €`;

function Carte({ children, style, onClick }) {
  return (
    <div onClick={onClick} style={{ background: T.carte, borderRadius: T.rayon, boxShadow: T.ombre, padding: 16, cursor: onClick ? 'pointer' : 'default', ...style }}>
      {children}
    </div>
  );
}

function Bouton({ children, onClick, plein = true, couleur = T.rouge, style }) {
  return (
    <button onClick={onClick} style={{
      border: plein ? 'none' : `1.5px solid ${T.trait}`, background: plein ? couleur : '#fff', color: plein ? '#fff' : T.texte,
      borderRadius: 14, padding: '13px 16px', fontFamily: T.police, fontWeight: 900, fontSize: 15, cursor: 'pointer',
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', boxSizing: 'border-box', ...style,
    }}>{children}</button>
  );
}

// Bandeau « quelque chose t'attend » : une ligne, une action.
function Rappel({ pastille, titre, detail, action, onAction, onFermer, libelleFermer }) {
  return (
    <Carte style={{ padding: 14, borderLeft: `4px solid ${T.jaune}` }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <span style={{ width: 38, height: 38, borderRadius: 12, background: T.jaunePale, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, flexShrink: 0 }}>{pastille}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 14, color: T.texte }}>{titre}</div>
          {detail && <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux, marginTop: 2 }}>{detail}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button onClick={onAction} style={{ border: 'none', background: T.texte, color: '#fff', borderRadius: 10, padding: '8px 14px', fontFamily: T.police, fontWeight: 900, fontSize: 13, cursor: 'pointer' }}>{action}</button>
            {onFermer && (
              <button onClick={onFermer} style={{ border: 'none', background: 'none', color: T.texteLeger, padding: '8px 6px', fontFamily: T.police, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>{libelleFermer}</button>
            )}
          </div>
        </div>
      </div>
    </Carte>
  );
}

function Confirmation({ titre, detail, libelle, onConfirmer, onAnnuler, libelleRetour = 'Annuler' }) {
  return (
    <div onClick={onAnnuler} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 24 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 18, padding: 20, maxWidth: 320, width: '100%' }}>
        <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 16, color: T.texte, marginBottom: 6 }}>{titre}</div>
        <div style={{ fontFamily: T.police, fontSize: 13.5, color: T.texteDoux, marginBottom: 16 }}>{detail}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Bouton onClick={onConfirmer} style={{ flex: 1 }}>{libelle}</Bouton>
          <Bouton onClick={onAnnuler} plein={false} style={{ flex: 1 }}>{libelleRetour}</Bouton>
        </div>
      </div>
    </div>
  );
}

const ETAPES = [
  { n: 1, titre: 'Fais ta liste', detail: 'Cherche tes produits ou parcours les rayons.' },
  { n: 2, titre: 'Compare', detail: 'La communauté te dit dans quel magasin ta liste coûte le moins cher.' },
  { n: 3, titre: 'Scanne ton ticket', detail: 'Tes prix mettent la comparaison à jour, pour toi et pour les autres.' },
];

export default function AccueilSimple({
  pseudo, items = [], archives = [], setTab, onScanner,
  scanEnCours = null, onReprendreScan, onAbandonnerScan,
  ticketAScanner = null, onOuvrirTicket = null, onEcarterTicket = null,
  sessionCourses = null, progressionCourses = null, joursCourses = 0, onReprendreCourses, onAbandonnerCourses,
  contributionVisible = false, onContribuer,
  communaute = null, evolutionPrix = null, onDicter = null,
  onRechercher = null, onRayons = null, onEconomies = null, margeDroite = false,
  onScannerCodeBarres = null,
}) {
  const rechercher = onRechercher || (() => setTab('catalog'));
  const rayons = onRayons || (() => setTab('catalog'));
  const economies = carteEconomies(archives);
  const [confirme, setConfirme] = useState(null); // 'scan' | 'courses' | null
  const liste = apercuListe(items);
  const action = actionPrincipale({ items, sessionCourses });
  const prenom = (pseudo || '').trim();
  // Seulement mes habitudes : un produit acheté au moins deux fois.
  const enBaisse = alertesBaisse(evolutionPrix);

  return (
    <div style={{ background: T.fond, minHeight: '100vh', padding: '0 0 110px' }}>

      {/* En-tête : qui, et la recherche — le premier geste d'une app de courses */}
      <div style={{ background: T.rouge, padding: '18px 18px 22px', borderRadius: '0 0 24px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 24, color: '#fff', letterSpacing: '-0.5px' }}>
            Prix<span style={{ color: T.jaune }}>Malin</span>
          </div>
          <div style={{ fontFamily: T.police, fontWeight: 700, fontSize: 13, color: 'rgba(255,255,255,0.85)', paddingRight: margeDroite ? 40 : 0 }}>
            {prenom ? `Bonjour ${prenom}` : 'Bonjour'}
          </div>
        </div>
        {/* Des courses en cours : leur reprise passe avant tout le reste. */}
        {sessionCourses && progressionCourses && (
          <div style={{ background: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, boxShadow: '0 4px 14px rgba(0,0,0,0.12)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 40, height: 40, borderRadius: 12, background: T.jaunePale, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>🛒</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 15, color: T.texte }}>
                  Mes courses{sessionCourses.magasin?.nom ? ` chez ${sessionCourses.magasin.nom}` : ''}
                </div>
                <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux, marginTop: 1 }}>
                  {`${progressionCourses.pris} article${progressionCourses.pris > 1 ? 's' : ''} sur ${progressionCourses.total} dans le caddie${joursCourses >= 2 ? ` · commencées il y a ${joursCourses} jours` : ''}`}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <Bouton onClick={onReprendreCourses} style={{ flex: 1, padding: '12px 14px' }}>Reprendre mes courses</Bouton>
              <button onClick={() => setConfirme('courses')} style={{ border: 'none', background: 'none', color: T.texteLeger, padding: '8px 6px', fontFamily: T.police, fontWeight: 800, fontSize: 13, cursor: 'pointer', flexShrink: 0 }}>Annuler</button>
            </div>
          </div>
        )}
        {/* Chantier 164 — à droite de la recherche : retrouver un produit
            en scannant son code-barres. */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={rechercher} aria-label="Rechercher un produit" style={{
            flex: 1, minWidth: 0, border: 'none', background: '#fff', borderRadius: 14, padding: '13px 14px', cursor: 'pointer', boxSizing: 'border-box',
            display: 'flex', alignItems: 'center', gap: 10, color: T.texteLeger, boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
          }}>
            <IconeLoupe width={20} height={20} style={{ flexShrink: 0 }} />
            <span style={{ fontFamily: T.police, fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Rechercher un produit…</span>
          </button>
          {onScannerCodeBarres && (
            <button onClick={onScannerCodeBarres} aria-label="Scanner un code-barres" style={{
              flexShrink: 0, width: 50, border: 'none', background: '#fff', borderRadius: 14, cursor: 'pointer', color: T.texte,
              display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                <path d="M7 8v8M10 8v8M13 8v8M16 8v8" />
              </svg>
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button onClick={rayons} style={{
            flex: 1, minWidth: 0, border: 'none', background: T.jaune, color: T.texte, borderRadius: 14, padding: '12px 10px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: T.police, fontWeight: 900, fontSize: 14, boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
          }}>
            <span aria-hidden="true" style={{ fontSize: 16 }}>🛒</span> Parcourir les rayons
          </button>
          {onDicter && (
            <button onClick={onDicter} style={{
              flex: 1, minWidth: 0, border: 'none', background: '#fff', color: T.rouge, borderRadius: 14, padding: '12px 10px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: T.police, fontWeight: 900, fontSize: 14, boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
            }}>
              <IconeMicro width={19} height={19} /> Dicter mes courses
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* Ce qui attend l'utilisateur, s'il y a quelque chose */}
        {onOuvrirTicket && ticketAScanner && (
          <Rappel pastille="🧾" titre={ticketAScanner.titre} detail={ticketAScanner.sousTitre} action="Compléter" onAction={onOuvrirTicket}
            onFermer={onEcarterTicket} libelleFermer="Je ne les ai plus" />
        )}
        {scanEnCours && (
          <Rappel
            pastille="📷" titre="Un ticket n'est pas terminé"
            detail={[scanEnCours.etape ? `Étape : ${scanEnCours.etape}` : null, scanEnCours.date ? `commencé le ${scanEnCours.date}` : null].filter(Boolean).join(' · ')}
            action="Reprendre" onAction={onReprendreScan}
            onFermer={() => setConfirme('scan')} libelleFermer="Abandonner"
          />
        )}

        {/* Chantier 145 — un produit que tu achètes vient d'être relevé en baisse. */}
        {enBaisse.length > 0 && (
          <Carte onClick={() => setTab('evolution')} style={{ display: 'flex', alignItems: 'center', gap: 14, background: T.vertPale, boxShadow: 'none', border: `1px solid ${T.vert}` }}>
            <span style={{ width: 42, height: 42, borderRadius: 13, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, flexShrink: 0 }}>📉</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 15, color: T.vert }}>
                {titreAlerteBaisse(enBaisse)}
                {enBaisse.some(p => p.exemple) && <span style={{ marginLeft: 8, background: T.jaune, color: T.texte, borderRadius: 6, padding: '1px 7px', fontSize: 10.5, fontWeight: 900, verticalAlign: 'middle' }}>EXEMPLE</span>}
              </div>
              {/* Chantier 297 — où et quand, sur deux lignes entières (plus de texte coupé). */}
              {lignesAlerteBaisse(enBaisse[0]).map((ligne, i) => (
                <div key={i} style={{ fontFamily: T.police, fontSize: 12.5, color: i === 0 ? T.texte : T.texteDoux, fontWeight: i === 0 ? 800 : 400, marginTop: 2, lineHeight: 1.35 }}>
                  {i === 0 && enBaisse.length > 1 ? `${enBaisse[0].produit} : ${ligne}` : ligne}
                </div>
              ))}
            </div>
            <IconeChevron width={20} height={20} style={{ color: T.vert, flexShrink: 0 }} />
          </Carte>
        )}

        {/* Ma liste — le cœur de l'accueil : un aperçu, un seul gros bouton */}
        <Carte>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: liste.total > 0 ? 10 : 6 }}>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 18, color: T.texte }}>Ma liste</div>
            {liste.total > 0 && (
              <button onClick={() => setTab('list')} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 2, color: T.rouge, fontFamily: T.police, fontWeight: 800, fontSize: 13 }}>
                Voir tout <IconeChevron width={16} height={16} />
              </button>
            )}
          </div>

          {action === ACTION_COMMENCER_LISTE ? (
            <>
              <div style={{ fontFamily: T.police, fontSize: 14, color: T.texteDoux, marginBottom: 14 }}>
                {liste.total > 0
                  ? 'Tout est coché. Ajoute ce qu\'il te manque pour la prochaine fois.'
                  : 'Ajoute ce qu\'il te faut : la communauté te dira où ta liste coûte le moins cher.'}
              </div>
              <Bouton onClick={() => setTab('catalog')}>Ajouter des produits</Bouton>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                {liste.apercu.map((nom, i) => (
                  <span key={`${nom}-${i}`} style={{ background: T.fond, border: `1px solid ${T.trait}`, borderRadius: 99, padding: '6px 12px', fontFamily: T.police, fontWeight: 700, fontSize: 13, color: T.texte, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nom}</span>
                ))}
                {liste.reste > 0 && (
                  <span style={{ borderRadius: 99, padding: '6px 10px', fontFamily: T.police, fontWeight: 800, fontSize: 13, color: T.texteLeger }}>+ {liste.reste} autre{liste.reste > 1 ? 's' : ''}</span>
                )}
                <button onClick={() => setTab('catalog')} style={{ border: `1.5px dashed ${T.rouge}`, background: 'none', color: T.rouge, borderRadius: 99, padding: '5px 12px', fontFamily: T.police, fontWeight: 900, fontSize: 13, cursor: 'pointer' }}>+ Ajouter</button>
              </div>
              <Bouton onClick={() => setTab('list')} plein={false}>Ouvrir ma liste</Bouton>
            </>
          )}
        </Carte>

        {/* Chantier 160 — « Économies estimées » : la référence du calcul est dite. */}
        <Carte onClick={economies.etat === 'vide' ? () => setTab(liste.aAcheter > 0 ? 'compare' : 'list') : (onEconomies || (() => setTab('economies')))}
          style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, background: economies.etat === 'vide' ? T.carte : T.vertPale, boxShadow: economies.etat === 'vide' ? T.ombre : 'none' }}>
          <span style={{ width: 42, height: 42, borderRadius: 13, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, flexShrink: 0 }}>💶</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 15, color: economies.etat === 'vide' ? T.texte : T.vert }}>
              {economies.etat === 'vide' ? 'Économies estimées'
                : economies.sansGain ? `Tes ${economies.nbTickets} ticket${economies.nbTickets > 1 ? 's' : ''} scanné${economies.nbTickets > 1 ? 's' : ''}`
                : `Économies estimées : ${euros(economies.montant)}`}
            </div>
            {economies.etat === 'tickets' && !economies.sansGain && (
              <div style={{ fontFamily: T.police, fontWeight: 800, fontSize: 12, color: T.texteDoux, marginTop: 1 }}>
                Sur {economies.nbTickets} ticket{economies.nbTickets > 1 ? 's' : ''} scanné{economies.nbTickets > 1 ? 's' : ''}
              </div>
            )}
            <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux, marginTop: 2 }}>{economies.phrase}</div>
          </div>
          <IconeChevron width={20} height={20} style={{ color: economies.etat === 'vide' ? T.texteLeger : T.vert, flexShrink: 0 }} />
        </Carte>

        {/* Chantier 139 — le défi de la communauté (pilier communautaire). */}
        <DefiCommunaute stats={communaute} onScanner={onScanner} />

        {/* Mode d'emploi : pour un nouveau seulement */}
        {montrerModeDemploi({ archives, items }) && (
          <Carte style={{ boxShadow: 'none', border: `1px solid ${T.trait}` }}>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 15, color: T.texte, marginBottom: 12 }}>Comment ça marche</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {ETAPES.map(e => (
                <div key={e.n} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <span style={{ width: 26, height: 26, borderRadius: '50%', background: T.jaune, color: T.texte, fontFamily: T.police, fontWeight: 900, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{e.n}</span>
                  <div>
                    <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 14, color: T.texte }}>{e.titre}</div>
                    <div style={{ fontFamily: T.police, fontSize: 12.5, color: T.texteDoux, marginTop: 1 }}>{e.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </Carte>
        )}

        {/* Contribution codes-barres : discrète, en bas */}
        {contributionVisible && (
          <button onClick={onContribuer} style={{ border: `1px dashed ${T.trait}`, background: 'none', borderRadius: 14, padding: '12px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
            <span style={{ fontSize: 18 }}>🏷️</span>
            <span style={{ flex: 1, fontFamily: T.police, fontSize: 13, color: T.texteDoux }}>
              <strong style={{ color: T.texte }}>Aide à compléter la base</strong> — scanne le code-barres d'un produit du placard.
            </span>
            <IconeChevron width={18} height={18} style={{ color: T.texteLeger }} />
          </button>
        )}
      </div>

      {confirme === 'courses' && (
        <Confirmation
          titre="Annuler ces courses ?"
          detail={`Tes ${progressionCourses?.total ?? 0} article${(progressionCourses?.total ?? 0) > 1 ? 's' : ''} retourne${(progressionCourses?.total ?? 0) > 1 ? 'nt' : ''} dans Ma liste, même ceux déjà cochés. Rien n'est perdu.`}
          libelle="Oui, annuler"
          libelleRetour="Garder"
          onConfirmer={() => { onAbandonnerCourses?.(); setConfirme(null); }}
          onAnnuler={() => setConfirme(null)}
        />
      )}
      {confirme === 'scan' && (
        <Confirmation
          titre="Abandonner ce ticket ?"
          detail="Le ticket scanné et tes corrections seront perdus."
          libelle="Abandonner"
          onConfirmer={() => { onAbandonnerScan?.(); setConfirme(null); }}
          onAnnuler={() => setConfirme(null)}
        />
      )}
    </div>
  );
}
