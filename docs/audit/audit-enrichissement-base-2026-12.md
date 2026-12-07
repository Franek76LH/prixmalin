# Audit — Nourrir la base PrixMalin en prix plus vite

*Rapport du 07/12/2026. Analyse en lecture seule : aucune modification du code, de la base ou du déploiement. Les chiffres « mesurés » viennent de requêtes de lecture faites ce jour sur la base de production. Toute « estimation » est signalée comme telle, avec ses hypothèses.*

---

## 1. Synthèse décisionnelle

**Le constat de départ est confirmé, et il est plus sévère qu'annoncé.**

- J'ai vérifié directement en base : 2 511 prix actifs, dont 135 de moins de 30 jours (5 %). Leclerc compte 1 700 prix et aucun de moins de 30 jours. Les chiffres du constat sont exacts.
- **Le vrai frein n'est ni le volume ni même la fraîcheur : c'est le recoupement.**
  - Pour comparer, il faut le même produit, au même format, dans au moins deux magasins.
  - Sur 12 mois, seuls **23 % des prix** (521 sur 2 223) ont un équivalent exact dans un autre magasin.
  - Sur 90 jours, **seulement 4 formats de produits** sont relevés dans deux magasins.
  - Aujourd'hui, le comparateur compare donc presque toujours des prix anciens, ou ne compare pas.
- **L'existant perd des prix déjà payés.**
  - 160 lignes de tickets sur 456 (35 %) ont été lues par l'IA mais ne sont jamais devenues des prix.
  - 369 libellés « produit non trouvé » attendent sans traitement.
  - Ce sont des prix frais, déjà lus, déjà payés en IA.
- **Une règle du projet n'est pas respectée dans la base.**
  - Les 1 389 prix du Drive Sormiou sont rangés sous le magasin physique « Leclerc Marseille » : la fiche du Drive a été fusionnée dans celle du magasin.
  - Le comparateur les présente donc comme des prix en magasin.
  - 518 de ces prix portent un format marqué « non fiable ».
- **Peu de contributeurs.** 34 tickets en 5 mois ; 20 en novembre, par 4 personnes. Aucune technique ne compensera ce manque seule. Il faut tirer le maximum de chaque geste, et viser là où ça manque.

**Ma recommandation, dans l'ordre :**

1. **Réparer et récupérer (1 à 2 semaines).**
   - Séparer le Drive du magasin.
   - Repêcher les lignes de tickets perdues.
   - Mettre en place 4 indicateurs suivis chaque semaine.
   - C'est le meilleur rapport gain/effort.
2. **Concentrer au lieu d'étaler.**
   - Définir un « panier témoin » d'environ 40 produits, suivi dans 4 magasins de Marseille sud.
   - L'app sait alors exactement ce qui manque. Elle le propose, sans insister, au moment où l'utilisateur est dans le bon magasin, et ce geste est rémunéré en points plus fortement qu'un prix ordinaire.
3. **Tester les étiquettes de rayon, en mode « ombre » (premier chantier expérimental, 2 semaines).**
   - Une étiquette de rayon affiche obligatoirement le prix et le prix au kilo ou au litre, et souvent le code-barres.
   - Coût IA estimé : moins de 1 centime par prix lu.
   - Si le test est concluant, c'est la seule source capable de remplir rapidement le panier témoin.
4. **Ensuite seulement**, selon les résultats :
   - tickets dématérialisés reçus par e-mail ;
   - niveaux de confiance affichés dans le comparateur ;
   - et, sur décision juridique du fondateur, les catalogues Drive.

**Ce que je déconseille maintenant :**

- les prospectus (faible valeur, gros effort) ;
- le « prix d'enseigne » appliqué aux autres magasins dans le classement (risque de faux résultat) ;
- toute refonte complète de l'architecture.

**Les 3 décisions les plus urgentes** (détail au §14) :

1. Séparer les prix Drive du magasin Leclerc Marseille ?
2. Quels 4 magasins et quel panier témoin ?
3. Feu vert pour le test des étiquettes de rayon en mode ombre (coût IA estimé : moins de 5 €) ?

---

## 2. Diagnostic de l'existant

### 2.1 Le constat, vérifié en base (mesures du 07/12/2026)

| Mesure | Valeur mesurée |
|---|---|
| Prix actifs (non archivés) | **2 511** |
| … venant de l'import CSV Drive (`import`) | 1 609 (dernier relevé : 15/07) |
| … venant de l'ancienne base (`migration_legacy`) | 607 (dernier relevé : 16/07) |
| … venant des tickets | 278 (273 validés, 5 en attente) |
| … saisis à la main | 15 (dernier : 13/08) |
| Prix de moins de 30 jours | **135** (5,4 %) |
| Magasins ayant au moins un prix (actifs) | 20, dont 11 avec un prix de moins de 90 jours |
| Leclerc (tous magasins) | 1 700 prix, **0** de moins de 30 jours |
| Tickets scannés depuis l'origine | 34 (juillet 6, août 6, novembre 20, décembre 2) |
| Contributeurs distincts par mois (tickets) | 1, 1, 4, 1 |
| Comptes (profils) | 14 |

**Ce que montrent les chiffres en plus du constat :**

| Mesure (prix utilisables par le comparateur, moins de 12 mois) | Valeur |
|---|---|
| Prix visibles par le comparateur | 2 489 |
| … dont format démontrable | 2 338 |
| … dont format marqué « non fiable » | 673 (27 %) |
| Prix ayant le **même produit au même format dans un autre magasin** | **521 sur 2 223 (23 %)** |
| — prix Drive | 212 sur 1 464 (14 %) |
| — prix de l'ancienne base | 249 sur 547 (46 %) |
| — prix de tickets | 58 sur 201 (29 %) |
| Formats de produits présents dans ≥ 2 magasins (12 mois) | 83 à 88 selon le calcul |
| Formats de produits présents dans ≥ 2 magasins (**90 jours**) | **4** |
| Produits présents dans ≥ 3 magasins (12 mois, tous formats) | 41 |
| Meilleure paire de magasins (formats en commun) | Carrefour Marseille ↔ Leclerc Marseille : 36 |

**Lignes de tickets (456 au total) :**

| Sort de la ligne | Nombre | Devenues un prix |
|---|---|---|
| Identifiée par code-barres scanné | 106 | 106 |
| Identifiée par une personne | 98 | 97 |
| Identifiée automatiquement | 71 | 70 |
| Identifiée par la mémoire d'enseigne | 21 | 21 |
| **Non identifiée** | **160** | **4** |

Le journal des rejets compte 369 lignes « produit non trouvé » non traitées (111 en juillet, 135 en août, 140 en novembre, 17 en décembre). Seules 33 ont été traitées.

**Le recoupement est le vrai goulot.** Au niveau d'une fiche produit, le recoupement existe. Par exemple, « Cola zéro » a un prix dans 11 magasins sur 12 mois. Mais au format exact, il s'effondre. J'ai vérifié si comparer au kilo ou au litre suffirait à le relancer : non. On passe à 54 produits comparables dans au moins 2 magasins, contre 88 au format exact, car les formats Drive « non fiables » tombent. **On ne sortira pas de là par une astuce de calcul. Il faut des prix frais dans les mêmes magasins, pour les mêmes produits.**

### 2.2 Classement par sujet

Légende : ✅ existe et marche · 🟡 existe en partie · 📝 prévu, non fait · ➕ à créer · ❓ non vérifiable.

| Sujet | État | Ce que j'ai constaté |
|---|---|---|
| **Produits** | ✅ | 1 084 fiches. Le classement par rayon existe. Une case « À reclasser (import Drive) » regroupe les fiches créées à l'aveugle par l'import. |
| **Variantes** | 🟡 | 2 015 variantes (1 591 actives). 59 % ont une marque. 367 ont un format marqué « non fiable » : c'est la trace de l'incident « 1 kg ». En base, 735 prix (674 actifs) reposent sur ces formats. Je n'ai pas retrouvé le chiffre de 1 068 cité : il compte peut-être aussi des prix archivés ou supprimés depuis. ❓ |
| **Codes-barres** | 🟡 | 941 codes pour 868 variantes (43 %). Le code de l'app ne vérifie **pas** le chiffre de contrôle des EAN. En base, un seul code sur 939 a une clé fausse. Les ajouts sont validés par l'admin. |
| **Alias** | ✅ | 2 018 alias, dont 1 029 venus de l'import Drive. La « mémoire d'enseigne » (libellé de ticket → produit) compte 164 correspondances, toutes nées d'une correction humaine. **Rien de ce qui se passe dans la liste ou la séance de courses ne crée d'alias partagé** : seule une mémoire privée par personne est tenue. |
| **Enseignes et magasins** | 🟡 | 13 enseignes, 29 magasins, dont 3 fusionnés. L'annuaire OpenStreetMap compte 20 115 magasins. **Le Drive Sormiou est fusionné dans le magasin « Leclerc Marseille »** : il n'existe aucune notion de « canal » (magasin / drive). Plusieurs magasins historiques s'appellent juste « Leclerc », « Carrefour » ou « Lidl », sans adresse précise. |
| **Enregistrement et historique des prix** | ✅ | Chaque prix porte un produit, une variante, un magasin, une date, une source et un statut. L'historique est conservé (archivage, pas de suppression). Une **couche « observation » séparée n'existe que pour les tickets** (la table des lignes de ticket). |
| **Lecteur de tickets** | ✅ | La fonction `scan-ticket` (v22) est solide : consignes anti-invention, lot, remise, articles pesés. Chaque ticket déclenche **2 lectures en parallèle** (pour détecter les hésitations) et 2 petites vérifications du sens de la photo. Détail mineur : la liste de produits de référence envoyée au lecteur est **toujours vide**, car la table source est vide. Le rapprochement se fait ensuite en base, ce qui est très bien. |
| **Reconnaissance IA (hors ticket)** | 🟡 | `ranger-produit` (rayon, nom générique, marque) ; `proposer-alias-core` (suggestions d'alias depuis les rejets, à la demande de l'admin) ; `rapprocher-liste` (liste dictée → catalogue) ; `lire-etiquette-poids` (étiquette de balance). Toutes proposent, aucune n'écrit seule. Bonne pratique. |
| **Rejets** | 🟡 | Ils sont journalisés. Un écran admin les liste et sait demander des alias à l'IA. Mais **369 restent en attente** et 160 lignes de tickets n'ont jamais donné de prix. C'est la plus grosse fuite de l'existant. |
| **Écrans d'admin** | 🟡 | Cinq écrans existent : lignes à valider, codes-barres, prix à vérifier, validation des scans avec mise en pause d'un compte, rejets. **Il n'y a pas d'écran pour les 47 « fiches à vérifier »** : elles se traitent en SQL. |
| **Moteur Core et comparateur** | 🟡 | Il compare au format exact, magasin par magasin (jamais par enseigne). Il garde un prix 12 mois et signale les prix de plus de 6 mois. Il refuse de nommer un gagnant quand la couverture est trop faible : c'est un très bon garde-fou. Quatre réserves : (1) il ne distingue pas Drive et magasin ; (2) il **ignore les promotions** ; (3) pour un article « toutes marques », il retient par magasin l'offre la moins chère au kilo, puis additionne son **prix du paquet**, ce qui peut mettre côte à côte un pack de 6 et une bouteille seule (à vérifier par un test) ; (4) l'ancien moteur, gardé en secours si le Core est en panne, attribue le prix d'un magasin à toute l'enseigne. |
| **Listes** | ✅ | Liste tapée ou dictée (`transcrire-liste-vocale`), liaison automatique quand il n'y a qu'un candidat, mémoire privée par personne (4 entrées en base). |
| **Séance de courses** | ✅ | 19 séances. Le rapprochement ticket ↔ séance couvre l'acheté, le non-acheté, l'achat hors liste, le remplacement et l'autre format. Le bilan de fin de courses existe. |
| **Contributions** | 🟡 | Pendant une séance, l'app propose de noter un prix absent ou de plus de 60 jours, une fois par produit. C'est **le seul ciblage de lacunes existant**, et il ne rapporte pas de points. Le « défi de la communauté » compte les prix du mois. Le merci après scan existe. |
| **Récompenses** | ✅ | Points : 10 pour un prix nouveau, **5 pour une actualisation**, 10 pour un code-barres validé. Cinq niveaux, des badges. Le système récompense donc la nouveauté plus que la fraîcheur, à l'inverse du besoin actuel. |
| **Fiabilité (plan 143)** | 🟡 | Ce qui est fait : règle de confiance (300 points, compte de 7 jours, tickets sur 3 jours) ; un débutant propose au lieu de valider ; deux avis concordants ; prix aberrant retenu ; mise en pause d'un compte. ❓ **Les « 4 décisions pas encore prises » du 143 ne figurent nulle part dans le dépôt** : je n'ai pas pu les évaluer. |
| **Promotions** | 🟡 | Le carnet `offres_promotion` est rempli depuis les tickets (5 offres). Il n'est **relu nulle part** par le comparateur. |
| **Imports externes** | 🟡 | Script CSV Drive manuel (aperçu, puis confirmation), un seul magasin codé en dur. Annuaire OpenStreetMap. Open Food Facts et ses bases sœurs pour les fiches. Aucun export vers Open Prices. |
| **Scan de rayon, tickets par e-mail, prospectus, Drive automatique, prix d'enseigne** | ➕ | Rien n'existe. Seule exception : l'étiquette de balance, pour un produit à la fois. |

**Non vérifiable (❓) et pourquoi :**

- **Coût IA réel.** Je n'ai pas accès à la facturation OpenRouter. Tous les coûts IA du rapport sont des estimations.
- **Contenu exact déployé.** Les fonctions de la base existent bien (migrations 258 et 259 appliquées), mais je n'ai pas comparé ligne à ligne le code déployé de `scan-ticket` v22 avec le dépôt.
- **Usage réel de l'app** (écrans vus, abandons). Je ne l'ai pas consulté : la consigne interdit de lire un parcours individuel, et ce n'était pas nécessaire.
- **Les 4 décisions du chantier 143** : absentes du dépôt.

---

## 3. Analyse critique des pistes A à K

J'ai choisi d'approfondir trois pistes :

1. **la densité ciblée** (K et H fusionnées, plus une idée à moi : le « panier témoin ») ;
2. **les étiquettes de rayon** (A) ;
3. **les données incomplètes et la confiance** (B et G fusionnées). Elle conditionne la fiabilité de tout le reste.

Les autres pistes tiennent en une page au plus.

### 3.1 [Approfondie] K + H — Densité ciblée : le « panier témoin »

**L'idée.** On arrête de vouloir « plus de prix partout ». On définit :

- **un panier témoin** : environ 40 produits, chacun à un format précis, ceux que les gens achètent vraiment ;
- **4 magasins témoins** à Marseille sud.

L'objectif chiffré : **chaque case « produit × magasin » a un prix de moins de 30 jours** (160 cases). Toute l'énergie de collecte va d'abord là.

**Pourquoi c'est la bonne cible.**

- Le comparateur ne sert que si les mêmes produits sont relevés dans les mêmes magasins. Avec 4 contributeurs actifs, étaler l'effort sur 20 magasins garantit qu'aucun ne sera comparable.
- 160 cases tous les 30 jours, c'est atteignable à petite échelle. Par exemple : 4 relevés d'environ 40 étiquettes par mois, faits par le fondateur ou un testeur (voir piste A), plus les tickets du quotidien.
- Ce panier donne un **indicateur simple et parlant** : « le panier témoin est complet et frais dans 3 magasins sur 4 ».

**Choisir le panier, sans données personnelles.** On part des produits les plus fréquents dans l'ensemble des tickets. Exemples en base : cola zéro (11 tickets), bière, emmental râpé, pain de mie, chips, lait demi-écrémé, jambon, banane, pâtes, riz… On complète par les grandes familles d'un caddie type. Pour chaque produit, **un format pivot** : celui qu'on trouve partout (exemple : lait demi-écrémé 1 L, marque distributeur et une grande marque). Le choix final revient au fondateur.

**Choisir les magasins.** Les données donnent déjà un bon point de départ :

- Leclerc Marseille (le magasin, pas le Drive) ;
- Carrefour Marseille (36 formats en commun avec Leclerc) ;
- Lidl Marseille ;
- un quatrième proche des testeurs (Netto, Intermarché ou Auchan Saint-Loup).

Il faut d'abord **préciser l'adresse exacte** des magasins historiques nommés seulement « Leclerc » ou « Carrefour ».

**Comment l'app pousse sans harceler (H).**

- Le ciblage existe déjà dans la séance de courses : un prix absent ou de plus de 60 jours est proposé une fois par produit. Il suffit de l'étendre :
  - **Seuil de fraîcheur porté à 30 jours** pour les produits du panier témoin, et seulement pour eux.
  - **Une seule invitation par séance**, au moment où l'utilisateur est dans un magasin témoin. Par exemple : « Il nous manque 5 prix ici (café, riz, lait…). 1 photo de rayon suffit. » On peut l'ignorer. Après deux refus, on ne la repropose plus pendant 30 jours.
  - **Points doublés** pour une case du panier témoin rafraîchie. Aujourd'hui, une actualisation rapporte 5 points, moitié moins qu'un prix nouveau : c'est l'inverse du besoin.
  - Une petite jauge visible de tous : « Panier témoin : 112 cases fraîches sur 160 ». C'est le prolongement naturel du « défi de la communauté ».
- Garde-fous contre les abus :
  - les points d'une case ne sont versés qu'une fois par 30 jours ;
  - seulement si le prix est validé ;
  - un même compte ne peut pas rafraîchir la même case deux fois de suite.

**Coût.**

- Développement : 3 à 5 jours (table du panier, calcul des cases, réglage des points, une carte dans la séance).
- Fonctionnement : coût IA nul (on réutilise les lectures existantes).
- Charge admin : choisir le panier une fois, puis 15 minutes par mois pour l'ajuster.

**Limites honnêtes.**

- Le panier témoin ne dit pas tout du panier réel de chacun.
- Le comparateur continue de travailler sur la liste réelle : le panier témoin sert à **orienter la collecte** et à **mesurer**, pas à remplacer la liste.
- Sans contributeurs, la jauge restera vide. C'est pourquoi la piste A est le complément nécessaire.

### 3.2 [Approfondie] A — Scan de rayon par photo

**Ce que l'existant apporte déjà.**

- Le lecteur d'étiquette de balance (259) prouve le modèle : une photo, une lecture « ne rien inventer », un contrôle arithmétique (poids × prix au kilo = prix payé), une écriture seulement après confirmation.
- La **mémoire d'enseigne** (libellé → produit) est précieuse ici. Sur une étiquette de rayon, le libellé imprimé vient en général du même fichier produits que le ticket de caisse. Il ressemble donc souvent au libellé du ticket. *C'est une hypothèse à vérifier dans le test.* Si elle tient, chaque ticket scanné aide à reconnaître les étiquettes, et inversement.

**Ce qu'une étiquette de rayon apporte que le ticket n'apporte pas.**

1. **Le prix au kilo ou au litre est obligatoire.** Arrêté du 16 novembre 1999 sur l'indication du prix à l'unité de mesure. *À confirmer par un juriste.*
   - C'est un **contrôle gratuit** : prix ÷ format ≈ prix au kilo affiché.
   - Si les deux ne collent pas, le format ou le prix est mal lu, et on rejette.
   - C'est le même principe que le contrôle poids × prix au kilo déjà en place (260).
2. **Le code-barres (EAN) figure souvent sur l'étiquette**, ou un code interne. Quand il est lisible, l'association étiquette ↔ produit devient **exacte**. *La lisibilité depuis une photo prise à distance est inconnue : c'est le premier point à mesurer.*
3. **On n'a pas besoin d'avoir acheté.** Un passage de 5 minutes dans un rayon peut donner 20 à 40 prix, contre environ 9 par ticket.

**Les points durs, un par un.**

| Point dur | Réponse proposée |
|---|---|
| Associer la bonne étiquette au bon produit | **Ne jamais associer par l'image du produit.** On n'utilise que ce que l'étiquette imprime : code-barres d'abord, puis mémoire d'enseigne exacte, puis recherche dans le catalogue. Sans association sûre, l'étiquette devient une observation « non identifiée », gardée mais pas utilisée dans le comparateur. Un produit mal rangé ne trompe donc pas le système. |
| Erreurs de prix | Contrôle prix ÷ format ≈ prix au kilo (tolérance de 2 à 3 %). Le garde-fou « prix aberrant » (229) s'applique ensuite comme pour un ticket. |
| Promotions conditionnelles (carte, 2+1, 2e à −50 %, lot) | On lit le **prix normal** comme prix. La promotion va au carnet des offres, jamais dans le prix (même règle que 148). Une étiquette qui n'affiche qu'un prix promo sans prix normal devient une **observation promo**, pas un prix. |
| Étiquettes électroniques (reflets) | Consigne « illisible = rien » (déjà en place pour les tickets). Le contrôle du prix au kilo élimine les fausses lectures. On conseille un léger angle pour éviter le reflet. |
| Flou | La décision se prend **étiquette par étiquette**, pas photo par photo : une photo à moitié floue donne la moitié de ses prix. |
| Doublons entre photos | Une même contribution (magasin, jour) et la même clé (code-barres ou libellé normalisé) avec le même prix donnent **une seule observation**. |
| Traitement en arrière-plan | Les photos partent immédiatement. L'utilisateur peut fermer l'écran, et reçoit un « 12 prix ajoutés, merci » à la prochaine ouverture. |
| Reprise après fermeture | Les photos non envoyées restent **sur le téléphone** (stockage local de l'app web) jusqu'à l'envoi. Côté serveur, on **ne garde pas les photos** : on les lit puis on les jette, comme pour les tickets. Seul le texte lu est conservé. |
| Résolution | Le modèle réduit chaque image à environ 1,15 million de pixels. Une photo d'un rayon entier rend les étiquettes minuscules. Deux solutions : demander une photo « d'une rangée » (4 à 8 étiquettes), ou découper la photo en 2 à 4 morceaux sur le téléphone avant l'envoi. Le test dira laquelle marche. |
| « Sans choisir de mode » | L'app reconnaît d'elle-même ticket, étiquette de balance ou étiquette de rayon (un appel rapide à un petit modèle, comme pour le sens de la photo). |

**Coût IA par photo (estimation).** Hypothèses : Claude Sonnet via OpenRouter au tarif public de 3 $ par million de jetons en entrée et 15 $ en sortie ; photo découpée en 2 morceaux ; environ 8 étiquettes lues par photo.

| | Jetons | Coût |
|---|---|---|
| Entrée : 2 morceaux d'image (≈ 1 600 chacun) + consignes (≈ 1 500) | ≈ 4 700 | ≈ 0,014 $ |
| Sortie : 8 étiquettes × ≈ 80 | ≈ 700 | ≈ 0,011 $ |
| **Total par photo** | | **≈ 0,025 $ ≈ 0,023 €** |

Avec Claude Haiku (1 $ / 5 $), on divise ce coût par 3. Le test dira si Haiku lit assez bien.

**Simulation, 3 photos par contribution.** Hypothèses de rendement :

- 24 étiquettes lues par contribution ;
- 70 % passent le contrôle du prix au kilo ;
- 60 % de celles-ci sont identifiées avec certitude ;
- soit **environ 10 prix utilisables par contribution**.

**Ces trois pourcentages sont des hypothèses : le test sert à les mesurer.**

| Contributions par jour | Photos par jour | Coût IA par mois, Sonnet (estim.) | Coût IA par mois, Haiku (estim.) | Prix utilisables par mois (estim.) | Coût par prix utilisable |
|---|---|---|---|---|---|
| **10** | 30 | **≈ 21 €** | ≈ 7 € | ≈ 3 000 | ≈ 0,7 c€ (Sonnet) |
| 100 | 300 | ≈ 210 € | ≈ 70 € | ≈ 30 000 | ≈ 0,7 c€ |
| 1 000 | 3 000 | ≈ 2 100 € | ≈ 700 € | ≈ 300 000 | ≈ 0,7 c€ |
| 10 000 | 30 000 | ≈ 21 000 € | ≈ 7 000 € | ≈ 3 000 000 | ≈ 0,7 c€ (hors infrastructure) |

**Le reste de la facture :**

- Stockage : aucune photo gardée. Environ 1 ko par prix en base, soit environ 36 Mo par an au palier 10. C'est négligeable jusqu'à 1 000 contributions par jour.
- Au palier 10 000, la base dépasserait quelques Go par an. Il faudrait alors une offre Supabase supérieure, de l'ordre de quelques centaines d'euros par mois (*ordre de grandeur, non chiffré précisément*).
- Appels de fonctions serveur : 900 000 par mois au palier 10 000, ce qui reste dans l'offre Pro actuelle (2 millions inclus).

**Lecture pour décider aujourd'hui.** Au palier 10, le coût IA est sans importance (environ 20 € par mois). La vraie question est : **y aura-t-il 10 contributions par jour ?** Aujourd'hui, il y a environ 1 ticket tous les 4 jours. Le scan de rayon n'a de sens que :

- s'il permet à **une seule personne motivée** (fondateur ou testeur) de remplir le panier témoin en 20 minutes par magasin ;
- ou si le geste est assez léger pour être fait pendant les courses.

C'est exactement ce que le test doit mesurer.

**Verdict.** C'est la piste au plus fort potentiel, mais aussi la plus incertaine (lisibilité, identification). À **tester en mode ombre** avant tout développement grand public (voir §12). Une fois en place, elle sert directement la densité.

### 3.3 [Approfondie] B + G — Données incomplètes, fraîcheur et confiance

**B. Que faire d'une observation incomplète ?** Le principe : **tout enregistrer, n'utiliser que ce qui est démontrable, et le dire.**

| Niveau | Ce qu'on a | Enregistrable ? | Fiche créable ? | Comparaison possible | Confiance | Compléter plus tard |
|---|---|---|---|---|---|---|
| 1 | Produit + marque + format + EAN | Oui, comme prix | Oui (le code-barres valide la fiche via OFF) | **Identique** (même produit, même marque, même format) | Haute | — |
| 2 | Pareil, sans EAN | Oui, comme prix | Oui, envoyée aux « fiches à vérifier » | **Identique** si la variante existe déjà ; sinon **équivalent** | Moyenne à haute | Code-barres scanné plus tard, ou rapproché d'un autre magasin |
| 3 | Produit + format, sans marque | Oui, comme prix | Non (variante « marque inconnue »), sauf marque distributeur reconnue par la mémoire d'enseigne | **Équivalent** (même produit, même format, marque non garantie) | Moyenne | La mémoire d'enseigne ou une étiquette rapporte la marque |
| 4 | Produit + marque, sans format | **Observation seulement**, pas un prix utilisable | Non | Aucune au total du panier ; affichage indicatif seulement | Faible | Un prix au kilo lu plus tard, ou un format scanné |
| 5 | Prix au kilo ou au litre seul (exemple : rayon fruits) | Oui, comme **prix au kilo** (déjà fait au 259 via la variante « 1 kg ») | Seulement pour les produits vendus au poids | **Générique** au kilo (banane au kilo, tous magasins) | Moyenne | Sans objet |

**Cinq étiquettes à distinguer, à l'écran et dans le calcul :**

- **Identique** : même variante (marque et format). C'est le seul cas qui permet de dire « le moins cher » **sans réserve**.
- **Équivalent** : même fiche et même format, mais la marque diffère ou est inconnue. Exemples : marque distributeur contre marque distributeur, ou marque inconnue.
  - Le comparateur actuel le fait déjà en silence. Il compare au format exact, quelle que soit la marque, sauf préférence de marque posée sur l'article.
  - C'est conforme à la logique « drive » pour les marques distributeurs. **Mais l'écran ne le dit pas.**
- **Générique** : comparaison au kilo ou au litre entre formats différents (articles « toutes marques », fruits et légumes). Il faut alors comparer **le prix au kilo**, pas additionner des prix de paquets différents. **Le moteur actuel additionne le prix du paquet retenu pour un article « toutes marques »**. À la lecture du code, cela peut fausser un total : à vérifier par un test, et à corriger.
- **Indicatif** : prix ancien (plus de 6 mois), prix Drive présenté pour un magasin, prix d'enseigne estimé. Affiché, **jamais compté pour désigner un gagnant**.
- **Confirmé** : vu au moins deux fois (deux sources, ou deux dates) au même prix, ou sur un ticket de caisse (preuve de paiement).

**G. Fraîcheur et confiance d'un prix.** Le plan 143 traite la confiance **dans la personne**. Il manque la confiance **dans le prix**. Je recommande de **ne pas faire de note chiffrée opaque**, mais trois états simples, calculés automatiquement :

| État | Règle proposée |
|---|---|
| **Sûr** | Ticket ou étiquette lue avec contrôle arithmétique OK, identifié par code-barres ou mémoire exacte, moins de 90 jours, non aberrant |
| **Probable** | Les mêmes conditions sans le contrôle arithmétique, ou identifié par une personne de confiance, ou 90 à 180 jours |
| **Indicatif** | Plus de 180 jours, ou source Drive pour un magasin, ou format non fiable, ou ancienne base sans origine connue, ou un seul avis d'un débutant |

**Règles complémentaires :**

- Le comparateur **désigne un gagnant uniquement sur des prix « sûrs » ou « probables »**. Les prix « indicatifs » complètent l'affichage, mais ne font pas basculer le classement.
- **Prix contradictoires** : pour un même magasin, le plus récent gagne (c'est déjà la règle). Si deux observations du même jour divergent de plus de 10 %, aucun des deux n'est « sûr » tant qu'une troisième ne tranche pas.
- **Prix aberrants** : le garde-fou 229 existe. Il faut l'appliquer **à toutes les sources** : aujourd'hui, il ne vise que les tickets.
- **Confirmation à coût nul.** Quand un ticket ou une étiquette retrouve **le même prix** qu'un prix ancien, l'ancien est confirmé et rajeuni. Les vieux prix Drive peuvent ainsi redevenir utiles sans nouvel import.

**Articulation avec le plan 143.** L'état d'un prix dépend en partie du contributeur : un débutant donne au mieux un prix « probable » tant que la règle des deux avis n'a pas joué. C'est une seule règle de plus, pas un nouveau système.

### 3.4 C — Liste ↔ ticket (chantier 157 et séance de courses)

**Ce qui marche.** Le rapprochement est déjà riche : produit acheté, non acheté, achat hors liste, remplacement, autre format, « pas au ticket ne veut pas dire rupture ». Il est bien pensé et prudent.

**Ce qui manque :**

1. **L'apprentissage partagé.** Quand un article de la liste (« lait ») est clairement apparié à une ligne de ticket identifiée, on apprend seulement pour la personne. Ce n'est pas un défaut : c'est voulu, et c'est juste. **Une liste parle de l'intention, pas du produit exact.** Il ne faut **pas** en tirer d'alias partagés.
2. **L'apprentissage de l'autre sens : les lignes de ticket non identifiées.** Une ligne de ticket non identifiée, mais appariée **sans ambiguïté** à un seul article de la liste dans la séance, est un indice fort.
   - Cas typique : un seul article non coché, une seule ligne restante, même rayon.
   - **Proposition** : en faire une **suggestion** pour la mémoire d'enseigne (libellé du ticket → produit de l'article), confirmée seulement :
     - si une deuxième séance d'une **autre personne** donne le même appariement ;
     - ou par l'admin.
   - C'est la règle des deux avis (211), appliquée aux alias. Elle empêche de propager une fausse correspondance.
3. **Les substitutions de marque ou de format** sont déjà détectées. Elles devraient **produire un prix** quand la ligne de ticket est identifiée : c'est le cas.

**Verdict.** On est à environ 80 % du chemin. Le seul ajout utile est le point 2, à brancher sur le repêchage des lignes perdues (§4). Effort : 3 à 4 jours.

### 3.5 D — Enrichissement périodique du référentiel

**L'existant :**

- OFF et ses bases sœurs sont interrogées au scan ;
- `ranger-produit` propose rayon et nom générique ;
- 47 fiches attendent une vérification, **sans écran**.

**Ce qui serait utile et peu risqué :**

- **Un passage hebdomadaire automatique** sur les variantes qui ont un code-barres : 868 aujourd'hui. Il compléterait **uniquement les champs vides** : photo, Nutri-Score, et format quand OFF le donne et qu'il est cohérent (±20 %, règle 105 existante).
  - Il ne modifie jamais un champ rempli.
  - Il écrit dans une table de sauvegarde avant d'agir.
  - Le résultat est montré à l'admin.
  - C'est une opération de masse : elle est donc soumise au protocole complet du projet (sauvegarde, appariement exact, aperçu, feu vert écrit).
- **Ajouter le contrôle du chiffre de clé des codes-barres** dans le code de l'app, aux trois points d'entrée : scan, saisie et proposition. C'est quelques lignes. Aujourd'hui, seule la base protège.
- **Un écran « fiches à vérifier »**, sur le modèle des écrans existants : une demi-journée.
- **Doublons de fiches** : continuer avec le skill de nettoyage existant, jamais en automatique.

**À ne pas faire.** Compléter une marque ou un format « par déduction ». Une information absente reste absente.

### 3.6 E — Catalogues Drive

**Valeur.** Un catalogue Drive est la source la plus riche (des milliers de prix d'un coup). Mais :

- c'est un prix **Drive**, qui peut différer du prix en rayon ;
- il vieillit dès le lendemain ;
- le premier import a montré la difficulté du rapprochement : formats faux, 1 029 alias créés à l'aveugle, une case « À reclasser ».

**Méthodes possibles :**

| Méthode | Effort | Fréquence réaliste | Risque juridique | Fragilité |
|---|---|---|---|---|
| Import manuel d'un fichier obtenu par le fondateur (comme en juillet) | Faible (script existant) | 1 fois par trimestre | Dépend de l'origine du fichier | Moyenne |
| Semi-automatique : un outil sur le poste du fondateur, lancé à la main, qui lit les pages produits visibles | Moyen | Mensuelle | **Élevé** (voir ci-dessous) | Forte (changement de site) |
| Automatique sur un serveur | Élevé | Hebdomadaire | **Le plus élevé** | Forte, plus le blocage anti-robots |
| Accord écrit avec un magasin ou un franchisé (fichier fourni) | Démarche commerciale | Mensuelle | **Nul** | Faible |
| Relevé du panier témoin à la main sur le site Drive (consultation normale) | Faible | Mensuelle | Faible | Nulle |

**⚠️ Juridique : les risques exposés, sans trancher.** C'est au fondateur de décider, idéalement après l'avis d'un avocat.

- **Conditions d'utilisation des sites.** Les sites Drive interdisent en général l'extraction automatisée. La Cour de justice de l'UE (affaire *Ryanair*, 2015) admet qu'un site impose ces conditions par contrat, même quand sa base n'est pas protégée par ailleurs.
- **Droit des bases de données** (Code de la propriété intellectuelle, art. L.341-1 et L.342-1 à L.342-3). Le producteur d'une base qui a demandé un investissement substantiel peut interdire :
  - l'extraction d'une **partie substantielle** ;
  - l'extraction **répétée et systématique** de petites parties.
  - Un catalogue de prix d'enseigne entre très probablement dans ce cadre. La jurisprudence récente va dans ce sens : affaire *CV-Online* (CJUE, 2021) ; litiges français entre sites d'annonces.
  - Un prix isolé n'est pas protégé (c'est un fait). C'est **la reprise en masse et régulière** qui l'est.
- **Protections anti-robots.** Les contourner (faux navigateur, rotation d'adresses) aggrave nettement la position. Cela peut être rapproché de l'accès ou du maintien frauduleux dans un système informatique (Code pénal, art. 323-1). *Appréciation à confirmer par un juriste.*
- **Options plus sûres :**
  - demander l'accord (un franchisé Leclerc local peut être intéressé par la visibilité) ;
  - se limiter à une consultation manuelle et ponctuelle du panier témoin ;
  - ou ne pas utiliser le Drive.

**Dans tous les cas :**

- Les prix Drive doivent rester **marqués Drive**, avec leur propre « magasin » (canal Drive), **jamais fusionnés** dans le magasin physique. **Ce n'est pas le cas aujourd'hui.**
- Ils ne doivent **pas compter pour désigner un gagnant en magasin**, sauf décision contraire du fondateur.
- Le rapprochement doit passer par le code-barres quand le site le donne (souvent dans l'adresse de la page produit). Le script actuel ne l'exploite pas. Il a enregistré 405 adresses de pages produits sur 1 609 prix.

### 3.7 F — Prospectus promotionnels

**Ce qu'on peut en tirer** : un produit, un prix promotionnel, une mécanique (2+1, −30 %), une période, parfois un prix au kilo.

**Pourquoi c'est peu rentable aujourd'hui :**

1. Ce sont des **promos**, et la règle du projet dit qu'une promo n'est pas un prix. Il faudrait le prix normal, que le prospectus donne rarement.
2. Le comparateur **n'utilise pas encore** le carnet des offres.
3. Les prospectus sont souvent **nationaux ou régionaux**, avec des exceptions par magasin.
4. Leur mise en page varie énormément.
5. Leurs images sont protégées par le droit d'auteur, et les sites qui les agrègent ont leurs propres conditions d'utilisation.

**Comment l'intégrer sans fausser le panier, le jour venu :**

- comme **offre** dans le carnet existant, datée, avec début et fin ;
- appliquée au total d'un magasin **seulement** si le prix normal du même produit y est connu, et si la mécanique s'applique à la quantité de la liste ;
- et affichée à part : « dont promo prospectus −1,20 € ».

**Verdict.** Il faut d'abord que le comparateur sache utiliser les offres issues des tickets (5 en base). Les prospectus viendront après, s'il reste de la place.

### 3.8 I — Prix d'enseigne : un prix relevé ailleurs dans la même enseigne

- **Pertinent pour les enseignes à prix nationaux** comme Lidl ou Aldi. *Usage courant, non vérifié magasin par magasin.*
- **Douteux pour Carrefour** : les prix diffèrent entre hyper, Market, City, et entre magasins intégrés et franchisés.
- **Faux pour Leclerc, Intermarché et U**, qui sont des indépendants.
- Danger : l'ancien moteur, gardé en secours, **le fait déjà en silence** (le prix d'un magasin vaut pour toute l'enseigne). C'est à corriger si ce secours reste en place.

**Recommandation.**

- Uniquement pour une liste blanche d'enseignes décidée par le fondateur (exemple : Lidl).
- Affiché **« estimation (prix relevé au Lidl de X) »**.
- Toujours en état **indicatif** : jamais pour désigner un gagnant.
- Avant de l'activer, mesurer l'écart réel entre deux magasins de la même enseigne avec le panier témoin.

### 3.9 J — Tickets dématérialisés par e-mail

**Pourquoi c'est structurellement important.** Depuis le 1er août 2023 (loi AGEC), le ticket papier n'est plus imprimé par défaut en France. Une part croissante des courses n'a donc **plus de ticket à photographier**. Les tickets dématérialisés arrivent dans l'appli de l'enseigne, et parfois par e-mail.

**L'existant.** L'import d'un ticket PDF ou d'une capture d'écran existe (chantier 120), mais il est réservé aux comptes avancés.

**Le principe :**

- Chaque utilisateur reçoit une adresse personnelle, du genre `tickets+<code>@…`.
- Il règle **une fois** un transfert automatique dans sa boîte mail.
- Chaque ticket est ensuite lu à partir de son **texte** (HTML ou PDF), sans photo. C'est plus fiable, et environ 5 fois moins cher qu'une photo (*estimation*).

**Les inconnues** — à vérifier enseigne par enseigne, avant tout développement :

- Quelles enseignes envoient vraiment le ticket **par e-mail**, et non seulement dans leur appli ?
- Le format est-il stable ?
- Le magasin est-il identifiable ?

**Données personnelles.**

- Un e-mail contient le nom, parfois le numéro de carte de fidélité et l'adresse.
- Il faut garder **uniquement** le magasin, la date et les lignes d'articles, et supprimer l'e-mail aussitôt lu.
- Un consentement explicite est nécessaire, et la politique de confidentialité doit être mise à jour.
- Il faut un service de réception d'e-mails : une dépendance de plus.

**Verdict.**

- Potentiel fort à moyen terme : c'est la seule piste qui ajoute des prix **sans aucun geste** une fois réglée.
- Mais inutile tant qu'on ne sait pas quelles enseignes l'autorisent.
- **Première étape, sans code** : un testeur transfère au fondateur 3 tickets dématérialisés de 3 enseignes. On regarde ce qu'ils contiennent.

---

## 4. Mes propositions

### 4.1 Ce que je remets en cause

1. **« Plus de prix » n'est pas l'objectif. « Plus de prix comparables » l'est.**
   - 77 % des prix actuels n'ont aucun équivalent dans un autre magasin. Ils ne servent pas au comparateur.
   - Un nouvel import Drive de 1 600 prix, seul, ajouterait surtout des prix sans équivalent.
   - L'indicateur à suivre est le **taux de recoupement**, pas le nombre de prix.
2. **Le Drive, tel qu'il est intégré, crée de la fausse fiabilité.**
   - 1 389 prix Drive apparaissent comme des prix du magasin Leclerc Marseille.
   - 518 d'entre eux reposent sur un format inventé.
   - Avant tout nouvel import, il faut corriger le rangement (canal Drive).
3. **La séance de courses est le meilleur moment de collecte, et elle est sous-exploitée.**
   - L'app y sait où est l'utilisateur, ce qu'il achète, et ce qui manque à la base.
   - C'est là que doivent arriver les invitations ciblées, pas sur l'écran d'accueil.
4. **Le système de points récompense le mauvais geste.**
   - Un prix nouveau rapporte 10 points, une actualisation 5.
   - Or le besoin est la fraîcheur : il faut inverser l'incitation, pour le panier témoin au moins.
5. **Deux lectures IA par ticket.** C'est un vrai gain de fiabilité, et à 34 tickets le coût est sans importance. À 100 tickets par jour ou plus, il faudra mesurer le taux de désaccord entre les deux lectures. S'il est faible, la seconde lecture peut être faite par un modèle moins cher, ou seulement quand le contrôle du total échoue. *Pas une priorité aujourd'hui.*

### 4.2 Ce qui est sous-exploité dans l'existant

| Atout existant | Ce qu'on peut en tirer |
|---|---|
| 160 lignes de tickets non identifiées et 369 rejets | **Un repêchage**, chaque semaine (voir P2) |
| La mémoire d'enseigne (164 correspondances) | Reconnaître les **étiquettes de rayon**, pas seulement les tickets |
| La séance de courses | Le moment idéal pour **une** invitation ciblée |
| Le contrôle arithmétique (poids × prix au kilo) | À généraliser : prix ÷ format ≈ prix au kilo affiché, sur toute étiquette |
| Le garde-fou « prix aberrant » | À appliquer à **toutes** les sources, pas seulement aux tickets |
| Le carnet des offres | À brancher sur le calcul du panier (décision déjà prise par le fondateur) |
| L'adresse des pages produits Drive (405 prix) | Elle contient souvent le code-barres : un rapprochement exact possible |
| Les 47 fiches à vérifier | Un écran, et elles se traitent en 10 minutes |

### 4.3 Les propositions, numérotées

- **P1 — Canal Drive (réparation).**
  - Recréer un « magasin » Drive Sormiou distinct, avec une catégorie « drive », et y remettre les 1 389 prix.
  - C'est une opération de masse : table de sauvegarde, appariement exact par identifiant, aperçu, feu vert écrit.
  - Le comparateur exclut ensuite le Drive du classement en magasin, ou l'affiche à part. **Décision du fondateur.**
- **P2 — Repêchage hebdomadaire des lignes perdues.**
  - Chaque semaine, les lignes non identifiées et les rejets de la semaine passent dans les outils **déjà existants** : recherche de candidats, puis `proposer-alias-core`.
  - Ce qui est sûr (un seul candidat, même rayon, format compatible, prix plausible) est proposé à l'admin **en un seul écran**, avec validation en un geste.
  - À chaque validation, le prix daté du ticket est créé : ces prix sont frais.
  - Le circuit existe déjà, il est déclenché à la main. Il s'agit de le rendre régulier et rapide.
  - **Gain estimé** : la moitié des 160 lignes perdues, soit environ 80 prix, dont une partie récente. Puis, à l'avenir, 30 à 50 % de prix en plus par ticket.
- **P3 — Panier témoin et missions** (voir 3.1).
- **P4 — Étiquettes de rayon** (voir 3.2), d'abord en mode ombre.
- **P5 — Trois états de prix** (sûr, probable, indicatif) **et cinq étiquettes de comparaison** (voir 3.3).
  - Corrections associées : appliquer le garde-fou aberrant à toutes les sources ; corriger l'addition « toutes marques » si le test confirme le problème.
- **P6 — Rajeunissement par confirmation.** Un prix revu identique est confirmé. Une manière gratuite de rendre utiles les prix anciens.
- **P7 — Tickets par e-mail**, après l'enquête sans code (voir 3.9).
- **P8 — Reverser nos prix à Open Prices**, l'idée inverse. Idée intéressante pour l'image et le « bien commun », mais elle publie nos données sous licence ouverte, **de façon irréversible**. À n'envisager que pour les prix « sûrs », sans aucune donnée personnelle, et sur décision du fondateur. Pas avant que la base ait de la valeur.

---

## 5. Architecture cible et chemin de migration

### 5.1 Faut-il un moteur commun pour toutes les sources ?

**Oui, mais léger, et construit à partir de l'existant.** La séparation en trois temps existe déjà pour les tickets :

| Temps | Pour les tickets, aujourd'hui | Pour les autres sources |
|---|---|---|
| **1. Observation** (ce qu'on a lu, tel quel) | la ligne de ticket : libellé, montant, quantité, remise | **N'existe pas.** La saisie manuelle, l'étiquette de balance et l'import Drive écrivent directement un prix. |
| **2. Identification** (quel produit) | le produit et la variante de la ligne, la méthode, le statut ; corrections historisées ; réversible (« détacher la ligne ») | Faite à la volée, sans trace de la méthode |
| **3. Autorisation** (le prix peut-il compter ?) | le statut du prix (valide, en attente, rejeté), plus le garde-fou aberrant | Uniquement « valide » ou « en attente » |

**Cible.** Une table **« observations de prix »**, faite sur le modèle de la ligne de ticket, pour **toutes les sources qui ne sont pas des tickets** : étiquette de rayon, étiquette de balance, saisie, Drive, prospectus, e-mail. Chaque observation garde :

- **Source et canal** : ticket, étiquette de rayon, balance, saisie, Drive, e-mail, prospectus ; magasin ou drive.
- **Le magasin, la date, et ce qui a été lu tel quel** : libellé, prix, prix au kilo, format, code-barres, texte de la promo.
- **La trace de la lecture** : contributeur, identifiant de contribution (une séance, un lot de photos), version des consignes et modèle IA utilisés.
- **Le résultat du contrôle arithmétique.**
- **L'identification** : produit, variante, méthode, certitude. Elle peut être changée, et chaque changement est historisé.
- **Le lien vers le prix créé**, s'il y en a un.

**Ce qui ne change pas :**

- La table des **prix** reste la couche « autorisée », la seule que lit le comparateur. On lui ajoute deux colonnes : le lien vers l'observation d'origine et l'**état** (sûr, probable, indicatif).
- La table des lignes de ticket reste telle quelle. Pour les écrans admin, une **vue** réunit lignes de tickets et observations.

**Ce qui n'est jamais gardé :** les photos (tickets comme rayons), le texte brut complet d'un e-mail, et toute donnée personnelle venue d'un e-mail.

### 5.2 Les règles transversales

- **Doublons** : une observation = (source, magasin, date, clé produit, prix). Une seconde observation identique **confirme** au lieu de dupliquer.
- **Réversibilité** : on ne supprime jamais une observation. Défaire une identification réarchive le prix créé et remet l'observation « non identifiée », comme « détacher la ligne » aujourd'hui.
- **Validation** : automatique quand le code-barres ou la mémoire exacte s'accorde avec un contrôle arithmétique OK et un prix non aberrant. Sinon, proposition à l'admin ou aux membres de confiance (143).
- **Droits** : les observations ne sont lisibles que par leur auteur et l'admin, comme les tickets. Le comparateur ne lit que les prix.
- **Non-régression** : chaque nouvelle source passe d'abord **en mode ombre**. Elle écrit des observations, mais aucun prix. On compare avec la réalité, puis on ouvre.

### 5.3 Chemin de migration, sans rien casser

1. **Étape 0 — Rangement.** Canal Drive séparé (P1). Rien d'autre ne bouge.
2. **Étape 1 — Créer la table des observations, vide, et l'utiliser seulement pour le test des étiquettes de rayon en mode ombre.** Aucun impact sur l'app.
3. **Étape 2 — Faire écrire dans les observations l'étiquette de balance et la saisie manuelle.** Elles continuent aussi d'écrire le prix comme aujourd'hui. On double l'écriture, sans retirer l'ancienne.
4. **Étape 3 — Ajouter l'état des prix** (sûr, probable, indicatif). On le calcule pour les 2 511 prix existants **dans une colonne nouvelle**, sans modifier les autres champs. C'est une opération de masse, avec le protocole complet. Le comparateur l'utilise d'abord **pour l'affichage seulement**, puis pour le classement, après feu vert.
5. **Étape 4 — Les sources nouvelles** (e-mail, éventuellement Drive) n'écrivent **que** dans les observations. Les prix sont créés par la même fonction de validation pour toutes.
6. **On ne migre pas l'historique** : les prix existants n'ont pas d'observation d'origine. Leur état sera « indicatif » ou « probable » selon leur source.

---

## 6. Effets sur le comparateur

**Aujourd'hui :**

- Le comparateur est **honnête dans sa prudence** : pas de gagnant si la couverture est trop faible, et une comparaison sur les produits communs. C'est un acquis précieux, à garder.
- Mais il compare surtout de **vieux prix**.
- Il mélange **Drive et magasin**.
- Il ne dit pas quand il compare des **équivalents** plutôt que des identiques.

**Après les propositions :**

| Changement | Effet |
|---|---|
| Canal Drive séparé | Leclerc Marseille perd environ 1 389 prix « magasin ». Il paraîtra **moins couvert, mais plus vrai**. Il faut l'annoncer aux testeurs. |
| Panier témoin rempli | Pour les 4 magasins témoins, un panier courant devient réellement comparable avec des prix récents. Objectif mesurable (§13). |
| États de prix | Le gagnant n'est désigné que sur des prix « sûrs » ou « probables ». Au début, **il y aura moins souvent un gagnant** : c'est voulu. Mieux vaut « pas assez de prix récents pour conclure » qu'un faux gagnant. |
| Étiquettes de comparaison | Chaque ligne dit « même produit », « équivalent » ou « au kilo ». L'utilisateur comprend ce qu'on compare. |
| Promotions branchées | Le total d'un magasin peut baisser grâce à une offre connue et en cours, affichée à part. |
| Correction « toutes marques » | Ces articles sont comparés au kilo (ou ramenés au format demandé), au lieu d'additionner des prix de paquets différents. |

---

## 7. Effets sur l'expérience mobile

- **Rien de nouveau n'est obligatoire.** Le parcours actuel (liste → comparateur → séance → ticket) ne change pas.
- **Dans la séance de courses**, quand le magasin est un magasin témoin et qu'il manque des prix :
  - une seule carte : « Il nous manque 5 prix ici. 1 photo de rayon ? » ;
  - deux boutons : « 📷 Oui » et « Pas aujourd'hui » ;
  - après deux « Pas aujourd'hui », plus rien pendant 30 jours.
- **La photo de rayon** :
  - Le geste : appareil photo, 1 à 3 photos, « Envoyer ». C'est tout.
  - Pas de mode à choisir, pas de contrôle produit par produit.
  - Le traitement continue même si l'utilisateur ferme l'écran.
  - Le résultat arrive plus tard : « 12 prix ajoutés, +60 points, merci ! », avec un lien facultatif « voir ce qui a été lu ».
- **Le ticket** : inchangé. Le repêchage hebdomadaire se fait côté admin, invisible pour l'utilisateur, qui reçoit simplement ses points plus tard.
- **Le comparateur** : une petite mention par ligne (« même produit », « équivalent », « au kilo », « prix de plus de 6 mois »). Une phrase de tête : « 18 prix sur 22 ont moins de 30 jours ».
- **Tickets par e-mail** (plus tard) : un écran de réglage, une seule fois, avec l'adresse à copier et un tutoriel par messagerie (Gmail, Outlook, Apple).

**Ce qu'il faut éviter :**

- une mission qui s'affiche sur l'écran d'accueil hors séance ;
- un écran de vérification obligatoire après une photo ;
- un rappel par notification.

---

## 8. Risques

| Risque | Gravité | Parade |
|---|---|---|
| **Juridique : extraction Drive** (conditions d'utilisation, droit des bases de données, contournement anti-robots) | Élevée si automatisée | Décision du fondateur, idéalement après l'avis d'un avocat. Options sûres listées au 3.6. |
| **Juridique : photos en magasin** | Faible | Les relevés de prix sont une pratique courante. Un magasin peut cependant demander, chez lui, d'arrêter de photographier. Consigne aux testeurs : discrétion, et s'arrêter si on le demande. *À confirmer par un juriste.* |
| **Juridique et RGPD : e-mails** | Moyenne | Consentement, extraction minimale, suppression immédiate, politique de confidentialité mise à jour. |
| **Juridique : prospectus** (droit d'auteur sur les visuels) | Moyenne | N'extraire que des faits (prix, produit). Ne jamais republier l'image. |
| **Fausses associations propagées** (une étiquette ou une ligne mal reconnue nourrit la mémoire d'enseigne) | **Élevée** | Mémoire partagée seulement après deux avis concordants ou validation admin. Jamais depuis une seule lecture IA. Historique réversible. |
| **Opération de masse** (canal Drive, calcul des états) | Élevée (incident du 07/08) | Protocole complet : sauvegarde, appariement exact, garde-fou anti-collision, aperçu, feu vert écrit. |
| **Moins de « gagnants » affichés** après la mise en place des états de prix | Moyenne (perception) | L'expliquer : « pas assez de prix récents pour conclure, aidez-nous ». C'est l'occasion d'une mission. |
| **Lassitude des contributeurs** | Moyenne | Une seule invitation par séance, plafond de refus, rien d'obligatoire. |
| **Dérive du coût IA** | Faible au palier 10, réelle au-delà de 1 000 | Plafond quotidien par compte (exemple : 20 photos), suivi mensuel de la facture OpenRouter, passage à Haiku si la qualité le permet. |
| **Dépendance à un seul fournisseur IA** (déjà vécu au chantier 237) | Moyenne | Garder la liste de modèles de secours. Toute nouvelle fonction suit le même modèle. |
| **Lisibilité des étiquettes** (reflets, distance) | Inconnue | C'est justement l'objet du test en mode ombre. |

---

## 9. Coûts (hypothèses visibles)

**Hypothèses communes :**

- Développement : en jours de travail avec Claude Code, testé sur iPhone par le fondateur.
- IA : tarifs publics, *à revérifier* : Claude Sonnet à 3 $ / 15 $ par million de jetons (entrée / sortie), Claude Haiku à 1 $ / 5 $. On compte environ 1 $ = 0,92 €, plus quelques pourcents de frais d'achat de crédits OpenRouter.
- Image : réduite par le modèle à environ 1 600 jetons au plus.
- Hébergement : offre Supabase actuelle, supposée suffisante jusqu'à environ 1 000 contributions par jour.

**Coût actuel d'un ticket (estimation, pas une mesure).**

- Les consignes du lecteur font 17 500 caractères, soit environ 5 800 jetons (mesuré dans le code).
- Une lecture : environ 7 400 jetons en entrée et 1 300 en sortie, soit environ 0,042 $.
- Deux lectures, plus deux vérifications du sens de la photo : **environ 0,09 $, soit 0,08 € par ticket**.
- En base, un ticket donne en moyenne 13,4 lignes, dont 65 % deviennent un prix, soit environ 8,7 prix.
- **Coût par prix créé : environ 0,9 c€. Coût par prix réellement comparable (29 %) : environ 3 c€.**
- La facture OpenRouter réelle est la seule mesure qui compte : à relever.

| Solution | Développement | Fonctionnement et IA | Prix exploitables (estim.) | Coût par prix exploitable (estim.) | Maintenance | Charge de validation |
|---|---|---|---|---|---|---|
| P1 Canal Drive | 1 jour, plus le protocole de masse | 0 | 0 (c'est une correction) | — | Nulle | 1 feu vert |
| P2 Repêchage hebdo | 2 à 3 jours | IA : environ 0,01 $ par ligne avec Sonnet (texte seul) → moins de 1 € par mois | environ 80 tout de suite, puis +30 à 50 % par ticket | moins de 1 c€ | Faible | **10 à 15 min par semaine** |
| P3 Panier témoin et missions | 3 à 5 jours | 0 IA en plus | Ne crée rien seul ; oriente le reste vers ce qui compte | — | Faible | 15 min par mois |
| P4 Étiquettes de rayon | Test : 4 à 6 jours ; version grand public : +5 à 8 jours | environ 21 € par mois au palier 10 (Sonnet) | environ 10 par contribution (hypothèse) | environ 0,7 c€ | Moyenne (consignes) | Faible si le contrôle arithmétique tient |
| P5 États de prix et étiquettes | 4 à 6 jours | 0 | — (améliore la fiabilité) | — | Faible | Opération de masse une fois |
| P6 Rajeunissement par confirmation | 1 à 2 jours | 0 | Rend utiles une partie des 1 609 prix Drive | quasi nul | Nulle | Nulle |
| P7 Tickets par e-mail | Enquête : 0 jour de code. Puis 6 à 10 jours | Service d'e-mail (offres gratuites à faible volume) ; IA environ 0,01 € par ticket (texte) | environ 9 par ticket, sans geste | environ 0,1 à 0,3 c€ | **Élevée** (formats par enseigne) | Faible |
| E Drive automatisé | 5 à 10 jours | Serveur, plus maintenance | environ 1 500 par passage, mais 14 % comparables | bas, mais avec un risque juridique | **Très élevée** | Moyenne (rapprochement) |
| F Prospectus | 6 à 10 jours | IA environ 0,03 € par page | faible (promos) | élevé | Élevée | Moyenne |
| I Prix d'enseigne | 1 à 2 jours | 0 | affichage seulement | — | Faible | Liste blanche |

**Budget IA total recommandé pour les 3 prochains mois : moins de 30 € par mois** (estimation).

---

## 10. Matrice comparative

Notes sur 10 ; plus c'est haut, mieux c'est. Pour « facilité », 10 signifie très facile.

| Solution | Intérêt stratégique | Potentiel d'enrichissement | Fiabilité | Facilité | Intérêt utilisateur | Efficacité économique |
|---|---|---|---|---|---|---|
| P1 Canal Drive séparé | 8 | 1 | 10 | 8 | 5 | 9 |
| P2 Repêchage des lignes perdues | 8 | 6 | 8 | 8 | 4 | 10 |
| P3 Panier témoin et missions (K+H) | 9 | 7 | 8 | 7 | 7 | 9 |
| P4 Étiquettes de rayon (A) | 9 | 9 | 6 | 4 | 7 | 8 |
| P5 États de prix et étiquettes (B+G) | 9 | 2 | 10 | 6 | 8 | 8 |
| P6 Rajeunissement par confirmation | 6 | 5 | 7 | 8 | 4 | 10 |
| P7 Tickets par e-mail (J) | 8 | 7 | 8 | 3 | 8 | 7 |
| C Apprentissage liste → mémoire d'enseigne | 5 | 4 | 6 | 6 | 3 | 8 |
| D Enrichissement périodique (OFF) | 5 | 3 | 8 | 7 | 5 | 9 |
| E Catalogue Drive automatisé | 5 | 9 | 4 | 3 | 5 | 5 |
| F Prospectus | 3 | 4 | 4 | 3 | 4 | 3 |
| I Prix d'enseigne estimé | 4 | 6 | 3 | 8 | 5 | 9 |
| Open Prices (reverser nos prix) | 3 | 0 | 8 | 6 | 2 | 6 |

**Justification de chaque note**

**P1 — Canal Drive séparé**

- Stratégique 8 : c'est une condition de crédibilité. Sans elle, le comparateur affirme un prix en magasin qu'il n'a pas relevé.
- Enrichissement 1 : n'ajoute aucun prix, c'est du rangement.
- Fiabilité 10 : supprime une confusion connue sur 1 389 prix.
- Facilité 8 : simple techniquement ; seul le protocole d'opération de masse prend du temps.
- Utilisateur 5 : invisible, sauf un Leclerc qui paraîtra moins couvert.
- Économique 9 : un jour de travail pour corriger 55 % des prix actifs.

**P2 — Repêchage des lignes perdues**

- Stratégique 8 : récupère la seule source vivante, les tickets, là où elle fuit.
- Enrichissement 6 : environ 80 prix tout de suite, puis 30 à 50 % de plus par ticket.
- Fiabilité 8 : chaque reprise passe par la validation humaine, avec les outils existants.
- Facilité 8 : tout le circuit existe ; il s'agit de l'assembler et de le rendre régulier.
- Utilisateur 4 : effet indirect (points crédités, plus de prix).
- Économique 10 : l'IA de lecture est déjà payée ; le reste coûte moins de 1 € par mois.

**P3 — Panier témoin et missions**

- Stratégique 9 : il attaque directement le recoupement, qui est le vrai problème.
- Enrichissement 7 : ne crée rien seul, mais rend chaque geste deux à trois fois plus utile.
- Fiabilité 8 : des prix frais sur des formats pivots bien identifiés.
- Facilité 7 : il réutilise le ciblage déjà présent dans la séance de courses.
- Utilisateur 7 : une jauge collective et des points doublés motivent, sans obligation.
- Économique 9 : aucun coût IA ajouté.

**P4 — Étiquettes de rayon**

- Stratégique 9 : la seule source qui ne dépend ni d'un achat, ni d'un site tiers.
- Enrichissement 9 : environ 10 prix utilisables par contribution, contre environ 2,5 par ticket aujourd'hui.
- Fiabilité 6 : le prix au kilo obligatoire permet un contrôle, mais l'identification reste à prouver.
- Facilité 4 : prise de vue, découpage, identification et arrière-plan, c'est le plus gros chantier.
- Utilisateur 7 : geste rapide, mais c'est un geste en plus pendant les courses.
- Économique 8 : moins de 1 c€ par prix utilisable, si les hypothèses tiennent.

**P5 — États de prix et étiquettes de comparaison**

- Stratégique 9 : c'est ce qui rend chaque source supplémentaire sans danger pour le comparateur.
- Enrichissement 2 : ne crée pas de prix, mais rend utilisables des prix aujourd'hui ambigus.
- Fiabilité 10 : aucun gain de couverture ne dégrade plus la fiabilité en silence.
- Facilité 6 : touche le cœur du comparateur, et un calcul sur toute la base.
- Utilisateur 8 : l'utilisateur sait ce qu'on compare, et donc pourquoi faire confiance.
- Économique 8 : pas d'IA ; le coût est uniquement du développement.

**P6 — Rajeunissement par confirmation**

- Stratégique 6 : utile, mais secondaire.
- Enrichissement 5 : fait revivre une partie des vieux prix sans nouvel import.
- Fiabilité 7 : un prix identique revu est fiable, mais l'écart de date entre les deux observations doit rester affiché.
- Facilité 8 : une règle à l'enregistrement.
- Utilisateur 4 : invisible.
- Économique 10 : coût nul.

**P7 — Tickets par e-mail**

- Stratégique 8 : le ticket papier recule (loi AGEC). C'est l'avenir de la source la plus fiable.
- Enrichissement 7 : des prix sans aucun geste, une fois réglé.
- Fiabilité 8 : du texte natif, pas de photo à lire.
- Facilité 3 : un format par enseigne, la réception d'e-mails, la confidentialité.
- Utilisateur 8 : réglé une fois, puis plus rien à faire.
- Économique 7 : peu d'IA, mais une maintenance réelle.

**C — Apprentissage liste → mémoire d'enseigne**

- Stratégique 5 : améliore la reconnaissance à la marge.
- Enrichissement 4 : quelques lignes repêchées par séance.
- Fiabilité 6 : le risque de fausse correspondance est réel, d'où la règle des deux avis.
- Facilité 6 : le rapprochement existe déjà ; il faut ajouter la proposition et le double avis.
- Utilisateur 3 : invisible.
- Économique 8 : pas d'IA.

**D — Enrichissement périodique depuis OFF**

- Stratégique 5 : améliore les fiches, pas les prix.
- Enrichissement 3 : photos, Nutri-Score, quelques formats.
- Fiabilité 8 : seulement des champs vides, depuis une source ouverte.
- Facilité 7 : les appels OFF existent ; c'est surtout le protocole de masse.
- Utilisateur 5 : des fiches plus jolies et plus complètes.
- Économique 9 : gratuit (OFF), sans IA.

**E — Catalogue Drive automatisé**

- Stratégique 5 : beaucoup de prix, mais Drive, et peu comparables (14 %).
- Enrichissement 9 : des milliers de prix par passage.
- Fiabilité 4 : prix Drive, formats douteux, rapprochement aveugle (déjà constaté).
- Facilité 3 : sites changeants, anti-robots, rapprochement.
- Utilisateur 5 : couverture apparente, mais un prix qui n'est pas celui du rayon.
- Économique 5 : bon marché par prix, mais une maintenance lourde, plus un risque juridique à chiffrer.

**F — Prospectus**

- Stratégique 3 : des promos, pas des prix, et le comparateur ne sait pas encore utiliser les offres.
- Enrichissement 4 : quelques dizaines d'offres par semaine.
- Fiabilité 4 : variations locales, mécaniques complexes.
- Facilité 3 : mises en page très variables.
- Utilisateur 4 : intéressant, mais le fondateur a écarté la vitrine de promos.
- Économique 3 : effort élevé pour un gain faible.

**I — Prix d'enseigne estimé**

- Stratégique 4 : il comble des trous, mais par une estimation.
- Enrichissement 6 : multiplie la couverture apparente des enseignes nationales.
- Fiabilité 3 : faux pour les indépendants, incertain pour Carrefour.
- Facilité 8 : simple à afficher.
- Utilisateur 5 : utile, si c'est clairement marqué « estimation ».
- Économique 9 : coût nul.

**Open Prices — reverser nos prix**

- Stratégique 3 : bon pour l'image, sans effet sur notre propre comparateur.
- Enrichissement 0 : n'apporte aucun prix à PrixMalin.
- Fiabilité 8 : sans effet sur nos prix (export des prix « sûrs » seulement).
- Facilité 6 : leur API est ouverte, mais il faut un circuit de consentement.
- Utilisateur 2 : invisible.
- Économique 6 : peu cher, mais l'opération est irréversible.

---

## 11. Feuille de route priorisée

Ordre établi selon les dépendances, le coût, le risque et la valeur.

| # | Quand | Chantier | Dépend de | Pourquoi à ce rang |
|---|---|---|---|---|
| 1 | Semaine 1 | **Indicateurs** : une requête hebdomadaire et un petit tableau admin (§13) | — | Sans mesure, on ne saura pas si le reste marche. Lecture seule, sans risque. |
| 2 | Semaine 1 | **P1 Canal Drive séparé** (opération de masse) | Feu vert du fondateur | C'est une correction de vérité, et elle conditionne E et I. |
| 3 | Semaines 1 à 2 | **Premier chantier expérimental : étiquettes de rayon en mode ombre** (§12) | — | C'est l'hypothèse la plus incertaine et la plus décisive. On la teste tôt et pour pas cher. |
| 4 | Semaines 2 à 3 | **P2 Repêchage hebdomadaire**, plus l'écran « fiches à vérifier » | — | Gain immédiat, avec des outils existants. |
| 5 | Semaines 3 à 4 | **P3 Panier témoin et missions dans la séance**, plus les points inversés (actualisation ≥ nouveauté) | Choix du panier et des magasins | Oriente toute la collecte vers le recoupement. |
| 6 | Mois 2 | **P5 États de prix et étiquettes de comparaison**, d'abord à l'affichage seulement, puis dans le classement | 1, 2 | Rend les sources suivantes sans danger. Corrige l'addition « toutes marques » si elle est confirmée. |
| 7 | Mois 2 | **P4 Étiquettes de rayon, version utilisateurs** (si le test est concluant) | 3, 5, observations (§5) | Le moteur de remplissage du panier témoin. |
| 8 | Mois 2 | **P6 Rajeunissement par confirmation** | 5 | Petit effort, une fois les états en place. |
| 9 | Mois 2 à 3 | **Brancher les offres sur le total du panier** | 5 | Décision déjà prise par le fondateur. |
| 10 | Mois 3 | **P7 Tickets par e-mail** : enquête d'abord (dès le mois 1, sans code), développement si l'enquête est positive | Enquête | Fort potentiel, mais dépend des enseignes. |
| 11 | Mois 3 et après | **C** (suggestions d'alias à deux avis), **D** (enrichissement OFF hebdomadaire), contrôle de la clé EAN dans l'app | — | Améliorations de fond, sans urgence. |
| — | Sur décision | **E Drive**, **I prix d'enseigne**, **Open Prices** | Décisions du §14 | Ce sont des choix, pas des urgences techniques. |
| — | Pas maintenant | **F Prospectus** | 9 | Valeur faible tant que les offres ne servent pas au panier. |

---

## 12. Premier chantier expérimental : « Étiquettes de rayon en mode ombre »

**Objectif.** Savoir, avec des chiffres, si une photo d'étiquettes de rayon donne des prix **justes** et **identifiés**, à quel coût, et en combien de temps de collecte.

**Durée.** 1 à 2 semaines : 4 à 6 jours de développement, puis 1 semaine de prises de vue.

**Ce qu'on construit (minimum) :**

1. Une fonction serveur `lire-etiquettes-rayon`, sur le modèle exact de `lire-etiquette-poids` : mêmes modèles, même hébergeur, consigne « ne rien inventer ». Elle rend la liste des étiquettes lues, chacune avec libellé, prix, prix au kilo ou au litre, format, code-barres si lisible, texte de promo et certitude.
2. Côté app, **réservé au fondateur** (comme d'autres essais) : un bouton « Essai étiquettes » qui envoie 1 à 3 photos, avec ou sans découpage en morceaux.
3. Une **table d'essai séparée** qui reçoit les lectures, plus l'identification proposée par les outils existants (code-barres, puis mémoire d'enseigne, puis recherche dans le catalogue).
4. **Aucune écriture** dans les prix, les produits, les alias ou la mémoire.

**Protocole :**

- 30 à 40 photos, dans 3 magasins de 3 enseignes différentes, dont un avec étiquettes électroniques.
- Pour chaque photo : avec et sans découpage, avec Sonnet et avec Haiku.
- Vérité de terrain : le fondateur note, pour 10 photos, les étiquettes réelles (nombre, prix).

**Mesures, et seuils de réussite proposés :**

| Mesure | Seuil « on continue » |
|---|---|
| Étiquettes lues sur étiquettes réellement visibles | ≥ 70 % |
| Prix exact parmi les étiquettes marquées « certaines » | **≥ 98 %** |
| Contrôle « prix ÷ format ≈ prix au kilo » réussi | ≥ 70 % |
| Code-barres lisible sur l'étiquette | à mesurer (pas de seuil) |
| Identification sûre automatique | ≥ 50 % |
| Coût IA par prix utilisable (journal OpenRouter) | ≤ 2 c€ |
| Temps sur place pour 40 étiquettes | ≤ 10 minutes |

**Réversibilité.** On supprime la table d'essai et on retire le bouton : rien d'autre n'a été touché.

**Budget IA.** Environ 40 photos × 4 variantes × 0,025 $, soit **moins de 5 €** (estimation).

**Décision à la fin :**

- Si tous les seuils clés sont atteints (prix exact, identification, coût), on passe à la version utilisateurs (feuille de route n° 7).
- Sinon, on garde l'étiquette **une par une** (comme la balance), ou on abandonne.

*Chantier 0, en parallèle, sans risque : la requête des indicateurs (§13), en lecture seule.*

---

## 13. Indicateurs de résultat

Ils sont calculés chaque semaine par une requête en lecture seule, en chiffres globaux, sans donnée personnelle.

| Indicateur | Définition | Valeur au 07/12/2026 | Cible à 3 mois (proposée) |
|---|---|---|---|
| **Prix frais** | % des prix visibles par le comparateur ayant moins de 30 jours | 5,2 % (129 sur 2 489) | ≥ 30 % |
| **Recoupement** | % des prix de moins de 12 mois ayant le même produit au même format dans un autre magasin | 23 % | ≥ 40 % |
| **Recoupement frais** | Formats de produits relevés dans ≥ 2 magasins depuis moins de 90 jours | 4 | ≥ 60 |
| **Panier témoin** | Nombre de magasins témoins dont ≥ 90 % des cases ont un prix de moins de 30 jours | 0 (panier non défini) | ≥ 3 sur 4 |
| **Panier comparable complet** | Magasins où ≥ 90 % du panier témoin est comparable (format démontrable, prix de moins de 90 jours) | 0 | ≥ 3 |
| **Rendement des tickets** | % des lignes de tickets devenues un prix | 65 % | ≥ 85 % |
| **Coût par prix exploitable** | Facture IA du mois ÷ prix créés comparables | ≈ 3 c€ (estimation, à mesurer) | ≤ 2 c€ |
| **Prix « sûrs »** (après P5) | % des prix du comparateur à l'état « sûr » | — | ≥ 50 % |
| **Contributeurs actifs** | Comptes ayant ajouté ≥ 1 prix dans la semaine | ≈ 1 à 4 | ≥ 6 |
| **Charge admin** | Minutes par semaine passées à valider | non mesuré | ≤ 30 min |
| **Lassitude** | Invitations refusées ÷ invitations proposées | — | ≤ 60 % ; au-delà, on espace |
| **Gagnant désigné** | % des comparaisons où un gagnant est désigné sur des prix sûrs ou probables | non mesuré | à suivre (la valeur doit **monter**, pas être forcée) |

---

## 14. Décisions à arbitrer par le fondateur

Classées par ordre d'importance.

1. **Séparer le Drive du magasin.** Les 1 389 prix du Drive Sormiou sont aujourd'hui comptés comme des prix du **magasin** Leclerc Marseille. Les remet-on sous un « magasin Drive » distinct (opération de masse, avec sauvegarde et votre feu vert écrit) ?
2. **Le Drive dans le classement.** Une fois séparés, les prix Drive peuvent-ils servir à désigner « le magasin le moins cher », ou seulement être affichés à côté (« prix Drive, pour information ») ?
3. **Le panier témoin.** Validez-vous l'idée ? Si oui, quels 4 magasins de Marseille sud, et voulez-vous choisir les 40 produits vous-même ou partir d'une liste proposée à partir des tickets ?
4. **Le test des étiquettes de rayon.** Feu vert pour 1 à 2 semaines en mode ombre, réservé à vous, avec un budget IA de moins de 5 € ?
5. **Quand un prix compte-t-il ?** Aujourd'hui, un prix compte 12 mois. Acceptez-vous que seuls les prix « sûrs » ou « probables » (moins de 6 mois, bonne identification) servent à désigner un gagnant, quitte à afficher plus souvent « pas assez de prix récents pour conclure » ?
6. **Équivalents.** Le comparateur peut-il désigner un gagnant en comparant des produits **équivalents** (même produit, même format, marques différentes), à condition de l'écrire sur la ligne ? Ou seulement des produits **identiques** ?
7. **Les points.** Peut-on payer davantage une **actualisation** dans le panier témoin (par exemple 20 points) qu'un prix nouveau ailleurs (10 points) ?
8. **Le Drive à l'avenir** (juridique). Parmi : ne plus importer, importer à la main de temps en temps, demander l'accord d'un magasin, automatiser. Laquelle étudier ? (Je recommande de ne pas automatiser sans l'avis d'un avocat.)
9. **Tickets par e-mail.** Acceptez-vous de lancer l'enquête (3 testeurs vous transfèrent un ticket dématérialisé) ? Plus tard : acceptez-vous que PrixMalin reçoive des e-mails, avec les obligations de confidentialité que cela implique ?
10. **Prix d'enseigne.** Pour quelles enseignes (Lidl ? Aldi ?) accepte-t-on d'afficher « estimation d'après un autre magasin », jamais compté dans le classement ?
11. **Le plan 143.** Pouvez-vous me redonner les 4 décisions en suspens ? Elles ne sont pas dans le dépôt, et je n'ai pas pu les articuler avec ce rapport.
12. **Open Prices.** Envisage-t-on un jour de reverser nos prix « sûrs » à cette base ouverte ? C'est irréversible : la réponse peut attendre.

---

## Annexes techniques

### A. Requêtes et mesures (toutes en lecture seule, le 07/12/2026)

- Comptages : `produits` 1 084, `variantes_produit` 2 015, `prix` 3 106 (2 511 actifs), `codes_barres_variante` 941, `alias_produits` 2 018, `magasins` 29, `enseignes` 13, `tickets` 34, `lignes_ticket` 456, `correspondances_ticket_enseigne` 164, `rejets_ecriture_core` 417 (369 `alias_non_trouve` non traités), `offres_promotion` 5, `fiches_a_verifier` 47, `memoire_liste` 4, `sessions_courses` 19, `profiles` 14, `annuaire_magasins` 20 115.
- Vue `prix_comparables` :
  - filtre `statut_validation='valide'`, `archive=false`, `valide_jusqu_au` ; les magasins fusionnés sont résolus vers le magasin canonique ;
  - 2 489 lignes, dont 673 avec `quantite_fiable=false` ;
  - pas de colonne de canal.
- Magasin `E.Leclerc Drive Marseille Sormiou` : `statut='fusionne'`, `fusionne_vers_id` → magasin `Leclerc` Marseille, catégorie `grande_surface`. Les prix `source='import'` y sont rattachés directement : 1 389 actifs, dont 518 sur des variantes `quantite_fiable=false` et 405 avec `url_produit`.
- Recoupement : jointure de `prix_comparables` sur elle-même par `produit_id`, quantité totale (`quantite_nette × nombre_unites`) et `unite_quantite`, avec un `magasin_id` différent, sur 12 mois.
- Lignes de ticket par `statut_validation_produit` et `methode_validation_produit`, avec ou sans `prix.ligne_ticket_id`.
- EAN-13 : 939 codes, 1 clé invalide (calcul du modulo 10 en SQL).
- Fonctions vérifiées :
  - `valider_auto_prix_ticket` : un prix de ticket est validé automatiquement sauf compte suspendu ou prix aberrant ;
  - `attribuer_points_prix` : 10 points pour un ajout, 5 pour une actualisation, tickets seulement ;
  - `decider_prix_a_verifier` (admin).
- Migrations 258 et 259 présentes en base.

### B. Code lu (références)

- **Lecteur de tickets** : `supabase/functions/scan-ticket/lecture.ts`.
  - `MODELES_LECTURE` = sonnet-4.6, puis 4.5, puis haiku-4.5 ; hébergeur Anthropic seul.
  - `max_tokens` 16 000, `temperature` 0.
  - Consignes d'environ 17 500 caractères.
  - Le contrôle du sens de la photo utilise haiku-4.5, deux fois.
  - `src/scanTicket.js` lance 2 lectures en parallèle (`scanTicketRobuste`).
  - `refProducts` vient de la table `produits_ref`, qui est vide.
- **Comparateur** :
  - `src/lib/comparateurCore.js` : format exact via `memeFormat`, regroupement par `magasin_id` ;
  - `src/App.jsx` vers 6347-6526 : branche « toutes marques » avec `offresPrioritaires` puis addition de `prix_total` ;
  - `src/constants.js` : `STALE_DAYS=365` ;
  - `classementHonnete.js` et `comparaisonHonnete.js` : seuils de couverture de 50 %.
  - L'ancien moteur, en secours, regroupe par slug d'enseigne (App.jsx vers 6774-6784).
- **Contributions** : `sollicitationPrixCore.js` (`SEUIL_JOURS_PRIX_ANCIEN=60`, une proposition par produit et par séance), `communauteCore.js` (défi), `gamificationCore.js` (niveaux 0 / 100 / 300 / 750 / 1 500).
- **Enrichissement** :
  - `ranger-produit` (haiku-4.5) ;
  - `proposer-alias-core` (sonnet-4-5, à la demande) ;
  - `rapprocher-liste` (haiku-4.5) ;
  - `transcrire-liste-vocale` (Gemini Flash) ;
  - `lire-etiquette-poids` (sonnet-4.6, puis 4.5, puis haiku).
  - Pas de contrôle de clé EAN dans le code client (`rechercheCodeBarres.js` ne fait que la conversion UPC-A / EAN-13).
- **Import** : `scripts/import-drive-csv.js`.
  - Identifiant de magasin codé en dur.
  - Colonnes `prix_euros`, `contenance_totale`, `unite_mesure_totale`, `url_produit`.
  - Les colonnes de prix à l'unité de référence et de promotion sont ignorées.
  - Création de fiches « À reclasser » avec un alias `import_drive`.
  - Insertion en `en_attente`, validée ensuite séparément : en base, tous les prix importés actifs sont `valide`.
- **Absents du dépôt** : le SQL de plusieurs fonctions (143-C/E, 208, 211, 212, création de produit depuis un code-barres) a été appliqué directement en base. Le dépôt ne suffit donc pas à décrire la base. C'est conforme à l'avertissement de la consigne.

### C. Glossaire

- **Recoupement** : avoir le même produit, au même format, relevé dans plusieurs magasins. Sans recoupement, pas de comparaison.
- **Format démontrable** : quantité et unité connues sur la variante. Un format « non fiable » a été déduit à tort (exemple : le « 1 kg » de l'import Drive).
- **Mode ombre** : une fonction nouvelle tourne et enregistre ses résultats à part, sans rien changer à ce que voient les utilisateurs.
- **Opération de masse** : toute modification de nombreuses lignes à la fois. Elle est soumise au protocole du projet : sauvegarde, appariement exact, garde-fou anti-collision, aperçu, feu vert écrit.
- **Mémoire d'enseigne** : la correspondance « libellé imprimé chez telle enseigne → produit », apprise des corrections.
- **Jetons** : l'unité de facturation des modèles d'IA (environ 3 à 4 caractères de texte ; une image en compte environ 1 600 au plus).
