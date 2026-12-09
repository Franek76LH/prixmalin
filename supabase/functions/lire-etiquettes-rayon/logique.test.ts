import { describe, it, expect, vi } from 'vitest';
import {
  analyserReponse, construireCorps, lireRayon, imagesDuCorps, quantiteDepuisFormat, controleArithmetique,
  eanValide, MODELES_RAYON, CONSIGNE_RAYON, CONSIGNE_FIN, formatDeduit,
} from './logique.ts';

describe('chantier 261 — lecture des étiquettes de rayon (essai)', () => {
  it('corps : parties numérotées + consigne, mêmes modèles et hébergeur que les tickets', () => {
    const c = construireCorps(['AAA', 'BBB']);
    expect(c.models).toEqual(MODELES_RAYON);
    expect(c.provider).toEqual({ order: ['anthropic'], allow_fallbacks: false });
    expect(c.temperature).toBe(0);
    const contenu = c.messages[0].content;
    expect(contenu[0]).toEqual({ type: 'text', text: 'Partie 1 sur 2' });
    expect(contenu[1].image_url.url).toBe('data:image/jpeg;base64,AAA');
    expect(contenu[3].image_url.url).toBe('data:image/jpeg;base64,BBB');
    expect(contenu[4].text).toBe(CONSIGNE_RAYON);
    expect(CONSIGNE_RAYON).toMatch(/NE JAMAIS INVENTER/);
    expect(CONSIGNE_RAYON).toMatch(/emballage/);
    // Une seule partie : pas de numéro.
    expect(construireCorps(['AAA']).messages[0].content).toHaveLength(2);
  });

  it('format -> quantité totale', () => {
    expect(quantiteDepuisFormat('100 g')).toEqual({ quantite: 0.1, unite: 'kg' });
    expect(quantiteDepuisFormat('1,5 L')).toEqual({ quantite: 1.5, unite: 'L' });
    expect(quantiteDepuisFormat('6 x 33 cl')!.quantite).toBeCloseTo(1.98);
    expect(quantiteDepuisFormat('x3 100 g')!.quantite).toBeCloseTo(0.3);
    expect(quantiteDepuisFormat('3x100g')!.quantite).toBeCloseTo(0.3);
    expect(quantiteDepuisFormat('100 g x3')!.quantite).toBeCloseTo(0.3);
    expect(quantiteDepuisFormat('30 capsules')).toBeNull();
    expect(quantiteDepuisFormat(null)).toBeNull();
  });

  it('contrôle prix ÷ format ≈ prix au kilo', () => {
    expect(controleArithmetique({ prix: 4.31, prix_unite: 14.37, unite: 'kg', format: '3 x 100 g' })).toBe('ok');
    expect(controleArithmetique({ prix: 4.31, prix_unite: 43.1, unite: 'kg', format: '100 g' })).toBe('ok');
    expect(controleArithmetique({ prix: 1.52, prix_unite: 43.1, unite: 'kg', format: '100 g' })).toBe('ecart');
    expect(controleArithmetique({ prix: 1.52, prix_unite: null, unite: null, format: '100 g' })).toBe('impossible');
    expect(controleArithmetique({ prix: 1.52, prix_unite: 15.2, unite: 'L', format: '100 g' })).toBe('impossible');
  });

  it('EAN : clé vérifiée', () => {
    expect(eanValide('3017620422003')).toBe(true);
    expect(eanValide('3017620422004')).toBe(false);
    expect(eanValide('12345')).toBe(false);
  });

  it('réponse : étiquettes propres, contrôle, doublons retirés, sans nom ou sans prix écartées', () => {
    const r = analyserReponse('```json\n' + JSON.stringify({
      verdict: 'ok', etiquettes_visibles: 5,
      etiquettes: [
        { libelle: 'MILKA LAIT ALPIN', format: '3x100g', prix: '4,31', prix_unite: '14,37', unite: 'kg', code_barres: '3017620422003', certain: true },
        { libelle: 'Milka lait alpin', format: '3x100g', prix: 4.31, prix_unite: 14.37, unite: 'kg', certain: true },
        { libelle: 'TABLETTE OR NOIR', format: '200 g', prix: 1.52, prix_unite: 7.6, unite: 'KG', code_barres: '3017620422004', certain: false },
        { libelle: null, prix: 2.99 },
        { libelle: 'CAFE', prix: null },
        { libelle: 'LINDOR', prix: null, promo: '2e à -50 %' },
      ],
    }) + '\n```');
    expect(r.verdict).toBe('ok');
    expect(r.etiquettes).toHaveLength(3);
    expect(r.etiquettes[0]).toMatchObject({ prix: 4.31, prix_unite: 14.37, unite: 'kg', code_barres: '3017620422003', controle: 'ok', certain: true });
    expect(r.etiquettes[1]).toMatchObject({ code_barres: null, controle: 'ok', certain: false });
    expect(r.etiquettes[2]).toMatchObject({ libelle: 'LINDOR', prix: null, promo: '2e à -50 %', controle: 'impossible' });
  });

  it('verdict : beaucoup vues, peu lues -> trop loin ; rien -> pas d\'étiquette ; json cassé', () => {
    expect(analyserReponse(JSON.stringify({ verdict: 'ok', etiquettes_visibles: 20, etiquettes: [{ libelle: 'A', prix: 1 }] })).verdict).toBe('trop_loin');
    expect(analyserReponse(JSON.stringify({ verdict: 'ok', etiquettes_visibles: 0, etiquettes: [] })).verdict).toBe('pas_d_etiquette');
    expect(analyserReponse(JSON.stringify({ verdict: 'reflet', etiquettes_visibles: 6, etiquettes: [] })).verdict).toBe('reflet');
    expect(analyserReponse(JSON.stringify({ verdict: 'nimporte', etiquettes: [{ libelle: 'A', prix: 1 }] })).verdict).toBe('ok');
    expect(analyserReponse('pas de json')).toMatchObject({ verdict: 'pas_d_etiquette', etiquettes: [] });
  });

  it('corps reçu : 1 à 4 parties', () => {
    expect(imagesDuCorps({ images: ['a'] })).toEqual(['a']);
    expect(() => imagesDuCorps({})).toThrow('images');
    expect(() => imagesDuCorps({ images: ['a', 'b', 'c', 'd', 'e'] })).toThrow('Trop');
  });

  it('appel complet : lecture + mesures, erreur OpenRouter remontée', async () => {
    const ok = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ model: 'm', usage: { prompt_tokens: 5000, completion_tokens: 600 }, choices: [{ message: { content: '{"verdict":"ok","etiquettes_visibles":1,"etiquettes":[{"libelle":"A","prix":1}]}' } }] }) });
    const journal = { log: vi.fn(), error: vi.fn() };
    const r = await lireRayon({ images: ['a'], apiKey: 'k', fetchFn: ok, journal });
    expect(r).toMatchObject({ verdict: 'ok', modele: 'm', jetons_entree: 5000, jetons_sortie: 600 });
    expect(journal.log.mock.calls[0][1]).not.toMatch(/"A"/); // le journal ne contient que des comptes
    const ko = vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => ({ error: { message: 'panne' } }) });
    await expect(lireRayon({ images: ['a'], apiKey: 'k', fetchFn: ko, journal })).rejects.toThrow('panne');
    await expect(lireRayon({ images: ['a'], apiKey: undefined, fetchFn: ok, journal })).rejects.toThrow('OPENROUTER');
  });
});

// Chantier 269 — contenance collée à la fin du nom.
import { formatDepuisLibelle, CONSIGNE_RAYON as CONSIGNE_269 } from "./logique.ts";
describe("formatDepuisLibelle (269)", () => {
  it("lit la contenance en fin de nom", () => {
    expect(formatDepuisLibelle("PAVE FARINE COMPLETE 350G")).toBe("350G");
    expect(formatDepuisLibelle("LFD BRIOCH BURG NAT.X4 250G")).toBe("X4 250G");
    expect(formatDepuisLibelle("BIERE BLONDE 6X33CL")).toBe("6X33CL");
    expect(formatDepuisLibelle("EAU 1,5L")).toBe("1,5L");
  });
  it("ne devine jamais sans unité", () => {
    expect(formatDepuisLibelle("PAVE FARINE COMPLETE 3500")).toBeNull();
    expect(formatDepuisLibelle("CN CAPS ALU 30CL X30")).toBeNull();
    expect(formatDepuisLibelle("BON AP SEIGLE 500G JACQUET")).toBeNull();
    expect(formatDepuisLibelle(null)).toBeNull();
  });
  it("complète le format quand le modèle l'a laissé vide, sans écraser le sien", () => {
    const r = analyserReponse(JSON.stringify({ verdict: "ok", etiquettes_visibles: 2, etiquettes: [
      { libelle: "PAVE FARINE COMPLETE 350G", prix: 3.3, prix_unite: 9.43, unite: "kg", format: null, certain: true },
      { libelle: "NUTELLA GO T2 104G", prix: 4.5, format: "104 g", certain: true },
    ] }));
    expect(r.etiquettes[0].format).toBe("350G");
    expect(r.etiquettes[0].controle).toBe("ok");
    expect(r.etiquettes[1].format).toBe("104 g");
  });
  it("la consigne interdit la marque déduite du magasin", () => {
    expect(CONSIGNE_269).toContain("MAGASIN");
    expect(CONSIGNE_269).toContain("350G");
  });
});

describe('chantier 273 — lecture fine et petite colonne', () => {
  it('la consigne décrit la petite colonne (marque, prix au kilo, contenance)', () => {
    expect(CONSIGNE_RAYON).toMatch(/PETITE COLONNE/);
    expect(CONSIGNE_RAYON).toMatch(/Le kg/);
  });
  it('mode fin : on ne lit jamais une étiquette coupée ; mode classique inchangé', () => {
    const fin = construireCorps(['AAA', 'BBB', 'CCC'], 'fin').messages[0].content;
    expect(fin[fin.length - 1].text).toContain(CONSIGNE_FIN);
    expect(fin[fin.length - 1].text).toContain(CONSIGNE_RAYON);
    const classique = construireCorps(['AAA', 'BBB']).messages[0].content;
    expect(classique[classique.length - 1].text).toBe(CONSIGNE_RAYON);
  });
  it('poids déduit du prix et du prix au kilo, arrondi à 5 g', () => {
    expect(formatDeduit(1.70, 4.15, 'kg')).toBe('0.41 kg');
    expect(formatDeduit(2.31, 4.62, 'kg')).toBe('0.5 kg');
    expect(formatDeduit(0.94, 7.83, 'kg')).toBe('0.12 kg');
    expect(formatDeduit(1.5, 2, 'L')).toBe('0.75 L');
    expect(formatDeduit(3.91, 0.39, 'piece')).toBeNull();
    expect(formatDeduit(2.31, null, 'kg')).toBeNull();
  });
  it('étiquette sans poids lu : format déduit et signalé, jamais « vérifié »', () => {
    const l = analyserReponse(JSON.stringify({ verdict: 'ok', etiquettes_visibles: 2, etiquettes: [
      { libelle: 'BOULE BON AP SEIGLE', marque: 'JACQUET', format: null, prix: 2.31, prix_unite: 4.62, unite: 'kg', certain: true },
      { libelle: 'TARTINE P TIT DEJ COMPLET', marque: 'JACQUET', format: '0.41 Kg', prix: 1.70, prix_unite: 4.15, unite: 'kg', certain: true },
    ] }));
    expect(l.etiquettes[0]).toMatchObject({ format: '0.5 kg', format_deduit: true, controle: 'impossible' });
    expect(l.etiquettes[1]).toMatchObject({ format: '0.41 Kg', controle: 'ok' });
    expect(l.etiquettes[1].format_deduit).toBeUndefined();
  });
});
