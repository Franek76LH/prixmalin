import { describe, it, expect, vi } from 'vitest';
import { analyserReponse, construireCorps, lireEtiquette, MODELES_ETIQUETTE, FOURNISSEUR, CONSIGNE_ETIQUETTE } from './logique.ts';

describe('chantier 259 — lecture de l\'étiquette de balance', () => {
  it('corps : image + consigne, mêmes modèles et même hébergeur que les tickets, temperature 0', () => {
    const c = construireCorps('AAAA');
    expect(c.models).toEqual(MODELES_ETIQUETTE);
    expect(c.provider).toEqual({ order: ['anthropic'], allow_fallbacks: false });
    expect(c.provider).toBe(FOURNISSEUR);
    expect(c.temperature).toBe(0);
    expect(c.messages[0].content[0].image_url.url).toBe('data:image/jpeg;base64,AAAA');
    expect(c.messages[0].content[1].text).toBe(CONSIGNE_ETIQUETTE);
    expect(CONSIGNE_ETIQUETTE).toMatch(/NE JAMAIS INVENTER/);
  });
  it('réponse propre', () => {
    expect(analyserReponse('{"lisible":true,"libelle":"CAROTTE VRAC","poids_kg":0.262,"prix_kg":1.49,"prix_total":0.39}'))
      .toEqual({ lisible: true, libelle: 'CAROTTE VRAC', poids_kg: 0.262, prix_kg: 1.49, prix_total: 0.39 });
  });
  it('texte autour, virgules, nombres en texte', () => {
    expect(analyserReponse('Voici : ```json\n{"libelle":"OIGNON","poids_kg":"0,340","prix_kg":"1,50 €","prix_total":"0,51"}\n```'))
      .toMatchObject({ lisible: true, poids_kg: 0.34, prix_kg: 1.5, prix_total: 0.51 });
  });
  it('valeurs impossibles -> null ; rien de lisible -> lisible false', () => {
    expect(analyserReponse('{"poids_kg":256,"prix_kg":1.49,"prix_total":null}')).toMatchObject({ poids_kg: null, prix_kg: 1.49 });
    expect(analyserReponse('{"lisible":true,"poids_kg":null,"prix_kg":null,"prix_total":null}').lisible).toBe(false);
    expect(analyserReponse('pas de json').lisible).toBe(false);
    expect(analyserReponse('{"lisible":false}').lisible).toBe(false);
  });
  it('appel complet : lecture rendue, erreur OpenRouter remontée', async () => {
    const ok = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"poids_kg":0.5,"prix_kg":2,"prix_total":1}' } }] }) });
    const journal = { log: vi.fn(), error: vi.fn() };
    await expect(lireEtiquette({ corps: { imageBase64: 'AAAA' }, apiKey: 'k', fetchFn: ok, journal })).resolves.toMatchObject({ poids_kg: 0.5, prix_kg: 2 });
    const ko = vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => ({ error: { message: 'panne' } }) });
    await expect(lireEtiquette({ corps: { imageBase64: 'AAAA' }, apiKey: 'k', fetchFn: ko, journal })).rejects.toThrow('panne');
    await expect(lireEtiquette({ corps: {}, apiKey: 'k', fetchFn: ok, journal })).rejects.toThrow('imageBase64');
  });
});
