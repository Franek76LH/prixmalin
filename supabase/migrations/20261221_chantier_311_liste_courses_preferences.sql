-- Chantier 311 — « Préciser » un besoin : des préférences, pas des obligations.
-- Feu vert écrit de François le 21/12/2026 à 11h19. Appliquée le 21/12/2026
-- (essai à blanc annulé avant : « ESSAI OK : 9 lignes, 0 avec une valeur »).
-- Trois colonnes facultatives, vides par défaut : aucune ligne existante n'est modifiée.
-- Retour arrière :
--   alter table public.liste_courses
--     drop constraint liste_courses_minimum_complet,
--     drop constraint liste_courses_unite_min_check,
--     drop constraint liste_courses_quantite_min_positive,
--     drop column unite_min, drop column quantite_min, drop column marque_preferee_id;
alter table public.liste_courses
  add column marque_preferee_id uuid references public.marques(id) on delete set null,
  add column quantite_min numeric,
  add column unite_min text,
  add constraint liste_courses_quantite_min_positive check (quantite_min is null or quantite_min > 0),
  add constraint liste_courses_unite_min_check check (unite_min is null or unite_min in ('kg','l','pièce')),
  add constraint liste_courses_minimum_complet check ((quantite_min is null) = (unite_min is null));
comment on column public.liste_courses.marque_preferee_id is 'Chantier 311 — « plutôt cette marque » (préférence souple ; marque_id reste « cette marque, tous formats », stricte).';
comment on column public.liste_courses.quantite_min is 'Chantier 311 — quantité minimum souhaitée, dans unite_min (kg, l ou pièce).';
