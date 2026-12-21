// Chantier 307/308/309 — carte d'un paquet DÉJÀ ACHETÉ (marque d'abord, puis
// produit, format, magasin, date, prix payé), avec sa photo. La même carte sert
// dans « Ma liste » (sous un besoin noté) et dans la recherche du catalogue :
// quel que soit le chemin, on retrouve ses habitudes en premier.
import { T } from './theme';
import { libelleDernierAchat } from '../../lib/achatsDetail';

export default function CarteAchat({ achat: a, photo = null, onClick, mention = null, libelleAccessible = null }) {
  const detail = [a.format, libelleDernierAchat(a)].filter(Boolean).join(' · ');
  return (
    <button onClick={onClick} disabled={!onClick} aria-label={libelleAccessible || `Reprendre ${[a.marque, a.produit_nom, a.format].filter(Boolean).join(' ')}`} style={{
      width: '100%', textAlign: 'left', border: `1px solid ${mention ? T.vert : T.trait}`, background: mention ? '#F1FAF4' : '#fff', borderRadius: 12, padding: '8px 10px', cursor: onClick ? 'pointer' : 'default', minHeight: 44,
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      {photo && <span aria-hidden="true" style={{ display: 'block', width: 48, height: 48, flexShrink: 0 }}>{photo}</span>}
      <span style={{ display: 'block', flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: T.police, fontWeight: 800, fontSize: 13, color: T.texte, lineHeight: 1.25 }}>
          {a.marque ? <span style={{ color: T.bleu }}>{a.marque} · </span> : null}{a.produit_nom}
        </span>
        {detail && <span style={{ display: 'block', fontFamily: T.police, fontSize: 12, color: T.texteLeger, marginTop: 2 }}>{detail}{a.nb > 1 ? ` · acheté ${a.nb} fois` : ''}</span>}
        {mention && <span style={{ display: 'block', fontFamily: T.police, fontWeight: 800, fontSize: 11.5, color: T.vert, marginTop: 2 }}>{mention}</span>}
      </span>
    </button>
  );
}
