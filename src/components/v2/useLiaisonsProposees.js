// Chantier 126 — propositions de liaison pour les produits de la liste écrits
// en texte libre (« Coca-Cola », « fromage râpé », « knacky »).
//
// Tant qu'un produit de la liste n'est pas relié à une fiche du catalogue, le
// comparateur ne lui trouve aucun prix : c'est ce qui a donné « Aucun prix
// enregistré pour Coca-Cola, fromage râpé, knacky » le 09/11 alors que ces
// produits ont des prix. Ce hook cherche, pour chacun, jusqu'à 3 fiches qui
// ressemblent. Il ne modifie RIEN lui-même ; depuis le chantier 231, « Ma liste »
// relie toute seule une proposition marquée `exacte` (voir lib/liaisonAutoTapee).
import { useEffect, useRef, useState } from 'react';
import { motsUtiles } from '../../lib/liaisonAutoListe';
import { propositionsPourBesoin } from '../../lib/besoinsListe';

// Produits de la liste qui ne sont reliés à aucune fiche.
export function produitsNonRelies(items) {
  return (items || []).filter(i => !i?.produit_id && motsUtiles(i?.product).length > 0);
}

// chercher(terme) -> Promise<fiches[]> (recherche catalogue).
// Rend { [idDeLigne]: [{ produit_id, produit_nom }] }.
// achats : habitudes d'achat ({ [produit_id]: n }), ou null tant qu'elles ne
// sont pas lues — on attend alors, pour ne pas classer deux fois (chantier 157).
// memoire : carnet personnel ({ [mots]: fiche }), ou null tant qu'il n'est pas lu.
export function useLiaisonsProposees(items, chercher, achats = {}, memoire = {}) {
  const [parTexte, setParTexte] = useState({});
  const demandes = useRef(new Set()); // textes déjà cherchés (ou en cours)
  const monte = useRef(true);
  useEffect(() => { monte.current = true; return () => { monte.current = false; }; }, []);

  useEffect(() => {
    if (achats === null || memoire === null) return;
    // Chantier 130 — on garde le texte tel qu'il est écrit (accents compris) :
    // c'est lui qui départage « pâtes » et « pâté ». La clé sans accent ne
    // sert qu'à ne pas chercher deux fois la même chose.
    const aChercher = new Map();
    for (const i of produitsNonRelies(items)) {
      const cle = motsUtiles(i.product).join(' ');
      if (!demandes.current.has(cle) && !aChercher.has(cle)) aChercher.set(cle, i.product);
    }
    aChercher.forEach(async (texte, cle) => {
      demandes.current.add(cle);
      // Chantier 306 — le carnet personnel propose (en premier), il ne relie plus seul.
      const { propositions, exacte } = await propositionsPourBesoin(texte, chercher, { achats, memoire });
      if (monte.current) setParTexte(prev => ({ ...prev, [cle]: propositions.map(p => ({ produit_id: p.produit_id, produit_nom: p.produit_nom, dejaAchete: !!p.dejaAchete, memorise: !!p.memorise,
        // Chantier 231 — nom exact d'une seule fiche : « Ma liste » la relie toute seule.
        exacte })) }));
    });
  // (le carnet n'est pas une dépendance : un choix fait à l'instant ne doit pas relancer les recherches)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, chercher, achats, memoire === null]);

  const parLigne = {};
  for (const i of produitsNonRelies(items)) {
    const propositions = parTexte[motsUtiles(i.product).join(' ')];
    if (propositions?.length) parLigne[i.id] = propositions;
  }
  return parLigne;
}
