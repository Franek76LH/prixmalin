-- Chantier 258 — appliqué en base le 07/12/2026 15h08 (feu vert écrit de François 15h06, « ok go »).
-- Sauvegardes : _sauv_marques_258 (3 lignes), _sauv_prix_258 (2 lignes), RLS.
-- 1) Marques « Carrefour » et « Carrefour BIO » -> marque distributeur Carrefour (5 prix).
-- 2) Marque fantôme « Crème » (aucune variante, aucune liste) supprimée.
-- 3) Ticket Carrefour Bonneveine du 10/07 : « 6X1L BP LT MONT UH » (du lait rangé en eau
--    plate, 6,78 €) et « 6X1.5L CRISTALINE » à 6,00 € -> prix « en_attente » (plus comptés).
-- Retour arrière :
--   insert into marques select * from _sauv_marques_258 s where not exists (select 1 from marques m where m.id = s.id);
--   update marques m set est_mdd = s.est_mdd, enseigne_id = s.enseigne_id from _sauv_marques_258 s where s.id = m.id;
--   update prix p set statut_validation = s.statut_validation from _sauv_prix_258 s where s.id = p.id;
update public.marques set est_mdd = true, enseigne_id = '1dc405a5-fb30-447c-a766-f26802ed487a'
 where id in ('27f96dbf-cd3d-40b3-abaa-5965fbca8f2a','fae88c91-515a-4fc2-b889-4057a8eba943') and est_mdd = false;
delete from public.marques where id = 'e7696dea-5d16-4555-9305-1331756016b5'
 and not exists (select 1 from public.variantes_produit where marque_id = 'e7696dea-5d16-4555-9305-1331756016b5');
update public.prix set statut_validation = 'en_attente'
 where id in ('f7172c0a-632c-49d7-ba0f-5541c50e25c1','7e29f71c-6205-40ef-bdc2-74444dca6d68') and statut_validation = 'valide';
