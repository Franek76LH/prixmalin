-- Chantier 261 (07/12/2026) — ESSAI « étiquettes de rayon » (François seulement).
-- Table d'essai : ce que la fonction en ligne lire-etiquettes-rayon a lu sur une
-- photo de rayon (texte seulement, JAMAIS la photo). Aucun lien avec les prix,
-- produits, alias ou mémoires : rien de l'app ne la lit.
-- Retour arrière : drop table public.essais_etiquettes_rayon;
create table public.essais_etiquettes_rayon (
  id uuid primary key default gen_random_uuid(),
  utilisateur_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  magasin_id uuid null,
  cree_le timestamptz not null default now(),
  verdict text not null,
  etiquettes_visibles integer,
  etiquettes jsonb not null default '[]'::jsonb,
  nb_parties integer,
  mesures_photo jsonb,
  modele text,
  duree_ms integer,
  jetons_entree integer,
  jetons_sortie integer
);
comment on table public.essais_etiquettes_rayon is 'Chantier 261 — essai lecture des étiquettes de rayon (mode ombre, texte lu seulement, aucune photo).';
alter table public.essais_etiquettes_rayon enable row level security;
create policy essais_etiquettes_rayon_insert on public.essais_etiquettes_rayon
  for insert to authenticated with check (utilisateur_id = auth.uid());
create policy essais_etiquettes_rayon_select on public.essais_etiquettes_rayon
  for select to authenticated using (utilisateur_id = auth.uid());
revoke all on public.essais_etiquettes_rayon from anon;
revoke all on public.essais_etiquettes_rayon from authenticated;
grant select, insert on public.essais_etiquettes_rayon to authenticated;
