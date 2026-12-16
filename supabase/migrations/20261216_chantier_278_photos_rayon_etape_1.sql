-- Chantier 278, étape 1 (16/12/2026) — photos de rayon envoyées à l'équipe.
-- Appliquée le 16/12 à 18h02 après essai à blanc (feu vert de François : « go », 17h58).
-- Étape 1 : dépôt réservé au compte de François (identifiant en dur dans les règles).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos-rayon', 'photos-rayon', false, 8388608, array['image/jpeg']);
create policy photos_rayon_depot on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-rayon' and (storage.foldername(name))[1] = auth.uid()::text
              and auth.uid() = '45bbebbd-c95c-4fda-8206-b6938505cbdd'::uuid);
create policy photos_rayon_lecture_par_auteur on storage.objects for select to authenticated
  using (bucket_id = 'photos-rayon' and (storage.foldername(name))[1] = auth.uid()::text);
create table public.envois_photos_rayon (
  id uuid primary key default gen_random_uuid(),
  utilisateur_id uuid not null default auth.uid(),
  magasin_id uuid references public.magasins(id) on update cascade on delete set null,
  chemin text not null unique,
  largeur integer, hauteur integer, mesures jsonb,
  etat text not null default 'recu' check (etat in ('recu','lu','ecrit','ecarte','supprime')),
  prix_ajoutes integer,
  cree_le timestamptz not null default now(),
  traite_le timestamptz
);
alter table public.envois_photos_rayon enable row level security;
create policy envois_photos_rayon_depot on public.envois_photos_rayon for insert to authenticated
  with check (utilisateur_id = auth.uid() and chemin like auth.uid()::text || '/%'
              and auth.uid() = '45bbebbd-c95c-4fda-8206-b6938505cbdd'::uuid);
create policy envois_photos_rayon_lecture_par_auteur on public.envois_photos_rayon for select to authenticated
  using (utilisateur_id = auth.uid());
revoke all on public.envois_photos_rayon from anon, public;
grant select, insert on public.envois_photos_rayon to authenticated;
-- Laissez-passer temporaires pour la fonction en ligne photo-rayon (fermée à tous les comptes).
create table public.laissez_passer_photos (
  jeton text primary key, expire_le timestamptz not null, cree_le timestamptz not null default now());
alter table public.laissez_passer_photos enable row level security;
revoke all on public.laissez_passer_photos from anon, authenticated, public;
