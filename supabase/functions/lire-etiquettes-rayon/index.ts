import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { imagesDuCorps, lireRayon } from "./logique.ts";

// Chantier 261 — ESSAI « étiquettes de rayon » (voir logique.ts).
// Réservé au compte de François pendant l'essai (chaque appel coûte de l'IA).
// Écrit seulement dans la table d'essai `essais_etiquettes_rayon` (texte lu,
// jamais la photo), avec la session de l'utilisateur (règles d'accès de la table).
const COMPTES_ESSAI = new Set(["45bbebbd-c95c-4fda-8206-b6938505cbdd"]);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Non autorisé" }, 401);
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "Non autorisé" }, 401);
  if (!COMPTES_ESSAI.has(user.id)) return json({ error: "Essai réservé" }, 403);

  try {
    // deno-lint-ignore no-explicit-any
    const corps: any = await req.json();
    // Chantier 273 (09/12, 20h40) — lecture en détail EN PAUSE : l'essai a montré
    // qu'elle coûte ~20 centimes par photo sans lire la petite colonne. Refus
    // AVANT tout appel payant (les photos en attente sur le téléphone ne coûtent rien).
    if (corps?.mode === "fin" || corps?.mesures?.lot) return json({ error: "Lecture en détail en pause" }, 400);
    const images = imagesDuCorps(corps);
    const lecture = await lireRayon({ images, apiKey: Deno.env.get("OPENROUTER_API_KEY"), fetchFn: fetch, mode: corps?.mode === "fin" ? "fin" : "classique" });

    // Table d'essai : jamais bloquant (une erreur d'écriture n'empêche pas la réponse).
    let essaiId: string | null = null;
    try {
      const { data, error } = await supabase.from("essais_etiquettes_rayon").insert({
        utilisateur_id: user.id,
        magasin_id: typeof corps?.magasinId === "string" && /^[0-9a-f-]{36}$/i.test(corps.magasinId) ? corps.magasinId : null,
        verdict: lecture.verdict,
        etiquettes_visibles: lecture.etiquettes_visibles,
        etiquettes: lecture.etiquettes,
        nb_parties: images.length,
        mesures_photo: corps?.mesures && typeof corps.mesures === "object" ? corps.mesures : null,
        modele: lecture.modele,
        duree_ms: lecture.duree_ms,
        jetons_entree: lecture.jetons_entree,
        jetons_sortie: lecture.jetons_sortie,
      }).select("id").single();
      if (error) console.error("[lire-etiquettes-rayon] table d'essai", error.message);
      essaiId = data?.id ?? null;
    } catch (e) {
      console.error("[lire-etiquettes-rayon] table d'essai", (e as Error)?.message);
    }
    return json({ ...lecture, essai_id: essaiId });
  } catch (err) {
    console.error("[lire-etiquettes-rayon] echec", (err as Error)?.message);
    return json({ error: (err as Error)?.message || "Lecture impossible" }, 400);
  }
});
