import { describe, it, expect, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));

import { envoyerPhotoRayon, lireModeEnvoi, ecrireModeEnvoi, nomPhotoRayon, messageFinRafaleEnvoi, messageEnvoi, ESPACE_PHOTOS, TABLE_ENVOIS } from './envoiPhotosRayon';
import { creerFileEtiquettes } from './fileEtiquettes';

function faux({ uid = 'u1', depot = { error: null }, ligne = { error: null } } = {}) {
  const upload = vi.fn(async () => depot);
  const upsert = vi.fn(async () => ligne);
  return {
    upload, upsert,
    client: {
      auth: { getSession: async () => ({ data: { session: uid ? { user: { id: uid } } : null } }) },
      storage: { from: vi.fn(() => ({ upload })) },
      from: vi.fn(() => ({ upsert })),
    },
  };
}
const PHOTO = { taille: 1 };

describe('réglage « envoyer à l\'équipe »', () => {
  it('oui par défaut, gardé sur le téléphone, jamais d\'exception', () => {
    const m = new Map();
    const memoire = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    expect(lireModeEnvoi(memoire)).toBe(true);
    expect(ecrireModeEnvoi(false, memoire)).toBe(false);
    expect(lireModeEnvoi(memoire)).toBe(false);
    ecrireModeEnvoi(true, memoire);
    expect(lireModeEnvoi(memoire)).toBe(true);
    expect(lireModeEnvoi({ getItem: () => { throw new Error('x'); } })).toBe(true);
    expect(ecrireModeEnvoi(true, { setItem: () => { throw new Error('x'); } })).toBe(true);
  });
  it('nom de photo stable et lisible', () => {
    expect(nomPhotoRayon(1700000000000, 0.5)).toMatch(/^1700000000000-[a-z0-9]{1,6}$/);
  });
});

describe('envoi d\'une photo de rayon', () => {
  it('dépôt dans le dossier de l\'utilisateur puis ligne d\'envoi', async () => {
    const f = faux();
    const r = await envoyerPhotoRayon({ photo: PHOTO, nom: 'n1', magasinId: 'm1', mesures: { largeur: 2016.4, hauteur: 1512, source: 'rafale' } }, { client: f.client });
    expect(r).toEqual({ envoyee: true, chemin: 'u1/n1.jpg' });
    expect(f.client.storage.from).toHaveBeenCalledWith(ESPACE_PHOTOS);
    expect(f.upload).toHaveBeenCalledWith('u1/n1.jpg', PHOTO, { contentType: 'image/jpeg', upsert: false });
    expect(f.client.from).toHaveBeenCalledWith(TABLE_ENVOIS);
    expect(f.upsert).toHaveBeenCalledWith(
      { chemin: 'u1/n1.jpg', magasin_id: 'm1', largeur: 2016, hauteur: 1512, mesures: { largeur: 2016.4, hauteur: 1512, source: 'rafale' } },
      { onConflict: 'chemin', ignoreDuplicates: true });
  });
  it('photo déjà déposée (second essai après une coupure) : on enregistre quand même, une seule fois', async () => {
    const f = faux({ depot: { error: { message: 'The resource already exists', statusCode: '409' } } });
    expect((await envoyerPhotoRayon({ photo: PHOTO, nom: 'n1' }, { client: f.client })).envoyee).toBe(true);
    expect(f.upsert).toHaveBeenCalledTimes(1);
  });
  it('la base refuse le dépôt ou la ligne -> { error }, rien ne plante', async () => {
    const a = faux({ depot: { error: { message: 'new row violates row-level security policy', statusCode: '403' } } });
    expect(await envoyerPhotoRayon({ photo: PHOTO, nom: 'n1' }, { client: a.client })).toEqual({ error: 'depot_refuse' });
    expect(a.upsert).not.toHaveBeenCalled();
    const b = faux({ ligne: { error: { message: 'permission denied' } } });
    expect(await envoyerPhotoRayon({ photo: PHOTO, nom: 'n1' }, { client: b.client })).toEqual({ error: 'enregistrement_refuse' });
  });
  it('réseau muet -> exception (la photo reste dans la file)', async () => {
    const a = faux({ depot: { error: { message: 'Failed to fetch' } } });
    await expect(envoyerPhotoRayon({ photo: PHOTO, nom: 'n1' }, { client: a.client })).rejects.toThrow('RESEAU');
    const b = faux({ ligne: { error: { message: 'TypeError: Load failed' } } });
    await expect(envoyerPhotoRayon({ photo: PHOTO, nom: 'n1' }, { client: b.client })).rejects.toThrow('RESEAU');
  });
  it('pas connecté, pas de photo, pas de nom -> { error } sans appel', async () => {
    const f = faux({ uid: null });
    expect(await envoyerPhotoRayon({ photo: PHOTO, nom: 'n1' }, { client: f.client })).toEqual({ error: 'non_connecte' });
    expect(await envoyerPhotoRayon({ nom: 'n1' }, { client: f.client })).toEqual({ error: 'photo_absente' });
    expect(await envoyerPhotoRayon({ photo: PHOTO }, { client: f.client })).toEqual({ error: 'photo_absente' });
    expect(f.upload).not.toHaveBeenCalled();
  });
});

describe('avec la file d\'attente', () => {
  it('envoyée -> retirée ; réseau muet -> gardée ; refusée -> réessayée', async () => {
    const file = creerFileEtiquettes();
    await file.ajouter({ photo: PHOTO, nom: 'a', envoi: true }, 1);
    await file.ajouter({ photo: PHOTO, nom: 'b', envoi: true }, 2);
    const ok = faux();
    let bilan = await file.vider({ lire: (args) => envoyerPhotoRayon(args, { client: ok.client }) });
    expect(bilan).toMatchObject({ lues: 2, restantes: 0 });

    await file.ajouter({ photo: PHOTO, nom: 'c', envoi: true }, 3);
    const muet = faux({ depot: { error: { message: 'Failed to fetch' } } });
    bilan = await file.vider({ lire: (args) => envoyerPhotoRayon(args, { client: muet.client }) });
    expect(bilan).toMatchObject({ lues: 0, restantes: 1, reseau: false });

    const refus = faux({ depot: { error: { message: 'row-level security', statusCode: '403' } } });
    bilan = await file.vider({ lire: (args) => envoyerPhotoRayon(args, { client: refus.client }) });
    expect(bilan).toMatchObject({ lues: 0, refusees: 1, restantes: 1, reseau: true });
  });
});

describe('messages', () => {
  it('fin de rafale et envoi', () => {
    expect(messageFinRafaleEnvoi(0)).toBeNull();
    expect(messageFinRafaleEnvoi(1)).toMatch(/^📤 1 photo gardée : envoi à l'équipe/);
    expect(messageFinRafaleEnvoi(6)).toMatch(/^📤 6 photos gardées/);
    expect(messageEnvoi(0)).toBeNull();
    expect(messageEnvoi(1)).toBe('✓ 1 photo de rayon envoyée à l\'équipe');
    expect(messageEnvoi(4, 2)).toBe('✓ 4 photos de rayon envoyées à l\'équipe · 2 encore en attente');
  });
});
