// Chantier 259 (07/12/2026) — lecture de l'ÉTIQUETTE DE BALANCE d'un fruit ou
// d'un légume pesé (photo). Rend { lisible, libelle, poids_kg, prix_kg,
// prix_total } : ce que l'étiquette imprime, rien de plus. Aucune écriture :
// l'app montre la lecture, la compare au ticket, et l'utilisateur confirme.
// Sans dépendance (testé par vitest comme scan-ticket/lecture.ts).

// Mêmes modèles et même hébergeur que la lecture des tickets (chantier 237).
export const MODELES_ETIQUETTE = [
  "anthropic/claude-sonnet-4.6",
  "anthropic/claude-sonnet-4.5",
  "anthropic/claude-haiku-4.5",
];
export const FOURNISSEUR = { order: ["anthropic"], allow_fallbacks: false };

export const CONSIGNE_ETIQUETTE = `Cette photo montre une ÉTIQUETTE DE BALANCE de supermarché, collée sur un sachet de fruits ou de légumes pesés (ou une étiquette de rayon à la coupe).
Lis UNIQUEMENT ce qui est imprimé et réponds par un seul objet JSON, sans texte autour :
{"lisible": true|false, "libelle": texte ou null, "poids_kg": nombre ou null, "prix_kg": nombre ou null, "prix_total": nombre ou null}
- "libelle" : le nom du produit imprimé (ex. "CAROTTE VRAC").
- "poids_kg" : le POIDS NET en KILOGRAMMES. Une étiquette en grammes ("256 g") donne 0.256. Ne confonds pas avec la tare.
- "prix_kg" : le prix au kilo en euros ("1,49 €/kg" -> 1.49).
- "prix_total" : le prix à payer en euros ("0,38 €" -> 0.38).
- Virgule française -> point décimal. Pas de symbole dans les nombres.
- NE JAMAIS INVENTER : une valeur illisible, coupée ou absente vaut null. Ne la calcule pas à partir des autres.
- "lisible" : false si ce n'est pas une étiquette de balance ou si rien n'est lisible.`;

export function construireCorps(imageBase64: string) {
  return {
    model: MODELES_ETIQUETTE[0],
    models: MODELES_ETIQUETTE,
    provider: FOURNISSEUR,
    max_tokens: 400,
    temperature: 0,
    messages: [{
      role: "user",
      content: [
        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
        { type: "text", text: CONSIGNE_ETIQUETTE },
      ],
    }],
  };
}

export const LECTURE_VIDE = { lisible: false, libelle: null, poids_kg: null, prix_kg: null, prix_total: null };

function nombre(v: unknown, min: number, max: number): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", ".").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

// Réponse du modèle -> lecture propre. Valeurs hors bornes -> null.
export function analyserReponse(texte: string) {
  const clean = String(texte || "").replace(/```json|```/g, "").trim();
  const d = clean.indexOf("{");
  const f = clean.lastIndexOf("}");
  if (d < 0 || f <= d) return { ...LECTURE_VIDE };
  // deno-lint-ignore no-explicit-any
  let o: any;
  try { o = JSON.parse(clean.slice(d, f + 1)); } catch { return { ...LECTURE_VIDE }; }
  const lecture = {
    lisible: o?.lisible !== false,
    libelle: typeof o?.libelle === "string" && o.libelle.trim() ? o.libelle.trim().slice(0, 80) : null,
    poids_kg: nombre(o?.poids_kg, 0.005, 30),
    prix_kg: nombre(o?.prix_kg, 0.05, 300),
    prix_total: nombre(o?.prix_total, 0.01, 500),
  };
  if (lecture.poids_kg == null && lecture.prix_kg == null && lecture.prix_total == null) lecture.lisible = false;
  return lecture;
}

type Journal = { log: (...a: unknown[]) => void; error: (...a: unknown[]) => void };

export async function lireEtiquette({ corps, apiKey, fetchFn, journal = console }: {
  corps: { imageBase64?: unknown } | null;
  apiKey: string | undefined;
  fetchFn: typeof fetch;
  journal?: Journal;
}) {
  const image = typeof corps?.imageBase64 === "string" ? corps.imageBase64 : "";
  if (!image) throw new Error("imageBase64 manquant");
  if (image.length > 8_000_000) throw new Error("Photo trop lourde");
  if (!apiKey) throw new Error("OPENROUTER_API_KEY non configurée côté serveur");
  const r = await fetchFn("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify(construireCorps(image)),
  });
  // deno-lint-ignore no-explicit-any
  const data: any = await r.json();
  if (!r.ok) {
    journal.error("[lire-etiquette-poids] OpenRouter non-2xx", r.status, JSON.stringify(data?.error ?? null));
    throw new Error(data?.error?.message || `Erreur HTTP ${r.status}`);
  }
  const lecture = analyserReponse(data?.choices?.[0]?.message?.content || "");
  journal.log("[lire-etiquette-poids] ok", JSON.stringify({ ...lecture, modele: data?.model ?? null, fournisseur: data?.provider ?? null }));
  return lecture;
}
