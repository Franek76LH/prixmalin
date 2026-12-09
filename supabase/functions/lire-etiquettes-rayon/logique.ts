// Chantier 261 (07/12/2026) — ESSAI « étiquettes de rayon » (réservé à
// François, mode ombre). Une photo de rayon (découpée en 1 à 4 parties par le
// téléphone pour garder les petits caractères lisibles) -> la liste des
// étiquettes de prix lues + un verdict immédiat (« trop loin », « flou »,
// « reflet »…) pour reprendre la photo sur place.
// Aucune écriture dans les prix, produits, alias ou mémoires : la lecture est
// seulement rangée dans la table d'essai `essais_etiquettes_rayon` (index.ts).
// Sans dépendance (testé par vitest comme lire-etiquette-poids/logique.ts).

// Mêmes modèles et même hébergeur que les tickets et l'étiquette de balance.
export const MODELES_RAYON = [
  "anthropic/claude-sonnet-4.6",
  "anthropic/claude-sonnet-4.5",
  "anthropic/claude-haiku-4.5",
];
export const FOURNISSEUR = { order: ["anthropic"], allow_fallbacks: false };
export const MAX_PARTIES = 4;

export const VERDICTS = ["ok", "trop_loin", "flou", "reflet", "sombre", "pas_d_etiquette"] as const;

export const CONSIGNE_RAYON = `Tu reçois la photo d'un RAYON de supermarché, éventuellement découpée en plusieurs parties qui se chevauchent un peu (si 4 parties : haut-gauche, haut-droite, bas-gauche, bas-droite).
Lis les ÉTIQUETTES DE PRIX fixées au bord des étagères (papier ou électroniques). Réponds par UN SEUL objet JSON, sans texte autour :
{"verdict": "ok"|"trop_loin"|"flou"|"reflet"|"sombre"|"pas_d_etiquette",
 "etiquettes_visibles": nombre,
 "etiquettes": [{"libelle": texte|null, "marque": texte|null, "format": texte|null, "prix": nombre|null, "prix_unite": nombre|null, "unite": "kg"|"L"|"piece"|null, "code_barres": texte|null, "promo": texte|null, "certain": true|false}]}
Règles :
- Ne liste une étiquette que si son PRIX et le NOM du produit IMPRIMÉ SUR L'ÉTIQUETTE sont lisibles. N'identifie JAMAIS un produit d'après son emballage ou sa position dans le rayon : seulement d'après le texte de l'étiquette.
- "libelle" : le nom imprimé sur l'étiquette, tel quel.
- "marque" : UNIQUEMENT si le nom de la marque du produit est écrit dans le texte de l'étiquette (souvent dans le nom : "… JACQUET", "KINDER …"). Ne la déduis JAMAIS de l'emballage posé au-dessus, ni du nom ou du logo du MAGASIN imprimé sur l'étiquette (Casino, Vival, Carrefour, Leclerc… ne sont pas la marque d'un produit d'une autre marque). Au moindre doute : null.
- "format" : la contenance imprimée ("100 g", "1,5 L", "6 x 33 cl", "x3 100 g"). Elle est très souvent COLLÉE À LA FIN DU NOM ("PAVE FARINE COMPLETE 350G", "BRIOCH BURG NAT.X4 250G") : recopie-la aussi dans "format" ("350G", "x4 250G"). Une contenance se termine par une unité (G, KG, ML, CL, L) : en petits caractères, la lettre G finale ressemble à un 0 ("350G" et non "3500") — regarde de près. Si l'unité n'est vraiment pas lisible : "format" à null, n'invente pas.
- LA PETITE COLONNE : sur les étiquettes électroniques, sous le bandeau du nom et à côté du gros prix, il y a une colonne de toutes petites lignes. Lis-la ligne par ligne, c'est là que se trouvent : la MARQUE (un mot seul en majuscules : "JACQUET", "LU", "PATURAGES") -> "marque" ; le PRIX AU KILO OU AU LITRE ("4.62€ Le kg", "12,30 €/L") -> "prix_unite" et "unite" ; la CONTENANCE ("0.5 Kg", "0.41 Kg", "4x100 G", "75 cl") -> "format". Ignore les autres petites lignes (Fcst, Cdt, Sflc, numéros internes).
- "prix" : le prix de vente NORMAL en euros (le gros prix). Une remise ou une offre (carte, 2+1, -30 %, 2e à -50 %, lot) va dans "promo" en texte, jamais dans "prix". Si l'étiquette n'affiche qu'un prix promotionnel, mets-le dans "promo" et "prix" à null.
- "prix_unite" : le prix au kilo, au litre ou à la pièce IMPRIMÉ sur l'étiquette, avec "unite". Ne le calcule jamais.
- "code_barres" : seulement les chiffres réellement lisibles en entier (8 ou 13 chiffres), sinon null.
- Virgule française -> point décimal. Pas de symbole dans les nombres.
- NE JAMAIS INVENTER : valeur illisible, coupée ou douteuse = null. "certain": false au moindre doute sur un chiffre du prix.
- Une étiquette visible dans deux parties qui se chevauchent ne se liste qu'UNE fois.
- "etiquettes_visibles" : nombre d'étiquettes de prix que tu vois dans la photo, lisibles ou non.
- "verdict" : "ok" si la plupart des étiquettes visibles sont lisibles ; "trop_loin" si on voit les gros prix mais pas le petit texte (nom, format) ; "flou" si la photo est floue ou bougée ; "reflet" si des reflets cachent les étiquettes ; "sombre" si trop sombre ; "pas_d_etiquette" si ce n'est pas un rayon avec des étiquettes de prix.`;

// Chantier 273 — lecture FINE : les parties sont des vues en taille réelle
// d'une même bande du rayon, de gauche à droite, qui se recouvrent largement.
// Une étiquette coupée par un bord est entière dans la vue voisine : on ne
// lit jamais une étiquette coupée (noms tronqués vus le 09/12).
export const CONSIGNE_FIN = `Précision pour cette demande : les parties sont des vues RAPPROCHÉES d'une même bande du rayon, de gauche à droite, qui se recouvrent LARGEMENT. Une étiquette coupée par le bord d'une image est entière dans une autre : ne liste JAMAIS une étiquette dont le nom ou le prix est coupé par un bord. Les petits caractères sont lisibles ici : lis la petite colonne de chaque étiquette avec soin.`;

export function construireCorps(images: string[], mode: "classique" | "fin" = "classique") {
  const n = images.length;
  const contenu: unknown[] = [];
  images.forEach((b64, i) => {
    if (n > 1) contenu.push({ type: "text", text: `Partie ${i + 1} sur ${n}` });
    contenu.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}` } });
  });
  contenu.push({ type: "text", text: mode === "fin" ? `${CONSIGNE_RAYON}\n${CONSIGNE_FIN}` : CONSIGNE_RAYON });
  return {
    model: MODELES_RAYON[0],
    models: MODELES_RAYON,
    provider: FOURNISSEUR,
    max_tokens: 6000,
    temperature: 0,
    messages: [{ role: "user", content: contenu }],
  };
}

function nombre(v: unknown, min: number, max: number): number | null {
  if (v == null || v === "" || typeof v === "boolean") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", ".").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 1000) / 1000 : null;
}

function texte(v: unknown, max = 80): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

// Clé de contrôle EAN-8 / EAN-13 (un code mal lu est écarté, jamais corrigé).
export function eanValide(code: string): boolean {
  if (!/^(\d{8}|\d{13})$/.test(code)) return false;
  const chiffres = code.split("").map(Number);
  const cle = chiffres.pop()!;
  const somme = chiffres.reverse().reduce((s, c, i) => s + c * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (somme % 10)) % 10 === cle;
}

// « 100 g », « 1,5 L », « 6 x 33 cl », « x3 100 g », « 3x100g » -> quantité
// totale en kg ou en L. null si le format n'est pas clair.
export function quantiteDepuisFormat(format: string | null): { quantite: number; unite: "kg" | "L" } | null {
  if (!format) return null;
  const f = format.toLowerCase().replace(",", ".").replace(/\s+/g, " ");
  const m = f.match(/(\d+(?:\.\d+)?)\s*(kg|g|cl|ml|l)\b/);
  if (!m) return null;
  let q = Number(m[1]);
  const u = m[2];
  const facteurs: Record<string, [number, "kg" | "L"]> = { kg: [1, "kg"], g: [0.001, "kg"], l: [1, "L"], cl: [0.01, "L"], ml: [0.001, "L"] };
  const [facteur, unite] = facteurs[u];
  // Multiplicateur « 6 x 33 cl », « x3 100 g », « 3x100g »
  const avant = f.slice(0, m.index);
  const apres = f.slice((m.index ?? 0) + m[0].length);
  const mult = avant.match(/(\d+)\s*x\s*$/) || avant.match(/x\s*(\d+)\b/) || apres.match(/^\s*x\s*(\d+)\b/);
  const n = mult ? Number(mult[1]) : 1;
  if (!Number.isFinite(q) || q <= 0 || !(n >= 1 && n <= 48)) return null;
  q = q * facteur * n;
  return { quantite: q, unite };
}

// Chantier 269 — filet de sécurité : la contenance collée à la fin du nom
// (« PAVE FARINE COMPLETE 350G », « BRIOCH BURG NAT.X4 250G », « 6X33CL »)
// quand le modèle ne l'a pas recopiée dans « format ». Il faut une UNITÉ
// lisible : « 3500 » tout seul ne donne rien (jamais deviné).
export function formatDepuisLibelle(libelle: string | null): string | null {
  if (!libelle) return null;
  const m = libelle.trim().match(/(?:^|[\s.])((?:x\s?\d{1,2}\s|\d{1,2}\s?x\s?)?\d{1,4}(?:[.,]\d{1,2})?\s?(?:kg|g|ml|cl|l))$/i);
  if (!m) return null;
  const f = m[1].trim();
  return quantiteDepuisFormat(f) ? f : null;
}

// Contrôle gratuit : prix ÷ quantité ≈ prix au kilo/litre imprimé (3 %).
export function controleArithmetique(e: { prix: number | null; prix_unite: number | null; unite: string | null; format: string | null }): "ok" | "ecart" | "impossible" {
  if (e.prix == null || e.prix_unite == null) return "impossible";
  const q = quantiteDepuisFormat(e.format);
  if (!q) return "impossible";
  if (e.unite && e.unite !== q.unite) return "impossible";
  const calcule = e.prix / q.quantite;
  return Math.abs(calcule - e.prix_unite) / e.prix_unite <= 0.03 ? "ok" : "ecart";
}

// Chantier 273 — le poids n'est pas lu, mais le gros prix et le prix au kilo
// le sont : poids = prix ÷ prix au kilo, arrondi à 5 g (ou 5 ml). C'est un
// calcul, pas une lecture : marqué « format_deduit », contrôle « impossible ».
export function formatDeduit(prix: number | null, prixUnite: number | null, unite: string | null): string | null {
  if (prix == null || prixUnite == null || !(prixUnite > 0) || (unite !== "kg" && unite !== "L")) return null;
  const q = Math.round((prix / prixUnite) / 0.005) * 0.005;
  if (!(q >= 0.02 && q <= 50)) return null;
  return `${String(Math.round(q * 1000) / 1000)} ${unite}`;
}

export type Etiquette = {
  libelle: string | null; marque: string | null; format: string | null;
  prix: number | null; prix_unite: number | null; unite: "kg" | "L" | "piece" | null;
  code_barres: string | null; promo: string | null; certain: boolean;
  controle: "ok" | "ecart" | "impossible";
  format_deduit?: boolean;
};

export const LECTURE_VIDE = { verdict: "pas_d_etiquette", etiquettes_visibles: 0, etiquettes: [] as Etiquette[] };

const normaliser = (s: string | null) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// Réponse du modèle -> lecture propre et contrôlée.
export function analyserReponse(brut: string) {
  const clean = String(brut || "").replace(/```json|```/g, "").trim();
  const d = clean.indexOf("{");
  const f = clean.lastIndexOf("}");
  if (d < 0 || f <= d) return { ...LECTURE_VIDE, etiquettes: [] };
  // deno-lint-ignore no-explicit-any
  let o: any;
  try { o = JSON.parse(clean.slice(d, f + 1)); } catch { return { ...LECTURE_VIDE, etiquettes: [] }; }

  const vues = new Set<string>();
  const etiquettes: Etiquette[] = [];
  for (const x of Array.isArray(o?.etiquettes) ? o.etiquettes.slice(0, 80) : []) {
    const libelle = texte(x?.libelle);
    const prix = nombre(x?.prix, 0.05, 500);
    const promo = texte(x?.promo, 120);
    if (!libelle || (prix == null && !promo)) continue;
    const uniteBrute = String(x?.unite || "").toLowerCase();
    const unite = uniteBrute === "kg" ? "kg" : uniteBrute === "l" ? "L" : uniteBrute.startsWith("pi") ? "piece" : null;
    const cb = typeof x?.code_barres === "string" ? x.code_barres.replace(/\D/g, "") : typeof x?.code_barres === "number" ? String(x.code_barres) : "";
    const e: Etiquette = {
      libelle, marque: texte(x?.marque), format: texte(x?.format, 40) ?? formatDepuisLibelle(libelle),
      prix, prix_unite: nombre(x?.prix_unite, 0.01, 2000), unite,
      code_barres: cb && eanValide(cb) ? cb : null,
      promo, certain: x?.certain === true,
      controle: "impossible",
    };
    e.controle = controleArithmetique(e);
    if (!e.format) {
      const deduit = formatDeduit(e.prix, e.prix_unite, e.unite);
      if (deduit) { e.format = deduit; e.format_deduit = true; }
    }
    // Doublon (même étiquette vue dans deux parties) : même libellé, même prix.
    const cle = `${normaliser(e.libelle)}|${e.prix ?? ""}|${normaliser(e.format)}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    etiquettes.push(e);
  }

  const visibles = Math.max(nombre(o?.etiquettes_visibles, 0, 500) ?? 0, etiquettes.length);
  let verdict: string = (VERDICTS as readonly string[]).includes(o?.verdict) ? o.verdict : (etiquettes.length ? "ok" : "pas_d_etiquette");
  // Beaucoup d'étiquettes vues mais très peu lues : c'est « trop loin », même
  // si le modèle a répondu « ok ».
  if (verdict === "ok" && visibles >= 4 && etiquettes.length / visibles < 0.4) verdict = "trop_loin";
  if (verdict === "ok" && etiquettes.length === 0) verdict = visibles > 0 ? "trop_loin" : "pas_d_etiquette";
  return { verdict, etiquettes_visibles: visibles, etiquettes };
}

type Journal = { log: (...a: unknown[]) => void; error: (...a: unknown[]) => void };

export function imagesDuCorps(corps: unknown): string[] {
  // deno-lint-ignore no-explicit-any
  const c = corps as any;
  const images = Array.isArray(c?.images) ? c.images.filter((x: unknown) => typeof x === "string" && x) : [];
  if (images.length === 0) throw new Error("images manquantes");
  if (images.length > MAX_PARTIES) throw new Error("Trop de parties");
  if (images.reduce((s: number, x: string) => s + x.length, 0) > 12_000_000) throw new Error("Photo trop lourde");
  return images;
}

export async function lireRayon({ images, apiKey, fetchFn, journal = console, mode = "classique" }: {
  images: string[];
  mode?: "classique" | "fin";
  apiKey: string | undefined;
  fetchFn: typeof fetch;
  journal?: Journal;
}) {
  if (!apiKey) throw new Error("OPENROUTER_API_KEY non configurée côté serveur");
  const debut = Date.now();
  const r = await fetchFn("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify(construireCorps(images, mode)),
  });
  // deno-lint-ignore no-explicit-any
  const data: any = await r.json();
  if (!r.ok) {
    journal.error("[lire-etiquettes-rayon] OpenRouter non-2xx", r.status, JSON.stringify(data?.error ?? null));
    throw new Error(data?.error?.message || `Erreur HTTP ${r.status}`);
  }
  const lecture = analyserReponse(data?.choices?.[0]?.message?.content || "");
  const resultat = {
    ...lecture,
    modele: data?.model ?? null,
    duree_ms: Date.now() - debut,
    jetons_entree: data?.usage?.prompt_tokens ?? null,
    jetons_sortie: data?.usage?.completion_tokens ?? null,
  };
  // Journal : des comptes seulement.
  journal.log("[lire-etiquettes-rayon] ok", JSON.stringify({
    verdict: lecture.verdict, visibles: lecture.etiquettes_visibles, lues: lecture.etiquettes.length,
    controle_ok: lecture.etiquettes.filter(e => e.controle === "ok").length,
    parties: images.length, modele: resultat.modele, duree_ms: resultat.duree_ms,
    jetons: [resultat.jetons_entree, resultat.jetons_sortie],
  }));
  return resultat;
}
