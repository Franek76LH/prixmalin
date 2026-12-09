// Chantier 267 (08/12/2026) — file d'attente des photos d'étiquettes de rayon.
//
// Constat de François en magasin : sans réseau, l'app restait figée sur
// « Lecture des étiquettes… ». Demande : la photo va dans une mémoire tampon et
// se lit toute seule dès que le réseau revient.
//
// La photo (déjà découpée et compressée) est gardée SUR LE TÉLÉPHONE, dans la
// base locale du navigateur, jusqu'à sa lecture ; elle en est retirée aussitôt
// lue. Rien n'est envoyé ailleurs que vers la fonction de lecture habituelle.
//
// Logique indépendante de React ; le stockage est remplaçable (tests).

export const DELAI_LECTURE_MS = 60000;   // une lecture réussie prend ~20 s (mesuré le 08/12)
export const ESSAIS_MAX = 5;             // une photo refusée 5 fois par la lecture est abandonnée

// Une promesse qui n'attend jamais plus de `ms` (réseau du magasin qui ne répond pas).
export function avecDelai(promesse, ms = DELAI_LECTURE_MS) {
  let minuterie;
  const limite = new Promise((_, rejeter) => { minuterie = setTimeout(() => rejeter(new Error('DELAI_DEPASSE')), ms); });
  return Promise.race([promesse, limite]).finally(() => clearTimeout(minuterie));
}

// Stockage en mémoire (tests, ou téléphone sans base locale : la file vit
// alors le temps de la séance).
export function stockageMemoire() {
  const lignes = new Map();
  return {
    async tous() { return [...lignes.values()].sort((a, b) => a.cree_le - b.cree_le); },
    async poser(e) { lignes.set(e.id, e); },
    async oter(id) { lignes.delete(id); },
  };
}

// Stockage dans la base locale du navigateur (IndexedDB). Repli en mémoire si
// elle n'existe pas ou refuse de s'ouvrir.
export function stockageNavigateur(nom = 'prixmalin_etiquettes_v1') {
  if (typeof indexedDB === 'undefined') return stockageMemoire();
  const secours = stockageMemoire();
  let ouverture = null;
  const ouvrir = () => {
    if (!ouverture) {
      ouverture = new Promise((resoudre, rejeter) => {
        const dem = indexedDB.open(nom, 1);
        dem.onupgradeneeded = () => { dem.result.createObjectStore('photos', { keyPath: 'id' }); };
        dem.onsuccess = () => resoudre(dem.result);
        dem.onerror = () => rejeter(dem.error);
      });
    }
    return ouverture;
  };
  const operation = async (mode, faire) => {
    const base = await ouvrir();
    return new Promise((resoudre, rejeter) => {
      const tx = base.transaction('photos', mode);
      const dem = faire(tx.objectStore('photos'));
      tx.oncomplete = () => resoudre(dem?.result);
      tx.onerror = () => rejeter(tx.error);
      tx.onabort = () => rejeter(tx.error);
    });
  };
  let enPanne = false;
  const proteger = async (direct, repli) => {
    if (enPanne) return repli();
    try { return await direct(); } catch (e) { console.error('File des étiquettes : base locale indisponible', e); enPanne = true; return repli(); }
  };
  return {
    tous: () => proteger(async () => ((await operation('readonly', s => s.getAll())) || []).sort((a, b) => a.cree_le - b.cree_le), () => secours.tous()),
    poser: (e) => proteger(() => operation('readwrite', s => s.put(e)), () => secours.poser(e)),
    oter: (id) => proteger(() => operation('readwrite', s => s.delete(id)), () => secours.oter(id)),
  };
}

// La file. `args` = exactement ce que la lecture attend ({ images, magasinId, mesures }).
export function creerFileEtiquettes(stockage = stockageMemoire()) {
  let videEnCours = null;
  const file = {
    // Chantier 272 — `differee` : photo prise en rafale. Elle n'est PAS lue
    // toute seule pendant les courses (batterie, attente) : seulement quand on
    // le demande, ou une fois les courses finies.
    async ajouter(args, maintenant = Date.now(), { differee = false } = {}) {
      const entree = { id: `${maintenant}-${Math.random().toString(36).slice(2, 8)}`, cree_le: maintenant, essais: 0, args, ...(differee ? { differee: true } : {}) };
      await stockage.poser(entree);
      return entree;
    },
    lister: () => stockage.tous(),
    async compter() { return (await stockage.tous()).length; },
    async compterDifferees() { return (await stockage.tous()).filter(e => e.differee).length; },

    // Lit les photos en attente, de la plus ancienne à la plus récente.
    //  - lue : retirée de la file ;
    //  - le réseau ne répond pas (erreur ou délai) : on s'arrête là, tout reste
    //    en file pour la prochaine fois ;
    //  - la lecture RÉPOND mais refuse la photo : on passe à la suivante, et
    //    la photo est abandonnée après ESSAIS_MAX refus (elle ne bloque jamais
    //    les autres).
    // Un seul vidage à la fois : un second appel attend le premier.
    vider({ lire, delaiMs = DELAI_LECTURE_MS, surLecture = null, inclureDifferees = true } = {}) {
      if (videEnCours) return videEnCours;
      videEnCours = (async () => {
        const bilan = { lues: 0, refusees: 0, abandonnees: 0, restantes: 0, reseau: true };
        try {
          const attente = (await stockage.tous()).filter(e => inclureDifferees || !e.differee);
          for (const e of attente) {
            let lu;
            try { lu = await avecDelai(lire(e.args), delaiMs); }
            catch { bilan.reseau = false; break; }
            if (lu && !lu.error) {
              await stockage.oter(e.id);
              bilan.lues += 1;
              surLecture?.(lu, e);
            } else {
              const essais = (e.essais || 0) + 1;
              if (essais >= ESSAIS_MAX) { await stockage.oter(e.id); bilan.abandonnees += 1; }
              else { await stockage.poser({ ...e, essais }); bilan.refusees += 1; }
            }
          }
          bilan.restantes = (await stockage.tous()).length;
        } finally { videEnCours = null; }
        return bilan;
      })();
      return videEnCours;
    },
  };
  return file;
}

// Texte du petit message après un vidage (null = rien à dire).
export function messageVidage(bilan) {
  if (!bilan || bilan.lues <= 0) return null;
  const s = bilan.lues > 1 ? 's' : '';
  return `✓ ${bilan.lues} photo${s} d'étiquettes lue${s}` + (bilan.restantes > 0 ? ` · ${bilan.restantes} encore en attente` : '');
}
