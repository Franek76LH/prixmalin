import { describe, it, expect, vi } from 'vitest';
import { creerFileEtiquettes, stockageMemoire, avecDelai, messageVidage, ESSAIS_MAX } from './fileEtiquettes';

const photo = (n) => ({ images: [`img${n}`], magasinId: null, mesures: { n } });

describe('avecDelai', () => {
  it('laisse passer une réponse rapide', async () => {
    await expect(avecDelai(Promise.resolve('ok'), 50)).resolves.toBe('ok');
  });
  it('n\'attend jamais plus que le délai (réseau muet)', async () => {
    await expect(avecDelai(new Promise(() => {}), 20)).rejects.toThrow('DELAI_DEPASSE');
  });
});

describe('file des photos d\'étiquettes', () => {
  it('garde les photos dans l\'ordre et les rend à la lecture', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000);
    await file.ajouter(photo(2), 2000);
    expect(await file.compter()).toBe(2);
    const lire = vi.fn(async (args) => ({ verdict: 'ok', n: args.mesures.n }));
    const vues = [];
    const bilan = await file.vider({ lire, surLecture: (lu) => vues.push(lu.n) });
    expect(bilan).toMatchObject({ lues: 2, restantes: 0, reseau: true });
    expect(vues).toEqual([1, 2]);
    expect(await file.compter()).toBe(0);
  });

  it('pas de réseau : on s\'arrête, rien n\'est perdu', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000);
    await file.ajouter(photo(2), 2000);
    const lire = vi.fn(async () => { throw new Error('Failed to fetch'); });
    const bilan = await file.vider({ lire });
    expect(bilan).toMatchObject({ lues: 0, restantes: 2, reseau: false });
    expect(lire).toHaveBeenCalledTimes(1); // inutile d'essayer la suivante
  });

  it('réseau muet : le délai coupe l\'attente, la photo reste en file', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000);
    const bilan = await file.vider({ lire: () => new Promise(() => {}), delaiMs: 20 });
    expect(bilan).toMatchObject({ lues: 0, restantes: 1, reseau: false });
  });

  it('le réseau revient en cours de route : ce qui est lu est retiré, le reste attend', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000);
    await file.ajouter(photo(2), 2000);
    let appels = 0;
    const lire = async () => { appels += 1; if (appels === 2) throw new Error('coupure'); return { verdict: 'ok' }; };
    expect(await file.vider({ lire })).toMatchObject({ lues: 1, restantes: 1 });
    expect((await file.lister())[0].args.mesures.n).toBe(2);
    expect(await file.vider({ lire: async () => ({ verdict: 'ok' }) })).toMatchObject({ lues: 1, restantes: 0 });
  });

  it('une photo refusée par la lecture ne bloque pas les autres, puis est abandonnée', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000);
    await file.ajouter(photo(2), 2000);
    const lire = async (args) => (args.mesures.n === 1 ? { error: 'photo illisible' } : { verdict: 'ok' });
    const premier = await file.vider({ lire });
    expect(premier).toMatchObject({ lues: 1, refusees: 1, restantes: 1 });
    let dernier;
    for (let i = 1; i < ESSAIS_MAX; i++) dernier = await file.vider({ lire });
    expect(dernier).toMatchObject({ abandonnees: 1, restantes: 0 });
  });

  it('deux vidages lancés en même temps n\'envoient chaque photo qu\'une fois', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000);
    const lire = vi.fn(() => new Promise(r => setTimeout(() => r({ verdict: 'ok' }), 15)));
    const [a, b] = await Promise.all([file.vider({ lire }), file.vider({ lire })]);
    expect(lire).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it('file vide : rien à faire, rien à dire', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    const bilan = await file.vider({ lire: async () => ({}) });
    expect(bilan.lues).toBe(0);
    expect(messageVidage(bilan)).toBeNull();
  });
});

describe('messageVidage', () => {
  it('dit ce qui a été lu et ce qui reste', () => {
    expect(messageVidage({ lues: 1, restantes: 0 })).toBe("✓ 1 photo d'étiquettes lue");
    expect(messageVidage({ lues: 3, restantes: 2 })).toBe("✓ 3 photos d'étiquettes lues · 2 encore en attente");
  });
});

describe('photos prises en rafale (chantier 272)', () => {
  it('ne sont pas lues toutes seules pendant les courses, les autres si', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000, { differee: true });
    await file.ajouter(photo(2), 2000);
    await file.ajouter(photo(3), 3000, { differee: true });
    expect(await file.compter()).toBe(3);
    expect(await file.compterDifferees()).toBe(2);
    const lire = vi.fn(async (args) => ({ verdict: 'ok', n: args.mesures.n }));
    const bilan = await file.vider({ lire, inclureDifferees: false });
    expect(bilan).toMatchObject({ lues: 1, restantes: 2 });
    expect(lire).toHaveBeenCalledTimes(1);
    expect(lire.mock.calls[0][0].mesures.n).toBe(2);
  });
  it('sont lues dans l\'ordre quand on le demande', async () => {
    const file = creerFileEtiquettes(stockageMemoire());
    await file.ajouter(photo(1), 1000, { differee: true });
    await file.ajouter(photo(2), 2000, { differee: true });
    const vues = [];
    const bilan = await file.vider({ lire: async (a) => ({ verdict: 'ok', n: a.mesures.n }), surLecture: (lu) => vues.push(lu.n) });
    expect(bilan).toMatchObject({ lues: 2, restantes: 0 });
    expect(vues).toEqual([1, 2]);
  });
});
