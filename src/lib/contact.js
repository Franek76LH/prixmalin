// Chantier 245 — adresse de contact PrixMalin, affichée en bas de l'écran « Moi ».
// Lien mailto avec l'objet prérempli « PrixMalin — mon avis ».
export const ADRESSE_CONTACT = 'prixmalin.app@gmail.com';
export const OBJET_CONTACT = 'PrixMalin — mon avis';
export const LIEN_CONTACT = `mailto:${ADRESSE_CONTACT}?subject=${encodeURIComponent(OBJET_CONTACT)}`;
