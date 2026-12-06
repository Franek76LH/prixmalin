// Chantier 251 — « Nous contacter » : adresse e-mail FACULTATIVE pour qu'on
// puisse répondre. Rien n'est demandé de force ; l'adresse n'est envoyée que
// si la personne l'écrit elle-même. Pas de nouvelle colonne en base : elle
// est ajoutée à la fin du message (le mail reçu sur prixmalin.app la montre).

export function nettoyerEmail(s) {
  return String(s || '').trim();
}

// Vide = valide (facultatif). Rempli = forme « x@y.z » minimale.
export function emailValideOuVide(s) {
  const e = nettoyerEmail(s);
  if (!e) return true;
  return e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

export function messageAvecReponse(message, email) {
  const m = String(message || '').trim();
  const e = nettoyerEmail(email);
  return e ? `${m}\n\n— Adresse pour répondre : ${e}` : m;
}
