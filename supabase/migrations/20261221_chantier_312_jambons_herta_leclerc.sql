-- Chantier 312 — 3 prix de jambon Herta chez Leclerc (reste de l'incident du 07/08/2026).
-- Feu vert écrit de François le 21/12/2026 à 11h55. APPLIQUÉ le 21/12/2026 par le
-- connecteur Supabase (trace seulement : ne pas rejouer).
-- Source exacte : scripts/import_drive_sormiou_masse_2026-07-14.csv (prix du paquet,
-- contenance). Chaque prix au kilo retombe au centime sur le prix en base.
-- Sauvegarde AVANT : public._sauv_jambon_herta_312 (5 lignes : 3 prix, 2 variantes).
-- Retour arrière :
--   update prix p set prix_total = (s.avant->>'prix_total')::numeric, variante_produit_id = (s.avant->>'variante_produit_id')::uuid
--     from _sauv_jambon_herta_312 s where s.quoi = 'prix' and s.id = p.id;
--   update variantes_produit v set actif = true from _sauv_jambon_herta_312 s where s.quoi = 'variante' and s.id = v.id;
with cible(prix_id, ancien_prix, ancienne_variante, nouveau_prix, nouvelle_variante) as (values
  ('99dd6368-7072-47b9-8f7a-22d6b787d035'::uuid, 11.88, '91a453f8-1bc6-401f-baa7-7e99f88e29f4'::uuid, 2.02, '7991c501-9fb5-4870-87b7-6922fcdb8ca8'::uuid), -- étouffée x4, 170 g
  ('f8ae08f1-266b-4cdd-b6ea-b47c4c561297'::uuid, 11.25, '91a453f8-1bc6-401f-baa7-7e99f88e29f4'::uuid, 2.87, '04c47f71-825e-4846-b716-dc326f51e4f7'::uuid), -- étouffée x6, 255 g
  ('2f8d1c38-b7cc-4ce0-9b5a-4bc6fa041fdc'::uuid, 17.36, 'eded5af8-45d6-4ec3-8d65-a4b57a682a8a'::uuid, 2.43, 'c29e59f9-6acf-4b24-b6eb-d32a60252437'::uuid)) -- -25 % de sel sans nitrite x4, 140 g
update prix p set prix_total = c.nouveau_prix, variante_produit_id = c.nouvelle_variante
  from cible c join variantes_produit nv on nv.id = c.nouvelle_variante
  where p.id = c.prix_id and p.prix_total = c.ancien_prix and p.variante_produit_id = c.ancienne_variante and nv.produit_id = p.produit_id and nv.actif;
-- Les deux variantes factices « Herta · 1 kg » (quantite_fiable = false), vidées : désactivées, jamais supprimées.
update variantes_produit v set actif = false
  where v.id in ('91a453f8-1bc6-401f-baa7-7e99f88e29f4','eded5af8-45d6-4ec3-8d65-a4b57a682a8a') and v.quantite_fiable = false
    and not exists (select 1 from prix p where p.variante_produit_id = v.id)
    and not exists (select 1 from lignes_ticket l where l.variante_produit_id = v.id)
    and not exists (select 1 from liste_courses lc where lc.variante_produit_id = v.id)
    and not exists (select 1 from codes_barres_variante c where c.variante_produit_id = v.id);
