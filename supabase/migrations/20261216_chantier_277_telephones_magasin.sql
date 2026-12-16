-- Chantier 277 (16/12/2026) — numéros de téléphone appris sur les tickets, par magasin.
-- Sert à reconnaître le magasin quand le ticket n'imprime pas d'adresse.
-- Essai à blanc passé le 16/12 à 17h38 (annulé). À appliquer après feu vert écrit de François.
create table public.telephones_magasin (
  id uuid primary key default gen_random_uuid(),
  magasin_id uuid not null references public.magasins(id) on update cascade on delete cascade,
  telephone text not null check (telephone ~ '^0[1-9][0-9]{8}$'),
  nb_vues integer not null default 1,
  cree_par uuid,
  cree_le timestamptz not null default now(),
  vu_le timestamptz not null default now(),
  unique (magasin_id, telephone)
);
alter table public.telephones_magasin enable row level security;
create policy telephones_magasin_lecture on public.telephones_magasin for select to authenticated using (true);
revoke all on public.telephones_magasin from anon, public;
grant select on public.telephones_magasin to authenticated;

-- Écriture uniquement par cette fonction : utilisateur connecté, numéro bien formé,
-- magasin actif, un ticket de cet utilisateur dans ce magasin depuis moins de 24 h,
-- numéro pas déjà porté par un autre magasin, 5 numéros au plus par magasin.
create function public.memoriser_telephone_magasin(p_magasin_id uuid, p_telephone text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v_uid uuid := auth.uid(); v_tel text := regexp_replace(coalesce(p_telephone,''), '\D', '', 'g');
begin
  if v_uid is null then return jsonb_build_object('succes', false, 'raison', 'non_connecte'); end if;
  if v_tel !~ '^0[1-9][0-9]{8}$' then return jsonb_build_object('succes', false, 'raison', 'numero_invalide'); end if;
  if not exists (select 1 from magasins m where m.id = p_magasin_id and m.statut = 'actif') then
    return jsonb_build_object('succes', false, 'raison', 'magasin_inconnu'); end if;
  if not exists (select 1 from tickets t where t.utilisateur_id = v_uid and t.magasin_id = p_magasin_id and t.cree_le > now() - interval '24 hours') then
    return jsonb_build_object('succes', false, 'raison', 'pas_de_ticket_recent'); end if;
  if exists (select 1 from magasins m where m.id <> p_magasin_id and regexp_replace(coalesce(m.telephone,''), '\D', '', 'g') = v_tel)
     or exists (select 1 from telephones_magasin t where t.magasin_id <> p_magasin_id and t.telephone = v_tel) then
    return jsonb_build_object('succes', false, 'raison', 'numero_deja_ailleurs'); end if;
  if not exists (select 1 from telephones_magasin t where t.magasin_id = p_magasin_id and t.telephone = v_tel)
     and (select count(*) from telephones_magasin t where t.magasin_id = p_magasin_id) >= 5 then
    return jsonb_build_object('succes', false, 'raison', 'plafond'); end if;
  insert into telephones_magasin (magasin_id, telephone, cree_par) values (p_magasin_id, v_tel, v_uid)
    on conflict (magasin_id, telephone) do update set nb_vues = telephones_magasin.nb_vues + 1, vu_le = now();
  return jsonb_build_object('succes', true, 'telephone', v_tel);
end $f$;
revoke all on function public.memoriser_telephone_magasin(uuid, text) from public, anon;
grant execute on function public.memoriser_telephone_magasin(uuid, text) to authenticated;
