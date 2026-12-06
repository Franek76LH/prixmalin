-- Chantier 244 (06/12/2026) — Validation des scans : ranger et confirmer en UN appui.
-- ⚠️ PAS ENCORE APPLIQUÉ. À relire puis appliquer via le MCP Supabase après le feu vert écrit de François.
--
-- Trois fonctions, toutes réservées à l'administrateur (est_administrateur()) :
--   1. public._jsonb_ou_null(text)                      — lecture sûre du JSON de la lecture du ticket ;
--   2. public.infos_magasin_propositions_scan()         — LECTURE : magasin lu sur le ticket (store, address)
--      et magasin rattaché, pour chaque proposition en attente (garde-fou « magasin à vérifier ») ;
--   3. public.ranger_et_valider_proposition_scan(...)  — ÉCRITURE, en une transaction :
--      (a) fiche proposée (active) OU nouvelle fiche (nom générique, sans marque ni quantité) ;
--      (b) marque existante (même nom, sans casse ni accents) OU nouvelle marque NON distributeur ;
--      (c) variante existante de même (fiche + marque + format) OU nouvelle variante
--          (libellé lisible, quantite_fiable = true, actif = true) ;
--      (d) assigner_produit_proposition_scan puis valider_proposition_scan (existantes : elles relient
--          la ligne, créent le prix et l'alias, apprennent le code-barres et valident les points).
--      Toute erreur annule TOUT (fiche, marque, variante comprises) : un appel RPC est une transaction.
-- Mêmes conventions que creer_produit_depuis_code_barres : quantité en kg ou en l, slug sans accents
-- (suffixe aléatoire en cas de collision), comparaison des noms via extensions.unaccent.
--
-- Côté écran (ValidationScanSheet) : tant que ces fonctions n'existent pas, le bouton affiche
-- « Bientôt disponible » et le parcours manuel reste seul disponible.
--
-- Retour arrière :
--   DROP FUNCTION IF EXISTS public.ranger_et_valider_proposition_scan(uuid, uuid, text, uuid, text, numeric, text, integer, text);
--   DROP FUNCTION IF EXISTS public.infos_magasin_propositions_scan();
--   DROP FUNCTION IF EXISTS public._jsonb_ou_null(text);
--   (les fiches, marques et variantes déjà créées par la fonction restent : ce sont des données normales.)

-- ── 1. Lecture sûre d'un texte JSON (null s'il n'est pas du JSON valide) ──────────────────────────
CREATE OR REPLACE FUNCTION public._jsonb_ou_null(p_texte text)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'pg_catalog'
AS $function$
begin
  return p_texte::jsonb;
exception when others then
  return null;
end;
$function$;

REVOKE ALL ON FUNCTION public._jsonb_ou_null(text) FROM PUBLIC, anon, authenticated;

-- ── 2. Magasin lu sur le ticket / magasin rattaché (lecture, admin seulement) ────────────────────
-- La RLS « lecture propre » de tickets et lignes_ticket empêche l'admin de lire le ticket d'un autre
-- utilisateur depuis l'app : cette fonction ne rend que ce qu'il faut pour le garde-fou.
CREATE OR REPLACE FUNCTION public.infos_magasin_propositions_scan()
RETURNS TABLE (
  proposition_id uuid,
  store_lu text,
  adresse_lue text,
  magasin_nom text,
  magasin_ville text,
  magasin_code_postal text,
  enseigne_nom text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if not public.est_administrateur() then raise exception 'réservé admin'; end if;
  return query
    select p.id,
           nullif(btrim(left(o.lu ->> 'store', 120)), ''),
           nullif(btrim(left(o.lu ->> 'address', 200)), ''),
           m.nom,
           m.ville,
           m.code_postal,
           e.nom
    from public.propositions_liaison_scan p
    join public.lignes_ticket lt on lt.id = p.ligne_ticket_id
    join public.tickets t on t.id = lt.ticket_id
    left join public.magasins m on m.id = t.magasin_id
    left join public.enseignes e on e.id = m.enseigne_id
    cross join lateral (
      select case when jsonb_typeof(public._jsonb_ou_null(t.texte_ocr_brut)) = 'object'
                  then public._jsonb_ou_null(t.texte_ocr_brut) end as lu
    ) o
    where p.statut = 'en_attente';
end;
$function$;

REVOKE ALL ON FUNCTION public.infos_magasin_propositions_scan() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.infos_magasin_propositions_scan() TO authenticated;

-- ── 3. Ranger et confirmer en un appui (écriture, admin seulement) ───────────────────────────────
-- Paramètres : la fiche proposée (p_produit_id) OU le nom générique + le rayon d'une nouvelle fiche ;
-- la marque (facultative) ; le format affiché à l'écran (quantité en kg ou en l, nombre d'unités,
-- libellé lisible). Ce que l'admin a vu est exactement ce qui est enregistré.
CREATE OR REPLACE FUNCTION public.ranger_et_valider_proposition_scan(
  p_proposition_id uuid,
  p_produit_id uuid,
  p_nom_generique text,
  p_sous_categorie_id uuid,
  p_marque text,
  p_quantite_nette numeric,
  p_unite_quantite text,
  p_nombre_unites integer,
  p_libelle text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_prop          public.propositions_liaison_scan%rowtype;
  v_produit_id    uuid;
  v_sous_cat      uuid;
  v_nom           text := nullif(btrim(left(coalesce(p_nom_generique, ''), 60)), '');
  v_marque_txt    text := nullif(btrim(left(coalesce(p_marque, ''), 60)), '');
  v_marque_id     uuid;
  v_variante_id   uuid;
  v_unite         text := lower(btrim(coalesce(p_unite_quantite, '')));
  v_nb            integer := coalesce(p_nombre_unites, 1);
  v_libelle       text := nullif(btrim(left(coalesce(p_libelle, ''), 40)), '');
  v_slug          text;
  v_cree_fiche    boolean := false;
  v_cree_marque   boolean := false;
  v_cree_variante boolean := false;
  v_validation    jsonb;
begin
  if not public.est_administrateur() then raise exception 'réservé admin'; end if;

  -- La proposition : en attente, encore SANS produit (sinon « Confirmer » suffit).
  select * into v_prop from public.propositions_liaison_scan where id = p_proposition_id for update;
  if v_prop.id is null then raise exception 'proposition introuvable'; end if;
  if v_prop.statut <> 'en_attente' then raise exception 'proposition déjà traitée'; end if;
  if v_prop.produit_id is not null then
    raise exception 'proposition déjà rattachée à un produit : utilise « Confirmer »';
  end if;

  -- Format : uniquement kg ou l, quantité positive, 1 à 200 unités.
  if p_quantite_nette is null or p_quantite_nette <= 0 then raise exception 'format illisible : quantité manquante'; end if;
  if v_unite not in ('kg', 'l') then raise exception 'format illisible : unité « % » non prise en charge', v_unite; end if;
  if v_nb < 1 or v_nb > 200 then raise exception 'format illisible : % unités', v_nb; end if;

  -- (a) Fiche.
  if p_produit_id is not null then
    select id, sous_categorie_id into v_produit_id, v_sous_cat
    from public.produits where id = p_produit_id and actif;
    if v_produit_id is null then raise exception 'fiche proposée introuvable ou inactive'; end if;
  else
    if v_nom is null then raise exception 'nom de la nouvelle fiche manquant'; end if;
    select id into v_sous_cat from public.sous_categories where id = p_sous_categorie_id and actif;
    if v_sous_cat is null then raise exception 'rayon introuvable ou inactif'; end if;
    -- Une fiche active de même nom dans ce rayon existe déjà : on la réutilise (pas de doublon).
    select id into v_produit_id from public.produits
    where actif and sous_categorie_id = v_sous_cat
      and lower(extensions.unaccent(nom_reference)) = lower(extensions.unaccent(v_nom))
    limit 1;
    if v_produit_id is null then
      if exists (select 1 from public.produits where sous_categorie_id = v_sous_cat and nom_reference = v_nom) then
        raise exception 'une fiche inactive porte déjà ce nom dans ce rayon';
      end if;
      v_slug := trim(both '-' from regexp_replace(lower(extensions.unaccent(v_nom)), '[^a-z0-9]+', '-', 'g'));
      if v_slug = '' then v_slug := 'produit'; end if;
      if exists (select 1 from public.produits where slug = v_slug) then
        v_slug := v_slug || '-' || left(md5(random()::text), 4);
      end if;
      insert into public.produits (nom_reference, slug, sous_categorie_id, type_unite, unite_base, actif)
      values (v_nom, v_slug, v_sous_cat, case v_unite when 'kg' then 'poids' else 'volume' end, v_unite, true)
      returning id into v_produit_id;
      v_cree_fiche := true;
    end if;
  end if;

  -- (b) Marque (facultative).
  if v_marque_txt is not null then
    select id into v_marque_id from public.marques
    where lower(extensions.unaccent(nom)) = lower(extensions.unaccent(v_marque_txt))
    order by actif desc, cree_le
    limit 1;
    if v_marque_id is null then
      v_slug := trim(both '-' from regexp_replace(lower(extensions.unaccent(v_marque_txt)), '[^a-z0-9]+', '-', 'g'));
      if v_slug = '' then v_slug := 'marque'; end if;
      if exists (select 1 from public.marques where slug = v_slug) then
        v_slug := v_slug || '-' || left(md5(random()::text), 4);
      end if;
      insert into public.marques (nom, slug, est_mdd, actif)
      values (v_marque_txt, v_slug, false, true)
      returning id into v_marque_id;
      v_cree_marque := true;
    end if;
  end if;

  -- (c) Variante : même (fiche + marque + format) réutilisée (index uq_variantes_produit_actives_sans_doublon).
  -- Le catalogue garde aussi des variantes en g, ml et cl à côté des kg / l : la quantité est comparée
  -- une fois convertie (400 g = 0,4 kg), en préférant une variante déjà dans la même unité.
  select id into v_variante_id from public.variantes_produit
  where actif and produit_id = v_produit_id and marque_id is not distinct from v_marque_id
    and nombre_unites = v_nb
    and (case when lower(unite_quantite) in ('kg','g') then 'kg' when lower(unite_quantite) in ('l','cl','ml') then 'l' end) = v_unite
    and (case lower(unite_quantite) when 'g' then quantite_nette / 1000 when 'cl' then quantite_nette / 100 when 'ml' then quantite_nette / 1000 else quantite_nette end) = p_quantite_nette
  order by (unite_quantite = v_unite) desc
  limit 1;
  if v_variante_id is null then
    begin
      insert into public.variantes_produit (produit_id, marque_id, quantite_nette, unite_quantite, nombre_unites, libelle, actif, quantite_fiable)
      values (v_produit_id, v_marque_id, p_quantite_nette, v_unite, v_nb, v_libelle, true, true)
      returning id into v_variante_id;
      v_cree_variante := true;
    exception when unique_violation then
      -- Créée entre-temps par un autre appel : on reprend celle-là.
      select id into v_variante_id from public.variantes_produit
      where actif and produit_id = v_produit_id and marque_id is not distinct from v_marque_id
        and quantite_nette = p_quantite_nette and unite_quantite = v_unite and nombre_unites = v_nb
      limit 1;
      if v_variante_id is null then raise; end if;
    end;
  end if;

  -- (d) Les deux fonctions existantes, dans la même transaction.
  perform public.assigner_produit_proposition_scan(p_proposition_id, v_produit_id, v_variante_id);
  v_validation := public.valider_proposition_scan(p_proposition_id);
  if coalesce(v_validation ->> 'succes', 'true') = 'false' then
    raise exception '%', coalesce(v_validation ->> 'message', 'validation refusée');
  end if;

  return jsonb_build_object(
    'ok', true,
    'produit_id', v_produit_id,
    'variante_produit_id', v_variante_id,
    'marque_id', v_marque_id,
    'cree_fiche', v_cree_fiche,
    'cree_marque', v_cree_marque,
    'cree_variante', v_cree_variante,
    'validation', v_validation
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.ranger_et_valider_proposition_scan(uuid, uuid, text, uuid, text, numeric, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ranger_et_valider_proposition_scan(uuid, uuid, text, uuid, text, numeric, text, integer, text) TO authenticated;
