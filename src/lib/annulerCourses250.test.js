import { describe, it, expect } from 'vitest';
import { lignesARemettreDansListe, coursesARefermer, derniereActiviteCourses } from './sessionCoursesCore';

const art = (cle, extra = {}) => ({ cle, type: 'caddie', produit_id: 'p' + cle, variante_liste: null, nom_reference: 'Art ' + cle, quantite: 1, etat: 'a_prendre', ...extra });

describe('chantier 250 — annuler mes courses', () => {
  it('cas de François (03/12) : Ma liste vide, 7 articles → les 7 reviennent, cochés compris', () => {
    const session = { statut: 'active', articles: [1, 2, 3, 4, 5, 6, 7].map(i => art(String(i), i === 2 ? { etat: 'au_caddie', quantite: 2 } : {})) };
    const lignes = lignesARemettreDansListe(session, []);
    expect(lignes).toHaveLength(7);
    expect(lignes[1]).toMatchObject({ produit_id: 'p2', quantite: 2, texte_libre: null, statut: 'a_acheter', nom_secours: 'Art 2' });
  });
  it('format choisi dans la liste gardé ; article libre → texte', () => {
    const session = { articles: [art('1', { variante_liste: 'v9' }), { cle: '2', type: 'caddie', produit_id: null, nom_reference: 'Bougies', quantite: 1 }] };
    const [a, b] = lignesARemettreDansListe(session, []);
    expect(a).toMatchObject({ produit_id: 'p1', variante_produit_id: 'v9' });
    expect(b).toMatchObject({ produit_id: null, variante_produit_id: null, texte_libre: 'Bougies' });
  });
  it('pas de doublon : ligne encore dans Ma liste (même id, même produit, même texte) non recréée', () => {
    const session = { articles: [art('1'), art('2'), { cle: 'note:x', type: 'note', produit_id: null, nom_reference: 'Pain', quantite: 1 }] };
    const items = [{ id: '1', produit_id: 'p1' }, { id: 'z', produit_id: 'p2', variante_produit_id: null }, { id: 'y', produit_id: null, product: 'pain' }];
    expect(lignesARemettreDansListe(session, items)).toEqual([]);
  });
  it('remplaçant d\'un article introuvable : non repris (l\'original revient)', () => {
    const session = { articles: [art('1', { etat: 'introuvable', remplace_par: 'Autre' }), { cle: 'note:r', type: 'note', remplace_cle: '1', nom_reference: 'Autre', etat: 'au_caddie' }] };
    const lignes = lignesARemettreDansListe(session, []);
    expect(lignes).toHaveLength(1);
    expect(lignes[0].produit_id).toBe('p1');
  });
  it('retour automatique : seulement après 24 h sans activité', () => {
    const t0 = Date.parse('2026-12-03T08:07:00Z');
    const s = { statut: 'active', cree_le: '2026-12-03T08:07:00Z', modifie_le: '2026-12-03T08:34:00Z', articles: [art('1', { coche_le: '2026-12-03T09:00:00Z' })] };
    expect(derniereActiviteCourses(s)).toBe(Date.parse('2026-12-03T09:00:00Z'));
    expect(coursesARefermer(s, t0 + 20 * 3600e3)).toBe(false);
    expect(coursesARefermer(s, Date.parse('2026-12-06T12:00:00Z'))).toBe(true);
    expect(coursesARefermer({ ...s, statut: 'terminee' }, Date.parse('2026-12-06T12:00:00Z'))).toBe(false);
    expect(coursesARefermer(null)).toBe(false);
  });
});
