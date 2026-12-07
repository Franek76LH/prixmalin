-- Chantier 259 (07/12/2026) — fruits et légumes AU POIDS : prix au kilo lu sur
-- l'étiquette de la balance (photo) ou tapé à la main.
--
-- Convention déjà en place (fiches « Fruits frais » / « Légumes frais ») : un
-- produit vendu au poids a un format « 1 kg » (sans marque) et le prix rangé
-- dessus EST le prix au kilo. Le comparateur calcule donc le bon €/kg.
--
-- enregistrer_prix_etiquette_poids(ligne, produit, poids_kg, prix_kg) :
--   1. contrôles : ligne du compte connecté, produit actif vendu au poids,
--      poids et prix au kilo plausibles, poids × prix au kilo = prix de la
--      ligne du ticket (à 3 centimes ou 5 % près) ;
--   2. format « 1 kg » sans marque du produit : trouvé, sinon créé (comptes de
--      confiance seulement, comme le 254) ;
--   3. rattachement par corriger_association_ligne_ticket (ligne, prix,
--      historique, mémoire) ;
--   4. le prix de la ligne devient le prix au kilo (prix_total = €/kg), avec
--      le poids et le €/kg en référence ; « valide » pour un compte de
--      confiance, « en_attente » sinon ;
--   5. la mémoire d'enseigne garde le PRODUIT mais pas le format « 1 kg » :
--      le prochain ticket « CAROTTE VRAC 0,39 » ne doit jamais ranger 0,39 €
--      comme un prix au kilo.
create or replace function public.enregistrer_prix_etiquette_poids(
  p_ligne_ticket_id uuid,
  p_produit_id uuid,
  p_poids_kg numeric,
  p_prix_kg numeric
) returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'extensions'
as $function$
declare
  v_user uuid := auth.uid();
  v_ligne record;
  v_total numeric;
  v_type text;
  v_actif boolean;
  v_var uuid;
  v_confiance boolean := public.peut_valider_soi_meme();
  v_rep jsonb;
  v_nb int;
  v_enseigne uuid;
  v_norm text;
begin
  if v_user is null then raise exception 'NOT_AUTHENTICATED'; end if;

  select lt.id, lt.libelle_ticket, lt.prix_unitaire, lt.quantite, lt.montant_brut, t.utilisateur_id, t.magasin_id
    into v_ligne
    from public.lignes_ticket lt join public.tickets t on t.id = lt.ticket_id
   where lt.id = p_ligne_ticket_id;
  if not found then return jsonb_build_object('succes', false, 'code', 'LIGNE_INTROUVABLE', 'message', 'Ligne de ticket introuvable.'); end if;
  if v_ligne.utilisateur_id <> v_user then raise exception 'NOT_AUTHORIZED'; end if;

  select type_unite, actif into v_type, v_actif from public.produits where id = p_produit_id;
  if not found or not v_actif then return jsonb_build_object('succes', false, 'code', 'PRODUIT_INTROUVABLE', 'message', 'Produit introuvable.'); end if;
  if v_type is distinct from 'poids' then
    return jsonb_build_object('succes', false, 'code', 'PAS_AU_POIDS', 'message', 'Ce produit n''est pas vendu au poids.');
  end if;

  if p_poids_kg is null or p_poids_kg < 0.005 or p_poids_kg > 30
     or p_prix_kg is null or p_prix_kg < 0.05 or p_prix_kg > 300 then
    return jsonb_build_object('succes', false, 'code', 'VALEURS_IMPOSSIBLES', 'message', 'Poids ou prix au kilo impossible.');
  end if;

  v_total := coalesce(nullif(v_ligne.montant_brut, 0), v_ligne.prix_unitaire * coalesce(nullif(v_ligne.quantite, 0), 1));
  if v_total is null or abs(round(p_poids_kg * p_prix_kg, 2) - v_total) > greatest(0.03, v_total * 0.05) then
    return jsonb_build_object('succes', false, 'code', 'INCOHERENT', 'message', 'Le poids et le prix au kilo ne donnent pas le prix du ticket.',
                              'prix_ticket', v_total, 'prix_calcule', round(p_poids_kg * p_prix_kg, 2));
  end if;

  select id into v_var from public.variantes_produit
   where produit_id = p_produit_id and actif and marque_id is null
     and quantite_nette = 1 and lower(unite_quantite) = 'kg' and coalesce(nombre_unites, 1) = 1
   order by est_bio, cree_le limit 1;
  if v_var is null and v_confiance then
    insert into public.variantes_produit (produit_id, quantite_nette, unite_quantite, nombre_unites)
    values (p_produit_id, 1, 'kg', 1) returning id into v_var;
  end if;

  v_rep := public.corriger_association_ligne_ticket(p_ligne_ticket_id, p_produit_id, v_var);
  if coalesce((v_rep->>'succes')::boolean, false) is not true then
    return jsonb_build_object('succes', false, 'code', 'RATTACHEMENT', 'message', coalesce(v_rep->>'message', 'Rattachement refusé.'));
  end if;

  update public.prix set
    prix_total = round(p_prix_kg, 2),
    quantite_reference = round(p_poids_kg, 3),
    prix_unite_reference = round(p_prix_kg, 2),
    unite_prix_reference = 'kg',
    statut_validation = case when v_confiance and v_var is not null then 'valide' else 'en_attente' end,
    valide_le = case when v_confiance and v_var is not null then coalesce(valide_le, now()) else null end
  where ligne_ticket_id = p_ligne_ticket_id and archive = false;
  get diagnostics v_nb = row_count;

  -- Mémoire d'enseigne : produit gardé, format « 1 kg » retiré (voir 5.).
  select m.enseigne_id into v_enseigne from public.magasins m where m.id = v_ligne.magasin_id;
  v_norm := public.normaliser_libelle_ticket(v_ligne.libelle_ticket);
  if v_enseigne is not null and v_norm is not null and v_var is not null then
    update public.correspondances_ticket_enseigne
       set variante_produit_id = null, modifie_le = now()
     where enseigne_id = v_enseigne and libelle_ticket_normalise = v_norm and variante_produit_id = v_var;
  end if;

  return jsonb_build_object(
    'succes', true,
    'variante_id', v_var,
    'prix_kg', round(p_prix_kg, 2),
    'poids_kg', round(p_poids_kg, 3),
    'nb_prix', v_nb,
    'valide', v_confiance and v_var is not null
  );
end;
$function$;

revoke all on function public.enregistrer_prix_etiquette_poids(uuid, uuid, numeric, numeric) from public, anon;
grant execute on function public.enregistrer_prix_etiquette_poids(uuid, uuid, numeric, numeric) to authenticated;
