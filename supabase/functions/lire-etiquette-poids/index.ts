import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { lireEtiquette } from "./logique.ts";

// Chantier 259 — lecture de l'étiquette de balance (voir logique.ts).
// Authentification et CORS : identiques à scan-ticket. Aucune écriture.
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

  try {
    const lecture = await lireEtiquette({ corps: await req.json(), apiKey: Deno.env.get("OPENROUTER_API_KEY"), fetchFn: fetch });
    return json(lecture);
  } catch (err) {
    console.error("[lire-etiquette-poids] echec", (err as Error)?.message);
    return json({ error: (err as Error)?.message || "Lecture impossible" }, 400);
  }
});
