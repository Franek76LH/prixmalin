-- Chantier 254 (06/12/2026) — « Tu as acheté un lot ? »
-- Ticket « 3X400G POLPA FINE » + code-barres d'UNE boîte de 400 g : le prix doit
-- aller sur le format « 3 × 400 g ». Ces deux fonctions trouvent ou créent ce
-- format. Création réservée aux comptes de confiance (peut_valider_soi_meme).
-- N'écrit QUE dans variantes_produit (aucun prix, aucun code-barres).
-- Retour arrière : drop function public.variante_lot_scan(uuid, integer); drop function public._libelle_lot(integer, numeric, text);

create or replace function public._libelle_lot(p_n integer, p_q numeric, p_u text) returns text
language sql immutable set search_path to 'pg_catalog' as $x$
  select p_n || ' × ' ||
    case
      when lower(p_u) = 'kg' and p_q < 1 then rtrim(rtrim((p_q*1000)::text, '0'), '.') || ' g'
      when lower(p_u) = 'l' and p_q < 1 then rtrim(rtrim((p_q*100)::text, '0'), '.') || ' cl'
      else replace(rtrim(rtrim(p_q::text, '0'), '.'), '.', ',') || ' ' || case lower(p_u) when 'l' then 'L' else lower(p_u) end
    end
$x$;
revoke all on function public._libelle_lot(integer, numeric, text) from public, anon, authenticated;

create or replace function public.variante_lot_scan(p_variante_unite uuid, p_nombre_unites integer)
returns uuid language plpgsql security definer
set search_path to 'pg_catalog','public','extensions'
as $fn$
declare
  v public.variantes_produit%rowtype;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_nombre_unites is null or p_nombre_unites < 2 or p_nombre_unites > 24 then return null; end if;
  select * into v from public.variantes_produit where id = p_variante_unite and actif;
  if not found or coalesce(v.nombre_unites, 1) <> 1 or v.quantite_nette is null or v.unite_quantite is null then return null; end if;

  select id into v_id from public.variantes_produit
   where produit_id = v.produit_id and actif
     and marque_id is not distinct from v.marque_id
     and est_bio = v.est_bio
     and nombre_unites = p_nombre_unites
     and unite_quantite = v.unite_quantite
     and quantite_nette = v.quantite_nette
   order by cree_le limit 1;
  if v_id is not null then return v_id; end if;

  if not public.peut_valider_soi_meme() then return null; end if;

  insert into public.variantes_produit (produit_id, marque_id, quantite_nette, unite_quantite, nombre_unites, est_bio, quantite_fiable, libelle)
  values (v.produit_id, v.marque_id, v.quantite_nette, v.unite_quantite, p_nombre_unites, v.est_bio, v.quantite_fiable,
          public._libelle_lot(p_nombre_unites, v.quantite_nette, v.unite_quantite))
  returning id into v_id;
  return v_id;
end;
$fn$;
revoke all on function public.variante_lot_scan(uuid, integer) from public, anon;
grant execute on function public.variante_lot_scan(uuid, integer) to authenticated;
