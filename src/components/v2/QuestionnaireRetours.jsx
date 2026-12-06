// Chantier 249 — fenêtre « Ton avis » montrée une fois après un ticket.
// Un seul écran : 5 questions à toucher + une phrase libre, « Envoyer » et
// « Non merci » toujours visibles. Présentation seulement : l'envoi est fait
// par l'appelant (onEnvoyer renvoie true si c'est parti).
import { useState } from 'react';
import { T } from './theme';
import { QUESTIONS, QUESTION_LIBRE, aQuelqueChoseAEnvoyer } from '../../lib/questionnaireRetours';
import { useFermerParRetour } from '../../lib/retourFeuilles';

export default function QuestionnaireRetours({ onEnvoyer, onNonMerci }) {
  useFermerParRetour(onNonMerci);
  const [reponses, setReponses] = useState({});
  const [phrase, setPhrase] = useState('');
  const [etat, setEtat] = useState('saisie'); // 'saisie' | 'envoi' | 'merci' | 'erreur'
  const pret = aQuelqueChoseAEnvoyer(reponses, phrase);

  const envoyer = async () => {
    if (!pret || etat === 'envoi') return;
    setEtat('envoi');
    const ok = await onEnvoyer?.(reponses, phrase).catch(() => false);
    setEtat(ok ? 'merci' : 'erreur');
  };

  return (
    <div role="dialog" aria-label="Ton avis sur PrixMalin" style={{ position: 'fixed', inset: 0, zIndex: 650, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div style={{ background: T.fond, width: '100%', maxWidth: 430, maxHeight: '92vh', overflowY: 'auto', WebkitOverflowScrolling: 'touch', borderRadius: '20px 20px 0 0', padding: '18px 16px calc(16px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box' }}>
        {etat === 'merci' ? (
          <div style={{ textAlign: 'center', padding: '20px 6px 6px' }}>
            <div style={{ fontSize: 44, marginBottom: 8 }}>🙏</div>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 19, color: T.texte, marginBottom: 6 }}>Merci, c'est envoyé !</div>
            <div style={{ fontFamily: T.police, fontSize: 14, color: T.texteDoux, lineHeight: 1.45, marginBottom: 18 }}>Ton avis va directement à l'équipe PrixMalin. Il nous aide vraiment à améliorer l'appli.</div>
            <button onClick={onNonMerci} style={{ width: '100%', padding: 14, border: 'none', borderRadius: 14, background: T.rouge, color: '#fff', fontFamily: T.police, fontWeight: 900, fontSize: 15.5, cursor: 'pointer' }}>Fermer</button>
          </div>
        ) : (
          <>
            <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 20, color: T.texte }}>💬 Ton avis compte !</div>
            <div style={{ fontFamily: T.police, fontSize: 14, color: T.texteDoux, lineHeight: 1.45, margin: '4px 0 14px' }}>
              Tu fais partie des premiers à utiliser PrixMalin. 1 minute, un appui par question : réponds seulement à ce que tu veux.
            </div>
            {QUESTIONS.map((q, i) => (
              <div key={q.id} style={{ background: T.carte, borderRadius: 16, boxShadow: T.ombre, padding: '12px 12px 6px', marginBottom: 10 }}>
                <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 14.5, color: T.texte, marginBottom: 8 }}>{i + 1}. {q.texte}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  {q.choix.map((c, j) => {
                    const choisi = reponses[q.id] === j;
                    return (
                      <button key={c} aria-pressed={choisi}
                        onClick={() => setReponses(r => { const n = { ...r }; if (choisi) delete n[q.id]; else n[q.id] = j; return n; })}
                        style={{ border: `1.5px solid ${choisi ? T.rouge : T.trait}`, background: choisi ? T.rougePale : '#fff', color: choisi ? T.rouge : T.texte, borderRadius: 99, padding: '8px 12px', fontFamily: T.police, fontWeight: 800, fontSize: 13.5, cursor: 'pointer' }}>
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div style={{ background: T.carte, borderRadius: 16, boxShadow: T.ombre, padding: 12, marginBottom: 4 }}>
              <div style={{ fontFamily: T.police, fontWeight: 900, fontSize: 14.5, color: T.texte, marginBottom: 8 }}>{QUESTIONS.length + 1}. {QUESTION_LIBRE}</div>
              <textarea value={phrase} onChange={e => setPhrase(e.target.value)} rows={3} maxLength={1000} placeholder="Facultatif"
                style={{ width: '100%', boxSizing: 'border-box', border: `1.5px solid ${T.trait}`, borderRadius: 12, padding: 10, fontFamily: T.police, fontSize: 16, color: T.texte, resize: 'vertical' }} />
            </div>
            <div style={{ position: 'sticky', bottom: 'calc(-16px - env(safe-area-inset-bottom, 0px))', background: T.fond, margin: '0 -16px', padding: '10px 16px calc(16px + env(safe-area-inset-bottom, 0px))', borderTop: `1px solid ${T.trait}` }}>
            {etat === 'erreur' && (
              <div style={{ fontFamily: T.police, fontSize: 13.5, fontWeight: 800, color: T.rouge, marginBottom: 10 }}>L'envoi n'a pas marché. Vérifie ta connexion et réessaie.</div>
            )}
            <button onClick={envoyer} disabled={!pret || etat === 'envoi'}
              style={{ width: '100%', padding: 14, border: 'none', borderRadius: 14, background: pret ? T.rouge : '#D6D8DC', color: '#fff', fontFamily: T.police, fontWeight: 900, fontSize: 15.5, cursor: pret ? 'pointer' : 'default', marginBottom: 8 }}>
              {etat === 'envoi' ? 'Envoi…' : 'Envoyer mon avis'}
            </button>
            <button onClick={onNonMerci} style={{ width: '100%', padding: 12, border: `1.5px solid ${T.trait}`, borderRadius: 14, background: '#fff', color: T.texteDoux, fontFamily: T.police, fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
              Non merci
            </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
