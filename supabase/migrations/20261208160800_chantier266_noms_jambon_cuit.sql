-- Chantier 266 (étape B, pilote « jambon ») — 08/12/2026, 16h08. Feu vert écrit de François à 16h05.
-- DÉJÀ APPLIQUÉ en base (connecteur Supabase) : ce fichier est la trace.
-- Deux fiches portaient le nom du paquet (marque comprise) au lieu du nom du produit :
-- elles ne se rangeaient pas avec « Jambon cuit ». La marque Herta reste sur leurs formats.
-- Rien d'autre n'est touché : ni formats, ni prix, ni alias (les anciens noms y sont déjà,
-- la recherche « bon paris » continue de les trouver), ni adresses (slug inchangé).
-- Sauvegarde : public._sauv_produits_jambon_266 (3 lignes, verrouillée).
--
-- Retour arrière :
--   update public.produits p set nom_reference = s.nom_reference
--   from public._sauv_produits_jambon_266 s where s.id = p.id;

update public.produits set nom_reference = 'Jambon cuit à l''étouffée'
 where id = '882a2596-279b-4a3f-bf88-df9af022098e' and nom_reference = 'Jambon Le Bon Paris Herta À l''étouffée';
update public.produits set nom_reference = 'Jambon cuit -25 % de sel sans nitrite'
 where id = '802aad34-8fe3-4f4f-9bfb-969fcc1c5482' and nom_reference = 'Jambon Le Bon Paris Herta -25% de sel sans nitrite';
