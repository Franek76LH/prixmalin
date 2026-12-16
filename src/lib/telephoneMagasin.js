// Chantier 277 (16/12) — reconnaître le magasin par le numéro de téléphone
// imprimé sur le ticket, quand le nom et l'adresse n'ont pas suffi.
//
// Constat du 16/12 : ticket « Carrefour AIX BIENVENUE », aucune adresse
// imprimée, scanné à la maison -> l'app demandait le magasin, alors que le
// téléphone du ticket (04 42 16 91 79) était celui de la fiche en base.
//
// Demande de François, mot pour mot : « il doit se faire par le nom et
// l'adresse si les informations sont dessus, et sinon le numéro de tel. Il ne
// faudrait pas tomber dans le piège que le numéro soit mal lu et que ça bloque
// l'app, et que l'on redemande constamment aux utilisateurs de vérifier le nom
// du magasin, ça doit être fluide. »
//
// Règles :
//   - le téléphone ne sert QUE si l'adresse n'a rien donné (l'appelant essaie
//     l'adresse d'abord) ;
//   - un numéro illisible ou mal formé est ignoré : jamais de blocage, jamais
//     de question en plus ;
//   - un chiffre mal lu est toléré (9 chiffres sur 10 à la même place), mais
//     seulement dans la MÊME enseigne connue et si UN SEUL magasin y répond ;
//   - chaque magasin peut avoir plusieurs numéros connus : celui de sa fiche et
//     ceux appris sur les tickets validés (table `telephones_magasin`). Un
//     numéro mal lu appris un jour ne gêne donc pas : le bon s'ajoute à côté.
// Tout est pur et ne lève jamais d'exception, sauf la mémorisation (réseau),
// qui avale ses erreurs.
import { supabase } from './supabase';
import { idEnseigneDepuisSlug } from './enseignesMagasin';
import { doitRattacherTicketSession } from './sessionCoursesCore';

// « 04.42.16.91.79 », « 04 42 16 91 79 », « +33 4 42 16 91 79 », « TEL: 0442169179 »
// -> « 0442169179 ». Tout le reste (trop court, trop long, ne commence pas par
// 01 à 09) -> null. Un numéro en 00 n'est pas un téléphone français.
export function normaliserTelephone(texte) {
  try {
    let chiffres = String(texte ?? '').replace(/\D+/g, '');
    if (chiffres.startsWith('0033')) chiffres = `0${chiffres.slice(4)}`;
    else if (chiffres.startsWith('33') && chiffres.length === 11) chiffres = `0${chiffres.slice(2)}`;
    return /^0[1-9]\d{8}$/.test(chiffres) ? chiffres : null;
  } catch {
    return null;
  }
}

// Tous les numéros connus d'un magasin, normalisés, sans doublon.
export function telephonesDuMagasin(m) {
  const appris = Array.isArray(m?.telephones_magasin) ? m.telephones_magasin.map((t) => t?.telephone) : [];
  return [...new Set([m?.telephone, ...appris].map(normaliserTelephone).filter(Boolean))];
}

// Nombre de chiffres différents, à la même place, entre deux numéros normalisés.
export function ecartTelephones(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let n = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) n += 1;
  return n;
}

const unSeul = (liste) => (new Set(liste.map((m) => m.id)).size === 1 ? liste[0] : null);

// Le magasin désigné par le téléphone du ticket, ou null au moindre doute.
export function magasinParTelephone({ telephone, enseigneId, magasins }) {
  try {
    const tel = normaliserTelephone(telephone);
    if (!tel || !Array.isArray(magasins)) return null;
    const ens = idEnseigneDepuisSlug(enseigneId);
    const enseigneConnue = Boolean(ens) && ens !== 'autre';
    const memeEnseigne = (m) => idEnseigneDepuisSlug(m?.enseignes?.slug) === ens;
    const candidats = magasins.filter((m) => m && m.id);

    // 1) Numéro identique. Si l'enseigne du ticket est connue, le magasin doit
    //    être de cette enseigne (un numéro identique dans une AUTRE enseigne est
    //    une erreur de fiche ou de lecture : on ne présélectionne pas).
    const exacts = candidats.filter((m) => telephonesDuMagasin(m).includes(tel));
    if (exacts.length > 0) {
      return unSeul(enseigneConnue ? exacts.filter(memeEnseigne) : exacts);
    }

    // 2) Un seul chiffre d'écart : seulement dans la même enseigne connue.
    if (!enseigneConnue) return null;
    const proches = candidats.filter((m) => memeEnseigne(m)
      && telephonesDuMagasin(m).some((t) => ecartTelephones(t, tel) === 1));
    return unSeul(proches);
  } catch (e) {
    console.error('[C277] magasin par téléphone', e);
    return null;
  }
}

// Après un import réussi : le numéro lu sur le ticket est appris pour le magasin
// validé (par l'utilisateur ou par la présélection). C'est ce qui rend le
// ticket suivant fluide. Rend 'appris', 'ignore' ou 'erreur'. Ne lève jamais.
export async function memoriserTelephoneApresImport(ecritureCorePromise, { magasinId, telephone } = {}) {
  try {
    const tel = normaliserTelephone(telephone);
    if (!tel || !magasinId) return 'ignore';
    const resultat = await ecritureCorePromise;
    if (!doitRattacherTicketSession(resultat)) return 'ignore';
    const { error } = await supabase.rpc('memoriser_telephone_magasin', { p_magasin_id: magasinId, p_telephone: tel });
    if (error) { console.error('[C277] mémorisation du téléphone', error); return 'erreur'; }
    return 'appris';
  } catch (e) {
    console.error('[C277] mémorisation du téléphone (exception)', e);
    return 'erreur';
  }
}
