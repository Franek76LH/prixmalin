// Chantier 278, étape 1 (16/12/2026) — donne UNE photo de rayon envoyée par un
// utilisateur, à qui présente un laissez-passer temporaire.
//
// Pourquoi : les photos sont dans un espace PRIVÉ. Pour les lire en
// conversation, Claude crée un laissez-passer de quelques minutes dans la table
// `laissez_passer_photos` (fermée à tous les comptes de l'app), puis ouvre
// l'adresse de cette fonction. Sans laissez-passer valable : refus, toujours.
// Aucune écriture, aucune liste : une photo à la fois, par son identifiant.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const texte = (statut: number, message: string) =>
  new Response(message, { status: statut, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return texte(405, "Refusé");
  const url = new URL(req.url);
  const jeton = url.searchParams.get("jeton") ?? "";
  const id = url.searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{64}$/.test(jeton) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return texte(403, "Refusé");

  const base = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: passe } = await base.from("laissez_passer_photos").select("expire_le").eq("jeton", jeton).maybeSingle();
  if (!passe || new Date(passe.expire_le).getTime() < Date.now()) return texte(403, "Refusé");

  const { data: envoi } = await base.from("envois_photos_rayon").select("chemin, etat").eq("id", id).maybeSingle();
  if (!envoi || envoi.etat === "supprime") return texte(404, "Introuvable");
  const { data: fichier, error } = await base.storage.from("photos-rayon").download(envoi.chemin);
  if (error || !fichier) {
    console.error("[photo-rayon] photo illisible", id, error?.message);
    return texte(404, "Introuvable");
  }
  console.log("[photo-rayon] ok", JSON.stringify({ id, octets: fichier.size }));
  return new Response(fichier, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
});
