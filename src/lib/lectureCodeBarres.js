// Chantier 281 (19/12/2026) — lecture FIABLE des codes-barres.
//
// Constat de François (sachet de gnocchi froissé, 19/12) : le lecteur acceptait
// la PREMIÈRE lecture. Sur un emballage déformé il a lu 8232931546933 au lieu
// de 3240931546933 (faux, mais avec une clé de contrôle juste : une chance sur
// dix), puis 24661546 (un bout du code pris pour un code court « poids
// variable »). Et aucun moyen de taper le code imprimé sous les barres.
//
// Deux parades, sans rien demander de plus à l'utilisateur :
//  - un code n'est accepté que s'il est lu PLUSIEURS FOIS DE SUITE à
//    l'identique (2 fois pour un code à 12-13 chiffres, 3 fois pour un code
//    court, plus souvent faux) ; une lecture différente remet le compteur à zéro ;
//  - le code peut être TAPÉ à la main, avec contrôle de la clé.
// Logique pure (sans caméra).

export const LECTURES_CODE_LONG = 2;
export const LECTURES_CODE_COURT = 3;
export const DELAI_ENTRE_LECTURES_MS = 4000;

const chiffres = (texte) => String(texte ?? '').replace(/\D/g, '');

// Clé de contrôle EAN-8, UPC-A (12) et EAN-13.
export function cleValide(code) {
  const c = chiffres(code);
  if (![8, 12, 13].includes(c.length) || c !== String(code ?? '').trim()) return false;
  const d = c.split('').map(Number);
  const cle = d.pop();
  const somme = d.reverse().reduce((s, x, i) => s + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (somme % 10)) % 10 === cle;
}

export function lecturesRequises(code) {
  return chiffres(code).length >= 12 ? LECTURES_CODE_LONG : LECTURES_CODE_COURT;
}

// Compteur de lectures identiques. `voir(code, format, maintenant)` rend
// { code, format } quand le code est confirmé, sinon null.
export function creerConfirmateur({ delaiMs = DELAI_ENTRE_LECTURES_MS } = {}) {
  let candidat = null, compte = 0, dernier = 0;
  return {
    voir(code, format = null, maintenant = Date.now()) {
      const c = String(code ?? '').trim();
      if (!c) return null;
      if (c !== candidat || maintenant - dernier > delaiMs) { candidat = c; compte = 0; }
      compte += 1; dernier = maintenant;
      return compte >= lecturesRequises(c) ? { code: c, format } : null;
    },
    etat() { return { candidat, compte, requis: candidat ? lecturesRequises(candidat) : 0 }; },
    oublier() { candidat = null; compte = 0; dernier = 0; },
  };
}

// Code tapé à la main : { code, format } s'il est complet et que sa clé est
// juste ; sinon { erreur } en clair (null tant que la saisie est en cours).
export function codeTape(texte) {
  const c = chiffres(texte);
  if (c.length === 0) return { erreur: null };
  if (![8, 12, 13].includes(c.length)) return { erreur: c.length < 13 ? `${c.length} chiffre${c.length > 1 ? 's' : ''} sur 13 (ou 8 pour un code court)` : 'Trop de chiffres : un code en a 13 (ou 8)' };
  if (!cleValide(c)) return { erreur: 'Un chiffre ne va pas : compare avec le code imprimé sous les barres' };
  return { code: c, format: c.length === 8 ? 'EAN_8' : c.length === 12 ? 'UPC_A' : 'EAN_13' };
}
