-- Chantier 313 (31/12/2026) — « Prix au kilo » : créer le produit quand il
-- n'existe pas dans le catalogue (constat François : sole et langoustines du
-- ticket Carrefour La Pioline, « Aucun produit trouvé », bouton gris).
--
-- Une seule fonction, tout ou rien : elle crée la fiche au poids (ou reprend
-- la fiche du même nom dans le même rayon), la met dans la file
-- fiches_a_verifier, puis passe la main à enregistrer_prix_etiquette_poids.
-- Si le prix est refusé (poids × prix au kilo ≠ ticket…), rien n'est créé.
-- Réservée aux comptes de confiance (peut_valider_soi_meme) : les autres
-- reçoivent le code RESERVE et rien n'est écrit.
--
-- Retour arrière : drop function public.creer_produit_et_prix_etiquette_poids(uuid, text, uuid, numeric, numeric);
create or replace function public.creer_produit_et_prix_etiquette_poids(
  p_ligne_ticket_id uuid, p_nom text, p_sous_categorie_id uuid, p_poids_kg numeric, p_prix_kg numeric)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'extensions'
as $function$
declare
  v_user uuid := auth.uid();
  v_proprio uuid;
  v_nom text := btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g'));
  v_produit uuid;
  v_type text;
  v_actif boolean;
  v_slug text;
  v_cree boolean := false;
  v_rep jsonb;
begin
  if v_user is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select t.utilisateur_id into v_proprio
    from public.lignes_ticket lt join public.tickets t on t.id = lt.ticket_id
   where lt.id = p_ligne_ticket_id;
  if not found then return jsonb_build_object('succes', false, 'code', 'LIGNE_INTROUVABLE', 'message', 'Ligne de ticket introuvable.'); end if;
  if v_proprio <> v_user then raise exception 'NOT_AUTHORIZED'; end if;

  if not public.peut_valider_soi_meme() then
    return jsonb_build_object('succes', false, 'code', 'RESERVE', 'message', 'La création d''un produit n''est pas encore ouverte à ton compte.');
  end if;

  if length(v_nom) < 3 or length(v_nom) > 60 or v_nom !~ '[[:alpha:]]{3}' or v_nom ~ '\d' then
    return jsonb_build_object('succes', false, 'code', 'NOM_INVALIDE', 'message', 'Donne un nom simple, sans chiffre ni poids (ex. « Filet de sole »).');
  end if;
  v_nom := upper(left(v_nom, 1)) || substr(v_nom, 2);

  if not exists (
    select 1 from public.sous_categories sc join public.categories c on c.id = sc.categorie_id
     where sc.id = p_sous_categorie_id and sc.actif and c.visible is not false
       and sc.id <> 'cba4251f-28b5-4f0d-bfb6-70af5c802205'
  ) then
    return jsonb_build_object('succes', false, 'code', 'RAYON_INVALIDE', 'message', 'Choisis un rayon.');
  end if;

  -- Même nom (sans accents ni majuscules) déjà dans ce rayon : on reprend la fiche.
  select id, type_unite, actif into v_produit, v_type, v_actif
    from public.produits
   where sous_categorie_id = p_sous_categorie_id
     and lower(extensions.unaccent(nom_reference)) = lower(extensions.unaccent(v_nom))
   order by actif desc, cree_le limit 1;
  if v_produit is not null and (not v_actif or v_type is distinct from 'poids') then
    return jsonb_build_object('succes', false, 'code', 'NOM_DEJA_PRIS', 'message', 'Un produit porte déjà ce nom dans ce rayon, mais il n''est pas vendu au poids.');
  end if;

  -- Bloc « tout ou rien » : si le prix est refusé, la fiche créée est annulée
  -- avec lui (le bloc est défait en entier) et le refus est rendu tel quel.
  begin
    if v_produit is null then
      v_slug := trim(both '-' from regexp_replace(lower(extensions.unaccent(v_nom)), '[^a-z0-9]+', '-', 'g'));
      if v_slug = '' then v_slug := 'produit'; end if;
      if exists (select 1 from public.produits where slug = v_slug) then v_slug := v_slug || '-' || left(md5(random()::text), 4); end if;
      insert into public.produits (nom_reference, slug, sous_categorie_id, type_unite, unite_base, actif)
      values (v_nom, v_slug, p_sous_categorie_id, 'poids', 'kg', true) returning id into v_produit;
      v_cree := true;
    end if;

    v_rep := public.enregistrer_prix_etiquette_poids(p_ligne_ticket_id, v_produit, p_poids_kg, p_prix_kg);
    if coalesce((v_rep->>'succes')::boolean, false) is not true then
      raise exception 'PRIX_REFUSE' using errcode = 'PM313';
    end if;

    if v_cree then
      insert into public.fiches_a_verifier (produit_id, variante_produit_id, raisons, off, cree_par)
      values (v_produit, nullif(v_rep->>'variante_id', '')::uuid, array['creee_depuis_etiquette'],
              jsonb_build_object('nom_saisi', v_nom), v_user);
    end if;
  exception when sqlstate 'PM313' then
    return v_rep;
  end;

  return v_rep || jsonb_build_object('produit_id', v_produit, 'nom', v_nom, 'fiche_creee', v_cree);
end;
$function$;

revoke all on function public.creer_produit_et_prix_etiquette_poids(uuid, text, uuid, numeric, numeric) from public, anon;
grant execute on function public.creer_produit_et_prix_etiquette_poids(uuid, text, uuid, numeric, numeric) to authenticated, service_role;
