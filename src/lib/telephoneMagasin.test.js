import { describe, it, expect, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn(async () => ({ error: null })) } }));

import { supabase } from './supabase';
import { normaliserTelephone, telephonesDuMagasin, ecartTelephones, magasinParTelephone, memoriserTelephoneApresImport } from './telephoneMagasin';
import { magasinReconnuPourTicket } from './nouveauMagasinTicket';

const PIOLINE = { id: 'pioline', nom: 'Carrefour Aix-en-Provence La Pioline', adresse: 'Route Départementale 9, CC La Pioline', code_postal: '13290', ville: 'Aix-en-Provence', telephone: '04 42 16 91 79', enseignes: { slug: 'carrefour', nom: 'Carrefour' } };
const BONNEVEINE = { id: 'bonneveine', nom: 'Carrefour Bonneveine', adresse: 'Avenue de Hambourg', code_postal: '13008', ville: 'Marseille', telephone: null, telephones_magasin: [{ telephone: '0491235500' }], enseignes: { slug: 'carrefour', nom: 'Carrefour' } };
const NETTO = { id: 'netto', nom: 'Netto Sévigné', adresse: '1 rue X', code_postal: '13015', ville: 'Marseille', telephone: '04.96.20.32.10', enseignes: { slug: 'netto', nom: 'Netto' } };
const TOUS = [PIOLINE, BONNEVEINE, NETTO];

describe('normaliserTelephone', () => {
  it('toutes les écritures courantes donnent les mêmes 10 chiffres', () => {
    for (const t of ['04.42.16.91.79', '04 42 16 91 79', 'TEL  04.42.16.91.79', '0442169179', '+33 4 42 16 91 79', '0033442169179', 'Tél. : 04-42-16-91-79']) {
      expect(normaliserTelephone(t)).toBe('0442169179');
    }
  });
  it('ce qui n\'est pas un téléphone français est ignoré', () => {
    for (const t of ['', null, undefined, '04 42 16 91', '04 42 16 91 79 3', '00 42 16 91 79', '12345678901234', 'pas de numéro', {}]) {
      expect(normaliserTelephone(t)).toBeNull();
    }
  });
});

describe('numéros connus d\'un magasin', () => {
  it('celui de la fiche et ceux appris, normalisés et sans doublon', () => {
    expect(telephonesDuMagasin({ telephone: '04 42 16 91 79', telephones_magasin: [{ telephone: '0442169179' }, { telephone: '0442169170' }, { telephone: 'illisible' }] }))
      .toEqual(['0442169179', '0442169170']);
    expect(telephonesDuMagasin(null)).toEqual([]);
  });
  it('écart entre deux numéros', () => {
    expect(ecartTelephones('0442169179', '0442169179')).toBe(0);
    expect(ecartTelephones('0442169179', '0442169119')).toBe(1);
    expect(ecartTelephones('0442169179', null)).toBe(Infinity);
  });
});

describe('magasin reconnu par le téléphone du ticket', () => {
  it('ticket du 16/12 : « Carrefour AIX BIENVENUE », sans adresse, TEL 04.42.16.91.79 -> La Pioline', () => {
    expect(magasinReconnuPourTicket({ adresse: null, enseigneId: 'carrefour', magasins: TOUS })).toBeNull();
    expect(magasinParTelephone({ telephone: '04.42.16.91.79', enseigneId: 'carrefour', magasins: TOUS })?.id).toBe('pioline');
  });
  it('un numéro appris sur un ticket précédent suffit', () => {
    expect(magasinParTelephone({ telephone: '04 91 23 55 00', enseigneId: 'carrefour', magasins: TOUS })?.id).toBe('bonneveine');
  });
  it('UN chiffre mal lu : reconnu quand même, dans la même enseigne', () => {
    expect(magasinParTelephone({ telephone: '04.42.16.91.19', enseigneId: 'carrefour', magasins: TOUS })?.id).toBe('pioline');
  });
  it('un chiffre mal lu mais enseigne du ticket inconnue -> rien', () => {
    expect(magasinParTelephone({ telephone: '04.42.16.91.19', enseigneId: 'autre', magasins: TOUS })).toBeNull();
    expect(magasinParTelephone({ telephone: '04.42.16.91.19', enseigneId: null, magasins: TOUS })).toBeNull();
  });
  it('deux chiffres mal lus -> rien (et rien ne plante)', () => {
    expect(magasinParTelephone({ telephone: '04.42.16.11.19', enseigneId: 'carrefour', magasins: TOUS })).toBeNull();
  });
  it('numéro exact mais dans une AUTRE enseigne que celle du ticket -> rien', () => {
    expect(magasinParTelephone({ telephone: '04.96.20.32.10', enseigneId: 'carrefour', magasins: TOUS })).toBeNull();
    expect(magasinParTelephone({ telephone: '04.96.20.32.10', enseigneId: 'netto', magasins: TOUS })?.id).toBe('netto');
  });
  it('numéro exact et enseigne du ticket non reconnue -> le magasin, s\'il est seul', () => {
    expect(magasinParTelephone({ telephone: '04.96.20.32.10', enseigneId: 'autre', magasins: TOUS })?.id).toBe('netto');
  });
  it('deux magasins portent le même numéro -> rien', () => {
    const jumeau = { ...PIOLINE, id: 'jumeau' };
    expect(magasinParTelephone({ telephone: '04.42.16.91.79', enseigneId: 'carrefour', magasins: [...TOUS, jumeau] })).toBeNull();
  });
  it('un chiffre d\'écart avec DEUX magasins de l\'enseigne -> rien', () => {
    const voisin = { ...BONNEVEINE, id: 'voisin', telephones_magasin: [{ telephone: '0442169178' }] };
    expect(magasinParTelephone({ telephone: '04.42.16.91.77', enseigneId: 'carrefour', magasins: [...TOUS, voisin] })).toBeNull();
  });
  it('téléphone absent, illisible, liste absente -> rien, jamais d\'exception', () => {
    expect(magasinParTelephone({ telephone: '', enseigneId: 'carrefour', magasins: TOUS })).toBeNull();
    expect(magasinParTelephone({ telephone: '04 42', enseigneId: 'carrefour', magasins: TOUS })).toBeNull();
    expect(magasinParTelephone({ telephone: '04.42.16.91.79', enseigneId: 'carrefour', magasins: null })).toBeNull();
    expect(magasinParTelephone({})).toBeNull();
  });
});

describe('mémorisation après l\'import', () => {
  it('import réussi + numéro valable -> appris, numéro normalisé', async () => {
    supabase.rpc.mockClear();
    expect(await memoriserTelephoneApresImport(Promise.resolve({ statut: 'ok' }), { magasinId: 'pioline', telephone: '04.42.16.91.79' })).toBe('appris');
    expect(supabase.rpc).toHaveBeenCalledWith('memoriser_telephone_magasin', { p_magasin_id: 'pioline', p_telephone: '0442169179' });
  });
  it('import rejeté, numéro illisible ou magasin absent -> rien n\'est envoyé', async () => {
    supabase.rpc.mockClear();
    expect(await memoriserTelephoneApresImport(Promise.resolve({ statut: 'rejet' }), { magasinId: 'pioline', telephone: '04.42.16.91.79' })).toBe('ignore');
    expect(await memoriserTelephoneApresImport(Promise.resolve({ statut: 'ok' }), { magasinId: 'pioline', telephone: '04 42' })).toBe('ignore');
    expect(await memoriserTelephoneApresImport(Promise.resolve({ statut: 'ok' }), { magasinId: null, telephone: '04.42.16.91.79' })).toBe('ignore');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it('la base refuse ou plante -> « erreur », jamais d\'exception', async () => {
    supabase.rpc.mockResolvedValueOnce({ error: { message: 'non' } });
    expect(await memoriserTelephoneApresImport(Promise.resolve({ statut: 'ok' }), { magasinId: 'pioline', telephone: '04.42.16.91.79' })).toBe('erreur');
    supabase.rpc.mockRejectedValueOnce(new Error('réseau'));
    expect(await memoriserTelephoneApresImport(Promise.resolve({ statut: 'ok' }), { magasinId: 'pioline', telephone: '04.42.16.91.79' })).toBe('erreur');
  });
});
