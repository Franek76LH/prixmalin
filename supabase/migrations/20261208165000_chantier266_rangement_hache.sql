-- Chantier 266 (étape B, lot « haché ») — 08/12/2026, 16h50. Feu vert écrit de François à 16h47.
-- DÉJÀ APPLIQUÉ en base (connecteur Supabase) : ce fichier est la trace.
-- 10 fiches de haché de bœuf → 7. Aperçu montré avant, essai à blanc annulé avant l'écriture.
-- Contrôle : 15 prix actifs avant, 15 après ; aucun prix archivé par les fusions.
--
-- Sauvegardes (verrouillées) : public._sauv_hache_266_produits, _variantes, _prix, _alias,
--   _lignes_ticket, _codes_barres, _memoire_liste, _corresp, _listes, _favoris.
--
-- Retour arrière des 4 noms :
--   update public.produits p set nom_reference = s.nom_reference
--   from public._sauv_hache_266_produits s where s.id = p.id and p.actif;
-- Retour arrière des fusions : restaurer depuis les sauvegardes, table par table
--   (produits.actif, variantes_produit.produit_id / actif, prix, alias_produits,
--   lignes_ticket, codes_barres_variante) — feu vert de François avant.

-- 1. Fusions (procédure existante, qui re-pointe formats, prix, alias, lignes de ticket…)
select public.fusionner_fiches('061eef74-0079-4fb4-8151-82e0033d2741',            -- Viande hachée 15%
  array(select id from public.produits where nom_reference in ('Haché viande 15% mg', 'Haché vrac 15%') and actif));
select public.fusionner_fiches('b1000006-0000-0000-0000-000000000006',            -- Viande hachée
  array(select id from public.produits where nom_reference = 'Hache vrac' and actif));

-- 2. Noms : la précision écrite pareil partout, la marque hors du nom.
update public.produits set nom_reference = 'Viande hachée 15 % MG' where id = '061eef74-0079-4fb4-8151-82e0033d2741';
update public.produits set nom_reference = 'Viande hachée 5 % MG'  where nom_reference = 'Viande hachée 5% MG Férial';
update public.produits set nom_reference = 'Steak haché 15 % MG'   where nom_reference = 'Steak haché pur bœuf 15% MG';
update public.produits set nom_reference = 'Steak haché 5 % MG'    where nom_reference = 'Steak haché pur bœuf 5% MG';
