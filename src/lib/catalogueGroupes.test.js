import { describe, it, expect } from 'vitest';
import {
  jetonsNom, precisionDe, regrouperFiches, rangRecherche, classerGroupes,
  resumerPrixGroupe, decouperEnLots, libellesAffichage, typesParFicheDeBase, rangFiche, contenuDuLieu,
} from './catalogueGroupes';

const BOEUF = 'sc-boeuf';
const CHARCUT = 'sc-charcuterie';
const fiche = (id, nom, sc = BOEUF) => ({ id, nom_reference: nom, sous_categorie_id: sc });

describe('jetonsNom', () => {
  it('rapproche haché / hachée / hachés et ignore les petits mots', () => {
    expect(jetonsNom('Viande hachée')).toEqual(jetonsNom('viandes hachés'));
    expect(jetonsNom('Brochette de bœuf')).toEqual(['brochett', 'boeuf']);
  });
});

describe('regrouperFiches', () => {
  // Les fiches réelles du rayon Bœuf au 08/12/2026.
  const hache = [
    fiche(1, 'Viande hachée'),
    fiche(2, 'Viande hachée 5% MG Férial'),
    fiche(3, 'Viande hachée 15%'),
    fiche(4, 'Haché viande 15% mg'),
    fiche(5, 'Entrecôte'),
    fiche(6, 'Steak haché'),
    fiche(7, 'Steak haché pur bœuf 15% MG'),
    fiche(8, 'Corned Beef Hereford 7 Oz', 'sc-conserves'),
  ];

  it('une seule carte « Viande hachée » avec ses fiches jumelles', () => {
    const groupes = regrouperFiches(hache);
    expect(groupes.map(g => g.base.nom_reference)).toEqual(['Viande hachée', 'Entrecôte', 'Steak haché', 'Corned Beef Hereford 7 Oz']);
    expect(groupes[0].membres.map(m => m.id)).toEqual([1, 2, 3, 4]);
    expect(groupes[2].membres.map(m => m.id)).toEqual([6, 7]);
  });

  it('les intertitres disent ce qui distingue chaque fiche', () => {
    const [g] = regrouperFiches(hache);
    expect(g.libelles.get(1)).toBe('Viande hachée');
    expect(g.libelles.get(2)).toBe('5% MG Férial');
    expect(g.libelles.get(3)).toBe('15%');
    expect(g.libelles.get(4)).toBe('15% mg');
  });

  it('ne rapproche jamais deux rayons différents', () => {
    const groupes = regrouperFiches([fiche(1, 'Jambon', CHARCUT), fiche(2, 'Chips jambon', 'sc-chips')]);
    expect(groupes).toHaveLength(2);
  });

  it('la fiche de base passe en tête même si elle arrive après', () => {
    const groupes = regrouperFiches([fiche(2, 'Lardons fumés supérieurs', CHARCUT), fiche(1, 'Lardons fumés', CHARCUT)]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].base.id).toBe(1);
    expect(groupes[0].membres.map(m => m.id)).toEqual([1, 2]);
  });

  it('remonte jusqu\'à la fiche la plus générale', () => {
    const groupes = regrouperFiches([
      fiche(1, 'Lardons', CHARCUT), fiche(2, 'Lardons fumés', CHARCUT), fiche(3, 'Lardons fumés supérieur UPF ECO+', CHARCUT),
    ]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].membres.map(m => m.id)).toEqual([1, 2, 3]);
  });

  it('deux noms équivalents : la première fiche est la base, sans boucle', () => {
    const groupes = regrouperFiches([fiche(1, 'Haché vrac'), fiche(2, 'Hache vrac')]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].base.id).toBe(1);
  });

  it('des fiches sans rapport restent chacune à part, dans l\'ordre', () => {
    const groupes = regrouperFiches([fiche(1, 'Chorizo', CHARCUT), fiche(2, 'Coppa', CHARCUT), fiche(3, 'Rillettes', CHARCUT)]);
    expect(groupes.map(g => g.base.id)).toEqual([1, 2, 3]);
    expect(groupes.every(g => g.membres.length === 1)).toBe(true);
  });

  it('entrée vide ou abîmée : jamais de plantage', () => {
    expect(regrouperFiches(null)).toEqual([]);
    expect(regrouperFiches([null, { id: 1 }])).toHaveLength(1);
  });
});

describe('precisionDe', () => {
  it('rend le nom entier si rien ne distingue', () => {
    expect(precisionDe('Viande hachée', ['viand', 'hach'])).toBe('Viande hachée');
  });
});

describe('rangRecherche / classerGroupes', () => {
  it('range par proximité avec ce qui a été tapé', () => {
    expect(rangRecherche('Viande hachée', 'viande h')).toBe(0);
    expect(rangRecherche('Dés de jambon', 'jambon')).toBe(1);
    expect(rangRecherche('Corned Beef Hereford 7 Oz', 'viande h')).toBe(2);
    expect(rangRecherche('Œufs frais', 'oeuf')).toBe(0);
  });

  it('les voisins lointains passent après, sans être cachés', () => {
    const groupes = regrouperFiches([
      fiche(8, 'Corned Beef Hereford 7 Oz', 'sc-conserves'), fiche(9, 'Rôti de viande', BOEUF), fiche(1, 'Viande hachée'),
    ]);
    const { directs, proches } = classerGroupes(groupes, 'viande');
    expect(directs.map(g => g.base.id)).toEqual([1, 9]);
    expect(proches.map(g => g.base.id)).toEqual([8]);
  });

  it('recherche par marque (aucun nom ne correspond) : personne n\'est relégué', () => {
    const groupes = regrouperFiches([fiche(1, 'Lardons fumés', CHARCUT), fiche(2, 'Jambon cuit', CHARCUT)]);
    const { directs, proches } = classerGroupes(groupes, 'herta');
    expect(directs).toHaveLength(2);
    expect(proches).toHaveLength(0);
  });
});

describe('resumerPrixGroupe', () => {
  const ligne = (produit_id, prix_total, quantite_nette, unite_quantite, extra = {}) =>
    ({ produit_id, prix_total, quantite_nette, unite_quantite, nombre_unites: 1, slug_enseigne: 'carrefour', ...extra });

  it('meilleur prix au kilo sûr du groupe, enseignes comptées', () => {
    const r = resumerPrixGroupe([
      ligne(1, 5, 500, 'g'),                                   // 10 €/kg
      ligne(2, 2.4, 0.25, 'kg', { slug_enseigne: 'auchan' }),  // 9,60 €/kg
      ligne(99, 1, 1, 'kg'),                                   // autre produit
    ], [1, 2], 1);
    expect(r.meilleur).toBeCloseTo(9.6);
    expect(r.unite).toBe('kg');
    expect(r.nbEnseignes).toBe(2);
    expect(r.nbPrix).toBe(2);
  });

  it('une quantité inventée ne donne jamais de prix au kilo', () => {
    const r = resumerPrixGroupe([ligne(1, 3, 1, 'kg', { quantite_fiable: false })], [1], 1);
    expect(r.meilleur).toBeNull();
    expect(r.nbPrix).toBe(1);
  });

  it('des prix « à la pièce » : pas de prix au kilo mais des relevés comptés', () => {
    const r = resumerPrixGroupe([ligne(1, 1.89, 1, 'pièce'), ligne(1, 2.1, 1, 'pièce')], [1], 1);
    expect(r.meilleur).toBeNull();
    expect(r.nbPrix).toBe(2);
  });

  it('repère une fiche de base vendue seulement en marque distributeur', () => {
    expect(resumerPrixGroupe([ligne(1, 2, 500, 'g', { est_mdd: true })], [1], 1).mddSeulement).toBe(true);
    expect(resumerPrixGroupe([ligne(1, 2, 500, 'g', { est_mdd: true }), ligne(1, 3, 500, 'g')], [1], 1).mddSeulement).toBe(false);
    expect(resumerPrixGroupe([], [1], 1).mddSeulement).toBe(false);
  });
});

describe('decouperEnLots', () => {
  it('découpe sans doublon ni vide', () => {
    expect(decouperEnLots([1, 2, 2, null, 3], 2)).toEqual([[1, 2], [3]]);
    expect(decouperEnLots([], 2)).toEqual([]);
  });
});

describe('libellesAffichage', () => {
  const groupe = () => regrouperFiches([
    fiche(1, 'Viande hachée'), fiche(2, 'Viande hachée 5% MG Férial'),
    fiche(3, 'Viande hachée 15%'), fiche(4, 'Haché viande 15% mg'),
  ])[0];

  it('la précision seule, jamais la marque ; même précision = même intertitre', () => {
    const lib = libellesAffichage(groupe(), [{ produit_id: 2, nom_marque: 'Férial' }]);
    expect(lib.get(1)).toBe('Sans précision');
    expect(lib.get(2)).toBe('5 % MG');
    expect(lib.get(3)).toBe('15 % MG');
    expect(lib.get(4)).toBe('15 % MG');
  });

  it('sans les prix (marque inconnue), le nom reste entier mais le taux est écrit pareil', () => {
    expect(libellesAffichage(groupe(), []).get(2)).toBe('5 % MG Férial');
  });

  it('une fiche qui ne diffère que par sa marque rejoint « Sans précision »', () => {
    const g = regrouperFiches([fiche(1, 'Chipolata', CHARCUT), fiche(2, 'Chipolata Bigard', CHARCUT)])[0];
    expect(libellesAffichage(g, [{ produit_id: 2, nom_marque: 'Bigard' }]).get(2)).toBe('Sans précision');
  });

  it('un pourcentage qui n\'est pas de la matière grasse n\'est pas rebaptisé', () => {
    const g = regrouperFiches([fiche(1, 'Jambon', CHARCUT), fiche(2, 'Jambon -25% de sel', CHARCUT)])[0];
    expect(libellesAffichage(g, []).get(2)).toBe('-25% de sel');
  });

  it('une fiche seule garde son nom', () => {
    const g = regrouperFiches([fiche(1, 'Entrecôte')])[0];
    expect(libellesAffichage(g, []).get(1)).toBe('Entrecôte');
  });
});

describe('jambon cuit après le rangement en base du 08/12 (chantier 266)', () => {
  it('une seule carte « Jambon cuit », précisions sans la marque', () => {
    const groupes = regrouperFiches([
      fiche(1, 'Jambon cuit', CHARCUT),
      fiche(2, "Jambon cuit à l'étouffée", CHARCUT),
      fiche(3, 'Jambon cuit -25 % de sel sans nitrite', CHARCUT),
      fiche(4, 'Cappelletti jambon', 'sc-traiteur'),
    ]);
    expect(groupes.map(g => g.base.nom_reference)).toEqual(['Jambon cuit', 'Cappelletti jambon']);
    const lib = libellesAffichage(groupes[0], [{ produit_id: 2, nom_marque: 'Herta' }, { produit_id: 3, nom_marque: 'Herta' }]);
    expect(lib.get(1)).toBe('Sans précision');
    expect(lib.get(2)).toBe("À l'étouffée");
    expect(lib.get(3)).toBe('-25 % de sel sans nitrite');
  });
});

describe('resumerPrixGroupe — moyenne, marques, photo (vignettes du 08/12)', () => {
  const l = (produit_id, variante_produit_id, prix_total, g, nom_marque, extra = {}) =>
    ({ produit_id, variante_produit_id, prix_total, quantite_nette: g, unite_quantite: 'g', nombre_unites: 1, nom_marque, est_mdd: false, slug_enseigne: 'leclerc', ...extra });

  it('moyenne des produits : un format très relevé ne pèse pas plus qu\'un autre', () => {
    const r = resumerPrixGroupe([
      l(1, 'a', 1, 500, 'Barilla'), l(1, 'a', 1, 500, 'Barilla'), l(1, 'a', 1, 500, 'Barilla'), // 2 €/kg
      l(1, 'b', 2, 500, 'Panzani'),                                                           // 4 €/kg
    ], [1], 1);
    expect(r.moyenne).toBeCloseTo(3);
    expect(r.meilleur).toBeCloseTo(2);
    expect(r.nbMarques).toBe(2);
  });

  it('toutes les marques distributeurs comptent pour une, et ne servent jamais de photo', () => {
    const r = resumerPrixGroupe([
      l(1, 'm1', 0.5, 500, 'Turini', { est_mdd: true }), l(1, 'm2', 0.6, 500, 'Carrefour', { est_mdd: true }),
      l(1, 'b', 2, 500, 'Panzani'),
    ], [1], 1);
    expect(r.nbMarques).toBe(2);
    expect(r.varianteVitrine).toBe('b');
  });

  it('aucun prix sûr : ni moyenne ni photo', () => {
    const r = resumerPrixGroupe([l(1, 'a', 3, 1000, null, { quantite_fiable: false })], [1], 1);
    expect(r.moyenne).toBeNull();
    expect(r.varianteVitrine).toBeNull();
  });
});

describe('haché après le rangement en base du 08/12 (chantier 266)', () => {
  it('deux types, « Viande hachée » et « Steak haché », chacun avec ses précisions', () => {
    const groupes = regrouperFiches([
      fiche(1, 'Préparation hachée au bœuf'), fiche(2, 'Steak haché'), fiche(3, 'Steak haché 15 % MG'), fiche(4, 'Steak haché 5 % MG'),
      fiche(5, 'Viande hachée'), fiche(6, 'Viande hachée 15 % MG'), fiche(7, 'Viande hachée 5 % MG'),
    ]);
    expect(groupes.map(g => g.base.nom_reference)).toEqual(['Préparation hachée au bœuf', 'Steak haché', 'Viande hachée']);
    const viande = libellesAffichage(groupes[2], [{ produit_id: 7, nom_marque: 'Férial' }]);
    expect([viande.get(5), viande.get(6), viande.get(7)]).toEqual(['Sans précision', '15 % MG', '5 % MG']);
    const steak = libellesAffichage(groupes[1], []);
    expect([steak.get(2), steak.get(3), steak.get(4)]).toEqual(['Sans précision', '15 % MG', '5 % MG']);
  });
});

describe('typesParFicheDeBase (comparateur : un type compte toutes ses fiches)', () => {
  const rayon = [
    fiche(1, 'Préparation hachée au bœuf'), fiche(2, 'Steak haché'), fiche(3, 'Steak haché 15 % MG'),
    fiche(5, 'Viande hachée'), fiche(6, 'Viande hachée 15 % MG'), fiche(7, 'Viande hachée 5 % MG'), fiche(8, 'Entrecôte'),
  ];
  it('la fiche de base ouvre sur toutes les fiches de son type', () => {
    const types = typesParFicheDeBase(rayon);
    expect(types.get(5)).toEqual([5, 6, 7]);
    expect(types.get(2)).toEqual([2, 3]);
  });
  it('une précision choisie telle quelle, ou une fiche seule, ne compte qu\'elle-même', () => {
    const types = typesParFicheDeBase(rayon);
    expect(types.has(6)).toBe(false);
    expect(types.has(8)).toBe(false);
    expect(types.has(1)).toBe(false);
  });
  it('rien à lire : carte vide, jamais de plantage', () => {
    expect(typesParFicheDeBase(null).size).toBe(0);
  });
});

describe('recherche « pâtes » : les pâtes avant les pâtés (retour de François, 08/12)', () => {
  const pates = (id, nom) => ({ id, nom_reference: nom, sous_categorie_id: 'sc-pates', famille: 'Pâtes', sous_famille: 'Pâtes courtes', sous_categories: { nom: 'Pâtes' } });
  const autre = (id, nom, rayon, famille = null) => ({ id, nom_reference: nom, sous_categorie_id: 'sc-' + rayon, famille, sous_categories: { nom: rayon } });
  // L'ordre reçu de la recherche le 08/12 : les pâtés d'abord.
  const recu = [
    pates(1, "Pâtes à l'avoine"), autre(2, 'Pâte à tartiner chocolat noisette', 'Chocolat & confiserie'),
    autre(3, 'Pâté de campagne', 'Charcuterie'), autre(4, 'Pâté Hénaff', 'Conserves', 'Pâtés, terrines & rillettes'),
    pates(5, 'Coquillettes'), pates(6, 'Penne rigate'), autre(7, 'Mozzarella', 'Fromages'),
  ];

  it('avec l\'accent tapé : pâtes d\'abord (nom puis rayon), pâtés et pâte à tartiner ensuite', () => {
    const { directs, proches } = classerGroupes(regrouperFiches(recu), 'pâtes');
    expect(directs.map(g => g.base.id)).toEqual([1, 5, 6]);
    expect(proches.map(g => g.base.id)).toEqual([2, 3, 4, 7]);
  });

  it('« pâté » ne remonte pas les pâtes', () => {
    const { directs } = classerGroupes(regrouperFiches(recu), 'pâté');
    expect(directs.map(g => g.base.id)).toEqual([3, 4]);
  });

  it('sans accent tapé (« pates »), on ne tranche pas entre le rayon Pâtes et la famille Pâtés', () => {
    const { directs } = classerGroupes(regrouperFiches(recu), 'pates');
    expect(directs.map(g => g.base.id).sort()).toEqual([1, 4, 5, 6]);
  });

  it('rangFiche : nom, puis rayon ou famille, sinon voisin', () => {
    expect(rangFiche(pates(5, 'Coquillettes'), 'pâtes')).toBe(1.5);
    expect(rangFiche(pates(1, "Pâtes à l'avoine"), 'pâtes')).toBe(0);
    expect(rangFiche(autre(7, 'Mozzarella', 'Fromages'), 'pâtes')).toBe(2);
  });

  // Constat du 08/12 : « Sauce » et « Pulpe de tomates » parmi les résultats
  // directs de « pâtes », à cause de leur famille « Sauces tomate & pour pâtes ».
  it('une famille « … pour pâtes » ne fait pas de ses sauces des pâtes', () => {
    const sauce = (id, nom) => ({ id, nom_reference: nom, sous_categorie_id: 'sc-sauces',
      famille: 'Sauces tomate & pour pâtes', sous_famille: 'Tomate & basilic', sous_categories: { nom: 'Sauces & condiments' } });
    expect(rangFiche(sauce(20, 'Sauce'), 'pâtes')).toBe(2);
    expect(rangFiche(sauce(21, 'Pulpe de tomates'), 'pâtes')).toBe(2);
    // … mais on les trouve toujours par ce qu'elles SONT.
    expect(rangFiche(sauce(21, 'Pulpe de tomates'), 'sauces')).toBe(1.5);
    expect(rangFiche(sauce(21, 'Pulpe de tomates'), 'tomate')).toBe(1);
    expect(rangFiche(sauce(21, 'Pulpe de tomates'), 'condiments')).toBe(1.5);
    const { directs, proches } = classerGroupes(regrouperFiches([pates(5, 'Coquillettes'), sauce(20, 'Sauce'), sauce(21, 'Pulpe de tomates')]), 'pâtes');
    expect(directs.map(g => g.base.id)).toEqual([5]);
    expect(proches.map(g => g.base.id)).toEqual([20, 21]);
  });

  it('contenuDuLieu : retire ce qui suit « pour », morceau par morceau', () => {
    expect(contenuDuLieu('Sauces tomate & pour pâtes')).not.toMatch(/pâtes/);
    expect(contenuDuLieu('Sauces tomate & pour pâtes')).toMatch(/Sauces tomate/);
    expect(contenuDuLieu('Sauces pour pâtes, pesto & pâtes fraîches')).toMatch(/pesto .* pâtes fraîches/);
    expect(contenuDuLieu('Pâtés, terrines & rillettes')).toMatch(/terrines/);
    expect(contenuDuLieu(null)).toBe('');
  });
});

describe('chantier 274 — recherche façon drive', () => {
  it('quand le mot tapé désigne un rayon, tout le rayon passe en tête, dans l\'ordre de la base', () => {
    const groupes = regrouperFiches([
      { ...fiche(1, 'Penne rigate', 'sc-pates'), dans_rayon: true },
      { ...fiche(2, 'Coquillettes', 'sc-pates'), dans_rayon: true },
      { ...fiche(3, 'Pâtes chinoises', 'sc-pates'), dans_rayon: true },
      fiche(4, 'Pâte à pizza précuite', 'sc-traiteur'),
      fiche(5, 'Pâté de campagne', 'sc-charcut'),
    ]);
    const { directs, proches } = classerGroupes(groupes, 'pâtes');
    expect(directs.map(g => g.base.id)).toEqual([1, 2, 3]);
    expect(proches.map(g => g.base.id)).toEqual([4, 5]);
  });
  it('sans rayon désigné : le classement habituel', () => {
    const groupes = regrouperFiches([fiche(1, 'Spaghetti complets', 'sc-pates'), fiche(2, 'Spaghetti', 'sc-pates')]);
    const { directs } = classerGroupes(groupes, 'spaghetti');
    expect(directs.length).toBeGreaterThan(0);
  });
});
