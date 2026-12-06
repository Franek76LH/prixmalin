// Chantier 249 — questionnaire « ton avis » après un ticket (idée de François,
// 04/12 ; décision du 06/12 : montré UNE fois à TOUT LE MONDE, nouveaux comme
// utilisateurs actuels, juste après un ticket enregistré).
//
// Les questions reprennent le mail préparé pour Vero le 04/12. Les réponses
// partent dans la table `feedback` (catégorie 'questionnaire'), comme
// « Nous contacter » : le mail arrive sur prixmalin.app (chantier 246).
// Fonctions PURES ici (aucun accès réseau), sauf le petit carnet local.

export const CATEGORIE_QUESTIONNAIRE = 'questionnaire';

export const QUESTIONS = [
  {
    id: 'usage',
    texte: 'Pour toi, PrixMalin sert surtout à…',
    choix: ['Savoir où faire mes courses le moins cher', 'Faire ma liste', 'Suivre mes dépenses', 'Je ne sais pas trop'],
  },
  {
    id: 'liste',
    texte: 'Faire ta liste de courses, c\'était…',
    choix: ['Facile', 'Un peu compliqué', 'Je n\'ai pas vraiment essayé'],
  },
  {
    id: 'scan',
    texte: 'Scanner ton ticket, c\'était…',
    choix: ['Facile', 'Un peu compliqué', 'Pénible'],
  },
  {
    id: 'resultat',
    texte: 'Le résultat après le scan t\'a paru…',
    choix: ['Utile', 'Pas clair', 'Décevant'],
  },
  {
    id: 'retour',
    texte: 'À tes prochaines courses, tu réutiliserais PrixMalin ?',
    choix: ['Oui', 'Peut-être', 'Non'],
  },
];

export const QUESTION_LIBRE = 'En une phrase : qu\'est-ce qui t\'a le plus agacé, ou le plus plu ?';

const LETTRES = 'abcdefgh';

// Au moins une réponse (choix ou phrase) : sinon rien à envoyer.
export function aQuelqueChoseAEnvoyer(reponses = {}, phrase = '') {
  return QUESTIONS.some(q => Number.isInteger(reponses[q.id])) || String(phrase || '').trim().length > 0;
}

// Le texte du message tel qu'il arrivera dans la boîte prixmalin.app :
// question, lettre et réponse en clair, « — » pour une question sautée.
export function messageQuestionnaire(reponses = {}, phrase = '') {
  const lignes = QUESTIONS.map((q, i) => {
    const r = reponses[q.id];
    const rep = Number.isInteger(r) && q.choix[r] != null ? `${LETTRES[r]}) ${q.choix[r]}` : '—';
    return `${i + 1}. ${q.texte} ${rep}`;
  });
  const libre = String(phrase || '').trim().slice(0, 1000);
  lignes.push(`${QUESTIONS.length + 1}. ${QUESTION_LIBRE} ${libre || '—'}`);
  return `Questionnaire après un ticket\n\n${lignes.join('\n')}`;
}

// Carnet local : une fois répondu OU refusé, on ne le remontre jamais sur ce
// téléphone. (La table feedback n'est pas lisible par l'utilisateur : un
// autre appareil pourrait le reproposer une fois, c'est accepté.)
const cle = (userId) => `prixmalin_questionnaire_v1_${userId}`;

export function questionnaireDejaTraite(userId, stockage = globalThis.localStorage) {
  if (!userId) return true; // sans compte : jamais
  try { return stockage?.getItem(cle(userId)) != null; } catch { return true; }
}

export function marquerQuestionnaireTraite(userId, issue, stockage = globalThis.localStorage) {
  if (!userId) return;
  try { stockage?.setItem(cle(userId), JSON.stringify({ issue, le: new Date().toISOString() })); } catch { /* best effort */ }
}
